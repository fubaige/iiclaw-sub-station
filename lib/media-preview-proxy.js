/**
 * 2026-12-21：在线体验「产物预览」媒体兼容代理（HEVC → H.264 转码）
 *
 * 背景：short-video-download 等模型返回的成片直链（如抖音 CDN douyinvod.com）
 *       现在默认是 HEVC（H.265）编码，普通浏览器页面的 <video> 无法解码，
 *       表现为「能读到时长、画面全黑」。网络层（HTTP/Range/CORS）本身没问题。
 *
 * 方案：GET /api/playground/media-preview?token=xxx&url=xxx
 *   1. 校验在线体验登录会话（复用 playground-session），防止被当成公开代理滥用
 *   2. SSRF 防护：仅允许 http/https，DNS 解析后拒绝内网/环回地址
 *   3. ffprobe 探测视频流编码：
 *      - 无视频流（音频/图片）或编码为浏览器可播放（h264/mpeg4/vp8/vp9/av1）
 *        → 302 跳转原地址（这些 CDN 均已开启 CORS，直接播放无碍）
 *      - HEVC（hevc/h265）→ ffmpeg 转码为 H.264 mp4（缓存到本地），带 Range 支持
 *   4. 转码失败/超长视频 → 兜底 302 跳转原地址（前端另有 onerror 回退原地址）
 *
 * 缓存：data/media-preview/<sha1(url)>.mp4，按 TTL 定期清理。
 *
 * 纯工具模块（依赖注入 verifySession），server.js 挂载。
 */
'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const { execFile } = require('child_process');

const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE_BIN = process.env.FFPROBE_PATH || 'ffprobe';

const CACHE_DIR = path.join(__dirname, '..', 'data', 'media-preview');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;  // 缓存文件保留 24 小时
const CLEAN_INTERVAL_MS = 6 * 60 * 60 * 1000;
const PROBE_TIMEOUT_MS = 30 * 1000;
const TRANSCODE_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_TRANSCODE_SECONDS = 10 * 60;      // 超过 10 分钟的视频不做转码（兜底直链）

// ffprobe 单次探测结果缓存（url -> codec），避免同一地址反复拉流探测
const _codecCache = new Map();
const CODEC_CACHE_TTL_MS = 30 * 60 * 1000;

// 进行中的转码任务锁（cacheKey -> Promise<{ ok, file, error }>）
const _transcoding = new Map();

// ── SSRF 防护：拒绝内网 / 环回 / 链路本地地址 ─────────────────
// 注意：net.BlockList.addRange('::1','::1') 在部分 Node 版本会抛 "Invalid socket address"，
//       环回地址统一用 addSubnet 表达；列表模块级构建一次（每次调用重建浪费且易错）
const _ssrfBlockList = (() => {
    const bl = new net.BlockList();
    bl.addSubnet('127.0.0.0', 8, 'ipv4');
    bl.addSubnet('10.0.0.0', 8, 'ipv4');
    bl.addSubnet('172.16.0.0', 12, 'ipv4');
    bl.addSubnet('192.168.0.0', 16, 'ipv4');
    bl.addSubnet('169.254.0.0', 16, 'ipv4');
    bl.addSubnet('0.0.0.0', 8, 'ipv4');
    bl.addSubnet('100.64.0.0', 10, 'ipv4');
    bl.addSubnet('::1', 128, 'ipv6');
    bl.addSubnet('fc00::', 7, 'ipv6');
    bl.addSubnet('fe80::', 10, 'ipv6');
    return bl;
})();

function isPrivateIp(ip) {
    try { return _ssrfBlockList.check(String(ip)); } catch (_) { return false; }
}

async function assertPublicHttpUrl(rawUrl) {
    let u;
    try { u = new URL(String(rawUrl)); } catch (_) { throw new Error('URL 格式无效'); }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('仅允许 http/https 地址');
    if (!u.hostname) throw new Error('URL 缺少主机名');

    const results = await dns.lookup(u.hostname, { all: true });
    if (!results || !results.length) throw new Error('域名解析失败');
    for (const r of results) {
        if (isPrivateIp(r.address)) throw new Error('不允许访问内网地址');
    }
    return u;
}

