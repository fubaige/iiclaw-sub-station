/**
 * Shared prepaid (balance pre-check) calculation for sub-stations.
 *
 * Mirrors the master billing pre-check rules (2026-12-19):
 *   - Text chat token models (per_token without per-resolution / tier / seedream
 *     pricing) and enhance models (eh-*) keep the fixed `prepaidCost` threshold
 *     synced from the master catalog.
 *   - Everything else is checked dynamically:
 *       required = (base price seen by the sub user + sub markup) × billing quantity
 *     where the base price already includes the master markup (catalog display
 *     prices / resolution / tier / seedream rows are final master prices).
 *       - token video models (rd-* / sd-*): resolution「预扣」per second × seconds
 *       - per-second / happywan / pixverse: resolution price × seconds;
 *         with reference video: reference measured seconds × with-video per-second
 *         price (NOT output seconds × output price on top)
 *       - wan3.0-video*: resolution price × output seconds only (reference video not billed)
 *       - seedream images: resolution price × n (+ billable input images)
 *       - kling omni tiers: selected tier total
 *       - per minute / hour: ceil(minutes) / hours
 *       - per request / fixed: one unit (× n for image models)
 *
 * Pure module (no DB access) so both the standalone sub-station and the
 * built-in STATION_ROLE=sub server can reuse it.
 */
'use strict';

const VIDEO_TOKEN_ALIASES = new Set([
    'sd-2.0-fast', 'sd-2.0-full', 'sd-2.0-mini', 'sd-2.5',
    'rd-2.0-mini', 'rd-2.0-fast', 'rd-2.0-full', 'rd-2.5', 'rd-2.5-flash',
    'rd-2.6', 'rd-2.6-flash',
    'video-sd-human',
]);

const DEFAULT_DURATIONS = {
    'seedance-2.5-router': 15,
    'happywan-router': 15,
    'seedance-2.0-full-router': 4,
    'happywan': 5,
    'happywan-deal': 5,
    'happywan-prime': 5,
    'pixverse-video-v7-y': 5,
    'muse2': 4,
    'rd-2.0-mini': 10, 'rd-2.0-fast': 10, 'rd-2.0-full': 10, 'rd-2.5': 10, 'rd-2.5-flash': 10,
    'rd-2.6': 4, 'rd-2.6-flash': 4,
    'sd-2.0-fast': 10, 'sd-2.0-full': 10, 'sd-2.0-mini': 10, 'sd-2.5': 10,
    'video-sd-human': 10,
    'agnes-video-2.5': 5, 'agnes-video-2.5-flash': 5,
    'crunai-video-1.5': 6,
    'grok-imagine-video-1.5-preview': 6,
    'magi-2': 4,
    'kling-v3-omni-cankao': 10,
    'omni-flash': 10, 'omni_flash-10s': 10,
    'wan3.0-video': 10, 'wan3.0-video-prime': 10, 'wan3.0th': 10,
    'MiniMax-H3-DMC': 10, 'video-DMC-human': 10, 'minimax-h3-news': 10,
    'image-cutout': 10,
    'video-to-depth': 60, 'video-extract-audio': 60, 'video-greenscreen-matte': 60, 'video-portrait-matte': 60,
    'mimo-v2.5-asr': 60, 'deepseek-asr': 60,
    'smart-clip-realman': 10, 'smart-clip-mixcut': 10, 'smart-clip-news': 10,
    'lipsync-xiaojiayu-1.0': 10, 'lipsync-xiaojiayu-2.0': 10, 'lipsync-xiaojiayu-3.0': 10,
    'image-human': 10,
};

function round6(n) { return Number(Number(n || 0).toFixed(6)); }

