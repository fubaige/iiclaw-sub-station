/**
 * Sub-station background sync.
 *
 * - Pulls master usage every STATION_SYNC_INTERVAL_MS (default 5s) and settles
 *   local logs/billing with the local markup.
 * - Pulls the master model catalog every 5 minutes so new models appear
 *   automatically (local markup `fixedCost` is preserved).
 * - Pulls the master public docs every 6 hours so documentation stays current.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const db = require('./db');
const masterClient = require('./master-client');
const upstream = require('./lib/upstream-client');
const { sanitizeModelDescription, sanitizeModelName } = require('./lib/sanitize');

function env(name, fallback = '') {
    const v = process.env[name];
    return (v === undefined || v === null || String(v).trim() === '') ? fallback : String(v).trim();
}

async function getMasterCreds(requireKey = true) {
    const cfg = await masterClient.getConfig();
    if (!cfg.baseUrl || (requireKey && !cfg.apiKey)) {
        throw new Error('未配置主站地址 / 主站 API 密钥');
    }
    return cfg;
}

let _started = false;
let _usageRunning = false;
let _catalogRunning = false;
let _docsRunning = false;
let _versionChecking = false;
let _docsVersionChecking = false;
let _notifyRunning = false;
let _notifyLastAttempt = 0;
const DEFAULT_DOCS_FILES = ['index.html', 'playground.js', 'playground.css', 'dark-tech-docs.css'];

async function fetchJson(url, headers) {
    const res = await upstream.requestBuffer(url, {
        method: 'GET',
        headers,
        timeout: upstream.SYNC_TIMEOUT_MS,
        maxAttempts: upstream.SYNC_ATTEMPTS,
    });
    const text = res.text;
    let data = null;
    try { data = JSON.parse(text); } catch (_) { data = null; }
    if (res.status < 200 || res.status >= 300) {
        const msg = (data && data.error && (data.error.message || data.error)) || text.slice(0, 300) || `HTTP ${res.status}`;
        const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
        err.status = res.status;
        throw err;
    }
    return data;
}

async function syncUsageNow() {
    if (_usageRunning) return { skipped: true };
    _usageRunning = true;
    try {
        const cfg = await getMasterCreds(true);
        const masterBase = cfg.baseUrl.replace(/\/+$/, '');
        const stationKey = cfg.apiKey;

        let lastSyncAt = Number(await db.loadConfigFromDB('station_last_sync_at', '0')) || 0;
        let cursor = Number(await db.loadConfigFromDB('station_last_cursor', '0')) || 0;
        if (!lastSyncAt) lastSyncAt = Date.now() - 60 * 60 * 1000;
        const since = Math.max(0, lastSyncAt - 30 * 1000);
        const url = `${masterBase}/station/v1/usage?since=${encodeURIComponent(since)}&cursor=${encodeURIComponent(cursor)}&limit=1000`;
        const data = await fetchJson(url, { Authorization: `Bearer ${stationKey}` });
        const rows = (data && Array.isArray(data.data)) ? data.data : [];

        let settled = 0;
        for (const row of rows) {
            const requestId = String(row.request_id || '').trim();
            if (!requestId) continue;
            const log = await db.get(
                `SELECT id, userId, station_billing_done FROM api_logs
                  WHERE station_request_id = ? ORDER BY id DESC LIMIT 1`,
                [requestId]
            ).catch(() => null);
            if (!log) continue;
            try {
                const out = await db.applyStationUsage({
                    logId: log.id,
                    model: row.model,
                    masterCost: row.cost,
                    status: row.status,
                    tokens: row.tokens,
                    promptTokens: row.prompt_tokens,
                    completionTokens: row.completion_tokens,
                    totalTokens: row.total_tokens,
                    duration: row.duration,
                    resultUrl: row.result_url,
                    resultType: row.result_type,
                    taskId: row.task_id,
                    errorMsg: row.error_msg,
                });
                // The master repeats recently-updated rows for ~30s so status
                // changes are not missed; only count rows that were actually
                // charged to avoid noisy "settled" logs.
                if (out && Number(out.charged || 0) > 0) settled++;
            } catch (e) {
                console.warn(`[sync] 结算失败 request=${requestId}:`, e.message);
            }
        }

        await db.setConfig('station_last_sync_at', String(Date.now()), 'string');
        await db.setConfig('station_last_cursor', String((data && data.next_cursor) || cursor), 'string');
        if (settled > 0) console.log(`[sync] 结算 ${settled} 条主站用量`);
        return { rows: rows.length, settled };
    } finally {
        _usageRunning = false;
    }
}

async function syncCatalogNow() {
    if (_catalogRunning) return { skipped: true };
    _catalogRunning = true;
    try {
        const cfg = await getMasterCreds(true);
        const masterBase = cfg.baseUrl.replace(/\/+$/, '');
        const stationKey = cfg.apiKey;

        const data = await fetchJson(`${masterBase}/station/v1/catalog`, { Authorization: `Bearer ${stationKey}` });
        const models = (data && Array.isArray(data.models)) ? data.models : [];
        const disabledModels = (data && Array.isArray(data.disabled_models)) ? data.disabled_models.map(String) : [];
        const hiddenModels = (data && Array.isArray(data.hidden_models)) ? data.hidden_models.map(String) : [];
        const disabledSet = new Set(disabledModels);
        const visibleAliases = new Set(models.map(m => String(m && (m.alias || m.model) || '').trim()).filter(Boolean));

        let localEps = [];
        try { localEps = JSON.parse(await db.loadConfigFromDB('model_endpoints', '[]')) || []; } catch (_) { localEps = []; }
        const byAlias = new Map(localEps.map(e => [String(e.alias || ''), e]));

        for (const m of models) {
            const alias = String(m.alias || m.model || '').trim();
            if (!alias) continue;
            // White-label: never persist upstream interface names in descriptions.
            m.description = sanitizeModelDescription(m.description);
            m.displayName = sanitizeModelName(m.displayName || m.name || '');
            m.name = sanitizeModelName(m.name || '');
            let ep = byAlias.get(alias);
            if (!ep) {
                ep = {
                    alias,
                    model: String(m.rawModel || m.model || alias),
                    endpointId: '',
                    basePrice: 0,
                    fixedCost: 0,
                    pricingType: 'per_request',
                    frontendVisible: 1,
                };
                localEps.push(ep);
                byAlias.set(alias, ep);
            }
            const ptype = String(m.pricingType || ep.pricingType || 'per_request');
            ep.model = String(m.rawModel || m.model || ep.model || alias);
            ep.rawModel = String(m.rawModel || m.model || alias);
            ep.endpoint = m.endpoint || ep.endpoint || '';
            ep.pricingType = ptype;
            // 明确以主站最新值为准（包括 0），避免价格下调/清零时保留旧值
            ep.basePrice = (m.displayPrice !== undefined && m.displayPrice !== null && m.displayPrice !== '')
                ? Number(m.displayPrice) || 0
                : Number(ep.basePrice || 0);
            ep.prepaidCost = (m.prepaidCost !== undefined && m.prepaidCost !== null && m.prepaidCost !== '')
                ? Number(m.prepaidCost) || 0
                : Number(ep.prepaidCost || 0);
            ep.category = m.category || ep.category || '';
            ep.description = m.description || ep.description || '';
            ep.displayName = m.displayName || ep.displayName || alias;
            ep.displayLabel = m.displayLabel || '';
            ep.note = m.note || '';
            ep.isEmbedding = !!(m.isEmbedding || m.category === 'embedding' || m.category === 'rerank');
            ep.isInputTokenPriced = !!m.isInputTokenPriced;
            ep.resolutionPricing = m.resolutionPricing || null;
            ep.tierPricing = m.tierPricing || null;
            ep.seedreamPricing = m.seedreamPricing || null;
            ep.deepseekPricing = m.deepseekPricing || null;
            // 2026-12-28：主站 DeepSeek 自由路由/分时段价格视图（当前路由渠道 × 高峰/空闲）
            ep.deepseekChannelPricing = m.deepseekChannelPricing || null;
            ep.upstreamPricing = false;
            ep.fixedCostExempt = Number(m.fixedCostExempt || 0) === 1 ? 1 : 0;
            ep.disabled = 0;
            ep.frontendVisible = 1;
            if (ptype === 'per_token') {
                ep.inputPrice = Number(m.inputPrice || 0) / 1000000;
                ep.outputPrice = Number(m.outputPrice || 0) / 1000000;
                // 2026-12-24：同步上下文缓存读取 / 写入价（元/M → 元/token），GLM / Claude 等模型
                ep.inputCachedPrice = Number(m.inputCachedPrice || 0) / 1000000;
                ep.inputCacheWritePrice = Number(m.inputCacheWritePrice || 0) / 1000000;
                // ★ 2026-12-30：GPT 6.3 Astra 长上下文档（> 272K）单价（元/M → 元/token）
                ep.longContextInputPrice = Number(m.longContextInputPrice || 0) / 1000000;
                ep.longContextInputCachedPrice = Number(m.longContextInputCachedPrice || 0) / 1000000;
                ep.longContextInputCacheWritePrice = Number(m.longContextInputCacheWritePrice || 0) / 1000000;
                ep.longContextOutputPrice = Number(m.longContextOutputPrice || 0) / 1000000;
                // ★ 2026-12-30：GPT 6.3 Astra 阶梯价格结构（标准 / 长上下文 × 输入/输出/缓存读取/缓存写入）
                ep.contextPricing = m.contextPricing || null;
            } else {
                ep.inputPrice = 0;
                ep.outputPrice = 0;
                ep.inputCachedPrice = 0;
                ep.inputCacheWritePrice = 0;
                ep.longContextInputPrice = 0;
                ep.longContextInputCachedPrice = 0;
                ep.longContextInputCacheWritePrice = 0;
                ep.longContextOutputPrice = 0;
                ep.contextPricing = null;
            }
            if (ep.fixedCost == null) ep.fixedCost = 0;
        }

        // 主站禁用 / 前端隐藏的模型：分站本地同步标记为禁用 + 隐藏
        for (const ep of localEps) {
            const a = String(ep && ep.alias || '').trim();
            if (!a) continue;
            const isDisabled = disabledSet.has(a);
            const isHidden = isDisabled || !visibleAliases.has(a);
            ep.disabled = isDisabled ? 1 : 0;
            ep.frontendVisible = isHidden ? 0 : 1;
        }

        const catalogVersion = String(
            (data && data.version !== undefined && data.version !== null && data.version !== '')
                ? data.version
                : ((data && data.updated_at) || '')
        );

        await db.setConfig('model_endpoints', JSON.stringify(localEps), 'json');
        await db.setConfig('station_catalog', JSON.stringify(models), 'json');
        await db.setConfig('station_models_disabled', JSON.stringify(disabledModels), 'json');
        await db.setConfig('station_models_hidden', JSON.stringify(hiddenModels), 'json');
        await db.setConfig('station_catalog_at', String(Date.now()), 'string');
        if (catalogVersion) await db.setConfig('station_catalog_version', catalogVersion, 'string');
        console.log(`[sync] 模型目录已同步: ${models.length} 个（本地 ${localEps.length} 条, version=${catalogVersion || '-'}）`);
        return { models: models.length, local: localEps.length, version: catalogVersion };
    } finally {
        _catalogRunning = false;
    }
}

const DOCS_SANITIZER_MARKER = '/*__SUB_WHITELABEL_DOCS__*/';

