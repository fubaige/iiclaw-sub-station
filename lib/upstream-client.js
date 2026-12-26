/**
 * Resilient HTTP client for sub-station -> master requests.
 *
 * The sub-station may run on a network path with noticeable packet loss to
 * the master. Node's default TCP connect timeout (SYN retries) can take
 * ~127 seconds before failing, which made a single /v1 call hang for two
 * minutes before returning 502. This client:
 *   - limits connect/TLS handshake time (default 5s) so failures return fast;
 *   - retries safe/connect-phase failures with short jittered backoff;
 *   - reuses keep-alive sockets to avoid a fresh TCP+TLS handshake per call;
 *   - never retries a non-idempotent request once bytes may have been sent
 *     to the master (avoids double billing for chat/video requests).
 *
 * Retry safety:
 *   - GET/HEAD/OPTIONS: retry on any transient network failure.
 *   - POST/PUT/PATCH/DELETE with a buffered body: retry only while the
 *     connection/TLS handshake has not completed yet (nothing was sent).
 *   - Streaming request bodies: never retry (body cannot be replayed).
 */
'use strict';

const http = require('http');
const https = require('https');
const { URL } = require('url');

function envInt(name, fallback) {
    const v = Number(process.env[name]);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}

const CONNECT_TIMEOUT_MS = envInt('STATION_UPSTREAM_CONNECT_TIMEOUT_MS', 5000);
const MAX_TOTAL_MS = envInt('STATION_UPSTREAM_MAX_TOTAL_MS', 30 * 60 * 1000);
const MAX_ATTEMPTS = Math.max(1, Math.min(12, envInt('STATION_UPSTREAM_MAX_ATTEMPTS', 5)));
const SYNC_ATTEMPTS = Math.max(1, Math.min(12, envInt('STATION_UPSTREAM_SYNC_ATTEMPTS', 4)));
const SYNC_TIMEOUT_MS = envInt('STATION_UPSTREAM_SYNC_TIMEOUT_MS', 8000);
const RETRY_BASE_MS = envInt('STATION_UPSTREAM_RETRY_BASE_MS', 200);
const RETRY_MAX_MS = envInt('STATION_UPSTREAM_RETRY_MAX_MS', 1500);

const agents = {
    'http:': new http.Agent({
        keepAlive: true,
        keepAliveMsecs: 15000,
        maxSockets: Math.max(16, envInt('STATION_UPSTREAM_MAX_SOCKETS', 128)),
        maxFreeSockets: 16,
        scheduling: 'lifo',
    }),
    'https:': new https.Agent({
        keepAlive: true,
        keepAliveMsecs: 15000,
        maxSockets: Math.max(16, envInt('STATION_UPSTREAM_MAX_SOCKETS', 128)),
        maxFreeSockets: 16,
        scheduling: 'lifo',
    }),
};

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function jitter(ms) {
    return Math.max(0, Math.round(ms * (0.5 + Math.random() * 0.5)));
}

function makeError(message, code, extra) {
    const err = new Error(message);
    if (code) err.code = code;
    if (extra) Object.assign(err, extra);
    return err;
}

function isRetryableCode(code) {
    return [
        'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'ETIMEDOUT_CONNECT', 'ETIMEDOUT_TOTAL',
        'EPIPE', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'ECONNABORTED',
        'ERR_STREAM_PREMATURE_CLOSE', 'ERR_SOCKET_CLOSED', 'UND_ERR_SOCKET',
    ].includes(String(code || ''));
}

function isRetryableError(err) {
    if (!err) return false;
    if (err.connectPhase === true) return true;
    if (isRetryableCode(err.code)) return true;
    return /socket hang up|connect (ETIMEDOUT|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH)|network|timeout|aborted|premature close|other side closed/i
        .test(String(err.message || ''));
}

function shouldRetry(opts, method, err) {
    if (opts.streamBody) return false;
    if (err && err.connectPhase === true) return true;
    if (opts.idempotent != null) {
        if (!opts.idempotent) return false;
    } else if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        return false;
    }
    return isRetryableError(err);
}

function normalizeUrl(input) {
    if (input instanceof URL) return input;
    return new URL(String(input));
}

/**
 * One HTTP attempt. Resolves with the IncomingMessage response as soon as
 * headers arrive; caller must consume/destroy the response stream.
 */