function isFixedPrepaidModel(alias, m) {
    const a = String(alias || '').toLowerCase();
    // 画质增强 eh-* 保留固定预扣成本
    if (a.startsWith('eh-')) return true;
    const src = m || {};
    const pt = String(src.pricingType || '').toLowerCase();
    // 文本对话 / 路由 token 模型（无按分辨率/分档/生图定价）：沿用固定预扣成本
    if (pt !== 'token' && pt !== 'per_token') return false;
    if (src.resolutionPricing || src.tierPricing || src.seedreamPricing) return false;
    return true;
}

function pickNumber(...vals) {
    for (const v of vals) {
        if (v === undefined || v === null || v === '') continue;
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) return n;
    }
    return 0;
}

function readRequestField(body, key) {
    const b = body || {};
    if (b[key] !== undefined && b[key] !== null && b[key] !== '') return b[key];
    if (b.input && b.input[key] !== undefined && b.input[key] !== null && b.input[key] !== '') return b.input[key];
    if (b.params && b.params[key] !== undefined && b.params[key] !== null && b.params[key] !== '') return b.params[key];
    if (b.input && b.input.params && b.input.params[key] !== undefined && b.input.params[key] !== null && b.input.params[key] !== '') return b.input.params[key];
    return undefined;
}

function getRequestDuration(aliasLower, body) {
    const raw = readRequestField(body, 'duration');
    const sec = readRequestField(body, 'seconds');
    let n = pickNumber(raw, sec);
    if (!(n > 0)) {
        const frames = pickNumber(readRequestField(body, 'frames'));
        if (frames > 0) n = Math.max(4, Math.round(frames / 24));
    }
    if (!(n > 0)) n = DEFAULT_DURATIONS[aliasLower] || 10;
    return n;
}

function getRequestResolution(body) {
    const b = body || {};
    const raw = pickNumberRaw(b.resolution) || pickNumberRaw(b.size)
        || pickNumberRaw(b.input && b.input.resolution) || pickNumberRaw(b.input && b.input.size)
        || pickNumberRaw(b.params && b.params.resolution) || pickNumberRaw(b.params && b.params.size)
        || pickNumberRaw(b.width && b.height ? `${b.width}x${b.height}` : '');
    if (raw === undefined || raw === null) return '';
    return String(raw).trim().toLowerCase();
}

function pickNumberRaw(v) {
    if (v === undefined || v === null || v === '') return '';
    return v;
}

function normalizeSeedreamSize(res, aliasLower) {
    let s = String(res || '').trim().toLowerCase();
    const alias = String(aliasLower || '').toLowerCase();
    // 2026-12-19：各模型仅支持自身档位（与主站 randian-image-api 口径一致）
    //   - doubao-seedream-5-0-flash：仅 2K
    //   - doubao-seedream-5-0-pro  ：1K / 2K
    //   - doubao-seedream-5-5      ：1K / 2K / 4K
    const clampByModel = (r) => {
        if (alias === 'doubao-seedream-5-0-flash') return '2k';
        if (alias === 'doubao-seedream-5-0-pro') return r === '2k' ? '2k' : '1k';
        if (alias === 'doubao-seedream-5-5') return (r === '4k' || r === '2k') ? r : '1k';
        return r;
    };
    if (!s) return clampByModel('1k');
    if (s === '1.5k') s = '2k';
    if (s === '2k' || s === '4k' || s === '1k') return clampByModel(s);
    const m = s.match(/^(\d+)\s*[x*]\s*(\d+)$/);
    if (m) {
        const longEdge = Math.max(Number(m[1]), Number(m[2]));
        if (longEdge >= 3000) return clampByModel('4k');
        if (longEdge >= 1600) return clampByModel('2k');
        return clampByModel('1k');
    }
    return s;
}

function normalizeVideoResolution(res) {
    let s = String(res || '').trim().toLowerCase();
    if (!s) return '';
    if (s === '2k' || s === '2048') return '2k';
    if (s === '4k' || s === '2160p' || s === '2160') return '4k';
    if (s === '1080p' || s === '1080') return '1080p';
    if (s === '720p' || s === '720') return '720p';
    if (s === '480p' || s === '480') return '480p';
    return s;
}

