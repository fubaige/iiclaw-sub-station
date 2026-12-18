const crypto = require('crypto');
const { loadConfigFromDB } = require('./db');
const { getBaseUrl } = require('./lib/env');

// 启动时默认配置（数据库无对应配置时使用）。
// 实际运行时优先从 system_configs 表中读取最新值，管理员后台修改实时生效。
// 修改密钥后无需重启服务即可生效（每次调用时重新加载）。
//
// 安全说明（2026-07-14）：
//   所有密钥 / 凭证类默认值已置为空串；系统源码不再持有任何真实密钥。
//   真实值必须由管理员在「系统配置」页手动填入。空值时微信支付 / SMTP /
//   火山引擎相关调用会在自检阶段直接报错，引导用户回后台补全。
const DEFAULT_NOTIFY_URL = `${getBaseUrl()}/api/pay/notify`;
const DEFAULT_MCHID      = '';
const DEFAULT_APPID      = '';
const DEFAULT_SERIAL_NO  = '';
const DEFAULT_API_V3_KEY = '';
const DEFAULT_PRIVATE_KEY = '';

// 每次调用前从数据库获取最新配置（带内存缓存，热更新无需重启）
let _cfgCache = {};
let _cfgCacheAt = 0;

/**
 * 规范化 RSA 私钥字符串
 * - 将字面 "\n" / "\r\n" 转回真实换行（兼容管理员粘贴时被自动转义的场景）
 * - 去除首尾空白
 */
function normalizePrivateKey(raw) {
    if (!raw) return '';
    let s = String(raw).trim();
    // 把字面 \n / \r 替换成真实换行（粘贴板里常见）
    if (!s.includes('\n') && (s.includes('\\n') || s.includes('\\r'))) {
        s = s.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '\n');
    }
    return s.trim();
}

async function getWxConfig() {
    const now = Date.now();
    if (now - _cfgCacheAt < 1000 && _cfgCache.mchid) return _cfgCache;
    const [mchid, appid, serial_no, apiV3Key, privateKey, notifyUrlRaw] = await Promise.all([
        loadConfigFromDB('wx_mchid',      DEFAULT_MCHID),
        loadConfigFromDB('wx_appid',      DEFAULT_APPID),
        loadConfigFromDB('wx_serial_no',  DEFAULT_SERIAL_NO),
        loadConfigFromDB('wx_api_v3_key', DEFAULT_API_V3_KEY),
        loadConfigFromDB('wx_private_key', DEFAULT_PRIVATE_KEY),
        loadConfigFromDB('wx_notify_url', ''),
    ]);
    const notifyUrl = String(notifyUrlRaw || '').trim() || DEFAULT_NOTIFY_URL;
    _cfgCache = {
        mchid, appid, serial_no, apiV3Key,
        privateKey: normalizePrivateKey(privateKey),
        notifyUrl,
    };
    _cfgCacheAt = now;
    return _cfgCache;
}

async function generateAuthorization(method, urlPath, bodyString) {
    const cfg = await getWxConfig();
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce_str = crypto.randomBytes(16).toString('hex');
    const message = `${method}\n${urlPath}\n${timestamp}\n${nonce_str}\n${bodyString}\n`;
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(message);
    const signature = sign.sign(cfg.privateKey, 'base64');
    return `WECHATPAY2-SHA256-RSA2048 mchid="${cfg.mchid}",nonce_str="${nonce_str}",signature="${signature}",timestamp="${timestamp}",serial_no="${cfg.serial_no}"`;
}

async function nativePay(orderId, amountInCny) {
    const cfg = await getWxConfig();

    // 配置自检（密钥必须从后台 system_configs 读取，源码不持任何默认值）
    if (!cfg.privateKey || !cfg.mchid || !cfg.appid || !cfg.serial_no || !cfg.apiV3Key) {
        throw new Error('微信支付配置缺失：请在管理后台"微信支付"分组中配置 mchid / appid / serial_no / apiV3Key / 私钥，修改后 1 秒内生效');
    }

    const urlPath = '/v3/pay/transactions/native';
    const body = JSON.stringify({
        appid: cfg.appid,
        mchid: cfg.mchid,
        description: '账户充值',
        out_trade_no: orderId,
        notify_url: cfg.notifyUrl,
        amount: { total: Math.round(amountInCny * 100), currency: 'CNY' }
    });

    let authorization;
    try {
        // 先用本地 OpenSSL 验证私钥格式（避免无效密钥打到微信 API 才报错）
        const testSign = crypto.createSign('RSA-SHA256');
        testSign.update('test');
        testSign.sign(cfg.privateKey, 'base64');
        authorization = await generateAuthorization('POST', urlPath, body);
    } catch (e) {
        throw new Error('微信私钥无效（' + e.message + '）。请在管理后台重新粘贴完整 PEM 私钥，确保包含 BEGIN/END 标记且每行 64 字符');
    }

    const response = await fetch(`https://api.mch.weixin.qq.com${urlPath}`, {
        method: 'POST',
        headers: {
            'Authorization': authorization,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Node.js)'
        },
        body: body
    });

    let result;
    try { result = await response.json(); } catch (e) {
        const text = await response.text().catch(() => '');
        throw new Error(`微信返回非 JSON (HTTP ${response.status}): ${text.slice(0, 200)}`);
    }

    if (response.ok) {
        if (!result.code_url) {
            throw new Error('微信未返回 code_url: ' + JSON.stringify(result));
        }
        return result.code_url;
    }
    throw new Error(`微信支付下单失败 [HTTP ${response.status}]: ${JSON.stringify(result)}`);
}

