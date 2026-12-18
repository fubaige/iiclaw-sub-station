// Shared mail utility (2026-07-16)
//   - SMTP transport single instance, cached and invalidated when config changes
//   - Host/port/auth all loaded from system_configs (smtp_host/smtp_port/smtp_secure/smtp_user/smtp_pass)
//   - From-name and from-user also configurable (smtp_from_name, smtp_user)
//   - Exposed so any module can send notifications without duplicating SMTP code

const nodemailer = require('nodemailer');
const { loadConfigFromDB } = require('./db');

let _transporter = null;
let _transporterKey = '';

function invalidateMailTransporter() {
    _transporter = null;
    _transporterKey = '';
}

async function getMailTransporter() {
    const host  = await loadConfigFromDB('smtp_host', '');
    const port  = parseInt(await loadConfigFromDB('smtp_port', '587'), 10);
    const secure = (await loadConfigFromDB('smtp_secure', 'false')) === 'true';
    const user  = await loadConfigFromDB('smtp_user', '');
    const pass  = await loadConfigFromDB('smtp_pass', '');
    const key = `${host}|${port}|${secure}|${user}|${pass}`;
    if (_transporter && _transporterKey === key) return _transporter;
    _transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
    _transporterKey = key;
    return _transporter;
}

async function sendEmail(to, subject, htmlOrText, { isHtml = true } = {}) {
    const transporter = await getMailTransporter();
    const fromName = await loadConfigFromDB('smtp_from_name', '');
    const fromUser = await loadConfigFromDB('smtp_user', '');
    const opts = {
        from: `"${fromName}" <${fromUser}>`,
        to,
        subject,
    };
    if (isHtml) opts.html = htmlOrText;
    else opts.text = htmlOrText;
    return await transporter.sendMail(opts);
}

async function isMailConfigured() {
    const host = await loadConfigFromDB('smtp_host', '');
    const user = await loadConfigFromDB('smtp_user', '');
    const pass = await loadConfigFromDB('smtp_pass', '');
    return !!(host && user && pass);
}

module.exports = {
    getMailTransporter,
    invalidateMailTransporter,
    sendEmail,
    isMailConfigured,
};