// ── ffprobe：探测视频流编码 ─────────────────────────────────
function ffprobeCodec(url) {
    return new Promise((resolve) => {
        execFile(
            FFPROBE_BIN,
            ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name:format=duration',
             '-of', 'json', String(url)],
            { timeout: PROBE_TIMEOUT_MS, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
            (err, stdout, stderr) => {
                if (err) {
                    return resolve({ ok: false, error: String((stderr || err.message) || '').slice(0, 200) });
                }
                try {
                    const j = JSON.parse(String(stdout || '{}'));
                    const streams = Array.isArray(j.streams) ? j.streams : [];
                    const v = streams.find(s => s.codec_type === 'video');
                    const a = streams.find(s => s.codec_type === 'audio');
                    const dur = Number(j.format && j.format.duration) || 0;
                    return resolve({
                        ok: true,
                        videoCodec: v ? String(v.codec_name || '').toLowerCase() : '',
                        audioCodec: a ? String(a.codec_name || '').toLowerCase() : '',
                        duration: dur,
                    });
                } catch (e) {
                    return resolve({ ok: false, error: 'ffprobe 输出解析失败' });
                }
            }
        );
    });
}

async function probeCodecCached(url) {
    const cached = _codecCache.get(url);
    if (cached && (Date.now() - cached.at) < CODEC_CACHE_TTL_MS) return cached.result;
    const result = await ffprobeCodec(url);
    if (result.ok) _codecCache.set(url, { result, at: Date.now() });
    return result;
}

