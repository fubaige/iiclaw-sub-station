/**
 * Shared input validation helpers.
 *
 * All user-controlled identifiers (email / userId) and passwords must pass
 * these checks before touching the database or being rendered anywhere.
 */
'use strict';

const EMAIL_RE = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

function isValidEmail(value) {
    const s = String(value == null ? '' : value).trim();
    if (!s || s.length > 254) return false;
    if (/[\u0000-\u001f\u007f<>"'`\\]/.test(s)) return false;
    return EMAIL_RE.test(s);
}

function normalizeEmail(value) {
    return String(value == null ? '' : value).trim().toLowerCase();
}

function validatePassword(value, { min = 8, max = 128 } = {}) {
    const s = String(value == null ? '' : value);
    if (s.length < min) return { ok: false, error: `密码至少 ${min} 位` };
    if (s.length > max) return { ok: false, error: `密码不能超过 ${max} 位` };
    if (/[\u0000-\u001f\u007f]/.test(s)) return { ok: false, error: '密码包含非法字符' };
    return { ok: true };
}

module.exports = { isValidEmail, normalizeEmail, validatePassword };
