/**
 * Sub-station local database (SQLite).
 *
 * This is an independent, slim data layer. It intentionally contains NO
 * upstream/provider logic and NO master-station logic:
 *   - local users / API keys / balance / billing
 *   - local logs (placeholders created by the proxy, settled by sync.js)
 *   - local site config
 *   - local model catalog + markup (base price comes from the master)
 *
 * The schema is compatible with the SQLite file previously produced by the
 * monolithic gateway, so an existing sub-station database can be reused.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const bcrypt = require('bcryptjs');
const keyCrypto = require('./lib/key-crypto');
const { sanitizeModelDescription, sanitizeModelName } = require('./lib/sanitize');
const { isValidEmail, validatePassword } = require('./lib/validate');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = process.env.DB_FILE
    ? path.resolve(process.env.DB_FILE)
    : path.join(DATA_DIR, 'gateway.db');

let db = null;

function now() { return Date.now(); }

function isBcryptHash(s) {
    return /^\$2[aby]\$\d{2}\$/.test(String(s || ''));
}

async function get(sql, params = []) {
    if (!db) throw new Error('DB 未初始化');
    return db.get(sql, params);
}
async function all(sql, params = []) {
    if (!db) throw new Error('DB 未初始化');
    return db.all(sql, params);
}
async function run(sql, params = []) {
    if (!db) throw new Error('DB 未初始化');
    return db.run(sql, params);
}
async function exec(sql) {
    if (!db) throw new Error('DB 未初始化');
    return db.exec(sql);
}

/** Run fn inside a serialized transaction. */
let _txChain = Promise.resolve();
function tx(fn) {
    const run = async () => {
        await db.exec('BEGIN IMMEDIATE');
        try {
            const out = await fn();
            await db.exec('COMMIT');
            return out;
        } catch (e) {
            try { await db.exec('ROLLBACK'); } catch (_) {}
            throw e;
        }
    };
    const p = _txChain.then(run, run);
    _txChain = p.then(() => {}, () => {});
    return p;
}

// ─────────────────────────────────────────────────────────────
// Schema
// ─────────────────────────────────────────────────────────────

const SCHEMA = `
CREATE TABLE IF NOT EXISTS admin_users (
    username          TEXT PRIMARY KEY,
    password          TEXT NOT NULL,
    isSuperAdmin      INTEGER DEFAULT 1,
    createdAt         INTEGER,
    mustChangePassword INTEGER DEFAULT 0,
    passwordUpdatedAt INTEGER
);

CREATE TABLE IF NOT EXISTS system_configs (
    key         TEXT PRIMARY KEY,
    value       TEXT,
    type        TEXT DEFAULT 'string',
    description TEXT DEFAULT '',
    group_name  TEXT DEFAULT 'default',
    updatedAt   INTEGER,
    updatedBy   TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
    userId                   TEXT PRIMARY KEY,
    password                 TEXT NOT NULL,
    balance                  REAL DEFAULT 0,
    isAdmin                  INTEGER DEFAULT 0,
    pricingExempt            INTEGER DEFAULT 0,
    videoEnhanceEnabled      INTEGER DEFAULT 0,
    disabledAt               INTEGER DEFAULT 0,
    disabled                 INTEGER DEFAULT 0,
    createdAt                INTEGER,
    sessionVersion           INTEGER DEFAULT 0,
    passwordUpdatedAt        INTEGER,
    userConcurrencyOverride  INTEGER DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS api_keys (
    apiKey      TEXT PRIMARY KEY,
    userId      TEXT,
    quota       REAL DEFAULT NULL,
    used        REAL DEFAULT 0,
    apiKeyHash  TEXT,
    apiKeyEnc   TEXT,
    keyPrefix   TEXT,
    label       TEXT DEFAULT '',
    lastUsedAt  INTEGER DEFAULT 0,
    createdAt   INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS api_logs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    userId              TEXT,
    model               TEXT,
    tokens              TEXT,
    cost                REAL DEFAULT 0,
    status              TEXT,
    createdAt           INTEGER,
    result_url          TEXT DEFAULT '',
    result_type         TEXT DEFAULT '',
    duration            REAL DEFAULT 0,
    task_id             TEXT DEFAULT '',
    task_params         TEXT DEFAULT '',
    output_resolution   TEXT DEFAULT '',
    error_msg           TEXT DEFAULT '',
    prompt_tokens       INTEGER DEFAULT 0,
    completion_tokens   INTEGER DEFAULT 0,
    total_tokens        INTEGER DEFAULT 0,
    station_id          TEXT DEFAULT '',
    station_request_id  TEXT DEFAULT '',
    station_user_ref    TEXT DEFAULT '',
    updated_at          INTEGER DEFAULT 0,
    station_cost        REAL DEFAULT 0,
    station_addon       REAL DEFAULT 0,
    station_billing_done INTEGER DEFAULT 0,
    task_resolution     TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS billing_history (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    userId         TEXT,
    orderId        TEXT,
    type           TEXT,
    amount         REAL,
    balance_before REAL,
    balance_after  REAL,
    description    TEXT,
    operator       TEXT DEFAULT '',
    transaction_id TEXT DEFAULT '',
    channel        TEXT DEFAULT '',
    meta           TEXT DEFAULT '',
    createdAt      INTEGER,
    station_id     TEXT DEFAULT '',
    model          TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS verifications (
    email     TEXT PRIMARY KEY,
    code      TEXT NOT NULL,
    expiresAt INTEGER
);

CREATE TABLE IF NOT EXISTS orders (
    orderId   TEXT PRIMARY KEY,
    userId    TEXT,
    amount    REAL,
    status    TEXT DEFAULT 'pending',
    createdAt INTEGER
);

CREATE TABLE IF NOT EXISTS balance_alerts (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    userId         TEXT,
    email          TEXT,
    threshold      REAL,
    sentCount      INTEGER DEFAULT 0,
    lastSentDate   TEXT DEFAULT '',
    createdAt      INTEGER,
    updatedAt      INTEGER,
    enabled        INTEGER DEFAULT 1,
    notify_email   INTEGER DEFAULT 1,
    notify_site    INTEGER DEFAULT 1,
    last_triggered TEXT DEFAULT '',
    last_updated   INTEGER
);

CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(apiKeyHash);
CREATE INDEX IF NOT EXISTS idx_api_logs_user_time ON api_logs(userId, createdAt);
CREATE INDEX IF NOT EXISTS idx_api_logs_station_req ON api_logs(station_request_id);
CREATE INDEX IF NOT EXISTS idx_billing_user_time ON billing_history(userId, createdAt);
`;

const ALTERS = [
    ['users', 'pricingExempt INTEGER DEFAULT 0'],
    ['users', 'videoEnhanceEnabled INTEGER DEFAULT 0'],
    ['users', 'disabledAt INTEGER DEFAULT 0'],
    ['users', 'disabled INTEGER DEFAULT 0'],
    ['users', 'createdAt INTEGER'],
    ['users', 'sessionVersion INTEGER DEFAULT 0'],
    ['users', 'passwordUpdatedAt INTEGER'],
    ['users', 'userConcurrencyOverride INTEGER DEFAULT NULL'],
    ['api_keys', 'apiKeyHash TEXT'],
    ['api_keys', 'apiKeyEnc TEXT'],
    ['api_keys', 'keyPrefix TEXT'],
    ['api_keys', 'label TEXT DEFAULT ""'],
    ['api_keys', 'lastUsedAt INTEGER DEFAULT 0'],
    ['api_keys', 'createdAt INTEGER DEFAULT 0'],
    ['api_logs', 'station_id TEXT DEFAULT ""'],
    ['api_logs', 'station_request_id TEXT DEFAULT ""'],
    ['api_logs', 'station_user_ref TEXT DEFAULT ""'],
    ['api_logs', 'updated_at INTEGER DEFAULT 0'],
    ['api_logs', 'station_cost REAL DEFAULT 0'],
    ['api_logs', 'station_addon REAL DEFAULT 0'],
    ['api_logs', 'station_billing_done INTEGER DEFAULT 0'],
    ['api_logs', 'task_resolution TEXT DEFAULT ""'],
    ['billing_history', 'operator TEXT DEFAULT ""'],
    ['billing_history', 'transaction_id TEXT DEFAULT ""'],
    ['billing_history', 'channel TEXT DEFAULT ""'],
    ['billing_history', 'meta TEXT DEFAULT ""'],
    ['billing_history', 'station_id TEXT DEFAULT ""'],
    ['billing_history', 'model TEXT DEFAULT ""'],
    ['admin_users', 'mustChangePassword INTEGER DEFAULT 0'],
    ['admin_users', 'passwordUpdatedAt INTEGER'],
    ['balance_alerts', 'enabled INTEGER DEFAULT 1'],
    ['balance_alerts', 'notify_email INTEGER DEFAULT 1'],
    ['balance_alerts', 'notify_site INTEGER DEFAULT 1'],
    ['balance_alerts', 'last_triggered TEXT DEFAULT ""'],
    ['balance_alerts', 'last_updated INTEGER'],
];

const DEFAULT_CONFIGS = [
    ['brand_name', '分站 API', 'string', '站点品牌名称', 'general'],
    ['site_title', '分站 API 控制台', 'string', '浏览器标题', 'general'],
    ['default_balance', '0', 'number', '新用户注册赠送余额（元）', 'general'],
    ['recharge_contact_wechat', '', 'string', '充值联系微信', 'general'],
    ['recharge_contact_qq', '', 'string', '充值联系 QQ', 'general'],
    ['icp', '', 'string', 'ICP 备案号', 'general'],
    ['wxpay_enabled', 'false', 'boolean', '是否启用微信支付', 'wxpay'],
    ['smtp_host', '', 'string', 'SMTP 服务器', 'smtp'],
    ['smtp_port', '465', 'number', 'SMTP 端口', 'smtp'],
    ['smtp_secure', 'true', 'boolean', 'SMTP 使用 SSL', 'smtp'],
    ['smtp_user', '', 'string', 'SMTP 账号', 'smtp'],
    ['smtp_pass', '', 'string', 'SMTP 密码', 'smtp'],
    ['smtp_from', '', 'string', '发件人邮箱', 'smtp'],
    ['smtp_from_name', '', 'string', '发件人名称', 'smtp'],
    ['goal_month_revenue', '5000', 'number', '本期消费目标（元）', 'dashboard'],
    ['goal_month_calls', '10000', 'number', '本期调用目标（次）', 'dashboard'],
    ['goal_month_users', '100', 'number', '新增用户目标（人）', 'dashboard'],
    ['station_last_sync_at', '0', 'string', '最近一次用量同步时间', 'station'],
    ['station_last_cursor', '0', 'string', '最近一次用量同步游标', 'station'],
    ['station_catalog_at', '0', 'string', '最近一次模型目录同步时间', 'station'],
    ['station_docs_synced_at', '0', 'string', '最近一次文档同步时间', 'station'],
];