/**
 * The master docs contain upstream provider names in prose/headings. The sub
 * must white-label them, while keeping API paths inside <code>/<pre> intact.
 * This script is injected only into the sub's copy of the docs.
 */
function injectDocsSanitizer(html) {
    if (!html || html.includes(DOCS_SANITIZER_MARKER)) return html;
    const script = `<script>${DOCS_SANITIZER_MARKER}
(function(){
  var WORDS=['vxvxvx 官方接口','vxvxvx','AICost官方接口','AICost','星霸AI','星霸','智创聚合API','智创聚合','字节跳动AI','字节跳动','airandian.com','airandian','Airandian','阿里云百炼','百炼','RunningHub','runninghub','特价版api','特价版','DMC接口','DMC','lconai','LconAI','xingba','texpress','oiovideo','agnes-ai','agnes','qiyun','crunai','CrunAI','火山引擎','火山','volc','官方接口'];
  function clean(s){
    var t=String(s||'');
    for(var i=0;i<WORDS.length;i++){ if(WORDS[i]) t=t.split(WORDS[i]).join(''); }
    t=t.replace(/[（(]\\s*[）)]/g,'');
    t=t.replace(/\\s{2,}/g,' ').trim();
    return t;
  }
  function walk(node){
    if(!node) return;
    if(node.nodeType===3){
      var p=node.parentNode, tag=p&&p.tagName?p.tagName.toUpperCase():'';
      if(tag==='CODE'||tag==='PRE'||tag==='SCRIPT'||tag==='STYLE'||tag==='TEXTAREA') return;
      var v=node.nodeValue; if(!v) return;
      var nv=clean(v); if(nv!==v) node.nodeValue=nv;
      return;
    }
    if(node.nodeType!==1) return;
    var t=node.tagName;
    if(t==='CODE'||t==='PRE'||t==='SCRIPT'||t==='STYLE'||t==='TEXTAREA') return;
    for(var i=0;i<node.childNodes.length;i++) walk(node.childNodes[i]);
  }
  var scheduled=false;
  function run(){ if(scheduled) return; scheduled=true; setTimeout(function(){scheduled=false; walk(document.body);},30); }
  function boot(){ walk(document.body); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();
  try{ new MutationObserver(run).observe(document.documentElement,{childList:true,subtree:true}); }catch(e){}
})();
</script>`;
    return html.replace('</body>', script + '\n</body>');
}