// ── ffmpeg：HEVC → H.264 转码（落盘缓存）────────────────────
function transcodeToCache(url, cacheKey, audioCopy) {
    const finalPath = path.join(CACHE_DIR, cacheKey + '.mp4');
    const tmpPath = path.join(CACHE_DIR, cacheKey + '.tmp.mp4');

    const doTranscode = () => new Promise((resolve) => {
        // 视频统一转 H.264（yuv420p 保证兼容），高度不超过 1280（4K 竖屏降为 720x1280）；
        // 音频优先直拷（AAC 源），其余编码转 AAC；faststart 把 moov 前置便于浏览器边下边播
        const args = [
            '-y', '-loglevel', 'error',
            '-i', String(url),
            '-map', '0:v:0',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
            '-pix_fmt', 'yuv420p',
            '-vf', 'scale=-2:min(1280\\,ih)',
            '-map', audioCopy ? '0:a:0?' : '0:a:0?',
            '-c:a', audioCopy ? 'copy' : 'aac', '-b:a', '160k',
            '-movflags', '+faststart',
            tmpPath,
        ];
        execFile(FFMPEG_BIN, args, { timeout: TRANSCODE_TIMEOUT_MS, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
            (err, _stdout, stderr) => {
                if (err) {
                    try { fs.unlinkSync(tmpPath); } catch (_) {}
                    return resolve({ ok: false, error: String((stderr || err.message) || '').slice(-300) });
                }
                try {
                    fs.renameSync(tmpPath, finalPath);
                    return resolve({ ok: true, file: finalPath });
                } catch (e) {
                    return resolve({ ok: false, error: '转码产物落盘失败: ' + e.message });
                }
            });
    });

    return doTranscode();
}

async function ensureTranscoded(url, cacheKey, audioCodec) {
    const finalPath = path.join(CACHE_DIR, cacheKey + '.mp4');
    if (fs.existsSync(finalPath) && fs.statSync(finalPath).size > 0) return { ok: true, file: finalPath };

    const inflight = _transcoding.get(cacheKey);
    if (inflight) return inflight;

    const p = transcodeToCache(url, cacheKey, audioCodec === 'aac')
        .then((r) => { _transcoding.delete(cacheKey); return r; })
        .catch((e) => { _transcoding.delete(cacheKey); return { ok: false, error: e.message }; });
    _transcoding.set(cacheKey, p);
    return p;
}

// ── 缓存清理 ────────────────────────────────────────────────
function cleanCacheOnce() {
    try {
        if (!fs.existsSync(CACHE_DIR)) return;
        const now = Date.now();
        for (const name of fs.readdirSync(CACHE_DIR)) {
            const p = path.join(CACHE_DIR, name);
            try {
                const st = fs.statSync(p);
                if (now - st.mtimeMs > CACHE_TTL_MS) fs.unlinkSync(p);
            } catch (_) { /* 单文件清理失败不影响其余 */ }
        }
    } catch (_) { /* 目录不可用时静默 */ }
}
let _cleanTimer = null;
function scheduleCacheCleaner() {
    if (_cleanTimer) return;
    try { fs.mkdirSync(CACHE_DIR, { recursive: true }); } catch (_) {}
    setTimeout(cleanCacheOnce, 1000).unref();
    _cleanTimer = setInterval(cleanCacheOnce, CLEAN_INTERVAL_MS);
    _cleanTimer.unref();
}

// ── Express handler 工厂 ────────────────────────────────────
/**
 * @param {object} opts
 * @param {Function} opts.verifySession  playground-session.verifySession（注入 loadConfigFromDB/setConfig）
 * @returns {Function} express request handler
 */
function createMediaPreviewHandler(opts) {
    const verifySession = opts && opts.verifySession;
    scheduleCacheCleaner();

    return async function mediaPreviewHandler(req, res) {
        try {
            // 1) 登录会话校验（与 /api/playground/userinfo 同一套凭据）
            const token = String((req.query && req.query.token) || '');
            if (typeof verifySession === 'function') {
                const sess = await verifySession({
                    loadConfigFromDB: opts.loadConfigFromDB,
                    setConfig: opts.setConfig,
                    token,
                });
                if (!sess) return res.status(401).json({ error: { message: '登录已过期，请重新登录', type: 'auth_error' } });
            }

            // 2) URL 校验 + SSRF 防护
            const rawUrl = String((req.query && req.query.url) || '').trim();
            if (!rawUrl) return res.status(400).json({ error: { message: '缺少 url 参数', type: 'param_error' } });
            try { await assertPublicHttpUrl(rawUrl); } catch (e) {
                return res.status(400).json({ error: { message: e.message, type: 'param_error' } });
            }

            // 3) 编码探测：浏览器可直接播放 → 302 跳原地址
            const probe = await probeCodecCached(rawUrl);
            const PLAYABLE = ['h264', 'mpeg4', 'vp8', 'vp9', 'av1'];
            if (!probe.ok) {
                // 探测失败（可能 ffprobe 不可用）：直链兜底，交回浏览器自行处理
                console.warn(`[media-preview] ffprobe 探测失败，直链兜底: ${rawUrl.slice(0, 120)} err=${probe.error}`);
                return res.redirect(302, rawUrl);
            }
            if (!probe.videoCodec || PLAYABLE.indexOf(probe.videoCodec) >= 0) {
                return res.redirect(302, rawUrl);
            }
            if (probe.duration > MAX_TRANSCODE_SECONDS) {
                console.warn(`[media-preview] 视频过长（${probe.duration}s），不做转码，直链兜底`);
                return res.redirect(302, rawUrl);
            }

            // 4) HEVC 等不可播放编码 → 转码缓存后回源
            const cacheKey = crypto.createHash('sha1').update(rawUrl).digest('hex');
            const tr = await ensureTranscoded(rawUrl, cacheKey, probe.audioCodec);
            if (!tr.ok) {
                console.warn(`[media-preview] 转码失败，直链兜底: ${rawUrl.slice(0, 120)} err=${tr.error}`);
                return res.redirect(302, rawUrl);
            }
            // express sendFile（send 库）自动支持 Range / Accept-Ranges
            return res.sendFile(tr.file, {
                headers: { 'Cache-Control': 'private, max-age=3600' },
                acceptRanges: true,
            });
        } catch (error) {
            console.error('[media-preview] 错误:', error);
            if (!res.headersSent) {
                res.status(500).json({ error: { message: error.message || '服务器内部错误', type: 'server_error' } });
            }
        }
    };
}

module.exports = { createMediaPreviewHandler, assertPublicHttpUrl, probeCodecCached };