async function initDB() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    db = await open({ filename: DB_FILE, driver: sqlite3.Database });
    await db.exec('PRAGMA journal_mode = WAL;');
    await db.exec('PRAGMA busy_timeout = 5000;');
    await db.exec('PRAGMA foreign_keys = ON;');
    await db.exec(SCHEMA);

    for (const [table, colDef] of ALTERS) {
        try { await db.exec(`ALTER TABLE ${table} ADD COLUMN ${colDef};`); } catch (_) {}
    }

    // Backfill model names for historical deduct rows ("分站调用: <model> [含加价 ...]")
    try {
        await db.run(`UPDATE billing_history
            SET model = TRIM(CASE
                WHEN INSTR(description, ' [含加价') > 0
                    THEN SUBSTR(description, 7, INSTR(description, ' [含加价') - 7)
                WHEN description LIKE '分站调用:%'
                    THEN SUBSTR(description, 7)
                ELSE ''
            END)
            WHERE type = 'deduct' AND (model IS NULL OR model = '')
              AND description LIKE '分站调用:%'`);
    } catch (_) {}

    for (const [key, value, type, description, group] of DEFAULT_CONFIGS) {
        await db.run(
            `INSERT INTO system_configs (key, value, type, description, group_name, updatedAt, updatedBy)
             VALUES (?, ?, ?, ?, ?, ?, 'system')
             ON CONFLICT(key) DO NOTHING`,
            [key, value, type, description, group, now()]
        );
    }

    await ensureAdmin();
    console.log(`[db] SQLite 已就绪: ${DB_FILE}`);
    return db;
}

async function ensureAdmin() {
    const count = await db.get('SELECT COUNT(*) AS c FROM admin_users');
    if (count && Number(count.c) > 0) return;
    const username = process.env.ADMIN_USERNAME || 'admin';
    let password = process.env.ADMIN_PASSWORD || process.env.ADMIN_INITIAL_PASSWORD || '';
    let generated = false;
    if (!password) {
        password = 'Sub' + require('crypto').randomBytes(9).toString('base64url') + '!9';
        generated = true;
    }
    const hash = await bcrypt.hash(password, 10);
    await db.run(
        `INSERT INTO admin_users (username, password, isSuperAdmin, createdAt, passwordUpdatedAt)
         VALUES (?, ?, 1, ?, ?)`,
        [username, hash, now(), now()]
    );
    if (generated) {
        const file = path.join(DATA_DIR, 'admin_password.txt');
        fs.writeFileSync(file, `username=${username}\npassword=${password}\n`, { mode: 0o600 });
        try { fs.chmodSync(file, 0o600); } catch (_) {}
        console.warn(`[db] 已创建管理员 ${username}，初始密码已写入 ${file}（请登录后立即修改）`);
    } else {
        console.log(`[db] 已创建管理员 ${username}（密码来自 ADMIN_PASSWORD/ADMIN_INITIAL_PASSWORD）`);
    }
}

function getDb() { return db; }

// ─────────────────────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────────────────────

async function loadConfigFromDB(key, defaultValue = '') {
    try {
        const row = await get('SELECT value FROM system_configs WHERE key = ?', [key]);
        if (!row) return defaultValue;
        return row.value == null ? defaultValue : row.value;
    } catch (_) {
        return defaultValue;
    }
}

async function setConfig(key, value, type = 'string', updatedBy = '') {
    if (!key) return;
    const v = (value === undefined || value === null) ? '' : String(value);
    await run(
        `INSERT INTO system_configs (key, value, type, updatedAt, updatedBy)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, type = excluded.type,
             updatedAt = excluded.updatedAt, updatedBy = excluded.updatedBy`,
        [key, v, type, now(), updatedBy]
    );
}

async function getConfigs(group = null) {
    const rows = group
        ? await all('SELECT key, value, type, description, group_name, updatedAt, updatedBy FROM system_configs WHERE group_name = ? ORDER BY key', [group])
        : await all('SELECT key, value, type, description, group_name, updatedAt, updatedBy FROM system_configs ORDER BY group_name, key');
    return rows;
}

// ─────────────────────────────────────────────────────────────
// Users / API keys
// ─────────────────────────────────────────────────────────────

// 保存验证码
async function saveVerificationCode(email, code) {
    const expiresAt = now() + 5 * 60 * 1000;
    await run(
        `INSERT INTO verifications (email, code, expiresAt) VALUES (?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET code = excluded.code, expiresAt = excluded.expiresAt`,
        [email, code, expiresAt]
    );
}

// ================= API Key 创建邮箱验证码（2026-12-18 新增） =================
//   - 与注册验证码隔离：verifications.email 使用 "apikey:<userId>" 命名空间键，互不覆盖
//   - 5 分钟有效；验证通过后立即删除（一次性）；连续输错 5 次作废
const API_KEY_VERIFY_PREFIX = 'apikey:';
const API_KEY_VERIFY_TTL_MS = 5 * 60 * 1000;
const API_KEY_VERIFY_MAX_ATTEMPTS = 5;
const _apiKeyVerifyAttempts = new Map();

function _apiKeyVerifyKey(userId) {
    return API_KEY_VERIFY_PREFIX + String(userId || '').trim().toLowerCase();
}

async function saveApiKeyVerificationCode(userId, code) {
    const key = _apiKeyVerifyKey(userId);
    const expiresAt = now() + API_KEY_VERIFY_TTL_MS;
    await run(
        `INSERT INTO verifications (email, code, expiresAt) VALUES (?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET code = excluded.code, expiresAt = excluded.expiresAt`,
        [key, code, expiresAt]
    );
    _apiKeyVerifyAttempts.delete(key);
}

async function deleteApiKeyVerificationCode(userId) {
    const key = _apiKeyVerifyKey(userId);
    _apiKeyVerifyAttempts.delete(key);
    try { await run('DELETE FROM verifications WHERE email = ?', [key]); } catch (_) {}
}

async function verifyApiKeyVerificationCode(userId, code) {
    const key = _apiKeyVerifyKey(userId);
    const record = await get('SELECT * FROM verifications WHERE email = ?', [key]);
    if (!record) {
        _apiKeyVerifyAttempts.delete(key);
        return { ok: false, error: '验证码错误或已过期，请重新获取' };
    }
    if (now() > Number(record.expiresAt || 0)) {
        await deleteApiKeyVerificationCode(userId);
        return { ok: false, error: '验证码已过期，请重新获取' };
    }
    const a = Buffer.from(String(record.code));
    const b = Buffer.from(String(code == null ? '' : code));
    const matched = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!matched) {
        const attempts = (_apiKeyVerifyAttempts.get(key) || 0) + 1;
        if (attempts >= API_KEY_VERIFY_MAX_ATTEMPTS) {
            await deleteApiKeyVerificationCode(userId);
            return { ok: false, error: '验证码错误次数过多，请重新获取' };
        }
        _apiKeyVerifyAttempts.set(key, attempts);
        return { ok: false, error: '邮箱验证码错误' };
    }
    await deleteApiKeyVerificationCode(userId);
    return { ok: true };
}

// ================= 找回密码邮箱验证码（2026-12-28 新增） =================
//   - 与注册/API Key 验证码隔离：verifications.email 使用 "resetpwd:<email>" 命名空间键
//   - 5 分钟有效；验证通过后立即删除（一次性）；连续输错 5 次作废
const RESET_PWD_VERIFY_PREFIX = 'resetpwd:';
const RESET_PWD_VERIFY_TTL_MS = 5 * 60 * 1000;
const RESET_PWD_VERIFY_MAX_ATTEMPTS = 5;
const _resetPwdVerifyAttempts = new Map();

function _resetPwdVerifyKey(email) {
    return RESET_PWD_VERIFY_PREFIX + String(email || '').trim().toLowerCase();
}

async function saveResetPasswordCode(email, code) {
    const key = _resetPwdVerifyKey(email);
    const expiresAt = now() + RESET_PWD_VERIFY_TTL_MS;
    await run(
        `INSERT INTO verifications (email, code, expiresAt) VALUES (?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET code = excluded.code, expiresAt = excluded.expiresAt`,
        [key, code, expiresAt]
    );
    _resetPwdVerifyAttempts.delete(key);
}

async function deleteResetPasswordCode(email) {
    const key = _resetPwdVerifyKey(email);
    _resetPwdVerifyAttempts.delete(key);
    try { await run('DELETE FROM verifications WHERE email = ?', [key]); } catch (_) {}
}

async function verifyResetPasswordCode(email, code) {
    const key = _resetPwdVerifyKey(email);
    const record = await get('SELECT * FROM verifications WHERE email = ?', [key]);
    if (!record) {
        _resetPwdVerifyAttempts.delete(key);
        return { ok: false, error: '验证码错误或已过期，请重新获取' };
    }
    if (now() > Number(record.expiresAt || 0)) {
        await deleteResetPasswordCode(email);
        return { ok: false, error: '验证码已过期，请重新获取' };
    }
    const a = Buffer.from(String(record.code));
    const b = Buffer.from(String(code == null ? '' : code));
    const matched = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!matched) {
        const attempts = (_resetPwdVerifyAttempts.get(key) || 0) + 1;
        if (attempts >= RESET_PWD_VERIFY_MAX_ATTEMPTS) {
            await deleteResetPasswordCode(email);
            return { ok: false, error: '验证码错误次数过多，请重新获取' };
        }
        _resetPwdVerifyAttempts.set(key, attempts);
        return { ok: false, error: '邮箱验证码错误' };
    }
    await deleteResetPasswordCode(email);
    return { ok: true };
}

