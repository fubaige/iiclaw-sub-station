/**
 * API key / station key encryption helpers.
 *
 * Goals:
 *   - API keys must not be readable from a leaked SQLite/PostgreSQL dump.
 *   - Existing user experience (showing the key in the console) is preserved by
 *     decrypting for the authenticated owner only.
 *   - Station keys are stored one-way hashed (shown once at creation).
 *
 * Secret source:
 *   1. API_KEY_ENC_SECRET env var, or
 *   2. data/.api_key_secret (created on first run, 0600 on Linux).
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Load .env before reading API_KEY_ENC_SECRET (module-level secret).
try { require('./env').loadEnv(); } catch (_) {}

function loadSecret() {
    const env = process.env.API_KEY_ENC_SECRET;
    if (env && String(env).trim()) {
        return crypto.createHash('sha256').update(String(env).trim()).digest();
    }
    const dir = path.join(__dirname, '..', 'data');
    const file = path.join(dir, '.api_key_secret');
    try {
        fs.mkdirSync(dir, { recursive: true });
        if (fs.existsSync(file)) {
            const raw = fs.readFileSync(file, 'utf8').trim();
            if (raw) return crypto.createHash('sha256').update(raw).digest();
        }
        const raw = crypto.randomBytes(32).toString('hex');
        fs.writeFileSync(file, raw, { mode: 0o600 });
        try { fs.chmodSync(file, 0o600); } catch (_) {}
        console.warn('[key-crypto] 已生成 data/.api_key_secret，请随数据库一起备份（不要提交到代码仓库）');
        return crypto.createHash('sha256').update(raw).digest();
    } catch (e) {
        console.error('[key-crypto] 无法读取/创建密钥文件，使用进程随机密钥（重启后旧 Key 将无法解密）:', e.message);
        return crypto.randomBytes(32);
    }
}

const KEY = loadSecret();

function b64url(buf) {
    return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function fromB64url(s) {
    s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return Buffer.from(s, 'base64');
}

function encrypt(plain) {
    const text = String(plain == null ? '' : plain);
    if (!text) return '';
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
    const ct = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${b64url(iv)}:${b64url(tag)}:${b64url(ct)}`;
}

function decrypt(blob) {
    const s = String(blob == null ? '' : blob);
    if (!s) return '';
    if (!s.startsWith('v1:')) return s; // legacy plaintext
    const parts = s.split(':');
    if (parts.length !== 4) return '';
    try {
        const iv = fromB64url(parts[1]);
        const tag = fromB64url(parts[2]);
        const ct = fromB64url(parts[3]);
        const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    } catch (e) {
        console.error('[key-crypto] 解密失败（密钥文件可能已变化）:', e.message);
        return '';
    }
}

function hashKey(plain) {
    return crypto.createHash('sha256').update(String(plain == null ? '' : plain)).digest('hex');
}

function generateApiKey() {
    return 'sk-' + crypto.randomBytes(24).toString('hex');
}

function keyPrefix(plain) {
    const s = String(plain || '');
    return s.length >= 12 ? s.slice(0, 12) + '…' : s;
}

module.exports = {
    encrypt,
    decrypt,
    hashKey,
    generateApiKey,
    keyPrefix,
};
