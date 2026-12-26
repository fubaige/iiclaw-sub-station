/**
 * Sub-station docs "在线体验" (Playground) API.
 *
 * - login / session / userinfo are handled locally with the sub-station users DB.
 * - media-preview (docs playground video preview proxy) is handled locally with the
 *   same playground session + SSRF guard (lib/media-preview-proxy.js).
 * - upload / cleanup / asset-audit / asset-audit-mode / asset-status are forwarded
 *   to the master station with the station key, so the docs playground behaves
 *   exactly like the master (same storage, OSS, audit flow and URLs).
 */
'use strict';

const express = require('express');
const crypto = require('crypto');
const { URL } = require('url');
const db = require('./db');
const pgSession = require('./playground-session');
const masterClient = require('./master-client');
const upstream = require('./lib/upstream-client');
const { createMediaPreviewHandler } = require('./lib/media-preview-proxy');

const router = express.Router();

function bearer(req) {
    const auth = String(req.headers.authorization || '');
    return auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
}

async function authLocal(req, res) {
    const key = bearer(req);
    if (!key) {
        res.status(401).json({ error: { message: '无效的 Token', type: 'auth_error' } });
        return null;
    }
    let userRecord;
    try {
        userRecord = await db.getUserRecord(key);
    } catch (e) {
        console.error('[playground] 本地鉴权失败:', e.message);
        res.status(500).json({ error: { message: '本地鉴权失败', type: 'server_error' } });
        return null;
    }
    if (!userRecord) {
        res.status(401).json({ error: { message: '无效的 Token', type: 'auth_error' } });
        return null;
    }
    if (Number(userRecord.disabled || 0) === 1) {
        res.status(403).json({ error: { message: '账户已被禁用，无法使用在线体验', type: 'account_disabled' } });
        return null;
    }
    return userRecord;
}

async function getMasterCfg(res) {
    let cfg;
    try { cfg = await masterClient.resolveActiveConfig(); } catch (_) { cfg = null; }
    if (!cfg || !cfg.baseUrl || !cfg.apiKey) {
        res.status(503).json({ error: { message: '分站尚未配置主站地址/主站 API 密钥', type: 'station_not_configured' } });
        return null;
    }
    return cfg;
}

// ── Local auth: login / session / userinfo ──────────────────

router.post('/login', async (req, res) => {
    try {
        const userId = String((req.body && req.body.userId) || '').trim();
        const password = String((req.body && req.body.password) || '');
        if (!userId || !password) {
            return res.status(400).json({ error: { message: '请输入账号和密码', type: 'param_error' } });
        }
        const valid = await db.verifyUserPassword(userId, password);
        if (!valid) {
            return res.status(401).json({ error: { message: '账号或密码错误', type: 'auth_error' } });
        }
        const profile = await db.getUserProfile(userId);
        if (!profile) {
            return res.status(401).json({ error: { message: '账号或密码错误', type: 'auth_error' } });
        }
        if (Number(profile.disabled || 0) === 1) {
            return res.status(403).json({ error: { message: '账户已被禁用，无法使用在线体验', type: 'account_disabled' } });
        }
        const { token, expiresAt } = await pgSession.signSession({
            loadConfigFromDB: db.loadConfigFromDB,
            setConfig: db.setConfig,
            userId,
        });
        res.json({ ok: true, token, expiresAt, userId });
    } catch (error) {
        console.error('[/api/playground/login] 错误:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: { message: error.message || '服务器内部错误', type: 'server_error' } });
        }
    }
});

router.get('/session', async (req, res) => {
    try {
        const token = String((req.query && req.query.token) || '');
        const sess = await pgSession.verifySession({
            loadConfigFromDB: db.loadConfigFromDB,
            setConfig: db.setConfig,
            token,
        });
        if (!sess) {
            return res.status(401).json({ error: { message: '登录已过期，请重新登录', type: 'auth_error' } });
        }
        res.json({ ok: true, userId: sess.userId, expiresAt: sess.expiresAt });
    } catch (error) {
        console.error('[/api/playground/session] 错误:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: { message: error.message || '服务器内部错误', type: 'server_error' } });
        }
    }
});

router.get('/userinfo', async (req, res) => {
    try {
        const token = String((req.query && req.query.token) || '');
        const sess = await pgSession.verifySession({
            loadConfigFromDB: db.loadConfigFromDB,
            setConfig: db.setConfig,
            token,
        });
        if (!sess) {
            return res.status(401).json({ error: { message: '登录已过期，请重新登录', type: 'auth_error' } });
        }
        const profile = await db.getUserProfile(sess.userId);
        if (!profile) {
            return res.status(404).json({ error: { message: '用户不存在', type: 'not_found' } });
        }
        if (Number(profile.disabled || 0) === 1) {
            return res.status(403).json({ error: { message: '账户已被禁用，无法使用在线体验', type: 'account_disabled' } });
        }
        res.json({
            ok: true,
            userId: sess.userId,
            email: sess.userId,
            balance: profile.balance,
            keys: profile.keys || [],
            expiresAt: sess.expiresAt,
        });
    } catch (error) {
        console.error('[/api/playground/userinfo] 错误:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: { message: error.message || '服务器内部错误', type: 'server_error' } });
        }
    }
});