async function registerNewUser(email, password, code) {
    if (!isValidEmail(email)) throw new Error('邮箱格式不正确');
    const pwCheck = validatePassword(password);
    if (!pwCheck.ok) throw new Error(pwCheck.error);
    const record = await get('SELECT * FROM verifications WHERE email = ?', [email]);
    if (!record || String(record.code) !== String(code) || now() > Number(record.expiresAt || 0)) {
        if (record) {
            try { await run('DELETE FROM verifications WHERE email = ?', [email]); } catch (_) {}
        }
        throw new Error('验证码无效或已过期');
    }
    const existing = await get('SELECT userId FROM users WHERE userId = ?', [email]);
    if (existing) throw new Error('该邮箱已被注册');

    const cfgRaw = await loadConfigFromDB('default_balance', '0');
    const cfgNum = parseFloat(cfgRaw);
    const gift = (isFinite(cfgNum) && cfgNum >= 0) ? cfgNum : 0;

    const passwordHash = await bcrypt.hash(String(password), 10);
    await run(
        `INSERT INTO users (userId, password, balance, createdAt, passwordUpdatedAt, sessionVersion)
         VALUES (?, ?, ?, ?, ?, 0)`,
        [email, passwordHash, gift, now(), now()]
    );
    await run('DELETE FROM verifications WHERE email = ?', [email]);
    if (gift > 0) {
        await run(
            `INSERT INTO billing_history (userId, type, amount, balance_before, balance_after,
                 description, operator, channel, createdAt)
             VALUES (?, 'adjust', ?, 0, ?, '注册赠送', 'system', 'register', ?)`,
            [email, gift, gift, now()]
        );
    }
}

async function verifyUserPassword(userId, inputPassword) {
    try {
        const user = await get('SELECT password, disabled FROM users WHERE userId = ?', [userId]);
        if (!user) return false;
        if (Number(user.disabled || 0) === 1) return false;
        if (isBcryptHash(user.password)) {
            return await bcrypt.compare(String(inputPassword), String(user.password));
        }
        if (String(user.password) === String(inputPassword)) {
            try {
                const hash = await bcrypt.hash(String(inputPassword), 10);
                await run('UPDATE users SET password = ?, passwordUpdatedAt = ? WHERE userId = ?', [hash, now(), userId]);
            } catch (_) {}
            return true;
        }
        return false;
    } catch (e) {
        console.error('[verifyUserPassword]', e.message);
        return false;
    }
}

async function updateUserPassword(userId, oldPassword, newPassword) {
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.ok) throw new Error(pwCheck.error);
    const ok = await verifyUserPassword(userId, oldPassword);
    if (!ok) throw new Error('原密码不正确');
    const hash = await bcrypt.hash(String(newPassword), 10);
    await run(
        `UPDATE users SET password = ?, passwordUpdatedAt = ?,
             sessionVersion = COALESCE(sessionVersion, 0) + 1
         WHERE userId = ?`,
        [hash, now(), userId]
    );
}

async function getUserProfile(userId) {
    const user = await get(
        `SELECT userId, balance, isAdmin, pricingExempt, videoEnhanceEnabled, userConcurrencyOverride,
                COALESCE(disabled, 0) AS disabled, COALESCE(disabledAt, 0) AS disabledAt,
                COALESCE(sessionVersion, 0) AS sessionVersion
           FROM users WHERE userId = ?`,
        [userId]
    );
    if (!user) return null;
    const keys = await all(
        `SELECT apiKey, apiKeyHash, apiKeyEnc, keyPrefix, label, quota, used, lastUsedAt, createdAt
           FROM api_keys WHERE userId = ? ORDER BY rowid DESC`,
        [userId]
    );
    user.keys = (keys || []).map(k => {
        let plain = '';
        if (k.apiKeyEnc) plain = keyCrypto.decrypt(k.apiKeyEnc);
        else if (String(k.apiKey || '').startsWith('v1:')) plain = keyCrypto.decrypt(k.apiKey);
        else plain = String(k.apiKey || '');
        return {
            apiKey: plain,
            keyPrefix: k.keyPrefix || (plain ? keyCrypto.keyPrefix(plain) : ''),
            label: k.label || '',
            quota: k.quota,
            used: k.used,
            lastUsedAt: Number(k.lastUsedAt || 0),
            createdAt: Number(k.createdAt || 0),
        };
    });
    return user;
}