function pickResolutionRow(rows, resolution, aliasLower) {
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const res = normalizeVideoResolution(resolution);
    const findRes = (r) => rows.find(x => String((x && (x.resolution || x.label)) || '').toLowerCase() === r);
    let row = res ? findRes(res) : null;
    if (!row && res === '1080p') {
        // sd-2.0-fast / sd-2.0-mini / sd-2.5 do not have a 1080p price tier; the master falls back to 720p
        if (aliasLower === 'sd-2.0-fast' || aliasLower === 'sd-2.0-mini' || aliasLower === 'sd-2.5') {
            row = findRes('720p');
        }
    }
    if (!row && !res) {
        // default resolutions per model (mirrors master defaults)
        if (aliasLower === 'pixverse-video-v7-y') row = findRes('480p') || rows[0];
        else if (aliasLower === 'muse2') row = findRes('720p') || rows[0];
        else if (aliasLower === 'happywan' || aliasLower === 'happywan-deal' || aliasLower === 'happywan-prime') row = findRes('480p') || rows[0];
        else row = rows[0];
    }
    return row || null;
}

function pickSeedreamRow(rows, resolution, aliasLower) {
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const res = normalizeSeedreamSize(resolution, aliasLower);
    return rows.find(x => String((x && (x.resolution || x.label)) || '').toLowerCase() === res) || rows[0];
}

function pickTierRow(rows, body, defaultDuration) {
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const modeRaw = String(readRequestField(body, 'mode') || 'std').trim().toLowerCase();
    const mode = modeRaw === 'pro' ? 'pro' : 'std';
    let dur = Number(readRequestField(body, 'duration') ?? readRequestField(body, 'seconds'));
    if (!Number.isFinite(dur) || dur <= 0) dur = defaultDuration || 10;
    const durations = [5, 10, 15];
    if (!durations.includes(dur)) dur = durations.find(d => d >= dur) || durations[durations.length - 1];
    return rows.find(r => Number(r.duration) === dur && String(r.mode || '').toLowerCase() === mode)
        || rows.find(r => Number(r.duration) === dur)
        || rows[0];
}

function collectList(value) {
    if (value === undefined || value === null) return [];
    if (Array.isArray(value)) return value.filter(Boolean);
    if (typeof value === 'string') {
        return value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    }
    return [value];
}

function detectRefVideo(body) {
    const b = body || {};
    const lists = [
        b.referenceVideos, b.reference_videos, b.videos, b.video_urls,
        b.input && b.input.referenceVideos, b.input && b.input.reference_videos, b.input && b.input.videos, b.input && b.input.video_urls,
        b.params && b.params.referenceVideos, b.params && b.params.videos, b.params && b.params.video_urls,
    ];
    for (const l of lists) {
        if (collectList(l).length > 0) return true;
    }
    const one = b.video_url || b.videoUrl || (b.input && (b.input.video_url || b.input.videoUrl)) || (b.params && (b.params.video_url || b.params.videoUrl));
    if (one) return true;
    const media = (b.input && Array.isArray(b.input.media) ? b.input.media : (b.media || (b.params && b.params.media) || []));
    if (Array.isArray(media)) {
        for (const item of media) {
            const t = String((item && (item.type || item.kind)) || '').toLowerCase();
            if (t.includes('video')) return true;
        }
    }
    if (b.reference_video_url) return true;
    return false;
}

