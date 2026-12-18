/* =============================================================================
 * 在线体验（Playground）会话模块
 *   - 用途：开发文档「在线体验」面板的登录鉴权
 *   - 方案：账号 + 密码登录 → 服务端签发 HMAC 签名 Token（有效期 24 小时）
 *   - 安全：
 *     1. 密码只在服务端校验，前端不保存密码
 *     2. Token 自带过期时间，超过 24 小时服务端直接拒绝，需重新登录
 *     3. 密钥持久化到 system_configs（playground_session_secret），
 *        服务重启后已签发的 Token 依然有效，不会因重启被踢下线
 * ========================================================================== */
'use strict';

const crypto = require('crypto');

// 登录会话有效期：24 小时
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const SECRET_CONFIG_KEY = 'playground_session_secret';

// 内存缓存，避免每次签发/校验都读库
let _secretCache = { value: '', at: 0 };

/**
 * 获取会话签名密钥（不存在则生成并持久化）
 * @param {object} opts
 * @param {Function} opts.loadConfigFromDB 读配置
 * @param {Function} opts.setConfig        写配置
 */
async function getSecret({ loadConfigFromDB, setConfig }) {
    if (_secretCache.value && Date.now() - _secretCache.at < 10 * 60 * 1000) {
        return _secretCache.value;
    }
    let secret = '';
    try {
        secret = String((await loadConfigFromDB(SECRET_CONFIG_KEY, '')) || '').trim();
    } catch (_) { /* 忽略，走生成 */ }

    if (!secret) {
        secret = crypto.randomBytes(32).toString('hex');
        try {
            await setConfig(
                SECRET_CONFIG_KEY,
                secret,
                'string',
                '在线体验登录会话签名密钥（自动生成，勿手工修改）'
            );
        } catch (e) {
            console.warn('[playground-session] 持久化会话密钥失败，本次重启后旧 Token 将失效:', e && e.message);
        }
    }
    _secretCache = { value: secret, at: Date.now() };
    return secret;
}

/** Base64URL 编码（去掉 padding，URL 安全） */
function b64url(buf) {
    return Buffer.from(buf).toString('base64')
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Base64URL 解码 */
function unb64url(str) {
    let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return Buffer.from(s, 'base64');
}

/**
 * 签发会话 Token
 * @returns {Promise<{token: string, expiresAt: number}>}
 */
async function signSession({ loadConfigFromDB, setConfig, userId, ttlMs = SESSION_TTL_MS }) {
    const secret = await getSecret({ loadConfigFromDB, setConfig });
    const expiresAt = Date.now() + ttlMs;
    const payload = { userId: String(userId), exp: expiresAt, nonce: crypto.randomBytes(8).toString('hex') };
    const body = b64url(Buffer.from(JSON.stringify(payload), 'utf8'));
    const sig = b64url(crypto.createHmac('sha256', secret).update(body).digest());
    return { token: `${body}.${sig}`, expiresAt };
}

/**
 * 校验会话 Token
 * @returns {Promise<{userId: string, expiresAt: number}|null>} 校验失败返回 null
 */
async function verifySession({ loadConfigFromDB, setConfig, token }) {
    const raw = String(token || '').trim();
    if (!raw || raw.indexOf('.') < 0) return null;

    const idx = raw.lastIndexOf('.');
    const body = raw.slice(0, idx);
    const sig = raw.slice(idx + 1);
    if (!body || !sig) return null;

    let secret = '';
    try {
        secret = await getSecret({ loadConfigFromDB, setConfig });
    } catch (_) {
        return null;
    }

    // 定长比较，避免时序侧信道
    const expect = b64url(crypto.createHmac('sha256', secret).update(body).digest());
    const a = Buffer.from(sig);
    const b = Buffer.from(expect);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    let payload;
    try {
        payload = JSON.parse(unb64url(body).toString('utf8'));
    } catch (_) {
        return null;
    }
    if (!payload || !payload.userId) return null;

    // 超过 24 小时自动失效
    if (!payload.exp || Number(payload.exp) < Date.now()) return null;

    return { userId: String(payload.userId), expiresAt: Number(payload.exp) };
}

module.exports = {
    SESSION_TTL_MS,
    SECRET_CONFIG_KEY,
    getSecret,
    signSession,
    verifySession,
};