async function fetchMasterDocsVersion(cfg) {
    const c = cfg || await getMasterCreds(true);
    const masterBase = c.baseUrl.replace(/\/+$/, '');
    return await fetchJson(`${masterBase}/station/v1/docs/version`, {
        Authorization: `Bearer ${c.apiKey}`,
    });
}

async function syncDocsNow(opts = {}) {
    if (_docsRunning) return { skipped: true };
    _docsRunning = true;
    try {
        const cfg = await getMasterCreds(false);
        const masterBase = cfg.baseUrl.replace(/\/+$/, '');

        const dir = path.join(__dirname, 'public', 'docs');
        fs.mkdirSync(dir, { recursive: true });
        let files = Array.isArray(opts.files) && opts.files.length ? opts.files.slice() : DEFAULT_DOCS_FILES.slice();
        let docsVersion = opts.version != null ? String(opts.version) : '';
        // 向主站获取最新文档文件清单（主站新增静态资源时无需改分站代码）
        if (cfg.apiKey) {
            try {
                const info = await fetchMasterDocsVersion(cfg);
                if (info && Array.isArray(info.files) && info.files.length) files = info.files.slice();
                if (info && info.version != null) docsVersion = String(info.version);
            } catch (_) { /* 版本接口不可用时使用默认文件清单 */ }
        }
        let updated = 0;

        for (const f of files) {
            const name = String(f || '').trim();
            // Only allow safe flat filenames: no path separators, no "..", whitelist chars
            if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/.test(name) || name.includes('..')) continue;
            const dest = path.resolve(dir, name);
            if (!dest.startsWith(path.resolve(dir) + path.sep)) continue;
            const res = await upstream.requestBuffer(`${masterBase}/docs/${encodeURIComponent(name)}?t=${Date.now()}`, {
                method: 'GET',
                timeout: 60000,
                maxAttempts: 3,
                maxBytes: 16 * 1024 * 1024,
            });
            if (res.status < 200 || res.status >= 300) throw new Error(`docs ${name} HTTP ${res.status}`);
            let text = res.text;
            if (name === 'index.html') {
                // 分站文档：品牌名直接使用数据库 brand_name（不额外拼接 API），标签页标题使用 site_title
                text = text.replace(
                    "document.querySelectorAll('[data-brand=\"title\"]').forEach(el => el.textContent = brandName + ' API');",
                    "document.querySelectorAll('[data-brand=\"title\"]').forEach(el => el.textContent = brandName); if (cfg && cfg.site_title) document.title = cfg.site_title;"
                );
                text = injectDocsSanitizer(text);
            }
            let old = '';
            try { old = fs.readFileSync(dest, 'utf8'); } catch (_) {}
            if (old !== text) {
                const tmp = dest + '.tmp';
                fs.writeFileSync(tmp, text);
                fs.renameSync(tmp, dest);
                updated++;
            }
        }

        await db.setConfig('station_docs_synced_at', String(Date.now()), 'string');
        if (docsVersion) await db.setConfig('station_docs_version', docsVersion, 'string');
        console.log(`[sync] 主站文档已同步: ${updated}/${files.length} 个文件更新` + (docsVersion ? `, version=${docsVersion.slice(0, 12)}` : ''));
        return { updated, files: files.length, version: docsVersion };
    } finally {
        _docsRunning = false;
    }
}

