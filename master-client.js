/**
 * Sub-station <-> master station client.
 *
 * Reads the upstream address / API key from local system_configs first
 * (editable in Sub Admin -> 系统配置 -> 主站对接), and falls back to the
 * legacy .env values (MASTER_BASE_URL / STATION_ID / STATION_KEY) when the
 * corresponding DB rows have never been written.
 */
'use strict';

const db = require('./db');
const env = require('./lib/env');
const upstream = require('./lib/upstream-client');

const CFG_KEYS = {
    baseUrl: 'master_base_url',
    apiKey: 'master_api_key',
    stationId: 'master_station_id',
};

function normalizeBaseUrl(v) {
    let s = String(v || '').trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    return s.replace(/\/+$/, '');
}

function envDefaults() {
    env.loadEnv();
    return {
        master_base_url: normalizeBaseUrl(process.env.MASTER_BASE_URL || ''),
        master_api_key: String(process.env.STATION_KEY || '').trim(),
        master_station_id: String(process.env.STATION_ID || '').trim(),
    };
}

async function getConfig() {
    env.loadEnv();
    let rows = [];
    try { rows = await db.getConfigs() || []; } catch (_) { rows = []; }
    const map = new Map(rows.map(r => [r.key, r.value]));
    const pick = (cfgKey, envKey) => {
        if (map.has(cfgKey)) return String(map.get(cfgKey) == null ? '' : map.get(cfgKey)).trim();
        return String(process.env[envKey] || '').trim();
    };
    const baseUrl = normalizeBaseUrl(pick(CFG_KEYS.baseUrl, 'MASTER_BASE_URL'));
    const apiKey = pick(CFG_KEYS.apiKey, 'STATION_KEY');
    const stationId = pick(CFG_KEYS.stationId, 'STATION_ID');
    return {
        baseUrl,
        apiKey,
        stationId,
        configured: !!(baseUrl && apiKey),
        keyPrefix: apiKey ? apiKey.slice(0, 12) + '…' : '',
    };
}

async function saveConfig(values, updatedBy = 'admin') {
    const out = {};
    if (values.baseUrl !== undefined) out[CFG_KEYS.baseUrl] = normalizeBaseUrl(values.baseUrl);
    if (values.apiKey !== undefined) out[CFG_KEYS.apiKey] = String(values.apiKey || '').trim();
    if (values.stationId !== undefined) out[CFG_KEYS.stationId] = String(values.stationId || '').trim();
    for (const [k, v] of Object.entries(out)) {
        await db.setConfig(k, v, 'string', updatedBy);
    }
    return out;
}

function buildError(data, text, status) {
    const raw = data && data.error && (data.error.message || data.error);
    let msg = raw || text || ('HTTP ' + status);
    if (typeof msg !== 'string') msg = JSON.stringify(msg);
    const err = new Error(msg);
    err.status = status;
    err.code = data && data.error && data.error.type;
    return err;
}

async function masterRequest(pathname, { method = 'GET', body, timeout = 30000, cfg } = {}) {
    const c = cfg || await getConfig();
    if (!c.baseUrl || !c.apiKey) {
        const err = new Error('尚未配置主站地址或主站 API 密钥');
        err.code = 'not_configured';
        throw err;
    }
    const url = c.baseUrl + pathname;
    const headers = {
        Authorization: `Bearer ${c.apiKey}`,
        Accept: 'application/json',
    };
    let payload;
    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
    }
    let res;
    try {
        res = await upstream.requestBuffer(url, {
            method,
            headers,
            body: payload,
            timeout: Math.max(3000, Math.min(Number(timeout) || 30000, 15000)),
            maxAttempts: method === 'GET' || method === 'HEAD' ? 4 : 3,
        });
    } catch (e) {
        const err = new Error('无法连接主站：' + (e && e.message ? e.message : '网络错误'));
        err.code = 'network_error';
        throw err;
    }
    let data = null;
    try { data = JSON.parse(res.text); } catch (_) { data = null; }
    if (res.status < 200 || res.status >= 300) throw buildError(data, res.text.slice(0, 200), res.status);
    return data || {};
}