function requestOnce(input, opts = {}) {
    const target = normalizeUrl(input);
    const isHttps = target.protocol === 'https:';
    const client = isHttps ? https : http;
    const method = String(opts.method || 'GET').toUpperCase();
    const connectTimeout = opts.connectTimeout != null ? Number(opts.connectTimeout) : CONNECT_TIMEOUT_MS;
    const totalTimeout = opts.totalTimeout != null ? Number(opts.totalTimeout) : MAX_TOTAL_MS;
    const headers = Object.assign({}, opts.headers || {});
    const bodyBuf = opts.bodyBuf;
    if (bodyBuf !== undefined && bodyBuf !== null) {
        headers['content-length'] = String(Buffer.isBuffer(bodyBuf) ? bodyBuf.length : Buffer.byteLength(String(bodyBuf)));
    }

    return new Promise((resolve, reject) => {
        let req;
        let connected = false;
        let response = null;
        let settled = false;
        let connectTimer = null;
        let totalTimer = null;
        let abortListener = null;

        const cleanup = () => {
            if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
            if (totalTimer) { clearTimeout(totalTimer); totalTimer = null; }
            if (abortListener && opts.signal) {
                try { opts.signal.removeEventListener('abort', abortListener); } catch (_) {}
                abortListener = null;
            }
        };

        const fail = err => {
            if (settled) {
                if (response) response.destroy(err);
                return;
            }
            settled = true;
            cleanup();
            if (err && !err.connectPhase && !connected) err.connectPhase = true;
            reject(err);
        };

        const options = {
            protocol: target.protocol,
            hostname: target.hostname,
            port: target.port || (isHttps ? 443 : 80),
            path: opts.path || (target.pathname + target.search),
            method,
            headers,
            agent: opts.agent || agents[target.protocol],
        };

        try {
            req = client.request(options);
        } catch (e) {
            reject(e);
            return;
        }

        if (opts.signal) {
            if (opts.signal.aborted) {
                req.destroy(makeError('request aborted', 'ABORT_ERR', { aborted: true }));
                return;
            }
            abortListener = () => req.destroy(makeError('request aborted', 'ABORT_ERR', { aborted: true }));
            opts.signal.addEventListener('abort', abortListener, { once: true });
        }

        if (connectTimeout > 0) {
            connectTimer = setTimeout(() => {
                if (connected) return;
                req.destroy(makeError(`connect timeout after ${connectTimeout}ms`, 'ETIMEDOUT_CONNECT', { connectPhase: true }));
            }, connectTimeout);
        }
        if (totalTimeout > 0) {
            totalTimer = setTimeout(() => {
                const err = makeError(`upstream timeout after ${totalTimeout}ms`, 'ETIMEDOUT_TOTAL');
                if (response) response.destroy(err);
                req.destroy(err);
            }, totalTimeout);
        }

        req.on('socket', socket => {
            const markConnected = () => {
                if (connected) return;
                connected = true;
                if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
            };
            if (isHttps) {
                // A reused keep-alive TLS socket is already connected/authorized.
                if (!socket.connecting && !socket.secureConnecting && socket.authorized !== false) {
                    markConnected();
                } else {
                    socket.once('secureConnect', markConnected);
                }
            } else if (!socket.connecting) {
                markConnected();
            } else {
                socket.once('connect', markConnected);
            }
        });

        req.on('response', res => {
            response = res;
            if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
            settled = true;
            // totalTimer stays active until the response finishes (long video/SSE requests).
            const done = () => {
                if (totalTimer) { clearTimeout(totalTimer); totalTimer = null; }
                if (abortListener && opts.signal) {
                    try { opts.signal.removeEventListener('abort', abortListener); } catch (_) {}
                    abortListener = null;
                }
            };
            res.once('end', done);
            res.once('close', done);
            res.once('error', done);
            resolve(res);
        });

        req.on('error', err => {
            if (settled) {
                if (response) response.destroy(err);
                return;
            }
            if (!connected) err.connectPhase = true;
            fail(err);
        });

        if (bodyBuf !== undefined && bodyBuf !== null) {
            req.end(bodyBuf);
        } else if (opts.stream) {
            opts.stream.on('error', err => req.destroy(err));
            opts.stream.pipe(req);
        } else {
            req.end();
        }
    });
}

/**
 * Request with connect-phase/idempotent retry. Resolves with IncomingMessage.
 * The returned response carries __attempts / __elapsedMs metadata.
 */
async function requestWithRetry(input, opts = {}) {
    const method = String(opts.method || 'GET').toUpperCase();
    const maxAttempts = Math.max(1, Math.min(12, Number(opts.maxAttempts) || MAX_ATTEMPTS));
    const startedAt = Date.now();
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (opts.signal && opts.signal.aborted) {
            const err = makeError('request aborted', 'ABORT_ERR', { aborted: true });
            err.attempts = attempt;
            throw err;
        }
        try {
            const res = await requestOnce(input, opts);
            res.__attempts = attempt;
            res.__elapsedMs = Date.now() - startedAt;
            return res;
        } catch (err) {
            lastErr = err;
            err.attempts = attempt;
            if (attempt >= maxAttempts || !shouldRetry(opts, method, err)) {
                if (err.connectPhase || err.code === 'ETIMEDOUT_CONNECT') err.attempts = attempt;
                throw err;
            }
            const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(2, attempt - 1));
            await sleep(jitter(delay));
        }
    }
    throw lastErr;
}