async function generateNewApiKey(userId, quota = null, label = '') {
    const newKey = keyCrypto.generateApiKey();
    const hash = keyCrypto.hashKey(newKey);
    const enc = keyCrypto.encrypt(newKey);
    const prefix = keyCrypto.keyPrefix(newKey);
    await run(
        `INSERT INTO api_keys (apiKey, apiKeyHash, apiKeyEnc, keyPrefix, label, userId, quota, used, lastUsedAt, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
        [hash, hash, enc, prefix, label, userId, quota, Date.now()]
    );
    return newKey;
}

async function deleteApiKey(apiKey, userId) {
    const hash = keyCrypto.hashKey(apiKey);
    await run(
        'DELETE FROM api_keys WHERE (apiKeyHash = ? OR apiKey = ?) AND userId = ?',
        [hash, apiKey, userId]
    );
}

async function getUserRecord(userKey) {
    if (!userKey) return null;
    const hash = keyCrypto.hashKey(userKey);
    const base = `
        SELECT u.userId, u.balance, u.pricingExempt, u.userConcurrencyOverride,
               COALESCE(u.disabled, 0) AS disabled, COALESCE(u.disabledAt, 0) AS disabledAt,
               a.quota, a.used
          FROM api_keys a
          JOIN users u ON a.userId = u.userId`;

    let row = await get(`${base} WHERE a.apiKeyHash = ?`, [hash]);
    if (row) {
        try { await run('UPDATE api_keys SET lastUsedAt = ? WHERE apiKeyHash = ?', [now(), hash]); } catch (_) {}
        return row;
    }
    // 2026-12-18 修复「密钥自哈希漂移」：仅未完成安全迁移的行（apiKeyHash 为空）才允许明文兜底，
    //   且排除 64 位 sha256 哈希值，防止把已迁移行 apiKey 列中的哈希当明文再次哈希
    const isSha256Hex = /^[0-9a-f]{64}$/i.test(String(userKey));
    row = isSha256Hex ? null : await get(
        `${base} WHERE a.apiKey = ? AND (a.apiKeyHash IS NULL OR a.apiKeyHash = '')`,
        [userKey]
    );
    if (row) {
        (async () => {
            try {
                await run(
                    `UPDATE api_keys SET apiKey = ?, apiKeyHash = ?, apiKeyEnc = ?, keyPrefix = ?
                      WHERE apiKey = ?`,
                    [hash, hash, keyCrypto.encrypt(userKey), keyCrypto.keyPrefix(userKey), userKey]
                );
            } catch (_) {}
        })();
        return row;
    }
    return null;
}

async function getUserById(userId) {
    if (!userId) return null;
    return get('SELECT userId, balance, pricingExempt, disabled FROM users WHERE userId = ?', [userId]);
}

async function getUserBalance(userId) {
    const row = await get('SELECT balance FROM users WHERE userId = ?', [userId]).catch(() => null);
    return row ? Number(row.balance || 0) : 0;
}

// ─────────────────────────────────────────────────────────────
// Admin
// ─────────────────────────────────────────────────────────────

async function verifyAdminPassword(username, password) {
    const admin = await get('SELECT * FROM admin_users WHERE username = ?', [username]);
    if (!admin) return null;
    let ok = false;
    if (isBcryptHash(admin.password)) ok = await bcrypt.compare(String(password), String(admin.password));
    else ok = String(admin.password) === String(password);
    if (!ok) return null;
    return { username: admin.username, isSuperAdmin: !!admin.isSuperAdmin };
}

async function setAdminPassword(username, newPassword) {
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.ok) throw new Error(pwCheck.error);
    const hash = await bcrypt.hash(String(newPassword), 10);
    await run(
        'UPDATE admin_users SET password = ?, passwordUpdatedAt = ?, mustChangePassword = 0 WHERE username = ?',
        [hash, now(), username]
    );
}

async function listUsers({ keyword = '', page = 1, pageSize = 50 } = {}) {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const ps = Math.max(1, Math.min(200, parseInt(pageSize, 10) || 50));
    const where = [];
    const params = [];
    if (keyword) {
        where.push('(userId LIKE ?)');
        params.push(`%${keyword}%`);
    }
    const sqlWhere = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const totalRow = await get(`SELECT COUNT(*) AS c FROM users ${sqlWhere}`, params);
    const rows = await all(
        `SELECT u.userId, u.balance, u.createdAt, COALESCE(u.disabled,0) AS disabled,
                COALESCE(u.pricingExempt,0) AS pricingExempt,
                (SELECT COUNT(*) FROM api_keys k WHERE k.userId = u.userId) AS keyCount,
                (SELECT COALESCE(SUM(cost),0) FROM api_logs l WHERE l.userId = u.userId AND l.status = 'success') AS totalCost
           FROM users u ${sqlWhere}
          ORDER BY u.createdAt DESC, u.userId DESC
          LIMIT ? OFFSET ?`,
        [...params, ps, (p - 1) * ps]
    );
    const total = Number(totalRow && totalRow.c || 0);
    return { users: rows, total, page: p, pageSize: ps, totalPages: Math.ceil(total / ps) };
}

async function getUserDetail(userId) {
    const user = await getUserProfile(userId);
    if (!user) return null;
    const logs = await all(
        `SELECT id, model, tokens, cost, status, createdAt, result_url, result_type, duration, error_msg
           FROM api_logs WHERE userId = ? ORDER BY id DESC LIMIT 20`,
        [userId]
    );
    const billing = await all(
        `SELECT id, type, amount, balance_before, balance_after, description, operator, channel, createdAt
           FROM billing_history WHERE userId = ? ORDER BY id DESC LIMIT 20`,
        [userId]
    );
    return { user, logs, billing };
}

async function adjustUserBalance(userId, amount, description = '', operator = '', meta = '') {
    const amt = parseFloat(amount);
    if (!userId) throw new Error('缺少用户 ID');
    if (!isFinite(amt) || amt === 0) throw new Error('金额必须为非零数字');
    return tx(async () => {
        const before = await get('SELECT balance FROM users WHERE userId = ?', [userId]);
        if (!before) throw new Error('用户不存在');
        let next = Number(before.balance || 0) + amt;
        if (next < 0) next = 0;
        await run('UPDATE users SET balance = ? WHERE userId = ?', [next, userId]);
        await run(
            `INSERT INTO billing_history (userId, type, amount, balance_before, balance_after,
                 description, operator, channel, meta, createdAt)
             VALUES (?, 'adjust', ?, ?, ?, ?, ?, 'admin', ?, ?)`,
            [userId, amt, Number(before.balance || 0), next, description || '管理员调整',
             operator || '', meta ? JSON.stringify(meta) : '', now()]
        );
        return { balanceBefore: Number(before.balance || 0), balanceAfter: next, amount: amt };
    });
}

async function setUserDisabled(userId, disabled) {
    const flag = disabled ? 1 : 0;
    await run('UPDATE users SET disabled = ?, disabledAt = ? WHERE userId = ?', [flag, flag ? now() : 0, userId]);
}

async function resetUserPassword(userId, newPassword) {
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.ok) throw new Error(pwCheck.error);
    const hash = await bcrypt.hash(String(newPassword), 10);
    await run(
        'UPDATE users SET password = ?, passwordUpdatedAt = ?, sessionVersion = COALESCE(sessionVersion,0)+1 WHERE userId = ?',
        [hash, now(), userId]
    );
}

async function setUserPricingExempt(userId, exempt) {
    await run('UPDATE users SET pricingExempt = ? WHERE userId = ?', [exempt ? 1 : 0, userId]);
}

async function deleteUser(userId) {
    return tx(async () => {
        await run('DELETE FROM api_keys WHERE userId = ?', [userId]);
        await run('DELETE FROM balance_alerts WHERE userId = ?', [userId]);
        await run('DELETE FROM users WHERE userId = ?', [userId]);
    });
}

// ─────────────────────────────────────────────────────────────
// Model pricing (catalog comes from the master; only markup is local)
// ─────────────────────────────────────────────────────────────

async function getEndpoints() {
    try {
        const raw = await loadConfigFromDB('model_endpoints', '[]');
        const arr = JSON.parse(raw);
        return Array.isArray(arr)
            ? arr.map(e => ({
                ...e,
                description: sanitizeModelDescription(e.description),
                displayName: sanitizeModelName(e.displayName || e.name || ''),
                name: sanitizeModelName(e.name || ''),
            }))
            : [];
    } catch (_) {
        return [];
    }
}

async function getModelPricing(modelAlias) {
    const key = String(modelAlias == null ? '' : modelAlias).trim();
    if (!key) return null;
    const endpoints = await getEndpoints();
    // Master usage rows may carry the raw upstream model name while local
    // endpoints store the public alias (and vice versa), so match all of them.
    const keyLower = key.toLowerCase();
    const ep = endpoints.find(e => {
        if (!e) return false;
        const alias = String(e.alias || '').trim().toLowerCase();
        const model = String(e.model || '').trim().toLowerCase();
        const raw = String(e.rawModel || '').trim().toLowerCase();
        return alias === keyLower || model === keyLower || raw === keyLower;
    });
    if (!ep) return null;
    // 分站加价完全由分站后台的 fixedCost 决定，不随主站 fixedCostExempt 归零，
    // 否则会出现「前端展示价含分站加价、实际结算未加分站加价」的不一致。
    return {
        basePrice: Number(ep.basePrice || 0),
        fixedCost: Number(ep.fixedCost || 0),
        prepaidCost: Number(ep.prepaidCost || 0),
        pricingType: String(ep.pricingType || ''),
        inputPrice: Number(ep.inputPrice || 0),
        outputPrice: Number(ep.outputPrice || 0),
        // ★ 2026-12-30：GPT 6.3 Astra 长上下文档（> 272K）单价（元/token）
        longContextInputPrice: Number(ep.longContextInputPrice || 0),
        longContextInputCachedPrice: Number(ep.longContextInputCachedPrice || 0),
        longContextInputCacheWritePrice: Number(ep.longContextInputCacheWritePrice || 0),
        longContextOutputPrice: Number(ep.longContextOutputPrice || 0),
        fixedCostExempt: Number(ep.fixedCostExempt || 0) === 1 ? 1 : 0,
        isEmbedding: !!(ep.isEmbedding || ep.category === 'embedding'),
        // 向量 / 重排等按输入 tokens 计费的模型：加价作用于输入 tokens。
        // 普通文本对话模型则只作用于输出 tokens。
        isInputTokenPriced: !!(
            ep.isEmbedding
            || ep.category === 'embedding'
            || ep.category === 'rerank'
            || (Number(ep.outputPrice || 0) === 0 && Number(ep.inputPrice || 0) > 0)
        ),
        basePrices: (ep.basePrices && typeof ep.basePrices === 'object') ? ep.basePrices : {},
        basePricesWithVideo: (ep.basePricesWithVideo && typeof ep.basePricesWithVideo === 'object') ? ep.basePricesWithVideo : {},
    };
}

async function getStationCatalog() {
    try {
        const arr = JSON.parse(await loadConfigFromDB('station_catalog', '[]'));
        return Array.isArray(arr)
            ? arr.map(m => ({
                ...m,
                description: sanitizeModelDescription(m.description),
                displayName: sanitizeModelName(m.displayName || m.name || ''),
                name: sanitizeModelName(m.name || ''),
            }))
            : [];
    } catch (_) {
        return [];
    }
}

async function collectStationModels(userExempt = false) {
    let disabledSet = new Set();
    let hiddenSet = new Set();
    try {
        const d = JSON.parse(await loadConfigFromDB('station_models_disabled', '[]')) || [];
        if (Array.isArray(d)) disabledSet = new Set(d.map(String));
    } catch (_) {}
    try {
        const h = JSON.parse(await loadConfigFromDB('station_models_hidden', '[]')) || [];
        if (Array.isArray(h)) hiddenSet = new Set(h.map(String));
    } catch (_) {}
    const catalogAll = await getStationCatalog();
    const catalog = catalogAll.filter(m => {
        const a = String(m && (m.alias || m.model) || '');
        return a && !disabledSet.has(a) && !hiddenSet.has(a);
    });
    if (!catalog.length) {
        // Not synced yet: fall back to local endpoints (disabled/hidden excluded)
        return (await getEndpoints())
            .filter(ep => ep && Number(ep.disabled || 0) !== 1 && ep.frontendVisible !== 0
                && !disabledSet.has(String(ep.alias || '')) && !hiddenSet.has(String(ep.alias || '')))
            .map(ep => ({
                alias: ep.alias,
                model: ep.model || ep.alias,
                rawModel: ep.model || ep.alias,
                category: ep.category || '',
                endpoint: ep.endpoint || '',
                pricingType: ep.pricingType || 'per_request',
                description: ep.description || '',
                displayPrice: Number(ep.basePrice || 0),
                inputPrice: Number(ep.inputPrice || 0),
                inputCachedPrice: Number((ep.inputCachedPrice || 0) * 1000000),
                inputCacheWritePrice: Number((ep.inputCacheWritePrice || 0) * 1000000),
                outputPrice: Number(ep.outputPrice || 0),
                longContextInputPrice: Number(ep.longContextInputPrice || 0),
                longContextInputCachedPrice: Number(ep.longContextInputCachedPrice || 0),
                longContextInputCacheWritePrice: Number(ep.longContextInputCacheWritePrice || 0),
                longContextOutputPrice: Number(ep.longContextOutputPrice || 0),
                prepaidCost: Number(ep.prepaidCost || 0),
                fixedCostExempt: ep.fixedCostExempt ? 1 : 0,
                resolutionPricing: ep.resolutionPricing || null,
                tierPricing: ep.tierPricing || null,
                seedreamPricing: ep.seedreamPricing || null,
                deepseekPricing: ep.deepseekPricing || null,
                deepseekChannelPricing: ep.deepseekChannelPricing || null,
                stationAddon: 0,
            }));
    }
    const endpoints = await getEndpoints();
    const addonMap = new Map();
    for (const ep of endpoints) if (ep && ep.alias) addonMap.set(String(ep.alias), Number(ep.fixedCost || 0));

    return catalog.map(src => {
        const m = JSON.parse(JSON.stringify(src));
        const alias = String(m.alias || m.model || '');
        const addon = userExempt ? 0 : Number(addonMap.get(alias) || 0);
        const ptype = String(m.pricingType || '');
        if (ptype === 'per_token') {
            const input = Number(m.inputPrice || 0);
            const output = Number(m.outputPrice || 0);
            const isInputTokenPriced = !!(
                m.isEmbedding
                || m.category === 'embedding'
                || m.category === 'rerank'
                || (output === 0 && input > 0)
            );
            m.isInputTokenPriced = isInputTokenPriced;
            if (isInputTokenPriced) {
                // 向量 / 重排模型：加价只作用于输入 tokens。
                // 2026-12-18：主站 catalog 的 displayPrice 已含主站加价（= 主站输入最终价），
                //   不能再用原始 inputPrice 重算，否则会丢掉主站加价（分站显示价低于主站）。
                //   这里以 displayPrice 为基准再加分站本地加价。
                const finalInput = Number(m.displayPrice || 0) > 0 ? Number(m.displayPrice) : input;
                m.inputPrice = Number((finalInput + addon).toFixed(6));
                m.outputPrice = output;
                m.displayPrice = m.inputPrice;
            } else {
                // 文本对话模型：加价只作用于输出 tokens。
                m.inputPrice = input;
                m.outputPrice = Number((output + addon).toFixed(6));
                m.displayPrice = m.outputPrice;
            }
            // 2026-12-28：DeepSeek 自由路由/分时段价格同步叠加分站加价（只作用于输出 tokens）
            if (addon > 0) {
                if (m.deepseekChannelPricing && Array.isArray(m.deepseekChannelPricing.channels)) {
                    const dcp = m.deepseekChannelPricing;
                    for (const ch of dcp.channels) {
                        for (const tier of ['peak', 'offpeak']) {
                            if (ch && ch[tier] && ch[tier].output != null) {
                                ch[tier].output = Number((Number(ch[tier].output) + addon).toFixed(6));
                            }
                        }
                        if (ch && ch.addon != null) ch.addon = Number((Number(ch.addon) + addon).toFixed(6));
                    }
                    if (dcp.currentPrice && dcp.currentPrice.output != null) {
                        dcp.currentPrice.output = Number((Number(dcp.currentPrice.output) + addon).toFixed(6));
                    }
                }
                if (m.deepseekPricing) {
                    m.deepseekPricing.addon = Number((Number(m.deepseekPricing.addon || 0) + addon).toFixed(6));
                }
            }
            // ★ 2026-12-30：GPT 6.3 Astra 阶梯计费 —— 分站加价只作用于输出（两档输出价均 + addon）
            if (m.contextPricing && typeof m.contextPricing === 'object') {
                for (const tierKey of ['standard', 'longContext']) {
                    const t = m.contextPricing[tierKey];
                    if (t && t.output != null) t.output = Number((Number(t.output) + addon).toFixed(6));
                }
                if (m.longContextOutputPrice != null) m.longContextOutputPrice = Number((Number(m.longContextOutputPrice) + addon).toFixed(6));
                if (m.longContextInputPrice != null) m.longContextInputPrice = Number(Number(m.longContextInputPrice).toFixed(6));
                if (m.longContextInputCachedPrice != null) m.longContextInputCachedPrice = Number(Number(m.longContextInputCachedPrice).toFixed(6));
                if (m.longContextInputCacheWritePrice != null) m.longContextInputCacheWritePrice = Number(Number(m.longContextInputCacheWritePrice).toFixed(6));
            }
            // 按 tokens 计费的视频模型（火山/字节跳动）：分辨率每秒价 = tokens单价 × 每秒tokens / 1M + 分辨率加价
            // 分站加价按每百万 tokens 叠加到各分辨率每秒价中，保持真实扣费口径一致
            if (m.resolutionPricing && Array.isArray(m.resolutionPricing.rows)) {
                for (const row of m.resolutionPricing.rows) {
                    const tps = Number(row.tokensPerSecond || 0);
                    const tokenAddonPerSec = (tps > 0 && addon > 0) ? (addon * tps / 1000000) : 0;
                    if (row.totalPerSecond != null) row.totalPerSecond = Number((Number(row.totalPerSecond) + tokenAddonPerSec).toFixed(6));
                    if (row.totalPerSecondWithVideo != null) row.totalPerSecondWithVideo = Number((Number(row.totalPerSecondWithVideo) + tokenAddonPerSec).toFixed(6));
                }
            }
            m.displayLabel = '';
        } else {
            m.displayPrice = Number((Number(m.displayPrice || 0) + addon).toFixed(6));
            if (m.resolutionPricing && Array.isArray(m.resolutionPricing.rows)) {
                for (const row of m.resolutionPricing.rows) {
                    // 2026-12-27：muse2 参考视频单价不加分站加价（加价只按生成秒数计，与结算 applyStationUsage 一致）
                    const addonToRef = m.alias === 'muse2' ? 0 : addon;
                    if (row.totalPerSecond != null) row.totalPerSecond = Number((Number(row.totalPerSecond) + addon).toFixed(6));
                    if (row.totalPerSecondWithVideo != null) row.totalPerSecondWithVideo = Number((Number(row.totalPerSecondWithVideo) + addonToRef).toFixed(6));
                    if (row.total != null) row.total = Number((Number(row.total) + addon).toFixed(6));
                }
            }
            if (m.tierPricing && Array.isArray(m.tierPricing.rows)) {
                for (const row of m.tierPricing.rows) {
                    if (row.total != null) row.total = Number((Number(row.total) + addon).toFixed(6));
                }
            }
            if (m.seedreamPricing && Array.isArray(m.seedreamPricing.rows)) {
                for (const row of m.seedreamPricing.rows) {
                    if (row.total != null) row.total = Number((Number(row.total) + addon).toFixed(6));
                }
                if (m.seedreamPricing.inputImagePrice != null && Number(m.seedreamPricing.inputImagePrice) > 0) {
                    m.seedreamPricing.inputImagePrice = Number((Number(m.seedreamPricing.inputImagePrice) + addon).toFixed(6));
                }
            }
            // 完整展示标签（保留主站多档价格信息）
            if (m.seedreamPricing && Array.isArray(m.seedreamPricing.rows) && m.seedreamPricing.rows.length) {
                let lbl = m.seedreamPricing.rows.map(r => `${r.label} ¥${Number(r.total || 0).toFixed(4)}/张`).join(' · ');
                if (Number(m.seedreamPricing.inputImagePrice || 0) > 0) {
                    lbl += ` · 输入图 ¥${Number(m.seedreamPricing.inputImagePrice).toFixed(4)}/张`;
                    const freeN = Number(m.seedreamPricing.inputImageFree || 0);
                    if (freeN > 0) lbl += `（首${freeN}张免费）`;
                }
                m.displayLabel = lbl;
            } else if (m.tierPricing && Array.isArray(m.tierPricing.rows) && m.tierPricing.rows.length) {
                m.displayLabel = m.tierPricing.rows.map(r => `${r.modeLabel || r.mode} ${r.durationLabel || ''} ¥${Number(r.total || 0).toFixed(4)}/次`).join(' · ');
            } else if (ptype !== 'per_token' && m.resolutionPricing && Array.isArray(m.resolutionPricing.rows) && m.resolutionPricing.rows.length) {
                m.displayLabel = m.resolutionPricing.rows.map(r => `${r.label || r.resolution} ¥${Number(r.totalPerSecond != null ? r.totalPerSecond : 0).toFixed(4)}/秒`).join(' · ');
            } else if (ptype === 'per_second') m.displayLabel = m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/秒` : '按实际秒数计费';
            else if (ptype === 'per_minute') m.displayLabel = m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/分钟` : '按分钟计费';
            else if (ptype === 'per_hour') m.displayLabel = m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/小时` : '按小时计费';
            else if (ptype === 'per_1k_pages') m.displayLabel = m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/千页` : '按千页计费';
            else if (ptype === 'per_10k_chars') m.displayLabel = m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/万字` : '按字符计费';
            else if (m.alias === 'doubao-tts-2.0') m.displayLabel = '上游计费（上游返回 cost + 按次加价）';
            else if (ptype === 'per_fixed' || ptype === 'per_request') m.displayLabel = m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/次` : '按次计费';
            else m.displayLabel = '';
        }
        m.stationAddon = Number(addon.toFixed(8));
        return m;
    });
}

// ─────────────────────────────────────────────────────────────
// Billing / usage settlement
// ─────────────────────────────────────────────────────────────

async function applyStationUsage(payload = {}) {
    const logId = Number(payload.logId || 0);
    if (!logId) return { ok: false, reason: 'missing_log' };
    const log = await get('SELECT * FROM api_logs WHERE id = ?', [logId]);
    if (!log) return { ok: false, reason: 'log_not_found' };

    const masterCost = Math.max(0, Number(payload.masterCost || 0));
    const masterStatus = String(payload.status || '').toLowerCase();
    const status = (masterStatus === 'success' || masterStatus === 'succeeded' || masterStatus === 'completed')
        ? 'success'
        : ((masterStatus === 'failed' || masterStatus === 'cancelled') ? 'failed' : 'running');

    const model = String(payload.model || log.model || '').trim() || 'unknown';
    const pTok = Math.max(0, Math.round(Number(payload.promptTokens || 0)));
    const cTok = Math.max(0, Math.round(Number(payload.completionTokens || 0)));
    const tTok = Math.max(0, Math.round(Number(payload.totalTokens || (pTok + cTok))));
    const tokens = payload.tokens || ((pTok > 0 || cTok > 0) ? `in:${pTok} / out:${cTok}` : '-');
    const duration = Math.max(0, Number(payload.duration || 0));
    const resultUrl = String(payload.resultUrl || '');
    const resultType = String(payload.resultType || log.result_type || '');
    const taskId = String(payload.taskId || '');
    const errorMsg = String(payload.errorMsg || '');

    const user = await get('SELECT balance, COALESCE(pricingExempt,0) AS pricingExempt FROM users WHERE userId = ?', [log.userId]).catch(() => null);
    if (!user) return { ok: false, reason: 'user_not_found' };

    let addon = 0;
    // 仅在模型调用成功且用户未开加价豁免时计算分站加价。
    // 不要求 masterCost > 0：主站成本为 0（免费/活动模型/主站豁免）时，分站仍可按自己的加价收费。
    if (status === 'success' && Number(user.pricingExempt || 0) !== 1) {
        try {
            let pricing = await getModelPricing(model);
            if (!pricing && log.model && log.model !== model) {
                pricing = await getModelPricing(log.model);
            }
            // 分站加价以本地 fixedCost 为准（不因主站 fixedCostExempt 归零）
            const fixed = Number((pricing && pricing.fixedCost) || 0);
            const type = String((pricing && pricing.pricingType) || '').toLowerCase();
            if (fixed > 0) {
                if (type === 'token' || type === 'per_token') {
                    // 文本对话模型：加价只作用于输出 tokens（元/M）。
                    // 向量 / 重排模型没有输出 tokens，加价作用于输入 tokens。
                    addon = ((pricing.isInputTokenPriced ? pTok : cTok) * fixed) / 1000000;
                }
                else if (type === 'second' || type === 'per_second') addon = duration * fixed;
                else if (type === 'minute' || type === 'per_minute') addon = Math.ceil(duration / 60) * fixed;
                else if (type === 'hour' || type === 'per_hour') addon = (duration / 3600) * fixed;
                else addon = fixed;
            }
        } catch (_) { addon = 0; }
    }
    const localCost = Number((masterCost + addon).toFixed(8));
    const alreadyBilled = Number(log.station_billing_done || 0) !== 0;

    return tx(async () => {
        await run(
            `UPDATE api_logs
                SET model = ?, tokens = ?, prompt_tokens = ?, completion_tokens = ?, total_tokens = ?,
                    duration = ?, result_url = ?, result_type = ?, task_id = ?, error_msg = ?,
                    status = ?, station_cost = ?, station_addon = ?, updated_at = ?
              WHERE id = ?`,
            [model, tokens, pTok, cTok, tTok, duration, resultUrl, resultType, taskId, errorMsg,
             status === 'failed' ? 'failed' : (status === 'success' ? 'success' : 'running'),
             masterCost, Number(addon.toFixed(8)), now(), logId]
        );

        if (status === 'success' && !alreadyBilled) {
            if (localCost <= 0) {
                await run('UPDATE api_logs SET cost = 0, station_billing_done = 1 WHERE id = ?', [logId]);
                return { ok: true, charged: 0, logId };
            }
            const before = await get('SELECT balance FROM users WHERE userId = ?', [log.userId]);
            if (!before || Number(before.balance || 0) < localCost) {
                await run(
                    `UPDATE api_logs SET status = 'insufficient_balance', station_billing_done = 2,
                        error_msg = ? WHERE id = ?`,
                    [`调用成功但余额不足，需 ¥${localCost.toFixed(6)}`, logId]
                );
                return { ok: false, reason: 'insufficient_balance', required: localCost, logId };
            }
            const balanceBefore = Number(before.balance || 0);
            const balanceAfter = Number((balanceBefore - localCost).toFixed(8));
            await run('UPDATE users SET balance = ? WHERE userId = ?', [balanceAfter, log.userId]);
            await run(
                `INSERT INTO billing_history (userId, type, amount, balance_before, balance_after,
                     description, operator, channel, createdAt, station_id, model)
                 VALUES (?, 'deduct', ?, ?, ?, ?, 'user', 'station', ?, ?, ?)`,
                [log.userId, localCost, balanceBefore, balanceAfter,
                 `分站调用: ${String(model).slice(0, 100)} [含加价 ${Number(addon).toFixed(6)}]`,
                 now(), log.station_id || '', String(model).slice(0, 120)]
            );
            await run('UPDATE api_logs SET cost = ?, station_billing_done = 1 WHERE id = ?', [localCost, logId]);
            return { ok: true, charged: localCost, addon, logId };
        }

        if (status === 'failed' && !alreadyBilled) {
            await run('UPDATE api_logs SET cost = 0, station_billing_done = 2 WHERE id = ?', [logId]);
        }
        return { ok: true, charged: 0, logId };
    });
}

async function getUserLogsPaginated(userId, page = 1, pageSize = 50, opts = {}) {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const ps = Math.max(1, Math.min(200, parseInt(pageSize, 10) || 50));
    const conds = ['userId = ?'];
    const params = [String(userId)];
    if (opts.taskId) { conds.push('task_id = ?'); params.push(String(opts.taskId)); }
    if (Array.isArray(opts.model) && opts.model.length) {
        conds.push(`model IN (${opts.model.map(() => '?').join(',')})`);
        params.push(...opts.model);
    } else if (typeof opts.model === 'string' && opts.model) {
        conds.push('model = ?');
        params.push(opts.model);
    }
    const where = `WHERE ${conds.join(' AND ')}`;
    const totalRow = await get(`SELECT COUNT(*) AS c FROM api_logs ${where}`, params);
    const total = Number(totalRow && totalRow.c || 0);
    const rows = await all(
        `SELECT id, model, tokens, cost, status, createdAt, result_url, result_type, duration,
                task_id, error_msg, prompt_tokens, completion_tokens, total_tokens, station_cost, station_addon
           FROM api_logs ${where}
          ORDER BY id DESC
          LIMIT ? OFFSET ?`,
        [...params, ps, (p - 1) * ps]
    );
    return { logs: rows, total, page: p, pageSize: ps, totalPages: Math.ceil(total / ps) };
}

async function getUserBillingPaginated(userId, page = 1, pageSize = 10) {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const ps = Math.max(1, Math.min(100, parseInt(pageSize, 10) || 10));
    const totalRow = await get(
        `SELECT COUNT(*) AS c FROM billing_history WHERE userId = ? AND type IN ('recharge','adjust','deduct')`,
        [String(userId)]
    );
    const total = Number(totalRow && totalRow.c || 0);
    const records = await all(
        `SELECT id, type, amount, balance_before, balance_after, description, operator, transaction_id, channel, createdAt
           FROM billing_history
          WHERE userId = ? AND type IN ('recharge','adjust','deduct')
          ORDER BY id DESC LIMIT ? OFFSET ?`,
        [String(userId), ps, (p - 1) * ps]
    );
    return { records, total, page: p, pageSize: ps, totalPages: Math.ceil(total / ps) };
}

// User cost summary (master user console / cost page compatibility).
async function getUserCostSummary(userId, startDate, endDate) {
    const pad2 = n => String(n).padStart(2, '0');
    const end = Number(endDate) || Date.now();
    const start = Number(startDate) || (end - 30 * 864e5);
    const rows = await all(
        `SELECT model, cost, status, createdAt FROM api_logs
          WHERE userId = ? AND createdAt >= ? AND createdAt <= ?
          ORDER BY createdAt ASC`,
        [String(userId), start, end]
    ).catch(() => []);
    const dailyMap = new Map();
    for (const r of rows) {
        const d = new Date(Number(r.createdAt));
        if (isNaN(d.getTime())) continue;
        const day = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        const item = dailyMap.get(day) || { day, total_cost: 0, call_count: 0 };
        item.total_cost += Number(r.cost || 0);
        item.call_count++;
        dailyMap.set(day, item);
    }
    const daily = Array.from(dailyMap.values())
        .sort((a, b) => a.day.localeCompare(b.day))
        .map(x => ({ ...x, total_cost: Number(Number(x.total_cost).toFixed(8)) }));

    const allRows = await all(`SELECT cost, createdAt FROM api_logs WHERE userId = ?`, [String(userId)]).catch(() => []);
    const days = new Set();
    let totalCost = 0;
    for (const r of allRows) {
        totalCost += Number(r.cost || 0);
        const d = new Date(Number(r.createdAt));
        if (!isNaN(d.getTime())) days.add(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`);
    }
    const totalCalls = allRows.length;
    const totalDays = days.size;
    return {
        daily,
        totals: {
            totalCost: Number(totalCost.toFixed(8)),
            totalCalls,
            totalDays,
            avgCost: totalDays > 0 ? Number((totalCost / totalDays).toFixed(8)) : 0,
        },
        windowDays: Math.max(1, Math.ceil((end - start) / 864e5)),
        finance: {},
    };
}

