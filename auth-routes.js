/**
 * Local user auth + console routes for the sub-station.
 *
 * This file is independent from the master console. It only talks to the
 * local SQLite database and the local mail / wechat helpers.
 */
'use strict';

const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const svgCaptcha = require('svg-captcha');

const {
    verifyUserPassword, saveVerificationCode, registerNewUser, getUserProfile,
    generateNewApiKey, updateUserPassword, deleteApiKey,
    saveApiKeyVerificationCode, deleteApiKeyVerificationCode, verifyApiKeyVerificationCode,
    saveResetPasswordCode, deleteResetPasswordCode, verifyResetPasswordCode, resetUserPassword,
    createOrder, getOrder, completeOrder, loadConfigFromDB,
    saveBalanceAlert, getBalanceAlertByUserId, deleteBalanceAlert,
    getUserById, getUserBillingPaginated, getUserLogsPaginated, getUserDashboardStats,
    getUserCostSummary, getUserLogPrompt,
    getBalanceAlertByUserId: getAlert,
} = require('./db');

const { sendEmail, isMailConfigured } = require('./mailer');
const { createToken } = require('./lib/user-session');
const { isValidEmail, normalizeEmail, validatePassword } = require('./lib/validate');
const { nativePay, decryptWeChatNotify } = require('./wechatpay');
const orderReconciler = require('./order-reconciler');

const captchaStore = new Map();
const ALLOW_REGISTER_WITHOUT_CODE = String(process.env.ALLOW_REGISTER_WITHOUT_CODE || '').toLowerCase() === 'true';

router.get('/captcha', (req, res) => {
    const captcha = svgCaptcha.create({ size: 4, ignoreChars: '0o1i', noise: 2, color: true });
    const captchaId = crypto.randomUUID();
    captchaStore.set(captchaId, captcha.text.toLowerCase());
    setTimeout(() => captchaStore.delete(captchaId), 5 * 60 * 1000);
    res.json({ captchaId, img: captcha.data });
});