async function publicRequest(baseUrl, pathname, { method = 'POST', body, timeout = 30000 } = {}) {
    const base = normalizeBaseUrl(baseUrl);
    if (!base) throw new Error('请填写主站地址');
    const url = base + pathname;
    const headers = { Accept: 'application/json' };
    let payload;
    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
    }
    let res;
    try {
        res = await upstream.requestBuffer(url, {
            method,
            headers,
            body: payload,
            timeout: Math.max(3000, Math.min(Number(timeout) || 30000, 15000)),
            maxAttempts: method === 'GET' || method === 'HEAD' ? 4 : 3,
        });
    } catch (e) {
        const err = new Error('无法连接主站：' + (e && e.message ? e.message : '网络错误'));
        err.code = 'network_error';
        throw err;
    }
    let data = null;
    try { data = JSON.parse(res.text); } catch (_) { data = null; }
    if (res.status < 200 || res.status >= 300) throw buildError(data, res.text.slice(0, 200), res.status);
    return data || {};
}

/**
 * 校验当前主站密钥并返回主站状态；顺带自动补全 stationId（手动只填写密钥时）。
 */
async function testConnection({ persist = true } = {}) {
    const cfg = await getConfig();
    if (!cfg.configured) {
        const err = new Error('尚未配置主站地址或主站 API 密钥');
        err.code = 'not_configured';
        throw err;
    }
    const data = await masterRequest('/station/v1/status', { cfg });
    const resolvedStationId = (data && data.station && data.station.id) ? String(data.station.id) : '';
    if (persist && resolvedStationId && resolvedStationId !== cfg.stationId) {
        try { await db.setConfig(CFG_KEYS.stationId, resolvedStationId, 'string', 'system'); } catch (_) {}
        cfg.stationId = resolvedStationId;
    }
    return { cfg, data };
}

/**
 * 确保 stationId 已解析（用于 /v1 转发与同步请求头）。
 */
async function resolveActiveConfig() {
    const cfg = await getConfig();
    if (!cfg.configured) return cfg;
    if (!cfg.stationId) {
        try {
            const { data } = await testConnection({ persist: true });
            cfg.stationId = (data && data.station && data.station.id) ? String(data.station.id) : cfg.stationId;
        } catch (_) {}
    }
    return cfg;
}

/**
 * 从主站自助申请一个全新的分站密钥（同时创建归属账户）。
 */
async function applyNew({ baseUrl, name, domain, remark } = {}) {
    const base = normalizeBaseUrl(baseUrl);
    const data = await publicRequest(base, '/station/v1/apply', {
        method: 'POST',
        body: {
            name: String(name || '').trim() || '分站',
            domain: String(domain || '').trim(),
            remark: String(remark || '').trim(),
        },
    });
    const stationKey = data.stationKey || data.key || '';
    if (!data.stationId || !stationKey) throw new Error('主站未返回有效的分站密钥');
    return { baseUrl: base, stationId: String(data.stationId), apiKey: String(stationKey), raw: data };
}

/**
 * 用当前密钥向主站轮换出一把新密钥。
 */
async function rotateKey() {
    const cfg = await getConfig();
    const data = await masterRequest('/station/v1/key/rotate', { method: 'POST', body: {}, cfg });
    const stationKey = data.stationKey || data.key || '';
    if (!stationKey) throw new Error('主站未返回新的分站密钥');
    return { baseUrl: cfg.baseUrl, stationId: String(data.stationId || cfg.stationId), apiKey: String(stationKey), raw: data };
}

function triggerSync() {
    setImmediate(async () => {
        try {
            const sync = require('./sync');
            await sync.syncCatalogNow();
            await sync.syncUsageNow();
        } catch (e) {
            console.warn('[master-client] 自动同步失败:', e.message);
        }
    });
}

module.exports = {
    CFG_KEYS,
    normalizeBaseUrl,
    envDefaults,
    getConfig,
    saveConfig,
    masterRequest,
    publicRequest,
    testConnection,
    resolveActiveConfig,
    applyNew,
    rotateKey,
    triggerSync,
};