/**
 * 查询微信支付订单详情（按商户订单号 out_trade_no 查询）
 *   - 用途：历史充值流水回填微信交易号（transaction_id）。
 *     早期版本的 completeOrder 未把 transaction_id 写入 billing_history，
 *     导致「计费流水」页的充值行没有微信交易号，无法与微信账单对账。
 *   - 返回（节选）：
 *       { transaction_id, trade_state, amount: { total }, out_trade_no }
 *     - trade_state === 'SUCCESS' 表示支付成功
 *   - 失败时返回 null（不抛异常，批量回填时逐笔跳过即可）
 */
async function queryTransactionByOutTradeNo(outTradeNo) {
    const cfg = await getWxConfig();
    if (!cfg.privateKey || !cfg.mchid || !cfg.serial_no) {
        throw new Error('微信支付配置缺失：无法查询订单（需 mchid / serial_no / 私钥）');
    }
    const urlPath = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(cfg.mchid)}`;
    let authorization;
    try {
        authorization = await generateAuthorization('GET', urlPath, '');
    } catch (e) {
        throw new Error('微信私钥无效（' + e.message + '）');
    }
    const response = await fetch(`https://api.mch.weixin.qq.com${urlPath}`, {
        method: 'GET',
        headers: {
            'Authorization': authorization,
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Node.js)'
        },
        // 2026-12-07：订单状态轮询会调用本接口，加超时避免微信接口抖动时前端轮询被长时间挂起
        signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout)
            ? AbortSignal.timeout(8000)
            : undefined
    });
    let result;
    try { result = await response.json(); } catch (e) {
        return null;
    }
    if (!response.ok) {
        // 订单不存在（ORDER_NOT_EXIST）或已关闭 → 返回 null，调用方跳过
        return null;
    }
    return result;
}

async function decryptWeChatNotify(ciphertext, nonce, associatedData) {
    const cfg = await getWxConfig();
    if (!cfg.apiV3Key || Buffer.byteLength(String(cfg.apiV3Key), 'utf8') !== 32) {
        throw new Error('微信支付 APIv3 密钥未配置或长度无效');
    }
    if (typeof ciphertext !== 'string' || typeof nonce !== 'string' || Buffer.byteLength(nonce, 'utf8') !== 12) {
        throw new Error('微信支付回调参数格式无效');
    }
    const buffer = Buffer.from(ciphertext, 'base64');
    if (buffer.length < 32) throw new Error('微信支付回调密文过短');
    const authTag = buffer.subarray(buffer.length - 16);
    const data = buffer.subarray(0, buffer.length - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(cfg.apiV3Key, 'utf8'), Buffer.from(nonce, 'utf8'));
    decipher.setAuthTag(authTag);
    if (associatedData) decipher.setAAD(Buffer.from(String(associatedData), 'utf8'));
    let decrypted = decipher.update(data, undefined, 'utf8');
    decrypted += decipher.final('utf8');
    const parsed = JSON.parse(decrypted);
    // Defense in depth: AES-GCM already authenticates the payload, but a
    // ciphertext replayed from a different merchant/application must not be
    // accepted either.
    if (parsed && cfg.mchid && parsed.mchid && String(parsed.mchid) !== String(cfg.mchid)) {
        throw new Error('微信支付回调商户号不匹配');
    }
    if (parsed && cfg.appid && parsed.appid && String(parsed.appid) !== String(cfg.appid)) {
        throw new Error('微信支付回调 AppID 不匹配');
    }
    if (parsed && parsed.amount && parsed.amount.currency && String(parsed.amount.currency).toUpperCase() !== 'CNY') {
        throw new Error('微信支付回调币种不匹配');
    }
    return parsed;
}

module.exports = {
    nativePay,
    decryptWeChatNotify,
    // 2026-11-13 新增：按商户订单号查询微信交易号（用于历史充值流水回填 transaction_id）
    queryTransactionByOutTradeNo
};