/**
 * Pull system notifications published on the master.
 * Cached in system_configs.station_notifications for the user console API.
 */
async function syncNotificationsNow() {
    if (_notifyRunning) return { skipped: true };
    // Avoid request storms when the master is unreachable (max one attempt / 4s).
    if (Date.now() - _notifyLastAttempt < 4000) return { skipped: true };
    _notifyLastAttempt = Date.now();
    _notifyRunning = true;
    try {
        const cfg = await getMasterCreds(true);
        const masterBase = cfg.baseUrl.replace(/\/+$/, '');
        const data = await fetchJson(`${masterBase}/station/v1/notifications`, {
            Authorization: `Bearer ${cfg.apiKey}`,
        });
        const raw = (data && Array.isArray(data.notifications)) ? data.notifications : [];
        const list = raw
            .filter(n => n && typeof n === 'object' && n.id)
            .map(n => ({
                id: String(n.id),
                title: String(n.title || '').slice(0, 200),
                content: String(n.content || '').slice(0, 5000),
                target: (n.target === 'admin' || n.target === 'main_user') ? n.target : 'user',
                createdAt: Number(n.createdAt || 0),
            }))
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, 50);
        const latest = list[0] || null;
        const version = String((data && data.version) || (latest ? `${latest.id}:${latest.createdAt}` : ''));
        await db.setConfig('station_notifications', JSON.stringify(list), 'json');
        await db.setConfig('station_notifications_version', version, 'string');
        await db.setConfig('station_notifications_at', String(Date.now()), 'string');
        return { count: list.length, version };
    } finally {
        _notifyRunning = false;
    }
}