/**
 * Buffer a whole response (used for master API/sync/docs requests).
 * Retries network failures and body read failures for safe methods.
 * Returns { status, headers, text, buffer, attempts, elapsedMs }.
 */
async function requestBuffer(input, opts = {}) {
    const target = normalizeUrl(input);
    const method = String(opts.method || 'GET').toUpperCase();
    const idempotent = opts.idempotent != null ? !!opts.idempotent : ['GET', 'HEAD', 'OPTIONS'].includes(method);
    const maxAttempts = Math.max(1, Math.min(12, Number(opts.maxAttempts) || SYNC_ATTEMPTS));
    const timeout = Number(opts.timeout) > 0 ? Number(opts.timeout) : SYNC_TIMEOUT_MS;
    const connectTimeout = Number(opts.connectTimeout) > 0 ? Number(opts.connectTimeout) : Math.min(CONNECT_TIMEOUT_MS, timeout);
    const retryStatuses = Array.isArray(opts.retryStatuses)
        ? opts.retryStatuses
        : (idempotent ? [502, 503, 504] : []);
    const headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
    let payload;
    if (opts.body !== undefined) {
        payload = Buffer.isBuffer(opts.body) ? opts.body : Buffer.from(typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body));
        if (!headers['Content-Type'] && !headers['content-type']) headers['Content-Type'] = 'application/json';
    }
    const startedAt = Date.now();
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (opts.signal && opts.signal.aborted) {
            const err = makeError('request aborted', 'ABORT_ERR', { aborted: true });
            err.attempts = attempt;
            throw err;
        }
        try {
            const res = await requestOnce(target, {
                method,
                path: opts.path,
                headers,
                bodyBuf: payload,
                connectTimeout,
                totalTimeout: timeout,
                signal: opts.signal,
                idempotent,
            });
            const chunks = [];
            let size = 0;
            const maxBytes = opts.maxBytes || 64 * 1024 * 1024;
            await new Promise((resolve, reject) => {
                res.on('data', c => {
                    size += c.length;
                    if (size > maxBytes) {
                        const err = makeError('upstream response too large', 'ERR_RESPONSE_TOO_LARGE');
                        res.destroy(err);
                        reject(err);
                        return;
                    }
                    chunks.push(c);
                });
                res.once('end', resolve);
                res.once('error', reject);
                res.once('aborted', () => reject(makeError('response aborted', 'ECONNRESET')));
            });
            const buffer = Buffer.concat(chunks);
            const result = {
                status: Number(res.statusCode || 0),
                headers: res.headers || {},
                buffer,
                text: buffer.toString('utf8'),
                attempts: attempt,
                elapsedMs: Date.now() - startedAt,
            };
            if (retryStatuses.includes(result.status) && attempt < maxAttempts) {
                const err = makeError(`upstream HTTP ${result.status}`, 'EHTTPSTATUS', { status: result.status });
                lastErr = err;
                const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(2, attempt - 1));
                await sleep(jitter(delay));
                continue;
            }
            return result;
        } catch (err) {
            lastErr = err;
            err.attempts = attempt;
            if (attempt >= maxAttempts) throw err;
            if (opts.streamBody) throw err;
            if (err.connectPhase === true || idempotent) {
                const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(2, attempt - 1));
                await sleep(jitter(delay));
                continue;
            }
            throw err;
        }
    }
    throw lastErr;
}

/**
 * Convenience helper: request a URL and return text (throws on non-2xx unless
 * allowNonOk is true). Returns { status, headers, text, buffer, attempts, elapsedMs }.
 */
async function requestText(input, opts = {}) {
    const r = await requestBuffer(input, opts);
    if (!opts.allowNonOk && (r.status < 200 || r.status >= 300)) {
        const err = makeError(`HTTP ${r.status}`, 'EHTTPSTATUS', { status: r.status });
        err.response = r;
        throw err;
    }
    return r;
}

function noteRetrySuccess(prefix, res) {
    if (res && res.__attempts > 1) {
        console.warn(`[upstream] ${prefix || ''} 重连成功 attempts=${res.__attempts} elapsed=${res.__elapsedMs}ms`);
    }
}

module.exports = {
    CONNECT_TIMEOUT_MS,
    MAX_ATTEMPTS,
    SYNC_ATTEMPTS,
    SYNC_TIMEOUT_MS,
    agents,
    requestOnce,
    requestWithRetry,
    requestBuffer,
    requestText,
    noteRetrySuccess,
    isRetryableError,
};
