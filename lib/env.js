/**
 * 统一 .env 读取与站点配置（2026-12-09）
 *
 * 背景：代码/脚本里曾硬编码站点域名、服务器 IP、部署目录等值，换域名或换服务器必须全局搜改，容易漏。
 * 现在统一从项目根目录 `.env` 读取：
 *
 *   BASE_URL    站点对外访问地址（可写裸域名 `api.example.com` 或完整 `https://api.example.com`）
 *   APP_DIR     服务器部署目录（/www/wwwroot/...）
 *   SERVER_IP   部署目标服务器 IP
 *   SERVER_PORT 部署目标 SSH 端口
 *   NODE_PORT   本机 Node 监听端口（默认 3550）
 *
 * 说明：
 *   - 只做极简 KEY=VALUE 解析，不引入 dotenv 依赖；
 *   - process.env 中已存在的同名变量优先（便于 systemd / PM2 / shell 覆盖）；
 *   - 读取结果缓存，进程内只解析一次。
 */

const fs = require('fs');
const path = require('path');

const ENV_PATH = path.join(__dirname, '..', '.env');

let _loaded = false;
let _cache = {};

function parseEnvFile(text) {
    const out = {};
    for (const line of String(text || '').split(/\r?\n/)) {
        const s = line.trim();
        if (!s || s.startsWith('#')) continue;
        const eq = s.indexOf('=');
        if (eq <= 0) continue;
        const key = s.slice(0, eq).trim();
        let val = s.slice(eq + 1).trim();
        if (val.length >= 2
            && ((val.startsWith('"') && val.endsWith('"'))
                || (val.startsWith("'") && val.endsWith("'")))) {
            val = val.slice(1, -1);
        }
        if (key) out[key] = val;
    }
    return out;
}

function loadEnv() {
    if (_loaded) return;
    _loaded = true;
    try {
        if (fs.existsSync(ENV_PATH)) {
            _cache = parseEnvFile(fs.readFileSync(ENV_PATH, 'utf8'));
        }
    } catch (_) {
        _cache = {};
    }
    // 不覆盖已有 process.env（shell / PM2 / systemd 注入优先）
    for (const [key, val] of Object.entries(_cache)) {
        if (process.env[key] === undefined) process.env[key] = val;
    }
    // NODE_PORT 是统一配置项；server.js 读 PORT，这里做一次兼容映射
    if (process.env.PORT === undefined
        && process.env.NODE_PORT !== undefined
        && String(process.env.NODE_PORT).trim() !== '') {
        process.env.PORT = String(process.env.NODE_PORT).trim();
    }
}

/** 读取环境变量（自动加载 .env），空值返回 fallback */
function getEnv(key, fallback = '') {
    loadEnv();
    const v = process.env[key];
    if (v === undefined || v === null || String(v).trim() === '') return fallback;
    return String(v).trim();
}

function getEnvInt(key, fallback = 0) {
    const n = Number(getEnv(key, ''));
    return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** 站点完整地址（含协议，无尾部斜杠），如 https://api.example.com */
function getBaseUrl() {
    const raw = getEnv('BASE_URL', '');
    if (!raw) {
        const port = getEnvInt('NODE_PORT', getEnvInt('PORT', 3550));
        return `http://localhost:${port}`;
    }
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return withScheme.replace(/\/+$/, '');
}

/** 站点主机名（不含协议与路径），如 api.example.com */
function getBaseHost() {
    const raw = getEnv('BASE_URL', '');
    if (!raw) return 'localhost';
    return String(raw)
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, '')
        .trim();
}

/** 服务器部署目录 */
function getAppDir() {
    return getEnv('APP_DIR', path.join(__dirname, '..'));
}

/** 部署目标服务器 IP */
function getServerIp() {
    return getEnv('SERVER_IP', '');
}

/** 部署目标 SSH 端口 */
function getServerPort() {
    return getEnvInt('SERVER_PORT', 22);
}

/** 本机 Node 监听端口 */
function getNodePort() {
    return getEnvInt('NODE_PORT', getEnvInt('PORT', 3550));
}

module.exports = {
    ENV_PATH,
    loadEnv,
    getEnv,
    getEnvInt,
    getBaseUrl,
    getBaseHost,
    getAppDir,
    getServerIp,
    getServerPort,
    getNodePort,
};
