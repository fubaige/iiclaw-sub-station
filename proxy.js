/**
 * Sub-station /v1 proxy.
 *
 * Local user API key is validated against the local SQLite database, then the
 * request is forwarded to the master with the station key. The final cost is
 * settled locally by sync.js after the master reports usage.
 */
'use strict';

const express = require('express');
const crypto = require('crypto');
const { URL } = require('url');
const db = require('./db');
const masterClient = require('./master-client');
const prepaidCalc = require('./lib/station-prepaid-calc');
const upstream = require('./lib/upstream-client');

const MAX_JSON_BYTES = Number(process.env.STATION_PROXY_JSON_MAX || 100 * 1024 * 1024);
// ★ 2026-12-26：DeepSeek 文本对话默认开启内容安全前置审核（与主站保持一致）
const DEEPSEEK_CHAT_MODELS = new Set(['deepseek-flash', 'deepseek-v4-pro']);

// 为 DeepSeek /v1/chat/completions 请求补默认 safety_check（显式传入时保留用户值）
function applyDeepSeekSafetyDefault(method, url, body) {
    if (String(method || '').toUpperCase() !== 'POST') return false;
    const pathname = String(url || '').split('?')[0].replace(/\/+$/, '');
    if (pathname !== '/v1/chat/completions') return false;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
    if (!DEEPSEEK_CHAT_MODELS.has(String(body.model || '').trim())) return false;
    if (body.safety_check !== undefined && body.safety_check !== null) return false;
    body.safety_check = { level: 'high' };
    return true;
}

function env(name, fallback = '') {
    const v = process.env[name];
    return (v === undefined || v === null || String(v).trim() === '') ? fallback : String(v).trim();
}

function readBody(req, limit) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', c => {
            size += c.length;
            if (size > limit) {
                reject(new Error('请求体过大'));
                req.destroy();
                return;
            }
            chunks.push(c);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

function bearer(req) {
    const auth = String(req.headers.authorization || '');
    return auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
}

function isChatCompletionsPath(url) {
    const pathname = String(url || '').split('?')[0].replace(/\/+$/, '');
    return pathname === '/v1/chat/completions';
}

// 分站加价：与 db.applyStationUsage 完全一致（按本地 fixedCost 计算）
function calcStationAddon(pricing, pTok, cTok, duration, userRecord) {
    try {
        if (!pricing) return 0;
        if (userRecord && Number(userRecord.pricingExempt || 0) === 1) return 0;
        const fixed = Number(pricing.fixedCost || 0);
        if (!(fixed > 0)) return 0;
        const type = String(pricing.pricingType || '').toLowerCase();
        let addon = 0;
        if (type === 'token' || type === 'per_token') {
            addon = ((pricing.isInputTokenPriced ? pTok : cTok) * fixed) / 1000000;
        } else if (type === 'second' || type === 'per_second') {
            addon = Number(duration || 0) * fixed;
        } else if (type === 'minute' || type === 'per_minute') {
            addon = Math.ceil(Number(duration || 0) / 60) * fixed;
        } else if (type === 'hour' || type === 'per_hour') {
            addon = (Number(duration || 0) / 3600) * fixed;
        } else {
            addon = fixed;
        }
        return Number(Math.max(0, addon).toFixed(8));
    } catch (_) {
        return 0;
    }
}

// 把分站加价写进响应最终结算字段（finalCost / total_cost / x_costs.total_cost / x_costs.fixed_cost）
function applyStationAddonToResponse(obj, addon) {
    if (!obj || typeof obj !== 'object' || !(Number(addon) > 0)) return false;
    const a = Number(addon);
    const base = obj.finalCost != null ? Number(obj.finalCost)
        : (obj.total_cost != null ? Number(obj.total_cost)
            : (obj.x_costs && obj.x_costs.total_cost != null ? Number(obj.x_costs.total_cost) : NaN));
    if (!Number.isFinite(base)) return false;
    const localCost = Number((base + a).toFixed(8));
    obj.finalCost = localCost;
    if (obj.total_cost != null) obj.total_cost = localCost;
    if (obj.x_costs && typeof obj.x_costs === 'object') {
        if (obj.x_costs.total_cost != null) obj.x_costs.total_cost = localCost;
        if (obj.x_costs.fixed_cost != null) {
            obj.x_costs.fixed_cost = Number((Number(obj.x_costs.fixed_cost || 0) + a).toFixed(8));
        }
        obj.x_costs.station_addon = a;
    }
    obj.station_addon = a;
    return true;
}