function sumRefVideoSeconds(body) {
    const b = body || {};
    const lists = [
        b.referenceVideos, b.reference_videos, b.videos,
        b.input && b.input.referenceVideos, b.input && b.input.reference_videos, b.input && b.input.videos,
        b.params && b.params.referenceVideos, b.params && b.params.videos,
    ];
    let sum = 0;
    for (const l of lists) {
        const arr = collectList(l);
        for (const item of arr) {
            const d = Number(item && typeof item === 'object' ? (item.duration ?? item.seconds) : 0);
            if (Number.isFinite(d) && d > 0) sum += d;
        }
        if (sum > 0) break;
    }
    // wanxiang uses reference_videos[].duration; media may carry duration too
    if (sum === 0) {
        const media = (b.input && Array.isArray(b.input.media) ? b.input.media : (b.media || []));
        if (Array.isArray(media)) {
            for (const item of media) {
                const t = String((item && (item.type || item.kind)) || '').toLowerCase();
                if (!t.includes('video')) continue;
                const d = Number(item && (item.duration ?? item.seconds));
                if (Number.isFinite(d) && d > 0) sum += d;
            }
        }
    }
    return sum;
}

function countInputImages(body) {
    const b = body || {};
    let count = 0;
    const lists = [
        b.images, b.referenceImages, b.reference_images, b.image_urls, b.imageUrls,
        b.input && b.input.images, b.input && b.input.referenceImages, b.input && b.input.reference_images, b.input && b.input.image_urls,
        b.params && b.params.images, b.params && b.params.referenceImages, b.params && b.params.reference_images,
    ];
    for (const l of lists) {
        const arr = collectList(l);
        if (arr.length > count) count = arr.length;
    }
    if (count === 0) {
        const one = b.image || b.imageUrl || (b.input && (b.input.image || b.input.imageUrl)) || (b.params && (b.params.image || b.params.imageUrl));
        if (one) count = 1;
    }
    if (count === 0) {
        const media = (b.input && Array.isArray(b.input.media) ? b.input.media : (b.media || (b.params && b.params.media) || []));
        if (Array.isArray(media)) {
            const n = media.filter(item => {
                const t = String((item && (item.type || item.kind)) || '').toLowerCase();
                return t.includes('image');
            }).length;
            if (n > 0) count = n;
        }
    }
    return count;
}

/**
 * Estimate the prepaid balance threshold for one request on a sub-station.
 * @param {object} opts
 * @param {object} opts.model  Raw master catalog entry (prices already include master markup)
 * @param {string} opts.alias
 * @param {number} opts.addon  Sub-station fixedCost markup (already 0 when user exempt)
 * @param {object} opts.body   Parsed request body
 * @returns {{required:number, mode:string}}
 */
