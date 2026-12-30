/**
 * Sub-station admin API (independent from the master admin console).
 *
 * Only local sub-station capabilities are exposed here:
 *   users, balances, logs, billing, local markup, site config, sync controls.
 * There is intentionally NO upstream channel / model endpoint / station
 * management here.
 */
'use strict';

const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('./db');
const { sanitizeModelDescription, sanitizeModelName } = require('./lib/sanitize');
const { syncUsageNow, syncCatalogNow, syncDocsNow, syncNotificationsNow } = require('./sync');
const masterClient = require('./master-client');
const { getBaseUrl } = require('./lib/env');
const { validatePassword } = require('./lib/validate');

const TOKEN_TTL = 12 * 60 * 60 * 1000;
const adminTokenStore = new Map();

function pruneAdminTokens() {
    const now = Date.now();
    for (const [t, v] of adminTokenStore) {
        if (!v || v.expiresAt < now) adminTokenStore.delete(t);
    }
}

function generateToken(username) {
    pruneAdminTokens();
    const token = crypto.randomBytes(32).toString('hex');
    adminTokenStore.set(token, { username, expiresAt: Date.now() + TOKEN_TTL });
    return token;
}

function authAdmin(req, res, next) {
    // Only accept the token in the request header. Tokens in query strings leak
    // into access logs, browser history and Referer headers.
    const token = req.headers['x-admin-token'];
    if (!token) return res.status(401).json({ error: '未登录管理后台' });
    const data = adminTokenStore.get(token);
    if (!data || data.expiresAt < Date.now()) {
        adminTokenStore.delete(token);
        return res.status(401).json({ error: 'Token 已过期，请重新登录' });
    }
    req.adminUser = data.username;
    next();
}

// ── Auth ────────────────────────────────────────────────────

router.post('/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: '用户名和密码不能为空' });
    const admin = await db.verifyAdminPassword(username, password);
    if (!admin) return res.status(401).json({ error: '账号或密码错误' });
    const token = generateToken(username);
    res.json({ token, username, isSuperAdmin: !!admin.isSuperAdmin });
});

router.post('/logout', (req, res) => {
    const token = req.headers['x-admin-token'];
    if (token) adminTokenStore.delete(token);
    res.json({ success: true });
});

router.get('/check', authAdmin, (req, res) => res.json({ username: req.adminUser }));

router.post('/password', authAdmin, async (req, res) => {
    const { oldPassword, newPassword } = req.body || {};
    if (!oldPassword || !newPassword) return res.status(400).json({ error: '缺少参数' });
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });
    const admin = await db.verifyAdminPassword(req.adminUser, oldPassword);
    if (!admin) return res.status(401).json({ error: '原密码错误' });
    await db.setAdminPassword(req.adminUser, newPassword);
    for (const [t, v] of adminTokenStore) if (v.username === req.adminUser) adminTokenStore.delete(t);
    res.json({ success: true });
});

// ── Overview ────────────────────────────────────────────────