/**
 * 轻量轮询主站文档版本；主站文档/静态资源有更新时自动全量同步。
 */
async function syncDocsIfChanged() {
    if (_docsVersionChecking) return { skipped: true };
    _docsVersionChecking = true;
    try {
        const cfg = await getMasterCreds(true);
        const info = await fetchMasterDocsVersion(cfg);
        const remoteVersion = (info && info.version != null) ? String(info.version) : '';
        if (!remoteVersion) return { unchanged: true };
        const localVersion = String(await db.loadConfigFromDB('station_docs_version', '') || '');
        if (localVersion === remoteVersion) return { unchanged: true, version: remoteVersion };
        const out = await syncDocsNow({ files: info.files, version: remoteVersion });
        return { changed: true, version: remoteVersion, ...out };
    } finally {
        _docsVersionChecking = false;
    }
}

/**
 * 轻量轮询主站目录版本号；主站任一模型价格发生变化后版本号立即变化，
 * 这里检测到差异就立刻拉取最新模型目录与价格。
 */
async function syncCatalogIfChanged() {
    if (_versionChecking) return { skipped: true };
    _versionChecking = true;
    try {
        const cfg = await getMasterCreds(true);
        const masterBase = cfg.baseUrl.replace(/\/+$/, '');
        const data = await fetchJson(`${masterBase}/station/v1/catalog/version`, {
            Authorization: `Bearer ${cfg.apiKey}`,
        });
        const remoteVersion = (data && data.version !== undefined && data.version !== null) ? String(data.version) : '';
        if (!remoteVersion) return { unchanged: true };
        const localVersion = String(await db.loadConfigFromDB('station_catalog_version', '') || '');
        if (localVersion === remoteVersion) return { unchanged: true, version: remoteVersion };
        const out = await syncCatalogNow();
        return { changed: true, version: remoteVersion, ...out };
    } finally {
        _versionChecking = false;
    }
}

const _syncBackoff = new Map();
const _syncWarnAt = new Map();

function syncJitter(ms) {
    return Math.max(0, Math.round(ms * (0.5 + Math.random() * 0.5)));
}
function canSyncAttempt(key) {
    const s = _syncBackoff.get(key);
    return !s || Date.now() >= s.nextAt;
}
function markSyncOk(key) {
    _syncBackoff.delete(key);
}
function markSyncFail(key) {
    const s = _syncBackoff.get(key) || { fails: 0, nextAt: 0 };
    s.fails += 1;
    // Keep a slow retry alive during master outages instead of hammering a
    // lossy link every 3 seconds; max backoff 60s.
    const delay = Math.min(60000, 1000 * Math.pow(2, Math.min(s.fails - 1, 6)));
    s.nextAt = Date.now() + syncJitter(delay);
    _syncBackoff.set(key, s);
}
function warnSyncThrottled(key, ...args) {
    const last = Number(_syncWarnAt.get(key) || 0);
    const now = Date.now();
    if (now - last < 60000) return;
    _syncWarnAt.set(key, now);
    console.warn(...args);
}