async function getUserLogPrompt(userId, id) {
    const numericId = Number(id);
    let log = null;
    if (Number.isFinite(numericId) && numericId > 0) {
        log = await get(`SELECT id, userId, model, task_params, task_id, status, error_msg
                           FROM api_logs WHERE id = ? AND userId = ?`, [numericId, String(userId)]);
    }
    if (!log) {
        log = await get(`SELECT id, userId, model, task_params, task_id, status, error_msg
                           FROM api_logs WHERE task_id = ? AND userId = ?`, [String(id), String(userId)]);
    }
    if (!log) return null;
    let parsed = null;
    try { parsed = JSON.parse(log.task_params || '{}'); } catch (_) { parsed = null; }
    let prompt = '';
    if (parsed && Array.isArray(parsed.messages)) {
        prompt = parsed.messages.map(m => {
            const role = (m && m.role) || 'user';
            let content = m && m.content;
            if (Array.isArray(content)) {
                content = content.map(p => {
                    if (!p || typeof p !== 'object') return String(p == null ? '' : p);
                    if (p.type === 'text') return p.text || '';
                    if (p.type === 'image_url') return '[图片] ' + ((p.image_url && p.image_url.url) || '');
                    return JSON.stringify(p);
                }).join('\n');
            }
            return `【${role}】\n${content == null ? '' : content}`;
        }).join('\n\n');
    } else if (parsed && parsed.prompt) {
        prompt = String(parsed.prompt);
    } else {
        prompt = String(log.task_params || '');
    }
    return {
        source: 'chat',
        model: String(log.model || ''),
        prompt: prompt || '无内容',
        task_params: parsed || log.task_params || '',
    };
}