// ── Docs playground media preview proxy (HEVC → H.264) ──────
// 2026-12-21：与主站一致，凭在线体验登录会话 + SSRF 防护，可播放编码 302 直链，
// HEVC 转码缓存后带 Range 支持（详见 lib/media-preview-proxy.js）。
router.get('/media-preview', createMediaPreviewHandler({
    verifySession: pgSession.verifySession,
    loadConfigFromDB: db.loadConfigFromDB,
    setConfig: db.setConfig,
}));

// ── Forwarded to master with station credentials ────────────

async function forwardJson(req, res, { method = 'GET', pathname, body, requireAuth = true } = {}) {
    if (requireAuth) {
        const u = await authLocal(req, res);
        if (!u) return;
    }
    const cfg = await getMasterCfg(res);
    if (!cfg) return;
    try {
        const headers = {
            Authorization: `Bearer ${cfg.apiKey}`,
            Accept: 'application/json',
            'X-Station-Id': cfg.stationId || '',
        };
        let payload;
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
            payload = JSON.stringify(body);
        }
        const r = await upstream.requestBuffer(cfg.baseUrl + pathname, {
            method,
            headers,
            body: payload,
            timeout: 120000,
            maxAttempts: method === 'GET' || method === 'HEAD' ? 4 : 3,
            connectTimeout: 5000,
        });
        res.status(r.status);
        const ct = r.headers['content-type'];
        if (ct) res.setHeader('Content-Type', ct);
        res.send(r.text);
    } catch (e) {
        console.error(`[playground] 转发主站失败 ${pathname}:`, e && e.message);
        if (!res.headersSent) {
            res.status(502).json({ error: { message: '主站请求失败，请稍后再试', type: 'station_upstream_error' } });
        }
    }
}

router.post('/cleanup', (req, res) => forwardJson(req, res, {
    method: 'POST',
    pathname: '/api/playground/cleanup',
    body: req.body || {},
}));

router.post('/asset-audit', (req, res) => forwardJson(req, res, {
    method: 'POST',
    pathname: '/api/playground/asset-audit',
    body: req.body || {},
}));

router.get('/asset-audit-mode', (req, res) => forwardJson(req, res, {
    method: 'GET',
    pathname: '/api/playground/asset-audit-mode',
    requireAuth: false,
}));

router.get('/asset-status', (req, res) => {
    const qs = new URLSearchParams();
    if (req.query.asset_id) qs.set('asset_id', String(req.query.asset_id));
    if (req.query.channel) qs.set('channel', String(req.query.channel));
    return forwardJson(req, res, {
        method: 'GET',
        pathname: '/api/playground/asset-status' + (qs.toString() ? '?' + qs.toString() : ''),
    });
});

// Multipart upload: authenticate locally, then stream straight to master
router.post('/upload', async (req, res) => {
    const u = await authLocal(req, res);
    if (!u) return;
    const cfg = await getMasterCfg(res);
    if (!cfg) return;

    let target;
    try {
        target = new URL('/api/playground/upload', cfg.baseUrl);
        if (!['http:', 'https:'].includes(target.protocol)) throw new Error('bad protocol');
    } catch (_) {
        return res.status(500).json({ error: { message: '主站地址配置不合法', type: 'station_config_error' } });
    }
    const headers = Object.assign({}, req.headers);
    for (const h of ['host', 'connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'content-length', 'authorization']) delete headers[h];
    for (const h of Object.keys(headers)) {
        if (/^x-(forwarded|station|real-ip)/i.test(h)) delete headers[h];
    }
    headers.authorization = `Bearer ${cfg.apiKey}`;
    headers['x-station-id'] = cfg.stationId || '';
    headers['x-station-request-id'] = 'pg_' + crypto.randomBytes(8).toString('hex');
    headers['accept-encoding'] = 'identity';
    if (req.headers['content-length']) headers['content-length'] = String(req.headers['content-length']);

    const abortCtrl = new AbortController();
    res.on('close', () => { if (!res.writableEnded && !abortCtrl.signal.aborted) abortCtrl.abort(); });
    let proxyRes;
    try {
        proxyRes = await upstream.requestWithRetry(target, {
            method: 'POST',
            headers,
            stream: req,
            streamBody: true,
            idempotent: false,
            maxAttempts: 1,
            connectTimeout: 5000,
            totalTimeout: 5 * 60 * 1000,
            signal: abortCtrl.signal,
        });
    } catch (err) {
        console.error('[playground] 上传转发失败:', err && err.message);
        if (!res.headersSent) {
            const isTimeout = !!(err && (err.connectPhase || /timeout|ETIMEDOUT/i.test(String(err.message || ''))));
            res.status(502).json({
                error: {
                    message: isTimeout ? '主站连接超时，请稍后再试' : '素材上传失败，请稍后再试',
                    type: isTimeout ? 'station_upstream_timeout' : 'station_upstream_error',
                },
            });
        } else if (!res.writableEnded) {
            res.end();
        }
        return;
    }
    const outHeaders = Object.assign({}, proxyRes.headers);
    delete outHeaders.connection;
    delete outHeaders['keep-alive'];
    res.writeHead(proxyRes.statusCode || 502, outHeaders);
    proxyRes.on('error', err => {
        console.error('[playground] 上传响应中断:', err && err.message);
        if (!res.writableEnded) res.destroy(err);
    });
    proxyRes.pipe(res);
});

module.exports = router;