function estimatePrepaidRequired(opts = {}) {
    const src = opts.model || {};
    const alias = String(opts.alias || src.alias || src.model || '');
    const aliasLower = alias.toLowerCase();
    const addon = Math.max(0, Number(opts.addon || 0));
    const body = opts.body || {};

    if (isFixedPrepaidModel(alias, src)) {
        return { required: Number(src.prepaidCost || 0), mode: 'fixed_prepaid' };
    }

    const pricingType = String(src.pricingType || '').toLowerCase();
    const duration = getRequestDuration(aliasLower, body);
    const resolution = getRequestResolution(body);
    const hasRefVideo = detectRefVideo(body);
    const refSeconds = sumRefVideoSeconds(body);
    const n = Math.max(1, parseInt(String(readRequestField(body, 'n') || '1'), 10) || 1);

    // Seedream 5.0 pro / flash / 5.5 per-resolution images
    if (src.seedreamPricing && Array.isArray(src.seedreamPricing.rows) && src.seedreamPricing.rows.length) {
        const row = pickSeedreamRow(src.seedreamPricing.rows, resolution, aliasLower);
        if (row) {
            let required = (Number(row.total || 0) + addon) * n;
            const imgCount = countInputImages(body);
            const free = Math.max(0, Number(src.seedreamPricing.inputImageFree || 0) || 0);
            const billable = Math.max(0, imgCount - free);
            const inputPrice = Number(src.seedreamPricing.inputImagePrice || 0);
            if (inputPrice > 0 && billable > 0) {
                required += (inputPrice + addon) * billable;
            }
            return { required: round6(required), mode: 'seedream' };
        }
    }

    // Kling Omni tiers
    if (src.tierPricing && Array.isArray(src.tierPricing.rows) && src.tierPricing.rows.length) {
        const row = pickTierRow(src.tierPricing.rows, body, duration);
        if (row) {
            return { required: round6(Number(row.total || 0) + addon), mode: 'tier' };
        }
    }

    // Per-resolution pricing (sd-* / rd-* token video, happywan, pixverse, wan3.0, image-human, ...)
    if (src.resolutionPricing && Array.isArray(src.resolutionPricing.rows) && src.resolutionPricing.rows.length) {
        const row = pickResolutionRow(src.resolutionPricing.rows, resolution, aliasLower);
        if (row) {
            if (pricingType === 'token' || pricingType === 'per_token') {
                // sd-* / rd-*: yellow prepaid per second × 计费秒数（含参考视频：参考视频总秒数 + 生成视频秒数）
                //   Per master seedance/randian billing口径换算（sub markup converted per second via tokens/sec）
                const tps = Number(row.tokensPerSecond || 0);
                const subAddonPerSec = (tps > 0 && addon > 0) ? (addon * tps / 1000000) : 0;
                const withVideo = Number(row.totalPerSecondWithVideo || 0);
                const basePerSec = (hasRefVideo && withVideo > 0) ? withVideo : Number(row.totalPerSecond || 0);
                const perSec = basePerSec + subAddonPerSec;
                const billQty = hasRefVideo ? Number((duration + refSeconds).toFixed(3)) : duration;
                return { required: round6(perSec * billQty), mode: 'token_video_prepaid' };
            }
            const perSec = Number(row.totalPerSecond || 0) + addon;
            // 2026-12-20：rd-2.6 / rd-2.6-flash 已并入字节跳动AI tokens 计费（pricingType=token），
            //   预扣走上方 token_video_prepaid 分支（与 rd-2.5 / rd-2.5-flash 完全一致），不再走按秒分支
            if (aliasLower === 'happywan' || aliasLower === 'happywan-deal' || aliasLower === 'happywan-prime' || aliasLower === 'pixverse-video-v7-y') {
                // 有参考视频：参考视频实测秒数 × 含视频每秒价（不再叠加 输出秒数 × 输出单价，避免重复计费）
                // 无参考视频：输出秒数 × 输出单价
                if (hasRefVideo) {
                    const withVideo = Number(row.totalPerSecondWithVideo || 0);
                    const refPerSec = (withVideo > 0 ? withVideo : Number(row.totalPerSecond || 0)) + addon;
                    // 分站无法像主站那样 ffprobe 参考视频，未带 duration 时用请求输出秒数兜底估算
                    const refQty = refSeconds > 0 ? refSeconds : duration;
                    return { required: round6(refPerSec * refQty), mode: 'resolution_ref_video' };
                }
                return { required: round6(perSec * duration), mode: 'resolution_output' };
            }
            if (aliasLower === 'muse2') {
                // 2026-12-27：muse2 计费 = 生成秒数 × (输出单价 + 分站加价) + 参考视频实测秒数 × 参考视频单价
                //   主站下发的 totalPerSecond 已含主站加价（生成秒单价），totalPerSecondWithVideo 为参考视频秒单价（不含加价）
                //   分站无法 ffprobe，参考视频未带 duration 时参考费用按 0 估算
                const outPrice = Number(row.totalPerSecond || 0) + addon;
                const refPrice = Number(row.totalPerSecondWithVideo || 0) > 0
                    ? Number(row.totalPerSecondWithVideo)
                    : Number(row.totalPerSecond || 0);
                const genCost = outPrice * duration;
                const refCost = hasRefVideo ? refPrice * Math.max(0, refSeconds || 0) : 0;
                return { required: round6(genCost + refCost), mode: 'resolution_ref_video' };
            }
            // wan3.0-video* 及其他按分辨率按秒模型：只按输出秒数计费（参考视频不额外计费）
            return { required: round6(perSec * duration), mode: 'resolution' };
        }
    }

    // Generic fallback: (display price seen by sub user + sub markup) × quantity
    const displayPrice = Number(src.displayPrice || 0);
    const unit = displayPrice + addon;
    if (!(unit > 0)) {
        if (pricingType === 'token' || pricingType === 'per_token') {
            return { required: Number(src.prepaidCost || 0), mode: 'token_fallback' };
        }
        return { required: 0, mode: 'no_price' };
    }
    let qty = 1;
    if (pricingType === 'second' || pricingType === 'per_second') {
        qty = duration;
    } else if (pricingType === 'minute' || pricingType === 'per_minute') {
        qty = Math.max(1, Math.ceil(duration / 60));
    } else if (pricingType === 'hour' || pricingType === 'per_hour') {
        qty = duration / 3600;
    } else if (pricingType === 'token' || pricingType === 'per_token') {
        // token models without per-resolution pricing: fixed prepaid cost
        return { required: Number(src.prepaidCost || 0), mode: 'token_fixed' };
    } else {
        // request / fixed / per_request / per_fixed / pages / chars: one unit per call
        // image generation models can produce n images in one call
        const cat = String(src.category || '').toLowerCase();
        const looksImage = cat === 'image' || /image|seedream|jimeng|banana|dall|flux|kolors/i.test(aliasLower);
        qty = looksImage ? n : 1;
    }
    return { required: round6(unit * qty), mode: pricingType || 'fixed' };
}