async function getModelHealth(windowMs = 7 * 864e5, maxPerModel = 100) {
    const since = Date.now() - windowMs;
    const rows = await all(
        `SELECT model, status, error_msg, duration, createdAt FROM api_logs
          WHERE createdAt >= ? AND model IS NOT NULL AND model != ''
          ORDER BY createdAt DESC LIMIT 5000`,
        [since]
    ).catch(() => []);
    const byModel = new Map();
    for (const r of rows) {
        const m = String(r.model || '').trim();
        if (!m) continue;
        let arr = byModel.get(m);
        if (!arr) { arr = []; byModel.set(m, arr); }
        if (arr.length < maxPerModel) arr.push(r);
    }
    const models = {};
    const SUCCESS = new Set(['success', 'succeeded', 'completed', 'partial_success']);
    const RUNNING = new Set(['pending', 'running', 'queued', 'in_progress', 'processing']);
    for (const [alias, arr] of byModel) {
        const chron = arr.slice().reverse();
        let success = 0, failed = 0, excluded = 0, dur = 0, lastSuccess = 0;
        const bars = [], times = [];
        for (const r of chron) {
            const st = String(r.status || '').toLowerCase();
            if (SUCCESS.has(st)) {
                success++;
                bars.push('success');
                lastSuccess = Math.max(lastSuccess, Number(r.createdAt) || 0);
            } else if (RUNNING.has(st)) {
                excluded++;
                bars.push('excluded');
            } else {
                failed++;
                bars.push('failed');
            }
            dur += Number(r.duration || 0);
            times.push(Number(r.createdAt) || 0);
        }
        const total = arr.length;
        const base = success + failed;
        models[alias] = {
            total,
            successRate: base > 0 ? Number((success / base * 100).toFixed(1)) : null,
            excluded,
            avgDuration: total > 0 ? Number((dur / total).toFixed(3)) : 0,
            lastSuccessAt: lastSuccess,
            bars,
            times,
        };
    }
    return { updatedAt: Date.now(), models };
}

// ─────────────────────────────────────────────────────────────
// Stats
// ─────────────────────────────────────────────────────────────

function rangeWindow(range) {
    const n = new Date();
    const startOfDay = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    if (range === 'today') {
        return { range, start: startOfDay, end: now(), prevStart: startOfDay - 86400000, prevEnd: startOfDay, bucket: 'hour' };
    }
    if (range === 'week') {
        return { range, start: startOfDay - 6 * 86400000, end: now(), prevStart: startOfDay - 13 * 86400000, prevEnd: startOfDay - 6 * 86400000, bucket: 'day' };
    }
    if (range === 'year') {
        const start = new Date(n.getFullYear(), n.getMonth() - 11, 1).getTime();
        const prevStart = new Date(n.getFullYear(), n.getMonth() - 23, 1).getTime();
        const prevEnd = start;
        return { range, start, end: now(), prevStart, prevEnd, bucket: 'month' };
    }
    return { range: 'month', start: startOfDay - 29 * 86400000, end: now(), prevStart: startOfDay - 59 * 86400000, prevEnd: startOfDay - 29 * 86400000, bucket: 'day' };
}

