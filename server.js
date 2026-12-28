/**
 * Independent sub-station gateway.
 *
 * This service is intentionally small and contains only:
 *   - local user auth / balance / API keys
 *   - a /v1 proxy to the master (station key)
 *   - local logging + billing settlement with local markup
 *   - a small admin console
 *   - public docs (synced from the master)
 *
 * It contains no upstream provider adapters and no master-station logic.
 */
'use strict';

const path = require('path');
const express = require('express');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { loadEnv, getBaseUrl } = require('./lib/env');
loadEnv();

const db = require('./db');
const authRoutes = require('./auth-routes');
const playgroundRoutes = require('./playground-routes');
const adminRoutes = require('./admin');
const proxy = require('./proxy');
const { consoleModels, openAiModels } = require('./models');
const { startStationSync, syncNotificationsNow } = require('./sync');
const requireUserSession = require('./lib/require-user-session');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const PUBLIC_DIR = path.join(__dirname, 'public');
const STATION_ROLE = 'sub';

// ── Security headers ───────────────────────────────────────
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
});

// ── CORS ───────────────────────────────────────────────────
app.use((req, res, next) => {
    const isApi = req.path === '/v1' || req.path.startsWith('/v1/');
    if (isApi) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Requested-With');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        if (req.method === 'OPTIONS') return res.status(204).end();
        return next();
    }
    const origin = String(req.headers.origin || '');
    const host = String(req.headers.host || '');
    if (origin && host && origin.replace(/^https?:\/\//, '') === host) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Admin-Token, X-User-Token');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
});

// ── Rate limits ────────────────────────────────────────────
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { message: '尝试过于频繁，请稍后再试', type: 'rate_limited' } },
});
const v1Limiter = rateLimit({
    windowMs: 60 * 1000,
    limit: Number(process.env.API_RATE_LIMIT || '120'),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: req => req.method === 'GET' || req.method === 'OPTIONS',
    keyGenerator: req => {
        const a = String(req.headers.authorization || '');
        return a ? require('crypto').createHash('sha256').update(a).digest('hex').slice(0, 32) : ipKeyGenerator(req.ip);
    },
    message: { error: { message: '请求过于频繁，请稍后再试', type: 'rate_limited' } },
});
const userLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: Number(process.env.USER_API_RATE_LIMIT || '300'),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { message: '请求过于频繁，请稍后再试', type: 'rate_limited' } },
});
app.use('/api/login', loginLimiter);
app.use('/api/register', loginLimiter);
app.use('/api/send-code', loginLimiter);
app.use('/api/forgot-password/send-code', loginLimiter);
app.use('/api/forgot-password/reset', loginLimiter);
app.use('/api/playground/login', loginLimiter);
app.use('/admin/login', loginLimiter);
app.use('/api/user', userLimiter);
app.use('/api/balance-alert', userLimiter);
app.use('/api/pay', userLimiter);
app.use('/v1', v1Limiter);

// ── Local /v1 routes (must be before the proxy) ───────────
async function apiUser(req) {
    const auth = String(req.headers.authorization || '');
    const key = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
    if (!key) return null;
    return db.getUserRecord(key);
}

app.get('/v1/models', async (req, res) => {
    try {
        const user = await apiUser(req);
        if (!user) return res.status(401).json({ error: { message: '无效的 Token', type: 'auth_error' } });
        if (Number(user.disabled || 0) === 1) {
            return res.status(403).json({ error: { message: '账户已被禁用', type: 'account_disabled' } });
        }
        const data = await openAiModels(user.userId);
        res.json({ object: 'list', data });
    } catch (e) {
        console.error('[/v1/models]', e.message);
        res.status(500).json({ error: { message: '模型列表查询失败', type: 'server_error' } });
    }
});

app.get('/v1/user/info', async (req, res) => {
    const user = await apiUser(req);
    if (!user) return res.status(401).json({ error: { message: '无效的 Token', type: 'auth_error' } });
    res.json({
        userId: user.userId,
        balance: Number(user.balance || 0),
        pricingExempt: Number(user.pricingExempt || 0),
        disabled: Number(user.disabled || 0),
    });
});

app.get('/v1/user/stats', async (req, res) => {
    const user = await apiUser(req);
    if (!user) return res.status(401).json({ error: { message: '无效的 Token', type: 'auth_error' } });
    try {
        const stats = await db.getUserDashboardStats(user.userId, 'month');
        res.json({
            username: user.userId,
            balance: Number(user.balance || 0),
            ...stats.totals,
            range: stats.range,
        });
    } catch (e) {
        res.status(500).json({ error: { message: '统计查询失败', type: 'server_error' } });
    }
});

// ── /v1 proxy (before express.json so uploads stream) ──────
app.use('/v1', proxy());

// ── Body parsing for local APIs ────────────────────────────
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// ── Session enforcement for local user APIs ────────────────
app.use('/api/user', requireUserSession);
app.use('/api/balance-alert', requireUserSession);
app.use('/api/pay', (req, res, next) => {
    if (req.path === '/notify') return next();
    return requireUserSession(req, res, next);
});