router.post('/send-code', async (req, res) => {
    const { email: rawEmail, captchaId, captchaCode } = req.body || {};
    const email = normalizeEmail(rawEmail);
    if (!email) return res.status(400).json({ error: '邮箱不能为空' });
    if (!isValidEmail(email)) return res.status(400).json({ error: '请输入有效的邮箱地址' });

    if (!captchaId || !captchaCode || typeof captchaId !== 'string' || typeof captchaCode !== 'string' || !captchaStore.has(captchaId)) {
        return res.status(400).json({ error: '请先获取图形验证码' });
    }
    if (captchaStore.get(captchaId) !== captchaCode.toLowerCase()) {
        return res.status(400).json({ error: '图形验证码错误或已过期' });
    }
    captchaStore.delete(captchaId);

    if (!(await isMailConfigured())) {
        return res.status(500).json({ error: '管理员尚未配置 SMTP 邮件通道' });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    try {
        await saveVerificationCode(email, code);
        const fromName = await loadConfigFromDB('smtp_from_name', '');
        await sendEmail(email, `${fromName} 注册验证码`, `您的注册验证码是：${code}。5 分钟内有效。`, { isHtml: false });
        res.json({ success: true });
    } catch (err) {
        console.error('[send-code] 发信失败', err);
        res.status(500).json({ error: '验证码发送失败' });
    }
});

// ================= 找回密码（2026-12-28 新增） =================
//   - 发送找回密码验证码：校验图形验证码 + 邮箱已注册 + SMTP 已配置；60 秒冷却
//   - 重置密码：校验邮箱验证码（一次性、5 分钟有效、5 次错误作废）+ 新密码强度；重置后注销旧登录会话
const resetPwdCodeCooldown = new Map();
const RESET_PWD_CODE_COOLDOWN_MS = 60 * 1000;

router.post('/forgot-password/send-code', async (req, res) => {
    const { email: rawEmail, captchaId, captchaCode } = req.body || {};
    const email = normalizeEmail(rawEmail);
    if (!email) return res.status(400).json({ error: '邮箱不能为空' });
    if (!isValidEmail(email)) return res.status(400).json({ error: '请输入有效的邮箱地址' });

    if (!captchaId || !captchaCode || typeof captchaId !== 'string' || typeof captchaCode !== 'string' || !captchaStore.has(captchaId)) {
        return res.status(400).json({ error: '请先获取图形验证码' });
    }
    if (captchaStore.get(captchaId) !== captchaCode.toLowerCase()) {
        return res.status(400).json({ error: '图形验证码错误或已过期' });
    }
    captchaStore.delete(captchaId);

    const lastSentAt = resetPwdCodeCooldown.get(email) || 0;
    const waitMs = lastSentAt + RESET_PWD_CODE_COOLDOWN_MS - Date.now();
    if (waitMs > 0) {
        return res.status(429).json({ error: `发送过于频繁，请 ${Math.ceil(waitMs / 1000)} 秒后再试` });
    }

    try {
        const existing = await getUserProfile(email);
        if (!existing) return res.status(404).json({ error: '该邮箱尚未注册' });
        if (Number(existing.disabled || 0) === 1) return res.status(403).json({ error: '账户已被禁用，请联系管理员' });

        if (!(await isMailConfigured())) {
            return res.status(500).json({ error: '管理员尚未配置 SMTP 邮件通道' });
        }
        const code = String(crypto.randomInt(100000, 1000000));
        await saveResetPasswordCode(email, code);
        const fromName = await loadConfigFromDB('smtp_from_name', '');
        const subject = `${fromName ? fromName + ' ' : ''}找回密码验证码`;
        const text = `您的找回密码验证码是：${code}。5 分钟内有效。\n如非本人操作，请忽略本邮件，并注意保护账号安全。`;
        await sendEmail(email, subject, text, { isHtml: false });
        const sentAt = Date.now();
        resetPwdCodeCooldown.set(email, sentAt);
        const cleanupTimer = setTimeout(() => {
            if (resetPwdCodeCooldown.get(email) === sentAt) resetPwdCodeCooldown.delete(email);
        }, RESET_PWD_CODE_COOLDOWN_MS + 1000);
        if (cleanupTimer.unref) cleanupTimer.unref();
        res.json({ success: true, email });
    } catch (err) {
        console.error('[/api/forgot-password/send-code] 发信失败', err);
        try { await deleteResetPasswordCode(email); } catch (_) {}
        res.status(500).json({ error: '验证码发送失败，请稍后重试' });
    }
});

router.post('/forgot-password/reset', async (req, res) => {
    const { email: rawEmail, code, newPassword } = req.body || {};
    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) return res.status(400).json({ error: '请输入有效的邮箱地址' });
    if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
        return res.status(400).json({ error: '请输入 6 位邮箱验证码' });
    }
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });

    try {
        const existing = await getUserProfile(email);
        if (!existing) return res.status(404).json({ error: '该邮箱尚未注册' });
        if (Number(existing.disabled || 0) === 1) return res.status(403).json({ error: '账户已被禁用，请联系管理员' });

        const verified = await verifyResetPasswordCode(email, code.trim());
        if (!verified.ok) return res.status(400).json({ error: verified.error });

        await resetUserPassword(email, newPassword);
        res.json({ success: true });
    } catch (err) {
        res.status(400).json({ error: err.message || '密码重置失败' });
    }
});