function bucketLabels(win) {
    const out = [];
    if (win.bucket === 'hour') {
        for (let h = 0; h < 24; h++) out.push({ label: `${String(h).padStart(2, '0')}:00`, start: new Date(new Date(win.start).getFullYear(), new Date(win.start).getMonth(), new Date(win.start).getDate(), h, 0, 0).getTime() });
    } else if (win.bucket === 'month') {
        for (let i = 11; i >= 0; i--) {
            const d = new Date();
            const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
            out.push({ label: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`, start: m.getTime() });
        }
    } else {
        const days = win.range === 'week' ? 7 : 30;
        for (let i = days - 1; i >= 0; i--) {
            const d = new Date(Date.now() - i * 86400000);
            const s = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
            out.push({ label: `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, start: s });
        }
    }
    return out;
}

function bucketIndex(ts, win, labels) {
    let idx = 0;
    for (let i = 0; i < labels.length; i++) {
        if (ts >= labels[i].start) idx = i; else break;
    }
    return idx;
}

async function getUserDashboardStats(userId, range = 'month') {
    const win = rangeWindow(String(range || 'month').toLowerCase());
    const since = Math.min(win.prevStart, win.start);
    const rows = await all(
        `SELECT model, status, cost, createdAt FROM api_logs
          WHERE userId = ? AND createdAt >= ?
          ORDER BY createdAt ASC`,
        [String(userId), since]
    );

    const SUCCESS = new Set(['success', 'succeeded', 'completed', 'partial_success']);
    const RUNNING = new Set(['pending', 'running', 'queued', 'in_progress', 'processing']);
    const isSuccess = r => SUCCESS.has(String(r.status || '').toLowerCase());
    const isRunning = r => RUNNING.has(String(r.status || '').toLowerCase());

    const current = rows.filter(r => Number(r.createdAt) >= win.start);
    const prev = rows.filter(r => Number(r.createdAt) >= win.prevStart && Number(r.createdAt) < win.prevEnd);

    let success = 0, failed = 0, running = 0, cost = 0;
    for (const r of current) {
        if (isSuccess(r)) success++;
        else if (isRunning(r)) running++;
        else failed++;
        cost += Number(r.cost || 0);
    }
    let prevCost = 0;
    for (const r of prev) prevCost += Number(r.cost || 0);
    const healthBase = success + failed;

    const labels = bucketLabels(win);
    const series = labels.map(l => ({ label: l.label, calls: 0, success: 0, failed: 0, cost: 0 }));
    for (const r of current) {
        const idx = bucketIndex(Number(r.createdAt), win, labels);
        const b = series[idx];
        if (!b) continue;
        b.calls++;
        if (isSuccess(r)) b.success++;
        else if (!isRunning(r)) b.failed++;
        b.cost += Number(r.cost || 0);
    }
    for (const b of series) b.cost = Number(b.cost.toFixed(6));

    // Previous-period series aligned to the current buckets (dashed line).
    const n = Math.max(1, labels.length);
    const sliceMs = (win.prevEnd - win.prevStart) / n;
    const prevSeries = labels.map(l => ({ label: l.label, calls: 0, success: 0, failed: 0, cost: 0 }));
    for (const r of prev) {
        let idx = Math.floor((Number(r.createdAt) - win.prevStart) / sliceMs);
        if (idx < 0) idx = 0;
        if (idx >= n) idx = n - 1;
        const b = prevSeries[idx];
        b.calls++;
        if (isSuccess(r)) b.success++;
        else if (!isRunning(r)) b.failed++;
        b.cost += Number(r.cost || 0);
    }
    for (const b of prevSeries) b.cost = Number(b.cost.toFixed(6));
    const prevCostSeries = prevSeries.map(x => x.cost);

    const byModel = new Map();
    for (const r of current) {
        const m = String(r.model || 'unknown');
        byModel.set(m, (byModel.get(m) || 0) + 1);
    }
    const sorted = Array.from(byModel.entries()).sort((a, b) => b[1] - a[1]);
    const totalCalls = current.length;
    const models = sorted.slice(0, 6).map(([name, calls]) => ({
        name, calls, percent: totalCalls ? Number((calls / totalCalls * 100).toFixed(1)) : 0,
    }));

    return {
        range: win.range,
        startAt: win.start,
        endAt: win.end,
        totals: {
            calls: totalCalls,
            success, failed, running,
            cost: Number(cost.toFixed(6)),
            successRate: healthBase > 0 ? Number((success / healthBase * 100).toFixed(1)) : null,
            prevCalls: prev.length,
            prevCost: Number(prevCost.toFixed(6)),
        },
        series,
        prevSeries,
        prevCostSeries,
        models,
    };
}

async function getAdminDashboard(range = 'month') {
    const win = rangeWindow(String(range || 'month').toLowerCase());
    const overview = await getAdminOverview();

    const newUsersCurrent = await get('SELECT COUNT(*) c FROM users WHERE createdAt >= ?', [win.start]).catch(() => ({ c: 0 }));
    const newUsersPrev = await get('SELECT COUNT(*) c FROM users WHERE createdAt >= ? AND createdAt < ?', [win.prevStart, win.prevEnd]).catch(() => ({ c: 0 }));
    const rechargeCurrent = await get(`SELECT COALESCE(SUM(amount),0) s FROM billing_history WHERE type = 'recharge' AND createdAt >= ?`, [win.start]).catch(() => ({ s: 0 }));
    const rechargePrev = await get(`SELECT COALESCE(SUM(amount),0) s FROM billing_history WHERE type = 'recharge' AND createdAt >= ? AND createdAt < ?`, [win.prevStart, win.prevEnd]).catch(() => ({ s: 0 }));

    const currentRows = await all(
        `SELECT id, userId, model, cost, station_cost, station_addon, status, createdAt, station_request_id, tokens
           FROM api_logs WHERE createdAt >= ? ORDER BY createdAt ASC`,
        [win.start]
    ).catch(() => []);
    const prevRows = await all(
        `SELECT id, userId, model, cost, station_cost, station_addon, status, createdAt, station_request_id, tokens
           FROM api_logs WHERE createdAt >= ? AND createdAt < ? ORDER BY createdAt ASC`,
        [win.prevStart, win.prevEnd]
    ).catch(() => []);

    const labels = bucketLabels(win);
    const series = labels.map(l => ({ label: l.label, calls: 0, cost: 0 }));
    for (const r of currentRows) {
        const idx = bucketIndex(Number(r.createdAt), win, labels);
        const b = series[idx];
        if (!b) continue;
        b.calls++;
        b.cost += Number(r.cost || 0);
    }
    for (const b of series) b.cost = Number(b.cost.toFixed(6));

    // Previous period, split into the same number of slices for the dashed line.
    const n = Math.max(1, labels.length);
    const sliceMs = (win.prevEnd - win.prevStart) / n;
    const prevSeries = labels.map(() => ({ calls: 0, cost: 0 }));
    for (const r of prevRows) {
        let idx = Math.floor((Number(r.createdAt) - win.prevStart) / sliceMs);
        if (idx < 0) idx = 0;
        if (idx >= n) idx = n - 1;
        prevSeries[idx].calls++;
        prevSeries[idx].cost += Number(r.cost || 0);
    }
    for (const b of prevSeries) b.cost = Number(b.cost.toFixed(6));

    // Channel breakdown by model category (from the synced master catalog).
    const CATEGORY_NAMES = {
        chat: '文本对话', image: '图片生成', video: '视频生成', audio: '音频',
        music: '音乐', embedding: '向量', rerank: '重排', enhance: '画质增强',
        tool: '工具', other: '其他',
    };
    let catalog = [];
    try { catalog = JSON.parse(await loadConfigFromDB('station_catalog', '[]')) || []; } catch (_) { catalog = []; }
    const catByAlias = new Map();
    for (const m of catalog) {
        const alias = String(m.alias || m.model || '');
        if (alias) catByAlias.set(alias, String(m.category || 'other'));
    }
    const chMap = new Map();
    for (const r of currentRows) {
        const cat = catByAlias.get(String(r.model || '')) || 'other';
        const item = chMap.get(cat) || { category: cat, calls: 0, amount: 0 };
        item.calls++;
        item.amount += Number(r.cost || 0);
        chMap.set(cat, item);
    }
    const chList = Array.from(chMap.values());
    const totalAmount = chList.reduce((s, x) => s + x.amount, 0);
    const channels = chList
        .sort((a, b) => b.amount - a.amount || b.calls - a.calls)
        .slice(0, 6)
        .map(x => ({
            category: x.category,
            name: CATEGORY_NAMES[x.category] || x.category || '其他',
            calls: x.calls,
            amount: Number(x.amount.toFixed(6)),
            percent: totalAmount > 0 ? Number((x.amount / totalAmount * 100).toFixed(1)) : 0,
        }));

    const recent = currentRows.slice().reverse().slice(0, 10);
    const orders = recent.slice(0, 8).map(r => ({
        id: r.station_request_id || ('LOG-' + r.id),
        orderNo: r.station_request_id ? r.station_request_id.slice(-10).toUpperCase() : ('LOG-' + r.id),
        customer: String(r.userId || ''),
        model: String(r.model || ''),
        amount: Number(r.cost || 0),
        status: String(r.status || ''),
        createdAt: Number(r.createdAt || 0),
    }));
    const activity = recent.slice(0, 7).map(r => ({
        id: r.id,
        customer: String(r.userId || ''),
        model: String(r.model || ''),
        amount: Number(r.cost || 0),
        status: String(r.status || ''),
        createdAt: Number(r.createdAt || 0),
    }));

    // Goals are configured by the admin (not hard-coded sample data).
    const monthCost = currentRows.reduce((s, r) => s + Number(r.cost || 0), 0);
    const goalRevenue = Number(await loadConfigFromDB('goal_month_revenue', '5000')) || 0;
    const goalCalls = Number(await loadConfigFromDB('goal_month_calls', '10000')) || 0;
    const goalUsers = Number(await loadConfigFromDB('goal_month_users', '100')) || 0;
    const newUsersCur = Number(newUsersCurrent && newUsersCurrent.c || 0);
    const newUsersPrevN = Number(newUsersPrev && newUsersPrev.c || 0);
    const rechargeCur = Number(rechargeCurrent && rechargeCurrent.s || 0);
    const rechargePrevN = Number(rechargePrev && rechargePrev.s || 0);
    const goals = [
        { key: 'revenue', name: '本期消费目标', current: Number(monthCost.toFixed(4)), target: goalRevenue, unit: '元' },
        { key: 'calls', name: '本期调用目标', current: currentRows.length, target: goalCalls, unit: '次' },
        { key: 'users', name: '新增用户目标', current: newUsersCur, target: goalUsers, unit: '人' },
    ];

    return {
        range: win.range,
        startAt: win.start,
        endAt: win.end,
        hasData: currentRows.length > 0 || overview.userCount > 0 || overview.totalRecharge > 0,
        overview,
        series,
        prevSeries,
        channels,
        orders,
        activity,
        goals,
        trends: {
            newUsersCurrent: newUsersCur,
            newUsersPrev: newUsersPrevN,
            rechargeCurrent: rechargeCur,
            rechargePrev: rechargePrevN,
        },
        updatedAt: Date.now(),
    };
}