router.get('/overview', authAdmin, async (req, res) => {
    try {
        res.json(await db.getAdminOverview());
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/dashboard', authAdmin, async (req, res) => {
    try {
        res.json(await db.getAdminDashboard(req.query.range || 'month'));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ── Users ───────────────────────────────────────────────────

router.get('/users', authAdmin, async (req, res) => {
    try {
        res.json(await db.listUsers(req.query));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/users/:userId', authAdmin, async (req, res) => {
    try {
        const detail = await db.getUserDetail(req.params.userId);
        if (!detail) return res.status(404).json({ error: '用户不存在' });
        res.json(detail);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/users/:userId/adjust-balance', authAdmin, async (req, res) => {
    const { amount, description } = req.body || {};
    try {
        const out = await db.adjustUserBalance(req.params.userId, amount, description || '管理员调整', req.adminUser);
        res.json({ success: true, ...out });
    } catch (e) {
        res.status(400).json({ error: e.message });
    }
});

router.post('/users/:userId/disable', authAdmin, async (req, res) => {
    try { await db.setUserDisabled(req.params.userId, true); res.json({ success: true }); }
    catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/users/:userId/enable', authAdmin, async (req, res) => {
    try { await db.setUserDisabled(req.params.userId, false); res.json({ success: true }); }
    catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/users/:userId/reset-password', authAdmin, async (req, res) => {
    const { newPassword } = req.body || {};
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });
    try { await db.resetUserPassword(req.params.userId, newPassword); res.json({ success: true }); }
    catch (e) { res.status(400).json({ error: e.message }); }
});

router.post('/users/:userId/pricing-exempt', authAdmin, async (req, res) => {
    const exempt = !!(req.body && req.body.exempt);
    try { await db.setUserPricingExempt(req.params.userId, exempt); res.json({ success: true, exempt }); }
    catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/users/:userId', authAdmin, async (req, res) => {
    try { await db.deleteUser(req.params.userId); res.json({ success: true }); }
    catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Logs / billing ─────────────────────────────────────────

router.get('/logs', authAdmin, async (req, res) => {
    try { res.json(await db.listLogs(req.query)); }
    catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/billing', authAdmin, async (req, res) => {
    try { res.json(await db.listBilling(req.query)); }
    catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Model pricing (markup only) ─────────────────────────────

router.get('/model-pricing', authAdmin, async (req, res) => {
    try {
        const catalog = await db.getStationCatalog();
        const endpoints = await db.getEndpoints();
        const byAlias = new Map(endpoints.map(e => [String(e.alias || ''), e]));

        const models = (catalog.length ? catalog : endpoints.map(e => ({
            alias: e.alias,
            model: e.model || e.alias,
            category: e.category || '',
            pricingType: e.pricingType || 'per_request',
            displayPrice: Number(e.basePrice || 0),
            inputPrice: Number(e.inputPrice || 0) * 1000000,
            inputCachedPrice: Number(e.inputCachedPrice || 0) * 1000000,
            inputCacheWritePrice: Number(e.inputCacheWritePrice || 0) * 1000000,
            outputPrice: Number(e.outputPrice || 0) * 1000000,
            longContextInputPrice: Number(e.longContextInputPrice || 0) * 1000000,
            longContextInputCachedPrice: Number(e.longContextInputCachedPrice || 0) * 1000000,
            longContextInputCacheWritePrice: Number(e.longContextInputCacheWritePrice || 0) * 1000000,
            longContextOutputPrice: Number(e.longContextOutputPrice || 0) * 1000000,
            contextPricing: e.contextPricing || null,
            prepaidCost: Number(e.prepaidCost || 0),
            description: e.description || '',
        }))).map(m => {
            const alias = String(m.alias || m.model || '');
            const local = byAlias.get(alias) || {};
            const ptype = String(m.pricingType || 'per_request');
            const addon = Number(local.fixedCost || 0);
            let inputPrice = Number(m.inputPrice || 0);
            let outputPrice = Number(m.outputPrice || 0);
            let displayPrice = Number(m.displayPrice || 0);
            const isInputTokenPriced = !!(
                m.isEmbedding
                || m.category === 'embedding'
                || m.category === 'rerank'
                || (outputPrice === 0 && inputPrice > 0)
            );
            // 2026-12-28：DeepSeek 分时段/路由价格叠加分站加价（按输出 tokens）
            let deepseekPricing = m.deepseekPricing || null;
            let deepseekChannelPricing = m.deepseekChannelPricing || null;
            let contextPricing = m.contextPricing || null;
            if (ptype === 'per_token') {
                if (isInputTokenPriced) {
                    const finalInput = displayPrice > 0 ? displayPrice : inputPrice;
                    inputPrice = Number((finalInput + addon).toFixed(6));
                    displayPrice = inputPrice;
                } else {
                    outputPrice = Number((outputPrice + addon).toFixed(6));
                    displayPrice = outputPrice;
                }
                // ★ 2026-12-30：GPT 6.3 Astra 阶梯计费 —— 分站加价只作用于输出（两档输出价均 + addon）
                if (contextPricing && typeof contextPricing === 'object') {
                    contextPricing = JSON.parse(JSON.stringify(contextPricing));
                    for (const tierKey of ['standard', 'longContext']) {
                        const t = contextPricing[tierKey];
                        if (t && t.output != null) t.output = Number((Number(t.output) + addon).toFixed(6));
                    }
                }
                if (addon > 0) {
                    if (deepseekChannelPricing && Array.isArray(deepseekChannelPricing.channels)) {
                        deepseekChannelPricing = JSON.parse(JSON.stringify(deepseekChannelPricing));
                        for (const ch of deepseekChannelPricing.channels) {
                            for (const tier of ['peak', 'offpeak']) {
                                if (ch && ch[tier] && ch[tier].output != null) {
                                    ch[tier].output = Number((Number(ch[tier].output) + addon).toFixed(6));
                                }
                            }
                            if (ch && ch.addon != null) ch.addon = Number((Number(ch.addon) + addon).toFixed(6));
                        }
                        if (deepseekChannelPricing.currentPrice && deepseekChannelPricing.currentPrice.output != null) {
                            deepseekChannelPricing.currentPrice.output = Number((Number(deepseekChannelPricing.currentPrice.output) + addon).toFixed(6));
                        }
                    }
                    if (deepseekPricing) {
                        deepseekPricing = JSON.parse(JSON.stringify(deepseekPricing));
                        deepseekPricing.addon = Number((Number(deepseekPricing.addon || 0) + addon).toFixed(6));
                    }
                }
            } else if (addon > 0) {
                displayPrice = Number((displayPrice + addon).toFixed(6));
            }
            return {
                alias,
                model: m.model || alias,
                displayName: sanitizeModelName(local.displayName || m.displayName || alias),
                category: m.category || '',
                description: sanitizeModelDescription(m.description || ''),
                pricingType: ptype,
                displayPrice,
                displayLabel: m.displayLabel || '',
                basePrice: displayPrice,
                inputPrice,
                inputCachedPrice: Number(m.inputCachedPrice || 0),
                inputCacheWritePrice: Number(m.inputCacheWritePrice || 0),
                outputPrice,
                longContextInputPrice: Number(m.longContextInputPrice || 0),
                longContextInputCachedPrice: Number(m.longContextInputCachedPrice || 0),
                longContextInputCacheWritePrice: Number(m.longContextInputCacheWritePrice || 0),
                longContextOutputPrice: Number(m.longContextOutputPrice || 0),
                contextPricing,
                prepaidCost: Number(m.prepaidCost || 0),
                fixedCost: addon,
                resolutionPricing: m.resolutionPricing || null,
                tierPricing: m.tierPricing || null,
                seedreamPricing: m.seedreamPricing || null,
                deepseekPricing,
                deepseekChannelPricing,
                note: m.note || '',
                isEmbedding: !!(m.isEmbedding || m.category === 'embedding'),
                isInputTokenPriced,
            };
        });

        res.json({ models, syncedAt: Number(await db.loadConfigFromDB('station_catalog_at', '0')) || 0 });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/model-pricing', authAdmin, async (req, res) => {
    try {
        const items = Array.isArray(req.body && req.body.models) ? req.body.models : [];
        if (!items.length) return res.status(400).json({ error: '缺少 models 字段' });
        const endpoints = await db.getEndpoints();
        const byAlias = new Map(endpoints.map(e => [String(e.alias || ''), e]));
        let updated = 0;
        for (const it of items) {
            const alias = String((it && it.alias) || '').trim();
            if (!alias) continue;
            const ep = byAlias.get(alias);
            if (!ep) continue;
            if (it.fixedCost !== undefined) {
                const v = Number(it.fixedCost);
                ep.fixedCost = isNaN(v) || v < 0 ? 0 : v;
            }
            if (it.displayName !== undefined && String(it.displayName).trim()) {
                ep.displayName = String(it.displayName).trim().slice(0, 100);
            }
            updated++;
        }
        await db.setConfig('model_endpoints', JSON.stringify(endpoints), 'json');
        res.json({ success: true, updated });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ── Config (whitelisted) ────────────────────────────────────

const CONFIG_SCHEMA = {
    general: [
        ['brand_name', '品牌名称', 'text', '显示在用户前台与浏览器标题'],
        ['site_title', '控制台标题', 'text', '浏览器标签页标题'],
        ['default_balance', '注册赠送余额（元）', 'number', '新用户注册时自动赠送的余额'],
        ['recharge_contact_wechat', '充值联系微信', 'text', '关闭微信支付时展示给用户'],
        ['recharge_contact_qq', '充值联系 QQ', 'text', '关闭微信支付时展示给用户'],
        ['icp', 'ICP 备案号', 'text', '页脚展示的备案信息'],
        ['goal_month_revenue', '本期消费目标（元）', 'number', '仪表盘月度目标进度'],
        ['goal_month_calls', '本期调用目标（次）', 'number', '仪表盘月度目标进度'],
        ['goal_month_users', '新增用户目标（人）', 'number', '仪表盘月度目标进度'],
    ],
    playground: [
        ['playground_public_base_url', '在线体验公共地址', 'text', '默认当前域名地址，一般无需修改'],
    ],
    master: [
        ['master_base_url', '主站地址', 'secret', '主站/上游 API 地址（由服务提供方提供，已配置时留空表示不修改）'],
        ['master_api_key', '主站 API 密钥', 'secret', '填写主站签发的分站 API 密钥，保存后自动检测对接状态；也可在「创建API密钥」页向主站申请'],
        ['master_station_id', '分站 ID', 'text', '申请/填写密钥后自动识别并写入，一般无需手动修改'],
    ],
    security: [
        ['admin_password_initialized', '管理员密码初始化标记', 'text', '系统维护字段，一般无需修改'],
    ],
    wxpay: [
        ['wxpay_enabled', '启用微信支付', 'boolean', '关闭后用户端显示人工充值联系方式'],
        ['wx_mchid', '微信商户号', 'text', '微信支付商户号 mchid'],
        ['wx_appid', '微信 AppID', 'text', '公众号或小程序的 AppID'],
        ['wx_serial_no', '证书序列号', 'text', '微信支付证书序列号'],
        ['wx_api_v3_key', 'APIv3 密钥', 'secret', '微信支付 APIv3 密钥'],
        ['wx_private_key', '商户私钥', 'secret', 'PEM 格式，支持多行粘贴或上传文件', 'textarea'],
        ['wx_notify_url', '回调地址', 'text', '默认自动填充当前站点的支付回调地址，一般无需修改'],
    ],
    smtp: [
        ['smtp_host', 'SMTP 服务器', 'text', '例如 smtp.qq.com'],
        ['smtp_port', '端口', 'number', '常见端口 465 / 587'],
        ['smtp_secure', 'SSL', 'boolean', '465 端口通常为 true'],
        ['smtp_user', '账号', 'text', 'SMTP 登录账号'],
        ['smtp_pass', '密码', 'secret', 'SMTP 授权码或密码'],
        ['smtp_from', '发件邮箱', 'text', '发件人邮箱地址'],
        ['smtp_from_name', '发件人名称', 'text', '邮件中显示的发件人名称'],
    ],
    oss: [
        ['oss_enabled', '启用 OSS', 'boolean', '分站精简版暂未接入 OSS，配置预留'],
        ['oss_access_key_id', 'AccessKey ID', 'text', '阿里云 OSS AccessKey ID'],
        ['oss_access_key_secret', 'AccessKey Secret', 'secret', '阿里云 OSS AccessKey Secret'],
        ['oss_bucket', 'Bucket', 'text', 'OSS Bucket 名称'],
        ['oss_region', 'Region', 'text', '例如 oss-cn-hangzhou'],
        ['oss_endpoint', 'Endpoint', 'text', 'OSS 访问端点'],
        ['oss_dir_prefix', '目录前缀', 'text', '上传文件的目录前缀，默认 fddhuman/'],
        ['oss_video_keep_days', '视频保留天数', 'number', '视频文件在 OSS 的保留天数'],
        ['__section_cloudflare', 'Cloudflare直连配置', 'section', ''],
        ['oss_uploader_worker_url', '上传 Worker 地址', 'text', 'Cloudflare Worker 上传服务地址'],
        ['oss_cf_api_token', 'Cloudflare API Token', 'secret', 'Cloudflare API Token'],
    ],
};

const ALLOWED_KEYS = new Set(Object.values(CONFIG_SCHEMA).flat().map(x => x[0]));
const SECRET_KEYS = new Set(['wx_api_v3_key', 'wx_private_key', 'smtp_pass', 'oss_access_key_secret', 'oss_cf_api_token', 'master_api_key', 'master_base_url']);
const MASTER_CONFIG_KEYS = ['master_base_url', 'master_api_key', 'master_station_id'];

router.get('/configs', authAdmin, async (req, res) => {
    try {
        const rows = await db.getConfigs();
        const values = {};
        const present = new Set();
        for (const r of rows) {
            present.add(r.key);
            if (!ALLOWED_KEYS.has(r.key)) continue;
            if (SECRET_KEYS.has(r.key)) {
                // Never send stored secrets back to the browser: return the
                // mask sentinel plus a configured flag. The edit form treats
                // '******' as "keep existing value".
                values[r.key] = String(r.value == null ? '' : r.value) === '' ? '' : '******';
            } else {
                values[r.key] = r.value;
            }
        }
        // 主站对接配置：数据库尚无记录时回退展示 .env 中的旧配置，方便直接查看/覆盖
        const envDefs = masterClient.envDefaults();
        for (const key of MASTER_CONFIG_KEYS) {
            if (!present.has(key)) {
                const v = envDefs[key] || '';
                values[key] = ((key === 'master_api_key' || key === 'master_base_url') && v) ? '******' : v;
            }
        }
        // 微信支付回调地址：未配置或为空时自动填充当前站点的真实回调地址
        const defaultNotifyUrl = `${getBaseUrl()}/api/pay/notify`;
        if (!values.wx_notify_url || String(values.wx_notify_url).trim() === '') {
            values.wx_notify_url = defaultNotifyUrl;
        }
        // OSS 上传目录前缀默认值
        if (!values.oss_dir_prefix || String(values.oss_dir_prefix).trim() === '') {
            values.oss_dir_prefix = 'fddhuman/';
        }
        // 在线体验公共地址默认加载当前域名地址
        if (!values.playground_public_base_url || String(values.playground_public_base_url).trim() === '') {
            values.playground_public_base_url = getBaseUrl();
        }
        res.json({ schema: CONFIG_SCHEMA, values });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

async function buildMasterStatus() {
    const cfg = await masterClient.getConfig();
    const out = {
        configured: !!cfg.configured,
        ok: false,
        // Upstream baseUrl is intentionally not returned to the browser.
        // Never return the full station key after creation; only the prefix.
        hasApiKey: !!cfg.apiKey,
        apiKey: '',
        keyPrefix: cfg.keyPrefix,
        stationId: cfg.stationId,
        // Current sub-station usable balance (presented to the sub admin as 分站余额).
        // Master account identity / raw account object is intentionally NOT exposed.
        balance: 0,
        error: '',
    };
    if (!cfg.configured) {
        out.error = '尚未配置接入密钥';
        return out;
    }
    try {
        const { data, cfg: c2 } = await masterClient.testConnection({ persist: true });
        out.ok = true;
        out.stationId = (data.station && data.station.id) || c2.stationId || out.stationId;
        out.station = data.station ? {
            id: data.station.id || '',
            name: data.station.name || '',
            domain: data.station.domain || '',
            status: Number(data.station.status || 1),
        } : null;
        out.balance = Number((data.account && data.account.balance) || 0);
        out.models = data.models || null;
        out.protocolVersion = data.protocol_version || 1;
    } catch (e) {
        out.ok = false;
        out.error = e.message || '连接上游失败';
    }
    return out;
}

function sendMasterError(res, e, fallback) {
    const code = (e && e.code) || '';
    const st = Number((e && e.status) || 0);
    // Never bubble a 401 from master as 401: the sub admin frontend treats 401 as expired login.
    const httpStatus = code === 'not_configured' ? 400 : ((st >= 400 && st < 500 && st !== 401) ? 400 : 502);
    res.status(httpStatus).json({ error: (e && e.message) || fallback || '主站请求失败' });
}

router.post('/configs', authAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        let masterTouched = false;
        for (const [key, rawValue] of Object.entries(body)) {
            if (!ALLOWED_KEYS.has(key)) continue;
            if (SECRET_KEYS.has(key) && (String(rawValue) === '******' || String(rawValue) === '')) continue;
            if (key === 'master_base_url' && rawValue) {
                try {
                    const u = new URL(String(rawValue).trim().includes('://') ? String(rawValue).trim() : 'https://' + String(rawValue).trim());
                    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) {
                        return res.status(400).json({ error: '主站地址仅支持 http/https，且不能包含账号密码' });
                    }
                } catch (_) {
                    return res.status(400).json({ error: '主站地址格式不正确' });
                }
            }
            let value = rawValue;
            if (key === 'wx_notify_url' && String(value == null ? '' : value).trim() === '') {
                value = `${getBaseUrl()}/api/pay/notify`;
            }
            if (key === 'oss_dir_prefix' && String(value == null ? '' : value).trim() === '') {
                value = 'fddhuman/';
            }
            if (key === 'playground_public_base_url' && String(value == null ? '' : value).trim() === '') {
                value = getBaseUrl();
            }
            if (MASTER_CONFIG_KEYS.includes(key)) masterTouched = true;
            await db.setConfig(key, value, 'string', req.adminUser);
        }
        let master = null;
        if (masterTouched || MASTER_CONFIG_KEYS.some(k => Object.prototype.hasOwnProperty.call(body, k))) {
            master = await buildMasterStatus();
            if (master && master.ok) masterClient.triggerSync();
        }
        res.json({ success: true, master });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ── 主站对接：状态 / 创建API密钥 / 在线充值 ──────────────────

router.get('/master/status', authAdmin, async (req, res) => {
    try {
        res.json(await buildMasterStatus());
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/master/apply-key', authAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        const current = await masterClient.getConfig();
        const envDefs = masterClient.envDefaults();
        const baseUrl = masterClient.normalizeBaseUrl(
            body.baseUrl || current.baseUrl || envDefs.master_base_url || ''
        );
        if (!baseUrl) {
            return res.status(400).json({ error: '请先在「系统配置 → 主站对接」填写主站/上游地址，再申请密钥' });
        }
        const brandName = String(await db.loadConfigFromDB('brand_name', '') || '').trim();
        const name = String(body.name || brandName || '分站').trim();
        const domain = String(body.domain || getBaseUrl().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')).trim();

        let result = null;
        let rotated = false;
        if (current.apiKey && current.baseUrl === baseUrl) {
            try {
                result = await masterClient.rotateKey();
                rotated = true;
            } catch (e) {
                // Current key may be invalid/revoked -> fall through to a fresh self-apply
                if (!(e && (e.status === 401 || e.status === 403))) throw e;
            }
        }
        if (!result) {
            result = await masterClient.applyNew({ baseUrl, name, domain, remark: '分站后台自助申请' });
        }
        await masterClient.saveConfig({
            baseUrl: result.baseUrl,
            stationId: result.stationId,
            apiKey: result.apiKey,
        }, req.adminUser);
        masterClient.triggerSync();
        const status = await buildMasterStatus();
        res.json({
            success: true,
            created: !rotated,
            rotated,
            // Returned once at creation/rotation time; subsequent status calls only expose the prefix.
            apiKey: result.apiKey,
            keyPrefix: (result.apiKey || '').slice(0, 12) + '…',
            stationId: result.stationId,
            status,
        });
    } catch (e) {
        sendMasterError(res, e, '申请主站 API 密钥失败');
    }
});

router.delete('/master/key', authAdmin, async (req, res) => {
    try {
        await masterClient.saveConfig({ apiKey: '', stationId: '' }, req.adminUser);
        res.json({ success: true, note: '已清除本地主站密钥；如需吊销主站侧密钥，请到主站后台停用或轮换该分站' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/master/recharge', authAdmin, async (req, res) => {
    try {
        const raw = Number((req.body || {}).amount);
        if (!Number.isFinite(raw) || raw < 0.01) return res.status(400).json({ error: '充值金额无效（最低 0.01 元）' });
        if (raw > 1000000) return res.status(400).json({ error: '单笔充值金额过大' });
        const amount = Math.round(raw * 100) / 100;
        const data = await masterClient.masterRequest('/station/v1/recharge', { method: 'POST', body: { amount } });
        res.json({ success: true, orderId: data.orderId, code_url: data.code_url, amount: Number(data.amount || amount) });
    } catch (e) {
        sendMasterError(res, e, '发起主站充值失败');
    }
});

router.get('/master/recharge/status', authAdmin, async (req, res) => {
    try {
        const orderId = String(req.query.orderId || '').trim();
        if (!orderId) return res.status(400).json({ error: '缺少订单号' });
        const data = await masterClient.masterRequest('/station/v1/recharge/status?orderId=' + encodeURIComponent(orderId));
        res.json({ success: true, orderId: data.orderId || orderId, status: data.status, amount: Number(data.amount || 0), createdAt: Number(data.createdAt || 0) });
    } catch (e) {
        sendMasterError(res, e, '查询充值状态失败');
    }
});

router.get('/master/recharges', authAdmin, async (req, res) => {
    try {
        const cfg = await masterClient.getConfig();
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const pageSize = Math.max(1, Math.min(100, parseInt(req.query.pageSize, 10) || 10));
        if (!cfg.configured) {
            return res.json({ configured: false, data: [], total: 0, page, pageSize, totalPages: 1 });
        }
        // New master supports page/pageSize; older master ignores them and returns
        // the first N rows, so detect missing meta and paginate locally as fallback.
        const data = await masterClient.masterRequest(
            `/station/v1/recharges?page=${page}&pageSize=${pageSize}&limit=${pageSize}&offset=${(page - 1) * pageSize}`
        );
        if (data && data.total != null) {
            const total = Math.max(0, Number(data.total) || 0);
            return res.json({
                configured: true,
                data: Array.isArray(data.data) ? data.data : [],
                total,
                page: Number(data.page) || page,
                pageSize: Number(data.pageSize) || pageSize,
                totalPages: Math.max(1, Number(data.totalPages) || Math.ceil(total / pageSize)),
            });
        }
        const allRes = await masterClient.masterRequest('/station/v1/recharges?limit=100');
        const all = Array.isArray(allRes && allRes.data) ? allRes.data : [];
        const total = all.length;
        const start = (page - 1) * pageSize;
        return res.json({
            configured: true,
            data: all.slice(start, start + pageSize),
            total,
            page,
            pageSize,
            totalPages: Math.max(1, Math.ceil(total / pageSize)),
        });
    } catch (e) {
        sendMasterError(res, e, '查询充值记录失败');
    }
});

// ── System notifications (admin-targeted only) ──────────────
router.get('/notifications', authAdmin, async (req, res) => {
    try {
        const lastAt = Number(await db.loadConfigFromDB('station_notifications_at', '0')) || 0;
        if (Date.now() - lastAt > 5000) {
            const p = syncNotificationsNow().catch(() => {});
            if (!lastAt) await Promise.race([p, new Promise(r => setTimeout(r, 2500))]);
        }
        let list = [];
        try {
            const raw = await db.loadConfigFromDB('station_notifications', '[]');
            list = JSON.parse(raw || '[]');
        } catch (_) { list = []; }
        if (!Array.isArray(list)) list = [];
        // 分站管理员仅接收 target=admin 的通知
        list = list.filter(n => n && n.target === 'admin');
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, notifications: list });
    } catch (e) {
        res.status(500).json({ error: '加载系统通知失败' });
    }
});

// ── Sync ────────────────────────────────────────────────────

router.post('/station/sync-catalog', authAdmin, async (req, res) => {
    try { res.json({ success: true, ...(await syncCatalogNow()) }); }
    catch (e) { res.status(502).json({ error: e.message }); }
});

router.post('/station/sync-docs', authAdmin, async (req, res) => {
    try { res.json({ success: true, ...(await syncDocsNow()) }); }
    catch (e) { res.status(502).json({ error: e.message }); }
});

router.post('/station/sync-usage', authAdmin, async (req, res) => {
    try { res.json({ success: true, ...(await syncUsageNow()) }); }
    catch (e) { res.status(502).json({ error: e.message }); }
});

module.exports = router;
