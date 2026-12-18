/**
 * User console session middleware.
 *
 * Replaces the unsafe `?userId=` trust model. After this middleware:
 *   - req.userId is the authenticated user
 *   - req.query.userId and req.body.userId are overwritten with req.userId
 *
 * So existing route handlers keep working without leaking other users' data.
 */
'use strict';

const session = require('./user-session');

function extractToken(req) {
    const auth = String(req.headers.authorization || '');
    if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
    return String(req.headers['x-user-token'] || req.query.token || '').trim();
}

module.exports = async function requireUserSession(req, res, next) {
    try {
        const token = extractToken(req);
        const payload = session.verifyToken(token);
        if (!payload) {
            return res.status(401).json({ error: { message: '登录已过期，请重新登录', type: 'auth_error' } });
        }
        // Lazy require to avoid a circular import at module load time.
        const sqlite = require('../db');
        const user = await sqlite.getUserProfile(payload.userId);
        if (!user) {
            return res.status(401).json({ error: { message: '用户不存在', type: 'auth_error' } });
        }
        if (Number(user.disabled || 0) === 1) {
            return res.status(403).json({ error: { message: '账户已被禁用', type: 'account_disabled' } });
        }
        if (Number(user.sessionVersion || 0) !== Number(payload.version || 0)) {
            return res.status(401).json({ error: { message: '登录状态已失效，请重新登录', type: 'auth_error' } });
        }
        req.userId = payload.userId;
        req.user = user;
        // Compatibility shim for existing handlers.
        // Express 5 exposes req.query as a getter, so assign a fresh object.
        try {
            Object.defineProperty(req, 'query', {
                value: Object.assign({}, req.query || {}, { userId: payload.userId }),
                writable: true,
                configurable: true,
            });
        } catch (_) {
            if (req.query && typeof req.query === 'object') req.query.userId = payload.userId;
        }
        if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) req.body.userId = payload.userId;
        return next();
    } catch (e) {
        return res.status(500).json({ error: { message: '会话校验失败', type: 'server_error' } });
    }
};