/**
 * Resolve the catalog entry + local markup for a requested model alias.
 * @param {object} deps { loadConfigFromDB, getStationCatalog, getEndpoints }
 */
async function resolvePrepaidContext(deps, modelAlias) {
    const key = String(modelAlias || '').trim();
    const keyLower = key.toLowerCase();
    if (!keyLower) return null;
    let catalog = [];
    try { catalog = await deps.getStationCatalog(); } catch (_) { catalog = []; }
    if (!Array.isArray(catalog)) catalog = [];
    let model = catalog.find(m => {
        if (!m) return false;
        const a = String(m.alias || '').trim().toLowerCase();
        const mo = String(m.model || '').trim().toLowerCase();
        const raw = String(m.rawModel || '').trim().toLowerCase();
        return a === keyLower || mo === keyLower || raw === keyLower;
    }) || null;
    let endpoints = [];
    try { endpoints = await deps.getEndpoints(); } catch (_) { endpoints = []; }
    if (!Array.isArray(endpoints)) endpoints = [];
    const ep = endpoints.find(e => {
        if (!e) return false;
        const a = String(e.alias || '').trim().toLowerCase();
        const mo = String(e.model || '').trim().toLowerCase();
        const raw = String(e.rawModel || '').trim().toLowerCase();
        return a === keyLower || mo === keyLower || raw === keyLower;
    }) || null;
    if (!model && ep) {
        // 分站尚未同步 catalog 时，使用本地 model_endpoints 兜底
        model = {
            alias: ep.alias,
            model: ep.model || ep.alias,
            category: ep.category || '',
            pricingType: ep.pricingType || 'per_request',
            displayPrice: Number(ep.basePrice || 0),
            prepaidCost: Number(ep.prepaidCost || 0),
            resolutionPricing: ep.resolutionPricing || null,
            tierPricing: ep.tierPricing || null,
            seedreamPricing: ep.seedreamPricing || null,
        };
    }
    if (!model) return null;
    return { alias: model.alias || model.model || key, model, ep, addon: Number((ep && ep.fixedCost) || 0) };
}

module.exports = {
    isFixedPrepaidModel,
    estimatePrepaidRequired,
    resolvePrepaidContext,
    getRequestDuration,
    getRequestResolution,
};