router.post('/register', async (req, res) => {
    const { email: rawEmail, password, code } = req.body || {};
    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) return res.status(400).json({ error: '请输入有效的邮箱地址' });
    const pwCheck = validatePassword(password);
    if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });
    if (!ALLOW_REGISTER_WITHOUT_CODE && (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim()))) {
        return res.status(400).json({ error: '请输入 6 位邮箱验证码' });
    }
    try {
        if (ALLOW_REGISTER_WITHOUT_CODE) {
            // Explicit opt-in for private deployments with no SMTP.
            const { saveVerificationCode } = require('./db');
            const tmpCode = 'bypass';
            await saveVerificationCode(email, tmpCode);
            await registerNewUser(email, password, tmpCode);
        } else {
            await registerNewUser(email, password, code.trim());
        }
        const profile = await getUserProfile(email);
        const t = createToken(email, profile ? profile.sessionVersion : 0);
        res.json({ userId: email, token: t.token, expiresAt: t.expiresAt });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.post('/login', async (req, res) => {
    const { email: rawEmail, password } = req.body || {};
    const raw = String(rawEmail == null ? '' : rawEmail).trim();
    const email = normalizeEmail(rawEmail);
    if (!raw || !password || typeof password !== 'string') {
        return res.status(400).json({ error: '邮箱和密码不能为空' });
    }
    if (raw.length > 254 || password.length > 128) {
        return res.status(401).json({ error: '账号或密码错误' });
    }
    // Existing accounts may have been created with mixed-case emails before
    // normalization was added, so try the exact input first, then lowercase.
    let loginId = raw;
    let ok = await verifyUserPassword(raw, password);
    if (!ok && email !== raw) {
        ok = await verifyUserPassword(email, password);
        if (ok) loginId = email;
    }
    if (!ok) return res.status(401).json({ error: '账号或密码错误' });
    const profile = await getUserProfile(loginId);
    if (!profile) return res.status(401).json({ error: '账号或密码错误' });
    if (Number(profile.disabled || 0) === 1) return res.status(403).json({ error: '账户已被禁用，请联系管理员' });
    const t = createToken(loginId, profile.sessionVersion || 0);
    res.json({ userId: loginId, token: t.token, expiresAt: t.expiresAt });
});

router.post('/user/password', async (req, res) => {
    const { oldPassword, newPassword } = req.body || {};
    const userId = req.userId;
    if (!userId || !oldPassword || !newPassword) return res.status(400).json({ error: '缺少必要参数' });
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });
    try {
        await updateUserPassword(userId, oldPassword, newPassword);
        const profile = await getUserProfile(userId);
        const t = createToken(userId, profile ? profile.sessionVersion : 0);
        res.json({ success: true, token: t.token, expiresAt: t.expiresAt });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.get('/user/info', async (req, res) => {
    const profile = await getUserProfile(req.query.userId);
    if (!profile) return res.status(404).json({ error: '用户不存在' });
    res.json(profile);
});

// ================= API Key 创建：邮箱验证码（2026-12-18 新增） =================
//   - 发送验证码：仅发送到当前登录账号绑定的邮箱（userId 即邮箱），不接受前端指定邮箱
//   - 60 秒冷却，防邮件轰炸；验证码 5 分钟有效、一次性使用
const apiKeyCodeCooldown = new Map();
const API_KEY_CODE_COOLDOWN_MS = 60 * 1000;

router.post('/user/keys/send-code', async (req, res) => {
    const userId = req.userId;
    const email = normalizeEmail(userId);
    if (!email || !isValidEmail(email)) {
        return res.status(400).json({ error: '当前账号未绑定有效邮箱，无法发送验证码' });
    }

    const lastSentAt = apiKeyCodeCooldown.get(userId) || 0;
    const waitMs = lastSentAt + API_KEY_CODE_COOLDOWN_MS - Date.now();
    if (waitMs > 0) {
        return res.status(429).json({ error: `发送过于频繁，请 ${Math.ceil(waitMs / 1000)} 秒后再试` });
    }

    try {
        if (!(await isMailConfigured())) {
            return res.status(500).json({ error: '管理员尚未配置 SMTP 邮件通道' });
        }
        const code = String(crypto.randomInt(100000, 1000000));
        await saveApiKeyVerificationCode(userId, code);
        const fromName = await loadConfigFromDB('smtp_from_name', '');
        const subject = `${fromName ? fromName + ' ' : ''}API 密钥创建验证码`;
        const text = `您的 API 密钥创建验证码是：${code}。5 分钟内有效。\n如非本人操作，请忽略本邮件，并注意保护账号安全。`;
        await sendEmail(email, subject, text, { isHtml: false });
        const sentAt = Date.now();
        apiKeyCodeCooldown.set(userId, sentAt);
        const cleanupTimer = setTimeout(() => {
            if (apiKeyCodeCooldown.get(userId) === sentAt) apiKeyCodeCooldown.delete(userId);
        }, API_KEY_CODE_COOLDOWN_MS + 1000);
        if (cleanupTimer.unref) cleanupTimer.unref();
        res.json({ success: true, email });
    } catch (err) {
        console.error('[/api/user/keys/send-code] 发信失败', err);
        try { await deleteApiKeyVerificationCode(userId); } catch (_) {}
        res.status(500).json({ error: '验证码发送失败，请稍后重试' });
    }
});

router.post('/user/keys', async (req, res) => {
    const userId = req.userId;
    const { quota, label, code } = req.body || {};
    const parsedQuota = (quota === '' || quota === undefined || quota === null) ? null : parseFloat(quota);
    if (parsedQuota !== null && (!isFinite(parsedQuota) || parsedQuota <= 0 || parsedQuota > 1e9)) {
        return res.status(400).json({ error: '配额必须为大于 0 的数字' });
    }

    // 邮箱验证码校验：未填写或校验失败一律拒绝创建
    const verifyCode = String(code == null ? '' : code).trim();
    if (!/^\d{6}$/.test(verifyCode)) {
        return res.status(400).json({ error: '请输入 6 位邮箱验证码' });
    }
    try {
        const check = await verifyApiKeyVerificationCode(userId, verifyCode);
        if (!check.ok) {
            return res.status(400).json({ error: check.error || '邮箱验证码校验失败' });
        }
    } catch (err) {
        console.error('[/user/keys] 验证码校验失败', err);
        return res.status(500).json({ error: '验证码校验失败，请稍后重试' });
    }

    try {
        const apiKey = await generateNewApiKey(userId, parsedQuota, String(label || '').trim().slice(0, 80));
        res.json({ apiKey });
    } catch (err) {
        console.error('[user/keys] 生成失败', err);
        res.status(500).json({ error: '生成失败' });
    }
});

router.delete('/user/keys', async (req, res) => {
    const { userId, apiKey } = req.body || {};
    if (!userId || !apiKey) return res.status(400).json({ error: '缺少必要参数' });
    try {
        await deleteApiKey(apiKey, userId);
        res.json({ success: true });
    } catch (err) {
        console.error('[user/keys] 删除失败', err);
        res.status(500).json({ error: '删除失败' });
    }
});

router.get('/user/logs', async (req, res) => {
    const { userId, page = 1, pageSize = 50, model } = req.query;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    try {
        const out = await getUserLogsPaginated(userId, page, pageSize, { model: model || undefined });
        res.json(out);
    } catch (e) {
        res.status(500).json({ error: { message: '查询日志失败', details: e.message } });
    }
});

router.get('/user/logs/:id/prompt', async (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    try {
        const out = await getUserLogPrompt(userId, req.params.id);
        if (!out) return res.status(404).json({ error: '日志不存在' });
        res.json(out);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/user/cost-summary', async (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    try {
        res.json(await getUserCostSummary(userId, req.query.startDate, req.query.endDate));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/user/dashboard-stats', async (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    try {
        res.json(await getUserDashboardStats(userId, req.query.range || 'month'));
    } catch (e) {
        res.status(500).json({ error: { message: '查询统计失败', details: e.message } });
    }
});

router.get('/user/billing-paginated', async (req, res) => {
    const { userId, page = 1, pageSize = 10 } = req.query;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    try {
        res.json(await getUserBillingPaginated(userId, page, pageSize));
    } catch (e) {
        res.status(500).json({ error: { message: '查询账单失败', details: e.message } });
    }
});

router.post('/user/pricing-exempt-check', async (req, res) => {
    const { userId } = req.body || {};
    const u = await getUserById(userId);
    res.json({ pricingExempt: !!(u && Number(u.pricingExempt || 0) === 1) });
});

// ── WeChat Pay (local) ───────────────────────────────────────

router.post('/pay/recharge', async (req, res) => {
    const wxpayEnabled = String(await loadConfigFromDB('wxpay_enabled', 'false')) === 'true';
    if (!wxpayEnabled) return res.status(403).json({ error: '微信支付已关闭', code: 'WXPAY_DISABLED' });
    const userId = req.userId;
    const rawAmount = Number(req.body && req.body.amount);
    if (!userId || !Number.isFinite(rawAmount) || rawAmount < 0.01 || rawAmount > 1000000) {
        return res.status(400).json({ error: '无效的充值参数（单笔 0.01 ~ 1000000 元）' });
    }
    const amount = Math.round(rawAmount * 100) / 100;
    const orderId = `PAY${Date.now()}${crypto.randomBytes(6).toString('hex')}`;
    try {
        await createOrder(orderId, userId, amount);
        const code_url = await nativePay(orderId, amount);
        res.json({ orderId, code_url });
    } catch (err) {
        console.error('[/api/pay/recharge] 下单失败:', err.message);
        res.status(500).json({ error: '拉取支付二维码失败' });
    }
});

router.get('/pay/status', async (req, res) => {
    const { orderId } = req.query;
    if (!orderId || typeof orderId !== 'string') return res.status(400).json({ error: '缺少订单号' });
    let order = await getOrder(orderId);
    if (!order || String(order.userId) !== String(req.userId)) return res.status(404).json({ error: '订单不存在' });
    if (order.status === 'pending') {
        await orderReconciler.reconcileOrder(order);
        order = await getOrder(orderId);
    }
    res.json({ status: order.status });
});

router.post('/pay/notify', async (req, res) => {
    try {
        const { resource } = req.body || {};
        if (!resource || typeof resource !== 'object') return res.status(400).send('No resource');
        if (resource.algorithm && resource.algorithm !== 'AEAD_AES_256_GCM') {
            return res.status(400).send('Unsupported algorithm');
        }
        const decryptedData = await decryptWeChatNotify(resource.ciphertext, resource.nonce, resource.associated_data);
        if (decryptedData && decryptedData.trade_state === 'SUCCESS') {
            const orderId = decryptedData.out_trade_no;
            const transactionId = decryptedData.transaction_id || '';
            const order = orderId ? await getOrder(orderId) : null;
            const paidFen = Number(decryptedData.amount && decryptedData.amount.total);
            const expectFen = Math.round(Number((order && order.amount) || 0) * 100);
            if (!order) {
                console.warn(`[/api/pay/notify] 未知订单 ${orderId}`);
            } else if (!Number.isFinite(paidFen) || paidFen < expectFen) {
                console.warn(`[/api/pay/notify] 金额不一致，跳过入账: ${paidFen} < ${expectFen}`);
            } else {
                await completeOrder(orderId, {
                    operator: 'wechat',
                    transactionId,
                    channel: 'wechat',
                    meta: { notifyAt: Date.now(), bankType: decryptedData.bank_type || '', tradeState: decryptedData.trade_state || '' },
                });
            }
        }
        res.status(200).json({ code: 'SUCCESS', message: '成功' });
    } catch (err) {
        console.error('回调处理失败:', err && err.message);
        res.status(500).json({ code: 'FAIL', message: '失败' });
    }
});

// ── Balance alerts ──────────────────────────────────────────

router.get('/balance-alert', async (req, res) => {
    const userId = req.query.userId || req.headers['x-user-id'];
    if (!userId) return res.status(401).json({ error: '未登录' });
    try {
        const alert = await getBalanceAlertByUserId(userId);
        if (!alert) return res.json({ hasAlert: false });
        res.json({
            hasAlert: true,
            email: alert.email,
            threshold: alert.threshold,
            sentCount: alert.sentCount,
            lastSentDate: alert.lastSentDate,
        });
    } catch (err) {
        res.status(500).json({ error: '获取失败' });
    }
});

router.post('/balance-alert', async (req, res) => {
    const userId = req.body.userId || req.headers['x-user-id'];
    if (!userId) return res.status(401).json({ error: '未登录' });
    const { email, threshold } = req.body || {};
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: '请输入有效的邮箱地址' });
    const n = parseFloat(threshold);
    if (isNaN(n) || n < 0.01 || n > 1e9) return res.status(400).json({ error: '最低金额必须大于 0' });
    try {
        const result = await saveBalanceAlert(userId, email, n);
        res.json({ success: true, updated: result.updated });
    } catch (err) {
        res.status(500).json({ error: '保存失败' });
    }
});