// ── Public site config / model lists ───────────────────────
app.get('/api/public/config', async (req, res) => {
    try {
        const [brandName, siteTitle, rechargeWechat, rechargeQq, icp, wxpayEnabled, defaultBalance] = await Promise.all([
            db.loadConfigFromDB('brand_name', '分站 API'),
            db.loadConfigFromDB('site_title', '分站 API 控制台'),
            db.loadConfigFromDB('recharge_contact_wechat', ''),
            db.loadConfigFromDB('recharge_contact_qq', ''),
            db.loadConfigFromDB('icp', ''),
            db.loadConfigFromDB('wxpay_enabled', 'false'),
            db.loadConfigFromDB('default_balance', '0'),
        ]);
        res.json({
            brand_name: brandName,
            site_title: siteTitle,
            station_role: STATION_ROLE,
            wxpay_enabled: String(wxpayEnabled) === 'true',
            recharge_contact_wechat: rechargeWechat,
            recharge_contact_qq: rechargeQq,
            icp,
            default_balance: Number(defaultBalance) || 0,
            require_email_code: String(process.env.ALLOW_REGISTER_WITHOUT_CODE || '').toLowerCase() !== 'true',
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

let _modelHealthCache = { at: 0, data: null };
app.get('/api/public/model-health', async (req, res) => {
    try {
        if (_modelHealthCache.data && Date.now() - _modelHealthCache.at < 60000) {
            return res.json(_modelHealthCache.data);
        }
        const data = await db.getModelHealth();
        _modelHealthCache = { at: Date.now(), data };
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: { message: e.message || '模型健康状态查询失败', type: 'server_error' } });
    }
});

async function resolveOptionalSessionUserId(req) {
    try {
        const auth = String(req.headers.authorization || '');
        const token = auth.toLowerCase().startsWith('bearer ')
            ? auth.slice(7).trim()
            : String(req.headers['x-user-token'] || '').trim();
        if (!token) return '';
        const payload = require('./lib/user-session').verifyToken(token);
        if (!payload || !payload.userId) return '';
        const row = await db.get(
            'SELECT userId, COALESCE(disabled,0) AS disabled, COALESCE(sessionVersion,0) AS sessionVersion FROM users WHERE userId = ?',
            [payload.userId]
        );
        if (!row || Number(row.disabled) === 1) return '';
        if (Number(row.sessionVersion || 0) !== Number(payload.version || 0)) return '';
        return String(row.userId);
    } catch (_) {
        return '';
    }
}

app.get('/api/models', async (req, res) => {
    try {
        const uid = await resolveOptionalSessionUserId(req);
        res.json(await consoleModels(uid));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/models/list', async (req, res) => {
    try {
        const uid = await resolveOptionalSessionUserId(req);
        res.json({ models: await consoleModels(uid) });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ── System notifications (synced from master) ──────────────
app.get('/api/notifications', async (req, res) => {
    try {
        const lastAt = Number(await db.loadConfigFromDB('station_notifications_at', '0')) || 0;
        if (Date.now() - lastAt > 5000) {
            // Refresh near real-time; failures fall back to cached list.
            // First read waits at most 2.5s so a cold cache can return fresh data quickly.
            const p = syncNotificationsNow().catch(() => {});
            if (!lastAt) {
                await Promise.race([p, new Promise(r => setTimeout(r, 2500))]);
            }
        }
        let list = [];
        try {
            const raw = await db.loadConfigFromDB('station_notifications', '[]');
            list = JSON.parse(raw || '[]');
        } catch (_) { list = []; }
        if (!Array.isArray(list)) list = [];
        // 用户控制台只接收「分站用户」通知，分站管理员 / 主站用户通知不会展示给普通用户
        list = list.filter(n => n && (n.target || 'user') === 'user');
        const latest = list[0] || null;
        const version = String((latest ? `${latest.id}:${latest.createdAt}` : ''));
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, version, notifications: list });
    } catch (e) {
        res.status(500).json({ error: { message: '加载系统通知失败', type: 'server_error' } });
    }
});

app.get('/api/health', (req, res) => {
    res.json({ ok: true, role: STATION_ROLE, stationId: process.env.STATION_ID || '', time: Date.now() });
});

// ── Docs playground (在线体验) ───────────────────────────────
app.use('/api/playground', playgroundRoutes);

// ── Local auth / console routes ────────────────────────────
app.use('/api', authRoutes);

// ── Admin console ──────────────────────────────────────────
app.use('/admin', adminRoutes);

// A sub-station is never allowed to expose master station endpoints.
app.use('/station', (req, res) => {
    res.status(404).json({ error: { message: 'Not found', type: 'not_found' } });
});

// ── Static site ────────────────────────────────────────────
app.get('/admin', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin', 'index.html')));
app.get('/admin/', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin', 'index.html')));
app.use('/docs', express.static(path.join(PUBLIC_DIR, 'docs'), { extensions: ['html'] }));
app.use(express.static(PUBLIC_DIR));

// SPA-ish fallback for the user portal.
app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path.startsWith('/v1/') || req.path.startsWith('/admin/')) return next();
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// ── Errors ─────────────────────────────────────────────────
app.use((req, res) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/v1/') || req.path.startsWith('/admin/')) {
        return res.status(404).json({ error: { message: 'Not found', type: 'not_found' } });
    }
    res.status(404).send('Not found');
});
app.use((err, req, res, next) => {
    console.error('[server] 未处理异常:', err && err.message);
    if (res.headersSent) return res.end();
    res.status(500).json({ error: { message: '服务器内部错误', type: 'server_error' } });
});

// ── Boot ───────────────────────────────────────────────────
const PORT = Number(process.env.NODE_PORT || process.env.PORT || 3552);

db.initDB()
    .then(() => {
        startStationSync();
        app.listen(PORT, () => {
            console.log(`[sub-station] listening on ${PORT} (${getBaseUrl()})`);
            console.log(`[sub-station] station=${process.env.STATION_ID || '-'} upstream=${(process.env.MASTER_BASE_URL || '').trim() ? 'configured' : 'unset'}`);
        });
    })
    .catch(err => {
        console.error('[sub-station] 启动失败:', err);
        process.exit(1);
    });