function startStationSync() {
    if (_started) return;
    _started = true;

    const interval = Math.max(2000, Number(env('STATION_SYNC_INTERVAL_MS', '5000')) || 5000);
    const catalogCheckMs = Math.max(2000, Number(env('STATION_CATALOG_CHECK_MS', '30000')) || 30000);

    const runCatalog = async () => {
        if (!canSyncAttempt('catalog')) return;
        const cfg = await masterClient.getConfig();
        if (!cfg.configured) return;
        try {
            await syncCatalogNow();
            markSyncOk('catalog');
        } catch (e) {
            markSyncFail('catalog');
            warnSyncThrottled('catalog', '[sync] 模型目录同步失败:', e.message);
        }
    };
    const runDocs = async () => {
        if (!canSyncAttempt('docs')) return;
        const cfg = await masterClient.getConfig();
        if (!cfg.baseUrl) return;
        try {
            await syncDocsNow();
            markSyncOk('docs');
        } catch (e) {
            markSyncFail('docs');
            warnSyncThrottled('docs', '[sync] 文档同步失败:', e.message);
        }
    };
    const runUsage = async () => {
        if (!canSyncAttempt('usage')) return;
        const cfg = await masterClient.getConfig();
        if (!cfg.configured) return;
        try {
            await syncUsageNow();
            markSyncOk('usage');
        } catch (e) {
            markSyncFail('usage');
            warnSyncThrottled('usage', '[sync] 用量同步失败:', e.message);
        }
    };
    const runNotify = async () => {
        if (!canSyncAttempt('notify')) return;
        const cfg = await masterClient.getConfig();
        if (!cfg.configured) return;
        try {
            await syncNotificationsNow();
            markSyncOk('notify');
        } catch (e) {
            markSyncFail('notify');
            warnSyncThrottled('notify', '[sync] 通知同步失败:', e.message);
        }
    };
    const runCatalogCheck = async () => {
        if (!canSyncAttempt('catalogCheck')) return;
        const cfg = await masterClient.getConfig();
        if (!cfg.configured) return;
        try {
            await syncCatalogIfChanged();
            markSyncOk('catalogCheck');
        } catch (e) {
            markSyncFail('catalogCheck');
            warnSyncThrottled('catalogCheck', '[sync] 模型版本检查失败:', e.message);
        }
    };
    const runDocsCheck = async () => {
        if (!canSyncAttempt('docsCheck')) return;
        const cfg = await masterClient.getConfig();
        if (!cfg.configured) return;
        try {
            await syncDocsIfChanged();
            markSyncOk('docsCheck');
        } catch (e) {
            markSyncFail('docsCheck');
            warnSyncThrottled('docsCheck', '[sync] 文档版本检查失败:', e.message);
        }
    };

    setTimeout(() => {
        runCatalog();
        runDocs();
        runUsage();
        runCatalogCheck();
        runDocsCheck();
        runNotify();
    }, 5000);

    const usageTimer = setInterval(runUsage, interval);
    const catalogCheckTimer = setInterval(runCatalogCheck, catalogCheckMs);
    const docsCheckTimer = setInterval(runDocsCheck, catalogCheckMs);
    const catalogTimer = setInterval(runCatalog, 5 * 60 * 1000);
    const docsTimer = setInterval(runDocs, 6 * 60 * 60 * 1000);
    const notifyInterval = Math.max(2000, Number(env('STATION_NOTIFY_INTERVAL_MS', '10000')) || 10000);
    const notifyTimer = setInterval(runNotify, notifyInterval);

    if (usageTimer.unref) usageTimer.unref();
    if (catalogCheckTimer.unref) catalogCheckTimer.unref();
    if (docsCheckTimer.unref) docsCheckTimer.unref();
    if (catalogTimer.unref) catalogTimer.unref();
    if (docsTimer.unref) docsTimer.unref();
    if (notifyTimer.unref) notifyTimer.unref();

    console.log(`[sync] started (usage every ${interval}ms, auto check every ${catalogCheckMs}ms, notifications every ${notifyInterval}ms, catalog fallback every 5min, docs every 6h)`);
}

module.exports = { startStationSync, syncUsageNow, syncCatalogNow, syncCatalogIfChanged, syncDocsNow, syncDocsIfChanged, syncNotificationsNow, injectDocsSanitizer };