router.delete('/balance-alert', async (req, res) => {
    const userId = req.body.userId || req.headers['x-user-id'];
    if (!userId) return res.status(401).json({ error: '未登录' });
    try {
        await deleteBalanceAlert(userId);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: '删除失败' });
    }
});

router.post('/balance-alert/test', async (req, res) => {
    const userId = req.body.userId || req.query.userId || req.headers['x-user-id'];
    if (!userId) return res.status(401).json({ error: '未登录' });
    try {
        if (!(await isMailConfigured())) {
            return res.json({ success: false, message: '管理员尚未配置 SMTP 邮件通道' });
        }
        const alert = await getAlert(userId);
        if (!alert) return res.json({ success: false, message: '请先保存预警设置' });
        if (!alert.email) return res.json({ success: false, message: '未配置通知邮箱' });
        const fromName = await loadConfigFromDB('smtp_from_name', '');
        const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2>${esc(fromName)} 余额预警测试通知</h2>
            <p>登录账户：<strong>${esc(userId)}</strong></p>
            <p>当前预警阈值：<strong>¥ ${esc(alert.threshold)}</strong></p>
        </div>`;
        await sendEmail(alert.email, `${fromName} 余额预警 · 测试通知`, html, { isHtml: true });
        res.json({ success: true, message: `测试通知已发送至 ${alert.email}` });
    } catch (err) {
        res.json({ success: false, message: '发送失败：' + (err.message || '未知错误') });
    }
});

module.exports = router;