module.exports = function createStationProxy() {
    const router = express.Router();
    const inFlight = new Map();
    const MAX_INFLIGHT_PER_USER = Math.max(1, Number(process.env.STATION_MAX_INFLIGHT_PER_USER || '8') || 8);

    router.use(async (req, res, next) => {
        let masterBase = '', stationId = '', stationKey = '';
        try {
            const cfg = await masterClient.resolveActiveConfig();
            masterBase = cfg.baseUrl || '';
            stationId = cfg.stationId || '';
            stationKey = cfg.apiKey || '';
        } catch (e) {
            console.error('[proxy] 读取主站配置失败:', e.message);
        }
        if (!masterBase || !stationId || !stationKey) {
            return res.status(503).json({
                error: { message: '分站尚未配置主站地址/主站 API 密钥', type: 'station_not_configured' },
            });
        }

        let userRecord;
        try {
            const userKey = bearer(req);
            if (!userKey) return res.status(401).json({ error: { message: '无效的 Token', type: 'auth_error' } });
            userRecord = await db.getUserRecord(userKey);
            if (!userRecord) return res.status(401).json({ error: { message: '无效的 Token', type: 'auth_error' } });
            if (Number(userRecord.disabled || 0) === 1) {
                return res.status(403).json({ error: { message: '账户已被禁用，无法调用 API', type: 'account_disabled' } });
            }
            if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
                const balance = Number(userRecord.balance || 0);
                if (balance <= 0) {
                    return res.status(403).json({
                        error: { message: `余额不足，当前余额 ¥${balance.toFixed(4)}，请先充值`, type: 'billing_error', balance },
                    });
                }
                if (userRecord.quota !== null && userRecord.quota !== undefined
                    && Number(userRecord.used || 0) >= Number(userRecord.quota)) {
                    return res.status(403).json({ error: { message: '该 API 密钥专属配额已耗尽', type: 'quota_exceeded' } });
                }
            }
        } catch (e) {
            console.error('[proxy] 本地鉴权失败:', e.message);
            return res.status(500).json({ error: { message: '本地鉴权失败', type: 'server_error' } });
        }

        const requestId = 'req_' + crypto.randomBytes(10).toString('hex');
        const isJson = /application\/json/i.test(String(req.headers['content-type'] || ''));
        const isWrite = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';

        let bodyBuf = null;
        let model = '';
        let taskParams = '';
        let parsedBody = null;
        if (isWrite && isJson) {
            try {
                bodyBuf = await readBody(req, MAX_JSON_BYTES);
                const parsed = JSON.parse(bodyBuf.toString('utf8') || '{}');
                parsedBody = parsed;
                model = String(parsed.model || '');
                const params = {
                    prompt: parsed.prompt || '',
                    messages: parsed.messages || undefined,
                    n: parsed.n,
                    size: parsed.size,
                    ratio: parsed.ratio,
                    duration: parsed.duration,
                };
                taskParams = JSON.stringify(params).slice(0, 20000);
                if (applyDeepSeekSafetyDefault(req.method, req.originalUrl, parsed)) {
                    bodyBuf = Buffer.from(JSON.stringify(parsed), 'utf8');
                }
            } catch (e) {
                return res.status(400).json({ error: { message: '请求体不是合法 JSON', type: 'param_error' } });
            }
        }

        // 主站模型管理页禁用的模型：分站本地同步禁用并直接拦截
        if (model) {
            try {
                const raw = await db.loadConfigFromDB('station_models_disabled', '[]');
                const list = JSON.parse(raw);
                if (Array.isArray(list) && list.map(String).includes(String(model))) {
                    return res.status(403).json({
                        error: { message: '该模型当前不可用，请稍后再试或切换其他模型。', type: 'model_disabled', model },
                    });
                }
            } catch (_) {}
        }

        // 2026-12-19：提交前预扣校验（与主站逻辑一致）
        //   - 文本对话 token 模型 / eh-* 画质增强：沿用主站同步的固定预扣成本 prepaidCost
        //   - 其余模型：按 (基础价 + 分站加价) × 本次计费数量 动态计算（sd-*/rd-* 按分辨率预扣价 × 秒数）
        //   - 用户级加价豁免（pricingExempt=1）跳过校验
        if (isWrite && isJson && model && parsedBody && Number(userRecord.pricingExempt || 0) !== 1) {
            try {
                const ctx = await prepaidCalc.resolvePrepaidContext({
                    getStationCatalog: db.getStationCatalog,
                    getEndpoints: db.getEndpoints,
                }, model);
                if (ctx) {
                    const result = prepaidCalc.estimatePrepaidRequired({
                        model: ctx.model,
                        alias: ctx.alias,
                        addon: ctx.addon,
                        body: parsedBody,
                    });
                    const required = Number(result && result.required || 0);
                    const balance = Number(userRecord.balance || 0);
                    if (required > 0 && balance < required) {
                        return res.status(403).json({
                            error: {
                                message: `抱歉！本次预估费用 ¥${required.toFixed(4)}，当前余额 ¥${balance.toFixed(4)} 不足，请联系管理员充值后调用模型。`,
                                type: 'billing_error',
                                code: 'INSUFFICIENT_BALANCE',
                                balance,
                                required,
                            },
                        });
                    }
                }
            } catch (e) {
                console.warn('[proxy] 预扣校验失败（跳过）:', e.message);
            }
        }

        // 每用户并发上限：余额只在用量同步后才扣减，限制并发可显著缩小
        // “低余额 + 高并发”透支窗口（GET 轮询不计入）。
        if (isWrite) {
            const uid = String(userRecord.userId);
            const current = Number(inFlight.get(uid) || 0);
            if (current >= MAX_INFLIGHT_PER_USER) {
                return res.status(429).json({
                    error: { message: '并发请求过多，请等待当前任务完成后再试', type: 'rate_limited' },
                });
            }
            inFlight.set(uid, current + 1);
            let released = false;
            const release = () => {
                if (released) return;
                released = true;
                const left = Number(inFlight.get(uid) || 0) - 1;
                if (left > 0) inFlight.set(uid, left);
                else inFlight.delete(uid);
            };
            res.on('close', release);
        }

        let logId = 0;
        if (isWrite) {
            try {
                const r = await db.run(
                    `INSERT INTO api_logs (userId, model, tokens, cost, status, createdAt, task_id, task_params,
                         station_id, station_request_id, station_user_ref, updated_at, station_billing_done)
                     VALUES (?, ?, '-', 0, 'running', ?, '', ?, ?, ?, ?, ?, 0)`,
                    [userRecord.userId, model || 'pending', Date.now(), taskParams || '',
                     stationId, requestId, String(userRecord.userId), Date.now()]
                );
                logId = r && (r.lastID || r.id) || 0;
            } catch (e) {
                console.warn('[proxy] 写本地占位日志失败:', e.message);
            }
        }

        let target;
        try {
            target = new URL(req.originalUrl, masterBase.endsWith('/') ? masterBase : masterBase + '/');
            if (!['http:', 'https:'].includes(target.protocol)) throw new Error('bad protocol');
        } catch (e) {
            return res.status(500).json({ error: { message: '主站地址配置不合法', type: 'station_config_error' } });
        }

        const headers = Object.assign({}, req.headers);
        for (const h of ['host', 'connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'content-length', 'authorization']) {
            delete headers[h];
        }
        for (const h of Object.keys(headers)) {
            if (/^x-(forwarded|station|real-ip)/i.test(h)) delete headers[h];
        }
        headers.authorization = `Bearer ${stationKey}`;
        headers['x-station-id'] = stationId;
        headers['x-station-request-id'] = requestId;
        headers['x-station-user-ref'] = crypto.createHash('sha256').update(String(userRecord.userId)).digest('hex').slice(0, 32);
        headers['accept-encoding'] = 'identity';
        if (bodyBuf) {
            headers['content-length'] = String(bodyBuf.length);
        } else if (isWrite && req.headers['content-length']) {
            // Preserve content-length for streamed (non-JSON) uploads.
            headers['content-length'] = String(req.headers['content-length']);
        }

        const isIdempotent = ['GET', 'HEAD', 'OPTIONS'].includes(String(req.method || '').toUpperCase());
        const startedAt = Date.now();
        const abortCtrl = new AbortController();
        const abortUpstream = () => {
            if (!res.writableEnded && !abortCtrl.signal.aborted) abortCtrl.abort();
        };
        res.on('close', abortUpstream);
        req.on('aborted', abortUpstream);

        let proxyRes;
        try {
            proxyRes = await upstream.requestWithRetry(target, {
                method: req.method,
                headers,
                bodyBuf: bodyBuf || undefined,
                stream: (!bodyBuf && isWrite) ? req : undefined,
                streamBody: (!bodyBuf && isWrite),
                idempotent: isIdempotent,
                maxAttempts: isIdempotent
                    ? Math.max(1, Number(env('STATION_PROXY_GET_ATTEMPTS', '4')) || 4)
                    : Math.max(1, Number(env('STATION_PROXY_MAX_ATTEMPTS', '5')) || 5),
                connectTimeout: Math.max(1000, Number(env('STATION_PROXY_CONNECT_TIMEOUT_MS', '5000')) || 5000),
                totalTimeout: Math.max(30000, Number(env('STATION_PROXY_MAX_TOTAL_MS', String(30 * 60 * 1000))) || 30 * 60 * 1000),
                signal: abortCtrl.signal,
            });
        } catch (err) {
            if (err && err.code === 'ABORT_ERR') {
                // Client went away; no response to send.
                if (logId) {
                    await db.run(
                        `UPDATE api_logs SET status = 'failed', error_msg = ?, updated_at = ? WHERE id = ?`,
                        ['客户端已断开', Date.now(), logId]
                    ).catch(e => console.error(`[proxy] 更新断开日志失败 id=${logId}: ${e.message}`));
                }
                return;
            }
            const elapsed = Date.now() - startedAt;
            const attempts = Number(err && err.attempts) || 1;
            console.error(`[proxy] 转发失败 request=${requestId} model=${model || '-'} ${req.method} ${req.originalUrl} attempts=${attempts} elapsed=${elapsed}ms err=${err && (err.code || '')} ${err && err.message}`);
            if (logId) {
                await db.run(
                    `UPDATE api_logs SET status = 'failed', error_msg = ?, updated_at = ? WHERE id = ?`,
                    [`主站请求失败: ${err && err.message ? err.message : '未知错误'}`, Date.now(), logId]
                ).catch(e => console.error(`[proxy] 更新失败日志失败 id=${logId}: ${e.message}`));
            }
            if (!res.headersSent) {
                const isTimeout = !!(err && (err.connectPhase || /timeout|ETIMEDOUT/i.test(String(err.message || ''))));
                res.status(502).json({
                    error: {
                        message: isTimeout ? '主站连接超时，请稍后再试' : '主站请求失败，请稍后再试',
                        type: isTimeout ? 'station_upstream_timeout' : 'station_upstream_error',
                        request_id: requestId,
                    },
                });
            } else {
                res.end();
            }
            return;
        }

        if (Number(proxyRes.__attempts || 1) > 1) {
            console.warn(`[proxy] 重连成功 request=${requestId} model=${model || '-'} attempts=${proxyRes.__attempts} elapsed=${proxyRes.__elapsedMs}ms`);
        }

        const status = Number(proxyRes.statusCode || 502);
        if (status >= 400 && logId) {
            await db.run(
                `UPDATE api_logs SET status = 'failed', error_msg = ?, updated_at = ? WHERE id = ?`,
                [`主站返回 HTTP ${status}`, Date.now(), logId]
            ).catch(e => console.error(`[proxy] 更新主站错误日志失败 id=${logId}: ${e.message}`));
        }
        const outHeaders = Object.assign({}, proxyRes.headers);
        delete outHeaders.connection;
        delete outHeaders['keep-alive'];

        // ★ 2026-12-29：分站 /v1/chat/completions 成功响应需把分站加价计入 finalCost
        //   （finalCost = 主站结算成本 + 本地 fixedCost 加价，与本地实际扣费/账单一致）
        const chatPath = req.method === 'POST' && isChatCompletionsPath(req.originalUrl);
        const contentType = String(proxyRes.headers['content-type'] || '').toLowerCase();
        const needStationAddon = chatPath && status === 200;
        let stationPricing = null;
        if (needStationAddon && model) {
            try { stationPricing = await db.getModelPricing(model); } catch (_) { stationPricing = null; }
        }
        const computeAddon = (usage) => {
            if (!stationPricing) return 0;
            const u = (usage && typeof usage === 'object') ? usage : {};
            const pTok = Math.max(0, Number(u.prompt_tokens || 0) || 0);
            const cTok = Math.max(0, Number(u.completion_tokens || 0) || 0);
            return calcStationAddon(stationPricing, pTok, cTok, 0, userRecord);
        };

        let logClosed = false;
        proxyRes.on('error', err => {
            console.error(`[proxy] 上游响应中断 request=${requestId} model=${model || '-'}: ${err && err.message}`);
            if (!logClosed && logId) {
                logClosed = true;
                db.run(
                    `UPDATE api_logs SET status = 'failed', error_msg = ?, updated_at = ? WHERE id = ?`,
                    [`上游响应中断: ${err && err.message ? err.message : '未知错误'}`, Date.now(), logId]
                ).catch(e => console.error(`[proxy] 更新中断日志失败 id=${logId}: ${e.message}`));
            }
            if (!res.writableEnded) res.destroy(err);
        });
        res.on('close', () => {
            if (!proxyRes.complete) {
                proxyRes.destroy();
                if (!logClosed && logId) {
                    logClosed = true;
                    db.run(
                        `UPDATE api_logs SET status = 'failed', error_msg = ?, updated_at = ? WHERE id = ?`,
                        ['客户端已断开或上游响应未完成', Date.now(), logId]
                    ).catch(e => console.error(`[proxy] 更新未完成日志失败 id=${logId}: ${e.message}`));
                }
            }
        });

        // 非流式 JSON：缓冲后改写 finalCost 再返回
        if (needStationAddon && /application\/json/i.test(contentType)) {
            const chunks = [];
            proxyRes.on('data', (c) => chunks.push(c));
            proxyRes.on('end', () => {
                let buf = Buffer.concat(chunks);
                if (stationPricing) {
                    try {
                        const obj = JSON.parse(buf.toString('utf8'));
                        const addon = computeAddon(obj && obj.usage);
                        if (applyStationAddonToResponse(obj, addon)) {
                            buf = Buffer.from(JSON.stringify(obj), 'utf8');
                            outHeaders['content-length'] = String(buf.length);
                            delete outHeaders['transfer-encoding'];
                        }
                    } catch (_) {}
                }
                if (!res.headersSent) res.writeHead(status, outHeaders);
                res.end(buf);
            });
            return;
        }

        // 流式 SSE：逐行解析，在携带 usage 的 chunk 上把分站加价写进 finalCost
        if (needStationAddon && /text\/event-stream/i.test(contentType)) {
            if (!res.headersSent) res.writeHead(status, outHeaders);
            let pending = '';
            const processLine = (line) => {
                const trimmed = line.trim();
                if (!trimmed.startsWith('data:')) return line;
                const payload = trimmed.slice(5).trim();
                if (!payload || payload === '[DONE]') return line;
                if (!stationPricing) return line;
                try {
                    const obj = JSON.parse(payload);
                    if (!obj || typeof obj !== 'object') return line;
                    if (!obj.usage && obj.finalCost == null && obj.total_cost == null && !obj.x_costs) return line;
                    const addon = computeAddon(obj.usage);
                    if (applyStationAddonToResponse(obj, addon)) {
                        return 'data: ' + JSON.stringify(obj);
                    }
                } catch (_) {}
                return line;
            };
            proxyRes.on('data', (chunk) => {
                pending += chunk.toString('utf8');
                let idx;
                while ((idx = pending.indexOf('\n')) >= 0) {
                    const rawLine = pending.slice(0, idx);
                    pending = pending.slice(idx + 1);
                    const eol = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
                    res.write(processLine(eol) + (rawLine.endsWith('\r') ? '\r\n' : '\n'));
                }
            });
            proxyRes.on('end', () => {
                if (pending) {
                    res.write(processLine(pending));
                    pending = '';
                }
                res.end();
            });
            return;
        }

        if (!res.headersSent) res.writeHead(status, outHeaders);
        proxyRes.pipe(res);
    });

    return router;
};
