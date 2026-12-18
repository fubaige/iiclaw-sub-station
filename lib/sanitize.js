/**
 * White-label helpers for model descriptions.
 *
 * The master catalog contains upstream provider labels such as
 * "（vxvxvx 官方接口·文本对话·支持图片输入）". A sub-station must not expose
 * those upstream interface names to its own users.
 */
'use strict';

const PROVIDERS = [
    // Common upstream interface labels
    'vxvxvx', 'AICost', 'aicost',
    '星霸AI', '星霸', '智创聚合API', '智创聚合',
    '字节跳动AI', '字节跳动', '阿里云百炼', '百炼',
    'DashScope', 'dashscope', 'DMC接口', 'DMC',
    'airandian.com', 'airandian', 'Airandian',
    'RunningHub', 'runninghub', '特价版api', '特价版',
    'texpress', 'oiovideo', 'lconai', 'LconAI', 'xingba',
    'agnes-ai', 'agnes', 'qiyun', 'crunai', 'CrunAI',
    '火山引擎', '火山', 'volc',
    'Gemini官方接口', 'Gemini 官方接口',
    'DeepSeek接口', 'DeepSeek 接口',
];

function cleanup(s) {
    let out = String(s == null ? '' : s);
    out = out.replace(/[（(]\s*[·、,，:：]\s*/g, '（');
    out = out.replace(/[（(]\s*[）)]/g, '');
    out = out.replace(/\s*[·、,，:：]\s*[）)]/g, '）');
    out = out.replace(/^[\s·、,，:：\-_/]+|[\s·、,，:：\-_/]+$/g, '');
    out = out.replace(/\s{2,}/g, ' ').trim();
    return out;
}

/** Remove upstream provider/interface labels from a description. */
function sanitizeModelDescription(input) {
    let s = String(input == null ? '' : input);

    // "（vxvxvx 官方接口·文本对话·支持图片输入）" -> "（文本对话·支持图片输入）"
    s = s.replace(/[（(]\s*[^（）()]*?官方接口\s*[·:：]\s*/g, '（');
    // "（vxvxvx 官方接口）" -> remove the whole parentheses
    s = s.replace(/[（(]\s*[^（）()]*?官方接口\s*[）)]/g, '');
    // "vxvxvx 官方接口·文本对话" (no parentheses) -> "文本对话"
    s = s.replace(/[^（）()·:：]{1,40}官方接口\s*[·:：]\s*/g, '');

    for (const p of PROVIDERS) {
        if (!p) continue;
        s = s.split(p).join('');
    }
    s = s.replace(/官方接口/g, '');
    return cleanup(s);
}

/** Light sanitizer for model display names: only strip interface labels. */
function sanitizeModelName(input) {
    let s = String(input == null ? '' : input);
    s = s.replace(/[（(]\s*[^（）()]*?官方接口\s*[·:：]\s*/g, '（');
    s = s.replace(/[（(]\s*[^（）()]*?官方接口\s*[）)]/g, '');
    s = s.replace(/官方接口/g, '');
    return cleanup(s);
}

module.exports = { sanitizeModelDescription, sanitizeModelName };
