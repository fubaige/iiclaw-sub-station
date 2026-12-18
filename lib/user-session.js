/**
 * Stateless HMAC user session tokens.
 *
 * Format:
 *   base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload))
 *
 * Payload:
 *   { u: userId, exp: ms, v: sessionVersion }
 *
 * The secret is read from USER_SESSION_SECRET or data/.user_session_secret.
 * A version column on users allows invalidating all sessions after a password change.
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Load .env before reading USER_SESSION_SECRET (module-level secret).
try { require('./env').loadEnv(); } catch (_) {}

function loadSecret() {
    const env = process.env.USER_SESSION_SECRET;
    if (env && String(env).trim()) return Buffer.from(String(env).trim(), 'utf8');
    const dir = path.join(__dirname, '..', 'data');
    const file = path.join(dir, '.user_session_secret');
    try {
        fs.mkdirSync(dir, { recursive: true });
        if (fs.existsSync(file)) {
            const raw = fs.readFileSync(file, 'utf8').trim();
            if (raw) return Buffer.from(raw, 'utf8');
        }
        const raw = crypto.randomBytes(48).toString('hex');
        fs.writeFileSync(file, raw, { mode: 0o600 });
        try { fs.chmodSync(file, 0o600); } catch (_) {}
        console.warn('[user-session] 已生成 data/.user_session_secret，请随数据库一起备份');
        return Buffer.from(raw, 'utf8');
    } catch (e) {
        console.error('[user-session] 无法读取/创建会话密钥，使用进程随机密钥（重启后登录态失效）:', e.message);
        return crypto.randomBytes(48);
    }
}

const SECRET = loadSecret();
const DEFAULT_TTL_MS = Number(process.env.USER_SESSION_TTL_MS || 7 * 24 * 60 * 60 * 1000);

function b64url(buf) {
    return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function fromB64url(s) {
    s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return Buffer.from(s, 'base64');
}

function sign(payload) {
    return b64url(crypto.createHmac('sha256', SECRET).update(payload).digest());
}

function createToken(userId, version = 0, ttlMs = DEFAULT_TTL_MS) {
    const payload = JSON.stringify({
        u: String(userId),
        exp: Date.now() + Number(ttlMs),
        v: Number(version) || 0,
    });
    const body = b64url(Buffer.from(payload, 'utf8'));
    return { token: `${body}.${sign(body)}`, expiresAt: JSON.parse(payload).exp };
}

function verifyToken(token) {
    const raw = String(token || '').trim();
    if (!raw || !raw.includes('.')) return null;
    const [body, sig] = raw.split('.');
    if (!body || !sig) return null;
    const expected = sign(body);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
        const payload = JSON.parse(fromB64url(body).toString('utf8'));
        if (!payload || !payload.u) return null;
        if (Number(payload.exp || 0) < Date.now()) return null;
        return { userId: String(payload.u), version: Number(payload.v) || 0, expiresAt: Number(payload.exp) };
    } catch (_) {
        return null;
    }
}

module.exports = { createToken, verifyToken, DEFAULT_TTL_MS };