async function getAdminOverview() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const dayStart = startOfDay.getTime();

    const [users, todayLogs, totalLogs, revenue, todayCost, config] = await Promise.all([
        get('SELECT COUNT(*) AS c FROM users'),
        get(`SELECT COUNT(*) AS calls, COALESCE(SUM(cost),0) AS cost FROM api_logs WHERE createdAt >= ?`, [dayStart]),
        get(`SELECT COUNT(*) AS calls FROM api_logs`),
        get(`SELECT COALESCE(SUM(amount),0) AS s FROM billing_history WHERE type = 'recharge'`),
        get(`SELECT COALESCE(SUM(cost),0) AS s FROM api_logs WHERE createdAt >= ? AND status = 'success'`, [dayStart]),
        get(`SELECT COUNT(*) AS c FROM system_configs`),
    ]);

    return {
        userCount: Number(users && users.c || 0),
        todayCalls: Number(todayLogs && todayLogs.calls || 0),
        todayCost: Number(todayCost && todayCost.s || 0),
        totalCalls: Number(totalLogs && totalLogs.calls || 0),
        totalRecharge: Number(revenue && revenue.s || 0),
        configCount: Number(config && config.c || 0),
        stationId: process.env.STATION_ID || '',
        lastSyncAt: Number(await loadConfigFromDB('station_last_sync_at', '0')) || 0,
        catalogAt: Number(await loadConfigFromDB('station_catalog_at', '0')) || 0,
        docsAt: Number(await loadConfigFromDB('station_docs_synced_at', '0')) || 0,
    };
}

async function listLogs({ keyword = '', model = '', status = '', page = 1, pageSize = 50 } = {}) {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const ps = Math.max(1, Math.min(200, parseInt(pageSize, 10) || 50));
    const conds = [];
    const params = [];
    if (keyword) { conds.push('(userId LIKE ? OR station_request_id LIKE ?)'); params.push(`%${keyword}%`, `%${keyword}%`); }
    if (model) { conds.push('model = ?'); params.push(model); }
    if (status) { conds.push('status = ?'); params.push(status); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const totalRow = await get(`SELECT COUNT(*) AS c FROM api_logs ${where}`, params);
    const rows = await all(
        `SELECT id, userId, model, tokens, cost, station_cost, station_addon, status, createdAt,
                duration, error_msg, station_request_id
           FROM api_logs ${where}
          ORDER BY id DESC LIMIT ? OFFSET ?`,
        [...params, ps, (p - 1) * ps]
    );
    return { logs: rows, total: Number(totalRow && totalRow.c || 0), page: p, pageSize: ps };
}

async function listBilling({ keyword = '', type = '', page = 1, pageSize = 50 } = {}) {
    const p = Math.max(1, parseInt(page, 10) || 1);
    const ps = Math.max(1, Math.min(200, parseInt(pageSize, 10) || 50));
    const conds = [];
    const params = [];
    if (keyword) { conds.push('userId LIKE ?'); params.push(`%${keyword}%`); }
    if (type) { conds.push('type = ?'); params.push(type); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const totalRow = await get(`SELECT COUNT(*) AS c FROM billing_history ${where}`, params);
    const rows = await all(
        `SELECT id, userId, type, amount, balance_before, balance_after, description, operator, channel, createdAt, model
           FROM billing_history ${where}
          ORDER BY id DESC LIMIT ? OFFSET ?`,
        [...params, ps, (p - 1) * ps]
    );
    // Fallback for rows created before the model column existed
    for (const r of rows) {
        if (!r.model && r.type === 'deduct' && /^分站调用:\s*/.test(String(r.description || ''))) {
            r.model = String(r.description).replace(/^分站调用:\s*/, '').replace(/\s*\[含加价.*$/, '').trim();
        }
    }
    return { records: rows, total: Number(totalRow && totalRow.c || 0), page: p, pageSize: ps };
}

// ─────────────────────────────────────────────────────────────
// Orders / recharge
// ─────────────────────────────────────────────────────────────

async function createOrder(orderId, userId, amount) {
    await run(
        'INSERT INTO orders (orderId, userId, amount, status, createdAt) VALUES (?, ?, ?, ?, ?)',
        [orderId, userId, Number(amount), 'pending', now()]
    );
}

async function getOrder(orderId) {
    return get('SELECT * FROM orders WHERE orderId = ?', [orderId]);
}

async function closeOrder(orderId, status = 'closed') {
    const order = await get('SELECT status FROM orders WHERE orderId = ?', [orderId]);
    if (!order || String(order.status) !== 'pending') return false;
    await run('UPDATE orders SET status = ? WHERE orderId = ?', [String(status), orderId]);
    return true;
}

async function getPendingOrdersSince(since, limit = 20) {
    return all(
        `SELECT * FROM orders WHERE status = 'pending' AND createdAt >= ?
          ORDER BY createdAt ASC LIMIT ?`,
        [Number(since) || 0, Math.max(1, Number(limit) || 20)]
    );
}

async function completeOrder(orderId, opts = {}) {
    return tx(async () => {
        const order = await get('SELECT * FROM orders WHERE orderId = ?', [orderId]);
        if (!order) return false;
        if (String(order.status) === 'success') return false;
        const claimed = await run(
            `UPDATE orders SET status = 'success' WHERE orderId = ? AND status = 'pending'`,
            [orderId]
        );
        if (!claimed || !(Number(claimed.changes || 0) > 0)) return false;
        const before = await get('SELECT balance FROM users WHERE userId = ?', [order.userId]);
        if (!before) return false;
        const balanceBefore = Number(before.balance || 0);
        const balanceAfter = Number((balanceBefore + Number(order.amount || 0)).toFixed(8));
        await run('UPDATE users SET balance = ? WHERE userId = ?', [balanceAfter, order.userId]);
        await run(
            `INSERT INTO billing_history (userId, orderId, type, amount, balance_before, balance_after,
                 description, operator, transaction_id, channel, meta, createdAt)
             VALUES (?, ?, 'recharge', ?, ?, ?, '微信充值', ?, ?, 'wechat', ?, ?)`,
            [order.userId, orderId, Number(order.amount || 0), balanceBefore, balanceAfter,
             opts.operator || 'wechat', opts.transactionId || '', opts.meta ? JSON.stringify(opts.meta) : '', now()]
        );
        return true;
    });
}

async function recordBillingRecharge(orderId, userId, amount, balanceBefore, balanceAfter, opts = {}) {
    await run(
        `INSERT INTO billing_history (userId, orderId, type, amount, balance_before, balance_after,
             description, operator, transaction_id, channel, meta, createdAt)
         VALUES (?, ?, 'recharge', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, orderId, Number(amount), Number(balanceBefore), Number(balanceAfter),
         opts.description || '充值', opts.operator || '', opts.transactionId || '',
         opts.channel || '', opts.meta ? JSON.stringify(opts.meta) : '', now()]
    );
}

// ─────────────────────────────────────────────────────────────
// Balance alerts
// ─────────────────────────────────────────────────────────────

async function saveBalanceAlert(userId, email, threshold) {
    const existing = await getBalanceAlertByUserId(userId);
    if (existing) {
        await run(
            `UPDATE balance_alerts SET email = ?, threshold = ?, enabled = 1, updatedAt = ?
              WHERE userId = ?`,
            [email, Number(threshold), now(), userId]
        );
        return { updated: true };
    }
    await run(
        `INSERT INTO balance_alerts (userId, email, threshold, sentCount, lastSentDate,
             createdAt, updatedAt, enabled, notify_email, notify_site, last_updated)
         VALUES (?, ?, ?, 0, '', ?, ?, 1, 1, 1, ?)`,
        [userId, email, Number(threshold), now(), now(), now()]
    );
    return { updated: false };
}

async function getBalanceAlertByUserId(userId) {
    return get('SELECT * FROM balance_alerts WHERE userId = ? ORDER BY id DESC LIMIT 1', [userId]);
}

async function updateBalanceAlert(alertId) {
    await run('UPDATE balance_alerts SET sentCount = COALESCE(sentCount,0)+1, lastSentDate = ?, updatedAt = ? WHERE id = ?',
        [new Date().toISOString().slice(0, 10), now(), alertId]);
}

async function deleteBalanceAlert(userId) {
    await run('DELETE FROM balance_alerts WHERE userId = ?', [userId]);
}

module.exports = {
    initDB,
    getDb,
    get, all, run, exec, tx,
    loadConfigFromDB, setConfig, getConfigs,
    saveVerificationCode, registerNewUser, verifyUserPassword, updateUserPassword,
    saveApiKeyVerificationCode, deleteApiKeyVerificationCode, verifyApiKeyVerificationCode,
    saveResetPasswordCode, deleteResetPasswordCode, verifyResetPasswordCode,
    getUserProfile, generateNewApiKey, deleteApiKey, getUserRecord, getUserById, getUserBalance,
    verifyAdminPassword, setAdminPassword,
    listUsers, getUserDetail, adjustUserBalance, setUserDisabled, resetUserPassword, setUserPricingExempt, deleteUser,
    getEndpoints, getModelPricing, getStationCatalog, collectStationModels,
    applyStationUsage, getUserLogsPaginated, getUserBillingPaginated,
    getUserCostSummary, getUserLogPrompt, getModelHealth,
    getUserDashboardStats, getAdminOverview, getAdminDashboard, listLogs, listBilling,
    createOrder, getOrder, closeOrder, getPendingOrdersSince, completeOrder, recordBillingRecharge,
    saveBalanceAlert, getBalanceAlertByUserId, updateBalanceAlert, deleteBalanceAlert,
    isBcryptHash,
};
