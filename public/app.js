// ==========================================
// 全局给 /api/* 请求附加用户会话 Token
// ==========================================
(function attachUserToken() {
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        try {
            const url = typeof input === 'string' ? input : ((input && input.url) || '');
            const isApi = url.startsWith('/api/') || url.includes(location.origin + '/api/');
            if (isApi) {
                const token = localStorage.getItem('userToken');
                if (token) {
                    init = init ? Object.assign({}, init) : {};
                    const headers = new Headers(init.headers || {});
                    if (!headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
                    init.headers = headers;
                }
            }
        } catch (_) {}
        return origFetch(input, init);
    };
})();

// ==========================================
// 2. 模型名称映射表（显示给用户的友好名称）
// ==========================================
// 后台存储的是上游原始模型名，前台显示需要映射为用户友好的别名
const MODEL_NAME_DISPLAY_MAP = {
    // crunai 图生视频（2026-07-30 新增，2026-08-13 补充所有模型）
    'grok-imagine-video-1.5-preview': 'crunai-video-1.5',
    // 星霸AI 图生视频（2026-10-22：gk-video-3.5 已退役并入 video-DMC-human，映射移除）
    // 数字人相关
    'video_h3_human': '全驱数字人特价版',
    'video-DMC-human': '全驱数字人超燃版',
    'video-crunai-human': '全驱数字人高阶版',
    // 其他视频/音频模型
    'kling-v3-omni-cankao': 'kling-v3-omni-cankao',
    'omni-flash': 'Omni-Flash',
    'omni_flash-10s': 'omni-flash 10秒固定版',
    'suno-v4.5': '音乐Suno V4.5',
    // 2026-11-03 新增：Suno 音乐生成 6
    'suno-v6': '音乐Suno V6',
    'doubao-tts-2.0': '豆包语音合成 2.0',
    'video-audio': '音色替换',
    // RunningHub 图生视频动作迁移（2026-08-17 新增）
    'img2video': '动作迁移 img2video',
    // MiniMax-H3-DMC（独立模型，DMC 平台通用视频，2026-08-29 新增）
    'MiniMax-H3-DMC': 'MiniMax-H3-DMC',
    // MAGI-2（2026-11-28 新增；2026-12-17 上游完整替换为 airandian.com）
    'MAGI-2': 'MAGI-2',
    // PixVerse V7 视频生成（2026-12-19 新增，字节跳动AI/airandian 上游）
    'pixverse-video-v7-y': 'PixVerse V7',
    // muse2 视频生成（2026-12-23 新增，字节跳动AI/airandian 上游）
    'muse2': 'muse2',
    // Seedream 5.5 / 即梦 5.5（2026-12-18：统一模型名称为 doubao-seedream-5-5，迁移至字节跳动AI）
    'doubao-seedream-5-5': 'Seedream 5.5',
    'jimeng-5.5': 'Seedream 5.5',
};
// 反向映射：前台传入友好名称 → 后台原始名称（用于 API 调用）
const MODEL_NAME_TO_RAW = {
    'crunai-video-1.5': 'crunai-video-1.5',
};
function getDisplayModelName(rawModelName) {
    if (!rawModelName) return '-';
    return MODEL_NAME_DISPLAY_MAP[rawModelName] || rawModelName;
}

// ==========================================
// 3. API 调用入口（单例，避免重复初始化）
// ==========================================
const i18nDict = {
    zh: {
        page_title: "router-api",
        nav_login_btn: "登录",
        btn_get_started: "立即开始",
        hero_title: "高性能 API Gateway",
        hero_desc: "一站式大模型接口调用与密钥管理平台",
        nav_settings: "⚙️ 设置",
        nav_change_pwd: "修改密码",
        nav_logout: "退出登录",
        pwd_title: "修改密码",
        pwd_old: "原密码",
        pwd_new: "新密码",
        pwd_submit: "确认修改",
        auth_title_login: "用户登录",
        auth_title_register: "注册账号",
        auth_email: "邮箱账号",
        auth_captcha: "图形验证码",
        auth_captcha_ph: "请输入右侧验证码",
        auth_verify: "邮箱验证码",
        auth_verify_ph: "6位验证码",
        auth_get_verify: "获取验证码",
        auth_pwd: "密码",
        auth_btn_login: "登录",
        auth_btn_register: "注册并登录",
        auth_toggle_register: "没有账号？点击注册",
        auth_toggle_login: "已有账号？点击登录",
        models_title: "支持的模型与价格",
        models_col_name: "模型名称",
        models_col_name2: "模型名称 (model参数)",
        models_col_in: "输入价格 (￥)",
        models_col_out: "输出价格 (￥)",
        dash_balance: "余额",
        dash_account: "账号",
        dash_apikey_title: "API 密钥管理",
        dash_apikey_create: "创建新密钥",
        dash_apikey_action: "操作",
        btn_copy: "复制",
        btn_del: "删除",
        doc_title: "支持的模型与价格",
        doc_model_list: "支持的模型与价格",
        // JS 动态提示
        msg_send_code: "发送中...",
        msg_code_sent: "验证码已发送至邮箱",
        msg_retry: "s 后重试",
        msg_login_success: "登录成功",
        msg_pwd_success: "密码修改成功",
        msg_copy_success: "已复制到剪贴板",
        msg_copy_fail: "复制失败，请重试",
        msg_del_confirm: "确定要永久删除此 API Key 吗？",
        msg_del_success: "密钥已成功删除",
        msg_del_fail: "删除失败",
        msg_err_network: "网络错误",
        msg_err_captcha: "图形验证码加载失败",

        //支付相关
        btn_recharge: "充值",
        recharge_title: "账户充值",
        recharge_amount: "充值金额 (元)",
        recharge_btn: "获取微信支付二维码",
        recharge_scan_title: "微信扫码支付",

        dash_apikey_quota: "额度 (已用 / 总计)",
        dash_apikey_unlimited: "无限额",
        create_key_title: "创建 API 密钥",
        create_key_quota: "分配额度 (元)",
        create_key_ph: "留空表示不限制额度",
        create_key_btn: "确认创建",

        tab_curl_image: "CURL (图片)",
        tab_curl_video: "CURL (视频)",
        unit_per_request: "/次",
        unit_per_second: "/秒",
        currency_symbol: "￥",
        nav_docs: "开发文档",

        //日志
        dash_log_title: "调用日志 (最近 50 条)",
        log_col_time: "时间",
        log_col_model: "模型",
        log_col_tokens: "Tokens (入/出)",
        log_col_cost: "消耗金额",
        log_col_status: "状态",
        status_success: "成功",
        status_failed: "失败",
        status_running: "进行中",
    },
    en: {
        page_title: "router-api",
        nav_login_btn: "Login",
        btn_get_started: "Get Started",
        hero_title: "High Performance API Gateway",
        hero_desc: "All-in-one platform for LLM API routing and key management",
        nav_settings: "⚙️ Settings",
        nav_change_pwd: "Change Password",
        nav_logout: "Logout",
        pwd_title: "Change Password",
        pwd_old: "Old Password",
        pwd_new: "New Password",
        pwd_submit: "Confirm Change",
        auth_title_login: "User Login",
        auth_title_register: "Register Account",
        auth_email: "Email Address",
        auth_captcha: "Image Captcha",
        auth_captcha_ph: "Enter captcha on right",
        auth_verify: "Email Code",
        auth_verify_ph: "6-digit code",
        auth_get_verify: "Get Code",
        auth_pwd: "Password",
        auth_btn_login: "Login",
        auth_btn_register: "Register & Login",
        auth_toggle_register: "No account? Click to register",
        auth_toggle_login: "Have an account? Click to login",
        models_title: "Supported Models & Pricing",
        models_col_name: "Model Name",
        models_col_name2: "Model Name (model param)",
        models_col_in: "Input Price ($)",
        models_col_out: "Output Price ($)",
        dash_balance: "Balance",
        dash_account: "Account",
        dash_apikey_title: "API Key Management",
        dash_apikey_create: "Create New Key",
        dash_apikey_action: "Actions",
        btn_copy: "Copy",
        btn_del: "Delete",
        doc_title: "Supported Models & Pricing",
        doc_model_list: "Supported Models & Pricing",
        // JS Dynamic Messages
        msg_send_code: "Sending...",
        msg_code_sent: "Verification code sent to email",
        msg_retry: "s retry",
        msg_login_success: "Login successful",
        msg_pwd_success: "Password changed successfully",
        msg_copy_success: "Copied to clipboard",
        msg_copy_fail: "Copy failed, please try again",
        msg_del_confirm: "Are you sure you want to permanently delete this API Key?",
        msg_del_success: "Key successfully deleted",
        msg_del_fail: "Failed to delete",
        msg_err_network: "Network error",
        msg_err_captcha: "Failed to load captcha",

        // Payment related
        btn_recharge: "Top Up",
        recharge_title: "Account Recharge",
        recharge_amount: "Amount (CNY)",
        recharge_btn: "Get WeChat Pay QR Code",
        recharge_scan_title: "Scan with WeChat",

        dash_apikey_quota: "Quota (Used / Total)",
        dash_apikey_unlimited: "Unlimited",
        create_key_title: "Create API Key",
        create_key_quota: "Assign Quota (CNY)",
        create_key_ph: "Leave blank for unlimited",
        create_key_btn: "Confirm",

        tab_curl_image: "CURL (Image)",
        tab_curl_video: "CURL (Video)",
        unit_per_request: "/req",
        unit_per_second: "/sec",
        currency_symbol: "$",
        nav_docs: "Documentation",

        //日志
        dash_log_title: "Execution Logs (Last 50)",
        log_col_time: "Time",
        log_col_model: "Model",
        log_col_tokens: "Tokens (In/Out)",
        log_col_cost: "Cost",
        log_col_status: "Status",
        status_success: "Success",
        status_failed: "Failed",
        status_running: "Running",
    }
};

let currentLang = 'zh';

function initI18n() {
    const savedLang = localStorage.getItem('app_lang');
    if (savedLang) {
        currentLang = savedLang;
    } else {
        const browserLang = navigator.language.toLowerCase();
        currentLang = browserLang.startsWith('zh') ? 'zh' : 'en';
    }

    document.getElementById('langSelect').value = currentLang;
    document.documentElement.lang = currentLang;
    updateDOMTexts();
}

function changeLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('app_lang', lang);
    document.documentElement.lang = currentLang;
    updateDOMTexts();
    fetchModels();
    if (currentUser)
        loadDashboard();
}

function updateDOMTexts() {
    const dict = i18nDict[currentLang];
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        // page_title 必须从数据库读取品牌名称，不再使用字典里的硬编码
        if (key === 'page_title') {
            el.textContent = __brandName || '';
            return;
        }
        if (dict[key]) el.innerHTML = dict[key];
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (dict[key]) el.placeholder = dict[key];
    });
}

function t(key) {
    return i18nDict[currentLang][key] || key;
}

// ==========================================:
// 2. 核心业务逻辑与状态配置
// ==========================================
const API_BASE = '/api';
const MODELS_API = '/api/models';
let isLoginMode = true;
let currentUser = null;
let currentCaptchaId = '';
let __brandName = '';
let __publicConfig = {};

// 从 /api/public/config 加载品牌名称（唯一来源，数据库），并注入到带有 data-brand 标记的元素
function applyBrandToDOM() {
    document.querySelectorAll('[data-brand]').forEach(el => {
        const type = el.dataset.brand;
        if (type === 'title') {
            // i18n 已经覆盖页面标题时，data-brand 不重复覆盖（除非没设置过 i18n）
            if (!el.hasAttribute('data-i18n') || !el.textContent.trim()) {
                el.textContent = __brandName || '';
            }
        } else if (__brandName) {
            el.textContent = __brandName;
        }
    });
}
function loadBrandName() {
    return fetch('/api/public/config')
        .then(r => r.json())
        .then(cfg => {
            __brandName = (cfg && cfg.brand_name) || '';
            // 微信支付开关 + 充值客服微信号（后端关闭支付时前端隐藏支付按钮改为加微信提示）
            __publicConfig = cfg || {};
            applyBrandToDOM();
            applyWxpaySwitchToDOM();
            applyIcpToDOM();
            return __brandName;
        })
        .catch(() => {
            __brandName = '';
            __publicConfig = {};
            applyBrandToDOM();
            applyWxpaySwitchToDOM();
            applyIcpToDOM();
            return '';
        });
}

// 2026-12-13：官网底部 ICP 备案号（后台「系统配置 → 全局配置」维护）
function applyIcpToDOM() {
    const el = document.getElementById('footerIcp');
    if (!el) return;
    const icp = String((__publicConfig && __publicConfig.icp) || '').trim();
    if (icp) {
        el.textContent = icp;
        el.style.display = '';
    } else {
        // 后台清空备案号时隐藏，避免展示占位内容
        el.style.display = 'none';
    }
}

// 微信支付开关：关闭时把充值弹窗的支付按钮替换为「充值请加微信号 XXX」提示
function applyWxpaySwitchToDOM() {
    const enabled = !(__publicConfig && __publicConfig.wxpay_enabled === false);
    const btn = document.getElementById('getQrBtn');
    const tip = document.getElementById('rechargeWxpayDisabledTip');
    if (!btn || !tip) return;
    if (enabled) {
        btn.classList.remove('hidden');
        tip.classList.add('hidden');
    } else {
        btn.classList.add('hidden');
        const wechatId = (__publicConfig && __publicConfig.recharge_contact_wechat) || '';
        const wechatIdEl = tip.querySelector('[data-recharge-wechat-id]');
        if (wechatIdEl) {
            wechatIdEl.textContent = wechatId ? `：${wechatId}` : '（管理员未配置客服微信号）';
        }
        tip.classList.remove('hidden');
    }
}

window.onload = () => {
    initI18n();
    loadBrandName();
    fetchModels();
    const userId = localStorage.getItem('userId');
    const userToken = localStorage.getItem('userToken');
    if (userId && userId !== 'null' && userToken) {
        currentUser = userId;
        loadDashboard();
    } else {
        // 无效 userId / 旧版无 Token 会话直接清掉，强制重新登录
        localStorage.removeItem('userId');
        localStorage.removeItem('userToken');
        currentUser = null;
    }
};

// ═══════════════════════════════════════════════════════════
// 模型与价格页 · 分类渲染 + 搜索（2026-11-02 UI 重构）
//   - 按「文本对话 / 图片 / 视频 / 音频 / 其他」分区展示
//   - 顶部搜索框：按模型名 / 别名 / 说明模糊匹配
//   - 分类标签页可快速筛选
// ═══════════════════════════════════════════════════════════
let _mpAllCards = [];        // 全量卡片
let _mpActiveTab = 'all';    // 当前分类
let _mpKeyword = '';         // 当前搜索关键词

/** 渲染单个模型卡片 */
function renderModelPricingCard(card) {
    return `
    <div class="mp-card">
        <div class="mp-card-head">
            <div class="mp-card-name">${escapeHtml(card.alias)}</div>
            <span class="mp-badge ${card.badgeClass}">${escapeHtml(card.badgeLabel)}</span>
        </div>
        <div class="mp-card-desc">${escapeHtml(card.description)}</div>
        <div class="mp-card-foot">
            <div class="mp-price">${card.priceHtml}</div>
        </div>
    </div>`;
}

/** 渲染分类标签栏 */
function renderPricingTabs(cards, tabs) {
    const tabsEl = document.getElementById('mpCategoryTabs');
    if (!tabsEl) return;
    const counts = {};
    cards.forEach(c => { counts[c.category] = (counts[c.category] || 0) + 1; });
    const kw = _mpKeyword.trim().toLowerCase();
    const matched = kw ? cards.filter(c => c.searchText.includes(kw)) : cards;

    tabsEl.innerHTML = tabs.map(t => {
        const n = t.key === 'all' ? matched.length : matched.filter(c => c.category === t.key).length;
        const active = _mpActiveTab === t.key;
        return `<button type="button" role="tab" aria-selected="${active}" class="mp-tab${active ? ' is-active' : ''}" data-mp-tab="${t.key}">
            <span aria-hidden="true">${t.icon}</span><span>${t.label}</span><span class="mp-tab-count">${n}</span>
        </button>`;
    }).join('');

    tabsEl.querySelectorAll('[data-mp-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
            _mpActiveTab = btn.dataset.mpTab;
            renderPricingSections(_mpAllCards, tabs);
        });
    });
}

/** 主渲染：按分类分区输出 */
function renderPricingSections(cards, tabs) {
    const gridEl = document.getElementById('privateModelGrid');
    if (!gridEl) return;

    _mpAllCards = cards;
    renderPricingTabs(cards, tabs);

    const kw = _mpKeyword.trim().toLowerCase();
    const matched = kw ? cards.filter(c => c.searchText.includes(kw)) : cards;
    const visible = _mpActiveTab === 'all'
        ? matched
        : matched.filter(c => c.category === _mpActiveTab);

    const countEl = document.getElementById('mpResultCount');
    if (countEl) {
        countEl.textContent = kw
            ? `匹配 ${visible.length} / ${cards.length} 个模型`
            : `共 ${visible.length} 个模型`;
    }

    if (visible.length === 0) {
        gridEl.innerHTML = `<div class="mp-empty">
            <div class="mp-empty-title">未找到匹配的模型</div>
            <div>试试更换关键词，或切换分类标签</div>
        </div>`;
        return;
    }

    const activeTab = tabs.find(t => t.key === _mpActiveTab) || tabs[0];
    // 「全部」时按分类分区展示；选中单一分类时只展示该分类
    const showSections = _mpActiveTab === 'all';
    const groups = showSections
        ? tabs.filter(t => t.key !== 'all').map(t => ({
            key: t.key, label: t.label, icon: t.icon, hint: t.hint,
            items: matched.filter(c => c.category === t.key),
        })).filter(g => g.items.length > 0)
        : [{ key: activeTab.key, label: activeTab.label, icon: activeTab.icon, hint: activeTab.hint, items: visible }];

    gridEl.innerHTML = groups.map(g => `
        <div class="mp-section">
            <div class="mp-section-head">
                <span class="mp-section-icon" aria-hidden="true">${g.icon}</span>
                <h2 class="mp-section-title">${g.label}</h2>
                <span class="mp-section-count">${g.items.length}</span>
                ${g.hint ? `<span class="mp-section-hint">${g.hint}</span>` : ''}
            </div>
            <div class="mp-grid">${g.items.map(renderModelPricingCard).join('')}</div>
        </div>
    `).join('');
}

/** 绑定搜索框与标签栏交互（页面加载时调用一次，重复调用自动去重） */
let _mpSearchBound = false;
function initPricingSearch() {
    const input = document.getElementById('mpSearchInput');
    const wrap = document.getElementById('mpSearchWrap');
    const clearBtn = document.getElementById('mpSearchClear');
    if (!input) return;
    if (_mpSearchBound) return;   // 避免重复绑定（fetchModels 可能多次调用）
    _mpSearchBound = true;

    input.addEventListener('input', () => {
        _mpKeyword = input.value || '';
        if (wrap) wrap.classList.toggle('has-value', !!_mpKeyword);
        const tabs = window._mpTabs || [];
        renderPricingSections(_mpAllCards, tabs);
    });

    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            input.value = '';
            _mpKeyword = '';
            if (wrap) wrap.classList.remove('has-value');
            input.focus();
            const tabs = window._mpTabs || [];
            renderPricingSections(_mpAllCards, tabs);
        });
    }
}

// 获取模型列表并渲染
//   - 后端 /api/models 返回：displayPrice（已含加价 / 豁免已去除）
//     - 未登录：前端显示「请登录查看」
//     - 画质增强 4 档（eh-*）：显示「按秒实际计算」
async function fetchModels() {
    try {
        const userId = localStorage.getItem('userId') || '';
        // /api/models/list 返回: upstreamPricing/addon/basePrice（上游计价模型专用）
        // /api/models   返回: displayPrice/markup（内部用户定价模型）
        // 前端统一用 /api/models/list（支持所有模型类型）
        const url = userId ? `${MODELS_API}/list?userId=${encodeURIComponent(userId)}` : `${MODELS_API}/list`;
        const res = await fetch(url);
        const raw = await res.json();

        // models_visible = '0' 时后端返回 { visible: false, models: [] }
        if (raw.visible === false) {
            renderModelsHiddenBanner();
            return;
        }

        const models = (Array.isArray(raw) ? raw : (raw.models || []))
            // 2026-12-13：未登录 / 已登录统一只加载「管理员启用且前端可见」的模型。
            // 后端 collectPublicModels 已过滤一轮，这里再做一次前端兜底，
            // 防止旧缓存或异常响应把已禁用模型带到首页。
            .filter(m => {
                if (!m) return false;
                if (m.frontendVisible === false || m.frontendVisible === 0) return false;
                if (m.enabled === false || m.enabled === 0) return false;
                if (m.disabled === true || m.disabled === 1) return false;
                return !!(m.alias || m.model);
            })
            .filter((m, i, arr) => arr.findIndex(x => (x.alias || x.model) === (m.alias || m.model)) === i);
        const isEn = currentLang === 'en';
        const exchangeRate = isEn ? 0.14 : 1.0;
        const symbol = t('currency_symbol');
        const unitReq = t('unit_per_request');
        const unitSec = t('unit_per_second');
        const unitTok = t('unit_per_token') || '/M tokens';
        const loginRequiredText = isEn ? 'Please log in to view' : '请登录查看';

        const enhanceModels = new Set(['eh-std', 'eh-pro', 'eh-fast', 'eh-llm']);
        const perTokenModels = new Set(['per_token', 'token']);
        const doubaoVideoModels = new Set(['sd-2.0-fast', 'sd-2.0-full', 'sd-2.0-mini', 'sd-2.5', 'video-SD-human']);
        // ★ 2026-11-13：字节跳动AI模型（rd-*）与豆包视频同结构展示（按分辨率区分不含/含视频每秒价）
        // 2026-12-20：rd-2.6 / rd-2.6-flash 已并入字节跳动AI tokens 计费，与 rd-2.5 / rd-2.5-flash 同组展示
        const randianVideoModels = new Set(['rd-2.0-fast', 'rd-2.0-full', 'rd-2.0-mini', 'rd-2.5', 'rd-2.5-flash', 'rd-2.6', 'rd-2.6-flash']);
        // ★ 2026-12-10：特价版api happywan 三款同样按分辨率展示（480P/720P/1080P，prime 含参考视频价）
        const happywanVideoModels = new Set(['happywan', 'happywan-deal', 'happywan-prime']);
        // ★ 2026-12-19：PixVerse V7（pixverse-video-v7-y）按分辨率展示（480P/720P/1080P/2K）
        const pixverseVideoModels = new Set(['pixverse-video-v7-y']);
        // ★ 2026-12-23：muse2 按分辨率展示（720P）
        const muse2VideoModels = new Set(['muse2']);
        const doubaoStyleVideoModels = new Set([...doubaoVideoModels, ...randianVideoModels, ...happywanVideoModels, ...pixverseVideoModels, ...muse2VideoModels]);
        // ★ 2026-11-16：字节跳动AI Seedream 5.0 生图（按 1K/2K 展示 元/张 最终价）
        // ★ 2026-12-06：星霸AI 即梦 5.5 / 5.0 Pro 也按分辨率 + 输入图展示
        const seedreamImageModels = new Set([
            'doubao-seedream-5-0-pro', 'doubao-seedream-5-0-flash', 'doubao-seedream-5-5',
        ]);

        // 2026-12-28：主站 DeepSeek 自由路由/分时段价格（随模型目录同步到分站）
        //   优先展示主站下发的 deepseekChannelPricing（当前路由渠道 × 高峰/空闲），
        //   否则回退 deepseekPricing（官方分时段价 + 输出加价）
        const getDeepSeekPeriodPricing = (m) => {
            const dcp = m && m.deepseekChannelPricing;
            if (dcp && Array.isArray(dcp.channels) && dcp.channels.length) {
                const cur = dcp.channels.find(c => c.isCurrent) || dcp.channels[0];
                if (cur && cur.peak && cur.offpeak) {
                    return {
                        channelLabel: cur.label || cur.id || dcp.currentChannel || '',
                        mode: dcp.mode || '',
                        peak: {
                            input: Number(cur.peak.input || 0),
                            output: Number(cur.peak.output || 0),
                            inputCached: Number(cur.peak.inputCached || 0),
                        },
                        offpeak: {
                            input: Number(cur.offpeak.input || 0),
                            output: Number(cur.offpeak.output || 0),
                            inputCached: Number(cur.offpeak.inputCached || 0),
                        },
                    };
                }
            }
            const dp = m && m.deepseekPricing;
            if (dp && (dp.peak || dp.offpeak)) {
                const addon = Number(dp.addon || 0);
                const mk = (t) => t ? {
                    input: Number(t.input || 0),
                    output: Number(t.output || 0) + addon,
                    inputCached: Number(t.inputCached != null ? t.inputCached : Number(t.input || 0) * 0.25),
                } : null;
                const peak = mk(dp.peak || dp.offpeak);
                const offpeak = mk(dp.offpeak || dp.peak);
                if (peak && offpeak) {
                    return { channelLabel: dp.displayName || '', mode: '', peak, offpeak };
                }
            }
            return null;
        };

        // ── 公开表格（首页，表格行）──────────────────────────
        const listEl = document.getElementById('publicModelList');
        const privateEl = document.getElementById('privateModelList');
        let tableHtml = '';

        // ── 卡片网格（用户控制台，模型与价格页）─────────────
        const pricingGridEl = document.getElementById('privateModelGrid');
        const modelCards = [];

        // ★ 2026-11-02：模型分类（文本对话 / 图片 / 视频 / 音频 / 其他）
        //   优先用后端下发的 category，再按 alias 前缀兜底推断
        const resolveModelCategory = (m) => {
            const cat = String(m.category || '').toLowerCase();
            if (cat === 'chat' || cat === 'embedding' || cat === 'rerank') return 'chat';
            // ★ 2026-11-10：服务端 tool 分类（RunningHub 工具模型）统一归入「其他模型」，
            //   避免 alias 兜底把 image-cutout 误分到图片、img2video/video-audio 误分到视频
            if (cat === 'tool') return 'other';
            if (cat === 'image') return 'image';
            if (cat === 'video' || cat === 'enhance') return 'video';
            if (cat === 'audio' || cat === 'music') return 'audio';
            // alias 兜底推断
            const a = String(m.alias || '').toLowerCase();
            if (/^(jimeng|gpt-image|gpt-2\.|gemini-3.*image|image-|seedream|flux|kolors|wanx)/.test(a)) return 'image';
            if (/^(sd-|seedance|wan3|video-|kling|minimax-h3|img2video|eh-|xm)/.test(a)) return 'video';
            if (/^(suno|mimo-|tts|audio|mimo)/.test(a)) return 'audio';
            // ★ 2026-12-03：gm-* 为 AICost Gemini 通道的对外别名，归入文本对话
            if (/^(claude|gpt|deepseek|qwen|doubao|kimi|moonshot|glm|grok|gemini|gm-|yi|minimax|spark|baichuan|qwen3)/.test(a)) return 'chat';
            return 'other';
        };

        // 分类定义（顺序即展示顺序）
        const MODEL_CATEGORY_TABS = [
            { key: 'all',   label: '全部',   icon: '📋', hint: '' },
            { key: 'chat',  label: '文本对话', icon: '💬', hint: '按 token 计费' },
            { key: 'image', label: '图片模型', icon: '🖼️', hint: '文生图 / 图生图' },
            { key: 'video', label: '视频模型', icon: '🎬', hint: '视频生成 / 画质增强' },
            { key: 'audio', label: '音频模型', icon: '🎵', hint: '语音合成 / 音乐' },
            { key: 'other', label: '其他模型', icon: '🧰', hint: '工具 / 向量 / 排序' },
        ];

        // ── 合并遍历，一次循环生成两套 UI ──────────────────
        const sortedModels = [...models].sort((a, b) => {
            const aFixed = a.pricingType === 'per_fixed' || a.pricingType === 'fixed';
            const bFixed = b.pricingType === 'per_fixed' || b.pricingType === 'fixed';
            if (aFixed !== bFixed) return aFixed ? 1 : -1;
            return String(a.alias || a.model || '').localeCompare(b.alias || b.model || '');
        });

        sortedModels.forEach(m => {
            const isPerToken   = perTokenModels.has(m.pricingType);
            const isPerFixed   = m.pricingType === 'per_fixed' || m.pricingType === 'fixed';
            const isPerRequest = m.pricingType === 'per_request' || m.pricingType === 'request';
            const isPerSecond  = m.pricingType === 'per_second' || m.pricingType === 'second';
            // ★ 2026-11-27：按分钟计费（视频人像/绿幕抠图、转深度视频）
            const isPerMinute  = m.pricingType === 'per_minute' || m.pricingType === 'minute';
            // ★ 2026-11-02：按小时计费（mimo-v2.5-asr 语音识别）
            const isPerHour    = m.pricingType === 'per_hour' || m.pricingType === 'hour';
            // ★ 2026-11-14：按千页 / 万字符计费（DeepSeek OCR / TTS）
            const isPer1kPages  = m.pricingType === 'per_1k_pages' || m.pricingType === 'pages_1k';
            const isPer10kChars = m.pricingType === 'per_10k_chars' || m.pricingType === 'chars_10k';
            const isUpstream   = !!m.upstreamPricing;  // 价格由上游返回（-xb/eh-*/video-1.x）

            // ── 表格行（首页 + 控制台备用）──────────────────
            if (listEl || privateEl) {
                let priceCellHtml = '', outPriceHtml = '';

                if (!userId) {
                    priceCellHtml = outPriceHtml = `<span class="text-slate-400 italic">${loginRequiredText}</span>`;
                } else if (m.tierPricing && Array.isArray(m.tierPricing.rows) && m.tierPricing.rows.length) {
                    // ★ 2026-11-02 可灵-Omni（kling-v3-omni-cankao）分档展示
                    //   按「时长 × 模式」列出各档位合计价：基础价（元/次）+ 加价（元/秒）× 时长
                    priceCellHtml = m.tierPricing.rows.map(r => {
                        const total = Number(r.total || 0);
                        return `<span style="color:#d97706;font-weight:600;">${escapeHtml(r.modeLabel || r.mode)} ${escapeHtml(r.durationLabel || (r.duration + '秒'))} ${symbol}${total.toFixed(4)}/次</span>`;
                    }).join('<br>');
                    outPriceHtml = `<span class="text-slate-400 italic">—</span>`;
                } else if (seedreamImageModels.has(m.alias) && m.seedreamPricing && Array.isArray(m.seedreamPricing.rows) && m.seedreamPricing.rows.length) {
                    // ★ 2026-11-16 字节跳动AI Seedream 5.0 生图：按 1K / 2K 展示最终价（成本价 + 加价 = 元/张）
                    priceCellHtml = m.seedreamPricing.rows.map(r => {
                        const total = Number(r.total || 0);
                        return `<span style="color:#d97706;font-weight:600;">${escapeHtml(r.label)} ${symbol}${total.toFixed(4)}/张</span>`;
                    }).join('<br>');
                    outPriceHtml = `<span class="text-slate-400 italic">—</span>`;
                } else if (doubaoStyleVideoModels.has(m.alias) && m.resolutionPricing && Array.isArray(m.resolutionPricing.rows) && m.resolutionPricing.rows.length) {
                    // ★ 2026-11-02 豆包视频 + 数字人（sd-2.0-fast/full/mini、sd-2.5、video-SD-human）：
                    //   按分辨率展示合计金额（元/秒），并区分「无参考视频 / 有参考视频」两档
                    //   数据由后端 resolutionPricing 从数据库实时计算下发
                    //   video-SD-human 内部只对接 sd-2.0-fast，对外价格与 sd-2.0-fast 对标一致
                    priceCellHtml = m.resolutionPricing.rows.map(r => {
                        const total = Number(r.totalPerSecond || 0);
                        const totalV = Number(r.totalPerSecondWithVideo || 0);
                        const hasVideo = totalV > 0;
                        const lines = [`<span style="color:#d97706;font-weight:600;">${escapeHtml(r.label)} ${symbol}${total.toFixed(4)}/秒</span>`];
                        if (hasVideo) {
                            lines.push(`<span style="color:#64748b;font-size:12px;">${escapeHtml(r.label)}${m.alias === 'muse2' ? ' 参考视频' : '（含参考视频）'}${symbol}${totalV.toFixed(4)}/秒</span>`);
                        }
                        return lines.join('<br>');
                    }).join('<br>');
                    outPriceHtml = `<span class="text-slate-400 italic">—</span>`;
                } else if (isPerToken) {
                    if (doubaoStyleVideoModels.has(m.alias)) {
                        // ★ 2026-11-02 豆包视频模型（sd-2.0-fast/full/mini、sd-2.5）：
                        //   按分辨率展示合计金额（元/秒），并区分「无参考视频 / 有参考视频」两档
                        //   数据由后端 resolutionPricing 从数据库实时计算下发
                        const rp = m.resolutionPricing;
                        if (rp && Array.isArray(rp.rows) && rp.rows.length) {
                            priceCellHtml = rp.rows.map(r => {
                                const total = Number(r.totalPerSecond || 0);
                                const totalV = Number(r.totalPerSecondWithVideo || 0);
                                const hasVideo = totalV > 0;
                                const lines = [`<span style="color:#d97706;font-weight:600;">${escapeHtml(r.label)} ${symbol}${total.toFixed(4)}/秒</span>`];
                                if (hasVideo) {
                                    lines.push(`<span style="color:#64748b;font-size:12px;">${escapeHtml(r.label)}${m.alias === 'muse2' ? ' 参考视频' : '（含参考视频）'}${symbol}${totalV.toFixed(4)}/秒</span>`);
                                }
                                return lines.join('<br>');
                            }).join('<br>');
                            outPriceHtml = `<span class="text-slate-400 italic">—</span>`;
                        } else {
                            priceCellHtml = `<span class="text-slate-500 italic">按分辨率实际算</span>`;
                            outPriceHtml = `<span class="text-slate-400 italic">—</span>`;
                        }
                    } else if (isUpstream) {
                        // -xb 系列：价格由上游按 token 计费，前端显示"按token实际算"
                        priceCellHtml = `<span class="text-slate-500 italic">按token实际算</span>`;
                        outPriceHtml  = `<span class="text-slate-500 italic">按token实际算</span>`;
                    } else {
                        // 2026-12-28：DeepSeek 自由路由分时段价格（输入/输出/缓存读取）
                        const dsP = getDeepSeekPeriodPricing(m);
                        if (m.contextPricing && (m.contextPricing.standard || m.contextPricing.longContext)) {
                            // ★ 2026-12-30：GPT 6.3 Astra 阶梯计费 —— 表格行展示两档输入/输出（元/1M tokens）
                            const cp = m.contextPricing;
                            const threshold = Number(cp.contextThreshold || 272000);
                            const thLabel = threshold >= 1000 ? (threshold / 1000) + 'K' : String(threshold);
                            const st = cp.standard || {};
                            const lc = cp.longContext || {};
                            priceCellHtml = `<span style="color:#0f172a;">标准 ≤${thLabel} ${symbol}${(Number(st.input || 0) * exchangeRate).toFixed(4)}</span><br><span style="color:#64748b;font-size:12px;">长上下文 >${thLabel} ${symbol}${(Number(lc.input || 0) * exchangeRate).toFixed(4)}</span>`;
                            outPriceHtml = `<span style="color:#d97706;">标准 ≤${thLabel} ${symbol}${(Number(st.output || 0) * exchangeRate).toFixed(4)}</span><br><span style="color:#64748b;font-size:12px;">长上下文 >${thLabel} ${symbol}${(Number(lc.output || 0) * exchangeRate).toFixed(4)}</span>`;
                        } else if (dsP) {
                            const pIn = dsP.peak.input * exchangeRate;
                            const oIn = dsP.offpeak.input * exchangeRate;
                            priceCellHtml = `<span style="color:#0f172a;">高峰 ${symbol}${pIn.toFixed(4)}</span><br><span style="color:#64748b;font-size:12px;">空闲 ${symbol}${oIn.toFixed(4)}</span>`;
                            outPriceHtml = `<span style="color:#d97706;">高峰 ${symbol}${(dsP.peak.output * exchangeRate).toFixed(4)}</span><br><span style="color:#64748b;font-size:12px;">空闲 ${symbol}${(dsP.offpeak.output * exchangeRate).toFixed(4)}</span>`;
                        } else {
                            // ★ 输出价已由后端合并「上游输出价 + 按1M输出tokens加价（元/1M）」
                            //   m.outputPrice 即客户实付单价（元/M tokens），此处直接展示
                            const inp = Number(m.inputPrice  || 0) * exchangeRate;
                            const out = Number(m.outputPrice || 0) * exchangeRate;
                            priceCellHtml = `${symbol}${inp.toFixed(4)}/M`;
                            outPriceHtml  = `${symbol}${out.toFixed(4)}/M`;
                        }
                    }
                } else if (isPerFixed) {
                    // ★ 2026-11-02：优先使用后端 displayLabel（含固定文本「动态计费」/「按实际秒数计费」
                    //   以及固定按次展示价）。后端已按 displayMode 统一计算，前端不再重复拼装。
                    const label = m.displayLabel
                        || (Number(m.displayPrice || 0) > 0 ? `¥${Number(m.displayPrice).toFixed(4)}/次` : '上游计费');
                    priceCellHtml = escapeHtml(label);
                    outPriceHtml  = `<span class="text-slate-400 italic">—</span>`;
                } else if (isPerRequest) {
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/次` : '按次计费');
                    priceCellHtml = escapeHtml(label);
                    outPriceHtml  = `<span class="text-slate-400 italic">—</span>`;
                } else if (isPerSecond) {
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/秒` : '按实际秒数计费');
                    priceCellHtml = escapeHtml(label);
                    outPriceHtml  = `<span class="text-slate-400 italic">—</span>`;
                } else if (isPerMinute) {
                    // ★ 2026-11-27：按分钟计费（视频人像/绿幕抠图、转深度视频）—— 基础价 + 加价 = 元/分钟
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/分钟` : '按分钟计费');
                    priceCellHtml = escapeHtml(label);
                    outPriceHtml  = `<span class="text-slate-400 italic">—</span>`;
                } else if (isPerHour) {
                    // ★ 2026-11-02：按小时计费（mimo-v2.5-asr）—— 基础价(元/小时) + 加价(元/小时)
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/小时` : '按小时计费');
                    priceCellHtml = escapeHtml(label);
                    outPriceHtml  = `<span class="text-slate-400 italic">—</span>`;
                } else if (isPer1kPages) {
                    // 2026-11-14：DeepSeek OCR 按成功页数计费（元/千页）
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/千页` : '按页计费');
                    priceCellHtml = escapeHtml(label);
                    outPriceHtml  = `<span class="text-slate-400 italic">—</span>`;
                } else if (isPer10kChars) {
                    // 2026-11-14：DeepSeek TTS 按计费字符计费（元/万字符）
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/万字符` : '按字符计费');
                    priceCellHtml = escapeHtml(label);
                    outPriceHtml  = `<span class="text-slate-400 italic">—</span>`;
                } else {
                    priceCellHtml = `${symbol}${(Number(m.displayPrice || 0) * exchangeRate).toFixed(4)}`;
                    outPriceHtml  = '—';
                }

                tableHtml += `
                    <tr class="hover:bg-blue-50/50 transition-colors">
                        <td class="py-3 px-5 font-mono text-blue-600 font-medium">${escapeHtml(m.alias || m.model || '')}</td>
                        <td class="py-3 px-5 text-slate-600">${priceCellHtml}</td>
                        <td class="py-3 px-5 text-slate-600">${outPriceHtml}</td>
                    </tr>
                `;
            }

            // ── 卡片（用户控制台模型与价格页）────────────────
            if (pricingGridEl && userId) {
                const isDoubaoVideo = doubaoStyleVideoModels.has(m.alias);
                // ★ 2026-11-02：展示模式由后端 displayMode 统一决定
                //   dynamic / seconds / fixed_request / fixed_second
                const dm = String(m.displayMode || '');
                const isDynamicMode = dm === 'dynamic';
                const isSecondsMode = dm === 'seconds';
                const isFixedReqMode = dm === 'fixed_request';
                const isFixedSecMode = dm === 'fixed_second';
                // ★ 2026-11-10：RunningHub 工具 7 模型按秒公式展示（对外费用 = 基础价/秒×秒数 + 加价/次）
                const isRhPersecMode = dm === 'runninghub_persec' || dm === 'runninghub_persec_unit';
                const badgeClass = isDoubaoVideo ? 'doubao'
                    : (m.tierPricing && Array.isArray(m.tierPricing.rows) && m.tierPricing.rows.length) ? 'second'
                    : isRhPersecMode ? 'second'
                    : isDynamicMode ? 'default'
                    : isSecondsMode ? 'second'
                    : isFixedSecMode ? 'second'
                    : isPerToken ? 'token'
                    : isPerFixed ? 'request'
                    : isPerRequest ? 'request'
                    : isPerSecond ? 'second'
                    : isPerMinute ? 'minute'
                    : isPerHour ? 'hour'
                    : isPer1kPages ? 'request'
                    : isPer10kChars ? 'request' : 'default';
                const badgeLabel = isDoubaoVideo ? (m.alias === 'video-SD-human' ? '数字人视频'
                    : randianVideoModels.has(m.alias) ? '字节跳动Seedance'
                    : pixverseVideoModels.has(m.alias) ? 'PixVerse'
                    : muse2VideoModels.has(m.alias) ? 'muse2'
                    : happywanVideoModels.has(m.alias) ? '特价版api'
                    : '豆包视频')
                    : (m.tierPricing && Array.isArray(m.tierPricing.rows) && m.tierPricing.rows.length) ? '分档计费'
                    : isRhPersecMode ? '按秒'
                    : isDynamicMode ? '动态计费'
                    : isSecondsMode ? '按秒'
                    : isFixedSecMode ? '按秒'
                    : isPerToken ? '按 token'
                    : isPerFixed ? '按次'
                    : isPerRequest ? '按次'
                    : isPerSecond ? '按秒'
                    : isPerMinute ? '按分钟'
                    : isPerHour ? '按小时'
                    : isPer1kPages ? '按千页'
                    : isPer10kChars ? '按万字符' : '按次';

                let priceLines = [];
                const tierPricing = m.tierPricing;
                if (tierPricing && Array.isArray(tierPricing.rows) && tierPricing.rows.length) {
                    // ★ 2026-11-02 可灵-Omni（kling-v3-omni-cankao）分档展示
                    //   按「时长 × 模式」列出各档位合计价：基础价（元/次）+ 加价（元/秒）× 时长
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">计费方式</span><span class="mp-price-val muted">按档位计费</span></div>`);
                    tierPricing.rows.forEach(r => {
                        const total = Number(r.total || 0);
                        priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">${escapeHtml(r.modeLabel || r.mode)} · ${escapeHtml(r.durationLabel || (r.duration + '秒'))}</span><span class="mp-price-val accent">${symbol}${total.toFixed(4)}<span class="mp-price-sub">/次</span></span></div>`);
                    });
                } else if (seedreamImageModels.has(m.alias) && m.seedreamPricing && Array.isArray(m.seedreamPricing.rows) && m.seedreamPricing.rows.length) {
                    // ★ 2026-11-16 字节跳动AI Seedream 5.0 生图：按 1K / 2K 展示最终价（成本价 + 加价 = 元/张）
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">计费方式</span><span class="mp-price-val muted">按分辨率 · 按张</span></div>`);
                    m.seedreamPricing.rows.forEach(r => {
                        const total = Number(r.total || 0);
                        priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">${escapeHtml(r.label)}</span><span class="mp-price-val accent">${symbol}${total.toFixed(4)}<span class="mp-price-sub">/张</span></span></div>`);
                    });
                    // 2026-12-06：输入图片按张计费（即梦 5.5 / 5.0 Pro）
                    const inputImgPrice = Number(m.seedreamPricing.inputImagePrice || 0);
                    if (inputImgPrice > 0) {
                        const free = Number(m.seedreamPricing.inputImageFree || 0);
                        priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">输入图${free > 0 ? `（首${free}张免费）` : ''}</span><span class="mp-price-val accent">${symbol}${inputImgPrice.toFixed(4)}<span class="mp-price-sub">/张</span></span></div>`);
                    }
                } else if (isDoubaoVideo) {
                    // ★ 2026-11-02 豆包视频模型（sd-2.0-fast/full/mini、sd-2.5）：
                    //   按分辨率展示合计金额（元/秒），并区分「无参考视频 / 有参考视频」两档
                    //   数据由后端 resolutionPricing 从数据库实时计算下发
                    const rp = m.resolutionPricing;
                    if (rp && Array.isArray(rp.rows) && rp.rows.length) {
                        rp.rows.forEach(r => {
                            const total = Number(r.totalPerSecond || 0);
                            const totalV = Number(r.totalPerSecondWithVideo || 0);
                            priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">${escapeHtml(r.label)}</span><span class="mp-price-val accent">${symbol}${total.toFixed(4)}<span class="mp-price-sub">/秒</span></span></div>`);
                            if (totalV > 0) {
                                priceLines.push(`<div class="mp-price-row"><span class="mp-price-key" style="padding-left:8px;font-size:11px;">${m.alias === 'muse2' ? '参考视频' : '含参考视频'}</span><span class="mp-price-val muted">${symbol}${totalV.toFixed(4)}<span class="mp-price-sub">/秒</span></span></div>`);
                            }
                        });
                    } else {
                        // 未下发 resolutionPricing 时的兜底展示：按秒计费（避免出现「按分辨率实际算」这种非正式口径）
                        priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">计费方式</span><span class="mp-price-val muted">按秒计费</span></div>`);
                    }
                } else if (isPerToken) {
                    const dsP = getDeepSeekPeriodPricing(m);
                    if (isUpstream) {
                        priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">输入</span><span class="mp-price-val muted">按token实际算</span></div>`);
                        priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">输出</span><span class="mp-price-val muted">按token实际算</span></div>`);
                    } else if (m.contextPricing && (m.contextPricing.standard || m.contextPricing.longContext)) {
                        // ★ 2026-12-30：GPT 6.3 Astra 阶梯计费（标准 / 长上下文 × 输入/输出/缓存读取/缓存写入）
                        const cp = m.contextPricing;
                        const threshold = Number(cp.contextThreshold || 272000);
                        const thLabel = threshold >= 1000 ? (threshold / 1000) + 'K' : String(threshold);
                        const fmtCtx = (v) => {
                            const n = Number(v || 0) * exchangeRate;
                            const s = n.toFixed(4);
                            return (n > 0 && Number(s) === 0) ? n.toFixed(6) : s;
                        };
                        const tiers = [
                            { key: 'standard', label: `标准（上下文长度 ≤ ${thLabel}）` },
                            { key: 'longContext', label: `长上下文（上下文长度 > ${thLabel}）` },
                        ];
                        tiers.forEach((t, idx) => {
                            const row = cp[t.key] || {};
                            priceLines.push(`<div class="mp-price-row mp-ds-period"${idx === 0 ? ' style="border-top:none;margin-top:0;padding-top:0;"' : ''}><span class="mp-price-key">${escapeHtml(t.label)}（元/1M tokens）</span></div>`);
                            priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">输入</span><span class="mp-price-val">${symbol}${fmtCtx(row.input)}</span></div>`);
                            priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">输出</span><span class="mp-price-val accent">${symbol}${fmtCtx(row.output)}</span></div>`);
                            priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">缓存读取</span><span class="mp-price-val">${symbol}${fmtCtx(row.cacheRead)}</span></div>`);
                            priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">缓存写入</span><span class="mp-price-val">${symbol}${fmtCtx(row.cacheWrite)}</span></div>`);
                        });
                    } else if (dsP) {
                        // 2026-12-28：DeepSeek 自由路由/分时段价格（元/1M tokens）
                        //   高峰/空闲分别展示：输入、输出、缓存读取
                        const fmt = (v) => {
                            const n = Number(v) * exchangeRate;
                            const s = n.toFixed(4);
                            return (n > 0 && Number(s) === 0) ? n.toFixed(6) : s;
                        };
                        const routeLabel = dsP.mode === 'auto'
                            ? `自由路由 · 当前走 ${dsP.channelLabel || '—'}`
                            : (dsP.channelLabel ? `当前渠道：${dsP.channelLabel}` : '');
                        if (routeLabel) {
                            priceLines.push(`<div class="mp-price-row mp-ds-route"><span class="mp-price-key">${escapeHtml(routeLabel)}</span></div>`);
                        }
                        priceLines.push(`<div class="mp-price-row mp-ds-period"><span class="mp-price-key">高峰时段（元/1M tokens）</span></div>`);
                        priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">输入</span><span class="mp-price-val">${symbol}${fmt(dsP.peak.input)}</span></div>`);
                        priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">输出</span><span class="mp-price-val accent">${symbol}${fmt(dsP.peak.output)}</span></div>`);
                        priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">缓存读取</span><span class="mp-price-val">${symbol}${fmt(dsP.peak.inputCached)}</span></div>`);
                        priceLines.push(`<div class="mp-price-row mp-ds-period"><span class="mp-price-key">空闲时段（元/1M tokens）</span></div>`);
                        priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">输入</span><span class="mp-price-val">${symbol}${fmt(dsP.offpeak.input)}</span></div>`);
                        priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">输出</span><span class="mp-price-val accent">${symbol}${fmt(dsP.offpeak.output)}</span></div>`);
                        priceLines.push(`<div class="mp-price-row mp-ds-sub"><span class="mp-price-key">缓存读取</span><span class="mp-price-val">${symbol}${fmt(dsP.offpeak.inputCached)}</span></div>`);
                    } else {
                        const inp = Number(m.inputPrice  || 0) * exchangeRate;
                        const out = Number(m.outputPrice || 0) * exchangeRate;
                        priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">输入</span><span class="mp-price-val">${symbol}${inp.toFixed(4)}<span class="mp-price-sub">/M tokens</span></span></div>`);
                        priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">输出</span><span class="mp-price-val accent">${symbol}${out.toFixed(4)}<span class="mp-price-sub">/M tokens</span></span></div>`);
                        // 2026-12-28：上下文缓存读取 / 写入价（GLM / Claude / Kimi 等模型有值时展示）
                        const cachedRead = Number(m.inputCachedPrice || 0) * exchangeRate;
                        if (cachedRead > 0) {
                            priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">缓存读取</span><span class="mp-price-val">${symbol}${cachedRead.toFixed(4)}<span class="mp-price-sub">/M tokens</span></span></div>`);
                        }
                        const cacheWrite = Number(m.inputCacheWritePrice || 0) * exchangeRate;
                        if (cacheWrite > 0) {
                            priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">缓存写入</span><span class="mp-price-val">${symbol}${cacheWrite.toFixed(4)}<span class="mp-price-sub">/M tokens</span></span></div>`);
                        }
                    }
                } else if (isPerFixed) {
                    // ★ 2026-11-02：统一使用后端 displayLabel
                    //   （含固定文本「动态计费」/「按实际秒数计费」/ 固定按次或按秒展示价）
                    // ★ 2026-11-10：RunningHub 工具按秒模型费用文字后追加说明「（按完成时长计算秒数）」
                    const label = m.displayLabel
                        || (Number(m.displayPrice || 0) > 0 ? `¥${Number(m.displayPrice).toFixed(4)}/次` : '上游计费');
                    const feeKey = dm === 'runninghub_persec' || dm === 'runninghub_persec_unit' ? '费用（按完成时长计算秒数）' : '费用';
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">${feeKey}</span><span class="mp-price-val accent">${escapeHtml(label)}</span></div>`);
                } else if (isPerRequest) {
                    // image-2 / gpt-image-2 等按次模型：displayLabel 格式为 "¥0.1000/次"
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/次` : '按次计费');
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">费用</span><span class="mp-price-val accent">${escapeHtml(label)}</span></div>`);
                } else if (isPerSecond) {
                    // video-1.0/1.5/eh-* 等按秒模型：displayLabel 格式为 "¥0.1xxx/秒" 或 "按实际秒数计费"
                    // ★ 2026-11-10：RunningHub 工具按秒模型（image-cutout）费用文字后追加说明「（按完成时长计算秒数）」
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/秒` : '按实际秒数计费');
                    const feeKey = dm === 'runninghub_persec' || dm === 'runninghub_persec_unit' ? '费用（按完成时长计算秒数）' : '费用';
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">${feeKey}</span><span class="mp-price-val accent">${escapeHtml(label)}</span></div>`);
                } else if (isPerMinute) {
                    // ★ 2026-11-27：按分钟计费（视频人像/绿幕抠图、转深度视频）
                    //   扣费 = 输出分钟数 × 分辨率系数 × (基础价元/分钟 + 加价元/分钟)
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/分钟` : '按分钟计费');
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">费用</span><span class="mp-price-val accent">${escapeHtml(label)}</span></div>`);
                    if (m.note) {
                        priceLines.push(`<div class="mp-price-row" style="font-size:11px;opacity:.7;line-height:1.5"><span class="mp-price-key">计费说明</span><span class="mp-price-val muted">${escapeHtml(m.note)}</span></div>`);
                    }
                } else if (isPerHour) {
                    // ★ 2026-11-02：按小时计费（mimo-v2.5-asr）—— 基础价(元/小时) + 加价(元/小时)
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/小时` : '按小时计费');
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">费用</span><span class="mp-price-val accent">${escapeHtml(label)}</span></div>`);
                } else if (isPer1kPages) {
                    // 2026-11-14：DeepSeek OCR 按成功页数计费（元/千页）
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/千页` : '按页计费');
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">费用</span><span class="mp-price-val accent">${escapeHtml(label)}</span></div>`);
                } else if (isPer10kChars) {
                    // 2026-11-14：DeepSeek TTS 按计费字符计费（元/万字符）
                    const label = m.displayLabel || (m.displayPrice > 0 ? `¥${m.displayPrice.toFixed(4)}/万字符` : '按字符计费');
                    priceLines.push(`<div class="mp-price-row"><span class="mp-price-key">费用</span><span class="mp-price-val accent">${escapeHtml(label)}</span></div>`);
                }

                modelCards.push({
                    alias: m.alias || m.model || '',
                    model: m.model || '',
                    description: m.description || '',
                    badgeClass, badgeLabel,
                    priceHtml: priceLines.join(''),
                    category: resolveModelCategory(m),
                    searchText: `${m.alias || ''} ${m.model || ''} ${m.description || ''}`.toLowerCase(),
                });
            }
        });

        // ── 一次性写入 DOM ──────────────────────────────────
        if (listEl)   listEl.innerHTML = tableHtml;
        if (privateEl) privateEl.innerHTML = tableHtml;

        // 分类标签定义挂到全局，供搜索事件回调复用
        window._mpTabs = MODEL_CATEGORY_TABS;
        if (typeof initPricingSearch === 'function') initPricingSearch();

        if (pricingGridEl) {
            if (!userId) {
                pricingGridEl.innerHTML = `<div class="mp-empty"><div class="mp-empty-title">${loginRequiredText}</div></div>`;
            } else {
                renderPricingSections(modelCards, MODEL_CATEGORY_TABS);
            }
        }

        // ── 首页模型网格（真实数据，登录后显示价格）─────────────
        const gridEl = document.getElementById('landingModelGrid');
        if (gridEl) {
            const isLoggedIn = !!localStorage.getItem('userId');
            const exchangeRate = currentLang === 'en' ? 0.14 : 1.0;
            const symbol = t('currency_symbol') || '¥';

            // LLM 模型优先排前面
            const llmPrefixes = ['claude', 'gpt', 'grok', 'deepseek', 'qwen', 'doubao', 'kimi', 'moonshot', 'glm', 'yi', 'minimax', 'baichuan', 'spark', 'gemini', 'anthropic'];
            const sorted = [...models].sort((a, b) => {
                const nameA = a.alias || a.model || '';
                const nameB = b.alias || b.model || '';
                const ia = llmPrefixes.findIndex(p => nameA.toLowerCase().startsWith(p));
                const ib = llmPrefixes.findIndex(p => nameB.toLowerCase().startsWith(p));
                if (ia !== -1 && ib !== -1) return ia - ib;
                if (ia !== -1) return -1;
                if (ib !== -1) return 1;
                return nameA.localeCompare(nameB);
            });

            const brands = [
                { bg: 'rgba(99,102,241,0.15)', color: '#a5b4fc', border: 'rgba(99,102,241,0.3)' },
                { bg: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: 'rgba(16,185,129,0.3)' },
                { bg: 'rgba(245,158,11,0.15)', color: '#fcd34d', border: 'rgba(245,158,11,0.3)' },
                { bg: 'rgba(244,63,94,0.15)', color: '#fda4af', border: 'rgba(244,63,94,0.3)' },
                { bg: 'rgba(6,182,212,0.15)', color: '#67e8f9', border: 'rgba(6,182,212,0.3)' },
                { bg: 'rgba(139,92,246,0.15)', color: '#c4b5fd', border: 'rgba(139,92,246,0.3)' },
                { bg: 'rgba(59,130,246,0.15)', color: '#93c5fd', border: 'rgba(59,130,246,0.3)' },
                { bg: 'rgba(236,72,153,0.15)', color: '#f9a8d4', border: 'rgba(236,72,153,0.3)' },
            ];

            gridEl.innerHTML = sorted.map((m, i) => {                const c = brands[i % brands.length];
                let priceTag = '';
                if (isLoggedIn) {
                    if (m.pricingType === 'per_token') {
                        if (m.upstreamPricing) {
                            priceTag = `<span style="font-size:10px;opacity:0.7;margin-left:6px">按token实际算</span>`;
                        } else if (m.contextPricing && (m.contextPricing.standard || m.contextPricing.longContext)) {
                            // ★ 2026-12-30：GPT 6.3 Astra 阶梯计费精简展示（标准 / 长上下文 起价）
                            const st = m.contextPricing.standard || {};
                            const lc = m.contextPricing.longContext || {};
                            const threshold = Number(m.contextPricing.contextThreshold || 272000);
                            const thLabel = threshold >= 1000 ? (threshold / 1000) + 'K' : String(threshold);
                            priceTag = `<span style="font-size:10px;opacity:0.78;margin-left:6px">标准≤${thLabel} ${symbol}${(Number(st.input || 0) * exchangeRate).toFixed(4)}/${symbol}${(Number(st.output || 0) * exchangeRate).toFixed(4)}</span><span style="font-size:10px;opacity:0.6;margin-left:4px">长上下文>${thLabel} ${symbol}${(Number(lc.input || 0) * exchangeRate).toFixed(4)}/${symbol}${(Number(lc.output || 0) * exchangeRate).toFixed(4)}</span>`;
                        } else {
                            const inp = Number(m.inputPrice  || 0) * exchangeRate;
                            const out = Number(m.outputPrice || 0) * exchangeRate;
                            priceTag = `<span style="font-size:10px;opacity:0.7;margin-left:6px">${symbol}${inp.toFixed(4)}/${symbol}${out.toFixed(4)}</span>`;
                        }
                    } else {
                        // ★ 2026-11-02：非 token 模型统一使用后端 displayLabel
                        //   （含「动态计费」/「按实际秒数计费」/「¥x.xxxx/次」等固定文案）
                        const dl = String(m.displayLabel || '').trim();
                        if (dl) {
                            priceTag = `<span style="font-size:10px;opacity:0.7;margin-left:6px">${escapeHtml(dl)}</span>`;
                        } else if (m.pricingType === 'per_request' || m.pricingType === 'request') {
                            const display = Number(m.displayPrice || 0);
                            priceTag = display > 0
                                ? `<span style="font-size:10px;opacity:0.7;margin-left:6px">${symbol}${display.toFixed(4)}/次</span>`
                                : `<span style="font-size:10px;opacity:0.7;margin-left:6px">按次计费</span>`;
                        } else if (m.pricingType === 'per_second' || m.pricingType === 'second') {
                            const display = Number(m.displayPrice || 0);
                            priceTag = display > 0
                                ? `<span style="font-size:10px;opacity:0.7;margin-left:6px">${symbol}${display.toFixed(4)}/秒</span>`
                                : `<span style="font-size:10px;opacity:0.7;margin-left:6px">按实际秒数</span>`;
                        } else if (m.pricingType === 'per_minute' || m.pricingType === 'minute') {
                            const display = Number(m.displayPrice || 0);
                            priceTag = display > 0
                                ? `<span style="font-size:10px;opacity:0.7;margin-left:6px">${symbol}${display.toFixed(4)}/分钟</span>`
                                : `<span style="font-size:10px;opacity:0.7;margin-left:6px">按分钟计费</span>`;
                        } else if (m.pricingType === 'per_hour' || m.pricingType === 'hour') {
                            const display = Number(m.displayPrice || 0);
                            priceTag = display > 0
                                ? `<span style="font-size:10px;opacity:0.7;margin-left:6px">${symbol}${display.toFixed(4)}/小时</span>`
                                : `<span style="font-size:10px;opacity:0.7;margin-left:6px">按小时计费</span>`;
                        } else if (m.pricingType === 'per_1k_pages') {
                            const display = Number(m.displayPrice || 0);
                            priceTag = display > 0
                                ? `<span style="font-size:10px;opacity:0.7;margin-left:6px">${symbol}${display.toFixed(4)}/千页</span>`
                                : `<span style="font-size:10px;opacity:0.7;margin-left:6px">按页计费</span>`;
                        } else if (m.pricingType === 'per_10k_chars') {
                            const display = Number(m.displayPrice || 0);
                            priceTag = display > 0
                                ? `<span style="font-size:10px;opacity:0.7;margin-left:6px">${symbol}${display.toFixed(4)}/万字符</span>`
                                : `<span style="font-size:10px;opacity:0.7;margin-left:6px">按字符计费</span>`;
                        } else {
                            const display = Number(m.displayPrice || 0);
                            priceTag = display > 0
                                ? `<span style="font-size:10px;opacity:0.7;margin-left:6px">${symbol}${display.toFixed(4)}</span>`
                                : `<span style="font-size:10px;opacity:0.7;margin-left:6px">上游计费</span>`;
                        }
                    }
                }
                const modelLabel = m.alias || m.model || '';
                return `<span style="display:inline-flex;align-items:center;flex-wrap:wrap;padding:8px 14px;border-radius:10px;border:1px solid ${c.border};background:${c.bg};color:${c.color};font-size:12px;font-weight:500;font-family:'JetBrains Mono','Fira Code',monospace;line-height:1.4;">${escapeHtml(modelLabel)}${priceTag}</span>`;
            }).join('');

            // 2026-12-13：模型生态区同步渲染（仅管理员启用的模型）
            try {
                const cloudEl = document.getElementById('landingModelCloud');
                if (cloudEl) cloudEl.innerHTML = gridEl.innerHTML;
                const countEl = document.getElementById('landingModelCount');
                if (countEl) countEl.textContent = String(models.length);
                const statModels = document.getElementById('landingStatModels');
                if (statModels) statModels.textContent = String(models.length) + '+';
            } catch (_) {}

            // 动态更新首页模型数量描述
            const sectionH2 = document.querySelector('#landingModelGrid')?.closest('.landing-section')?.querySelector('h2');
            if (sectionH2) {
                sectionH2.textContent = `一个接口，接入 ${models.length} 个模型`;
            }
            const sectionP = document.querySelector('#landingModelGrid')?.closest('.landing-section')?.querySelector('p.sub-h2');
            if (sectionP) {
                // 根据模型类型生成描述
                const llmCount = models.filter(m => m.pricingType === 'per_token').length;
                const imgCount = models.filter(m => ['image-2-pro'].includes(m.model)).length;
                const videoCount = models.filter(m => (m.model || '').includes('video')).length;
                const otherCount = models.length - llmCount - imgCount - videoCount;
                const parts = [];
                if (llmCount > 0) parts.push(`文本生成`);
                if (imgCount > 0) parts.push(`图像理解`);
                if (videoCount > 0) parts.push(`视频生成`);
                if (otherCount > 0) parts.push(`多模态`);
                sectionP.textContent = parts.length > 0 ? `覆盖 ${parts.join('、')} 等能力` : `覆盖文本生成、图像理解、视频生成等多模态能力`;
            }
        }

        // 移动端：把模型价格表转为卡片布局（注入 data-label + class）
        ['publicModelList', 'privateModelList'].forEach(id => {
            const tbody = document.getElementById(id);
            const tbl = tbody && tbody.closest('table');
            if (!tbl) return;
            tbl.classList.add('uc-table-mobile-cards');
            tbody.querySelectorAll('tr').forEach(tr => {
                const tds = tr.children;
                if (tds.length >= 3) {
                    tds[0].setAttribute('data-label', '模型');
                    tds[1].setAttribute('data-label', '输入价格');
                    tds[2].setAttribute('data-label', '输出价格');
                }
            });
        });
    } catch(e) {
        console.error("模型列表加载失败", e);
    }
}

// 豆包视频模型计费信息（2026-08-12：移除具体价格，只显示"按tokens计算"）
function getDoubaoVideoPricing(alias) {
    const pricing = {
        'sd-2.0-fast': [
            { label: '480P/720P', price: '按tokens计算' },
        ],
        'sd-2.0-full': [
            { label: '480P/720P', price: '按tokens计算' },
            { label: '1080P',      price: '按tokens计算' },
            { label: '4K',         price: '按tokens计算' },
        ],
        'sd-2.0-mini': [
            { label: '480P/720P', price: '按tokens计算' },
        ],
        'sd-2.5': [
            { label: '480P/720P', price: '按tokens计算' },
        ],
    };
    return pricing[alias] || [];
}

// 模型列表被管理员隐藏时显示占位提示
function renderModelsHiddenBanner() {
    const grid = document.getElementById('landingModelGrid');
    if (grid) {
        const isEn = currentLang === 'en';
        grid.innerHTML = `
            <div style="grid-column:1/-1;text-align:center;padding:48px 24px;">
                <div style="font-size:48px;margin-bottom:12px;">🔒</div>
                <div style="font-size:16px;color:rgb(var(--text-secondary));">${isEn ? 'Model list is temporarily unavailable' : '模型列表暂时不可用'}</div>
                <div style="font-size:13px;color:rgb(var(--text-muted));margin-top:6px;">${isEn ? 'Please try again later' : '请稍后再试'}</div>
            </div>
        `;
    }
    // 用户控制台「模型与价格」页签也隐藏
    const pricingTable = document.getElementById('ucPagePricing');
    if (pricingTable) {
        const existing = pricingTable.querySelector('.models-hidden-banner');
        if (!existing) {
            const banner = document.createElement('div');
            banner.className = 'models-hidden-banner';
            banner.style.cssText = 'text-align:center;padding:48px 24px;color:rgb(var(--text-muted));font-size:14px;';
            const isEn = currentLang === 'en';
            banner.innerHTML = `🔒 ${isEn ? 'Model list is temporarily unavailable' : '模型列表暂时不可用'}`;
            const tableWrap = pricingTable.querySelector('.table-wrap');
            if (tableWrap) {
                tableWrap.style.display = 'none';
                pricingTable.insertBefore(banner, tableWrap);
            }
        }
    }
}

// ==========================================
// 3. UI 交互与认证逻辑
// ==========================================

function openAuthModal() {
    document.getElementById('authModal').classList.remove('hidden');
    // 如果是注册模式打开，顺便刷新一下验证码
    if (!isLoginMode) refreshCaptcha();
}

function closeAuthModal() {
    document.getElementById('authModal').classList.add('hidden');
}

// ================= 找回密码（2026-12-28 新增） =================
let forgotCaptchaId = '';
let forgotCodeTimer = null;

function openForgotModal() {
    const login = document.getElementById('authModal');
    if (login) login.classList.add('hidden');
    const modal = document.getElementById('forgotModal');
    if (modal) modal.classList.remove('hidden');
    const pwdEl = document.getElementById('forgotNewPassword');
    if (pwdEl) pwdEl.value = '';
    const codeEl = document.getElementById('forgotVerifyCode');
    if (codeEl) codeEl.value = '';
    const capEl = document.getElementById('forgotCaptchaCode');
    if (capEl) capEl.value = '';
    refreshForgotCaptcha();
}

function closeForgotModal() {
    const modal = document.getElementById('forgotModal');
    if (modal) modal.classList.add('hidden');
}

async function refreshForgotCaptcha() {
    try {
        const res = await fetch(`${API_BASE}/captcha`);
        const data = await res.json();
        forgotCaptchaId = data.captchaId;
        const box = document.getElementById('forgotCaptchaImgContainer');
        if (box) box.innerHTML = data.img;
    } catch (err) {
        showToast(t('msg_err_captcha'));
    }
}

async function sendForgotCode() {
    const email = (document.getElementById('forgotEmail').value || '').trim();
    const captchaCode = (document.getElementById('forgotCaptchaCode').value || '').trim();
    if (!email) return alert('请输入邮箱账号');
    if (!captchaCode) return alert('请输入图形验证码');

    const btn = document.getElementById('forgotSendCodeBtn');
    btn.disabled = true;
    btn.innerText = t('msg_send_code');

    try {
        const res = await fetch(`${API_BASE}/forgot-password/send-code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, captchaId: forgotCaptchaId, captchaCode })
        });
        const data = await res.json();
        if (res.ok) {
            showToast(t('msg_code_sent'));
            let countdown = 60;
            if (forgotCodeTimer) clearInterval(forgotCodeTimer);
            forgotCodeTimer = setInterval(() => {
                btn.innerText = `${countdown}${t('msg_retry')}`;
                if (--countdown < 0) {
                    clearInterval(forgotCodeTimer);
                    forgotCodeTimer = null;
                    btn.disabled = false;
                    btn.innerText = t('auth_get_verify');
                }
            }, 1000);
        } else {
            throw new Error(data.error || '验证码发送失败');
        }
    } catch (err) {
        showToast(err.message || '验证码发送失败');
        btn.disabled = false;
        btn.innerText = t('auth_get_verify');
        refreshForgotCaptcha();
    }
}

async function handleForgotReset(e) {
    e.preventDefault();
    const email = (document.getElementById('forgotEmail').value || '').trim();
    const code = (document.getElementById('forgotVerifyCode').value || '').trim();
    const newPassword = document.getElementById('forgotNewPassword').value || '';
    if (!/^\d{6}$/.test(code)) return alert('请输入 6 位邮箱验证码');
    if (newPassword.length < 6) return alert('新密码长度至少 6 位');

    const btn = document.getElementById('forgotSubmitBtn');
    btn.disabled = true;
    try {
        const res = await fetch(`${API_BASE}/forgot-password/reset`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, code, newPassword })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '密码重置失败');
        showToast(t('msg_pwd_success'));
        closeForgotModal();
        // 重置后自动切回登录面板，并带上邮箱方便直接登录
        const emailInput = document.getElementById('email');
        if (emailInput) emailInput.value = email;
        isLoginMode = true;
        const titleEl = document.getElementById('authTitle');
        if (titleEl) titleEl.setAttribute('data-i18n', 'auth_title_login');
        const submitEl = document.getElementById('submitBtn');
        if (submitEl) submitEl.setAttribute('data-i18n', 'auth_btn_login');
        const toggleEl = document.getElementById('toggleAuthMode');
        if (toggleEl) toggleEl.setAttribute('data-i18n', 'auth_toggle_register');
        const regGroup = document.getElementById('registerGroup');
        if (regGroup) regGroup.classList.add('hidden');
        updateDOMTexts();
        openAuthModal();
    } catch (err) {
        alert(err.message || '密码重置失败');
    } finally {
        btn.disabled = false;
    }
}

// 刷新图形验证码
async function refreshCaptcha() {
    try {
        const res = await fetch(`${API_BASE}/captcha`);
        const data = await res.json();
        currentCaptchaId = data.captchaId;
        document.getElementById('captchaImgContainer').innerHTML = data.img;
    } catch (err) {
        showToast(t('msg_err_captcha'));
    }
}

// 切换登录/注册模式
function toggleMode() {
    isLoginMode = !isLoginMode;

    document.getElementById('authTitle').setAttribute('data-i18n', isLoginMode ? 'auth_title_login' : 'auth_title_register');
    document.getElementById('submitBtn').setAttribute('data-i18n', isLoginMode ? 'auth_btn_login' : 'auth_btn_register');
    document.getElementById('toggleAuthMode').setAttribute('data-i18n', isLoginMode ? 'auth_toggle_register' : 'auth_toggle_login');

    const regGroup = document.getElementById('registerGroup');
    regGroup.classList.toggle('hidden', isLoginMode);

    if (!isLoginMode) {
        refreshCaptcha();
        document.getElementById('verifyCode').required = true;
        document.getElementById('captchaCode').required = true;
    } else {
        document.getElementById('verifyCode').required = false;
        document.getElementById('captchaCode').required = false;
    }

    updateDOMTexts(); // 触发翻译更新
}

// 发送邮箱验证码
async function sendCode() {
    const email = document.getElementById('email').value;
    const captchaCode = document.getElementById('captchaCode').value;

    if (!email) return alert('Email required');
    if (!captchaCode) return alert('Captcha required');

    const btn = document.getElementById('sendCodeBtn');
    btn.disabled = true;
    btn.innerText = t('msg_send_code');

    try {
        const res = await fetch(`${API_BASE}/send-code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, captchaId: currentCaptchaId, captchaCode })
        });
        const data = await res.json();

        if(res.ok) {
            showToast(t('msg_code_sent'));
            let countdown = 60;
            const timer = setInterval(() => {
                btn.innerText = `${countdown}${t('msg_retry')}`;
                if(--countdown < 0) {
                    clearInterval(timer);
                    btn.disabled = false;
                    btn.innerText = t('auth_get_verify');
                }
            }, 1000);
        } else {
            throw new Error(data.error);
        }
    } catch (err) {
        alert('Failed: ' + err.message);
        btn.disabled = false;
        btn.innerText = t('auth_get_verify');
        refreshCaptcha();
    }
}

// 提交登录或注册
async function handleAuth(e) {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const code = document.getElementById('verifyCode').value;

    const endpoint = isLoginMode ? '/login' : '/register';
    const payload = isLoginMode ? { email, password } : { email, password, code };

    try {
        const res = await fetch(`${API_BASE}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (res.ok) {
            localStorage.setItem('userId', data.userId);
            if (data.token) localStorage.setItem('userToken', data.token);
            currentUser = data.userId;
            showToast(t('msg_login_success'));
            closeAuthModal();
            loadDashboard();
            // 登录成功后立即按当前用户豁免状态刷新价格表
            fetchModels();
        } else {
            alert(data.error);
        }
    } catch (err) {
        alert(t('msg_err_network'));
    }
}

function toggleSettingsMenu() {
    const el = document.getElementById('settingsDropdown');
    if (el) el.classList.toggle('hidden');
}

function openPasswordModal() {
    // 关闭新版的用户菜单（替代旧的 settingsDropdown）
    const ucMenu = document.getElementById('ucUserMenu');
    if (ucMenu) ucMenu.classList.remove('open');
    const sd = document.getElementById('settingsDropdown');
    if (sd) sd.classList.add('hidden');
    document.getElementById('passwordModal').classList.remove('hidden');
    document.getElementById('oldPwd').value = '';
    document.getElementById('newPwd').value = '';
}

function closePasswordModal() {
    document.getElementById('passwordModal').classList.add('hidden');
}

// 点击页面其他区域关闭下拉菜单
window.addEventListener('click', function(e) {
    // 旧版 settingsDropdown（兼容保留）
    const menu = document.getElementById('userMenu');
    if (menu && !menu.contains(e.target)) {
        const sd = document.getElementById('settingsDropdown');
        if (sd) sd.classList.add('hidden');
    }
});

function switchTab(tabId) {
    const tabs = ['python', 'nodejs', 'curl', 'go', 'curl-image', 'curl-video'];

    tabs.forEach(t => {
        const content = document.getElementById('code-' + t);
        const tabBtn = document.getElementById('tab-' + t);
        if(!content || !tabBtn) return; // 容错处理

        if (t === tabId) {
            content.classList.remove('hidden');
            content.classList.add('block');
            tabBtn.classList.remove('border-transparent', 'hover:text-slate-600', 'hover:border-slate-300', 'text-slate-500');
            tabBtn.classList.add('border-blue-600', 'text-blue-600', 'bg-slate-50');
        } else {
            content.classList.add('hidden');
            content.classList.remove('block');
            tabBtn.classList.add('border-transparent', 'hover:text-slate-600', 'hover:border-slate-300', 'text-slate-500');
            tabBtn.classList.remove('border-blue-600', 'text-blue-600', 'bg-slate-50');
        }
    });
}

// 提交修改密码
async function handlePasswordChange(e) {
    e.preventDefault();
    const oldPassword = document.getElementById('oldPwd').value;
    const newPassword = document.getElementById('newPwd').value;
    try {
        const res = await fetch(`${API_BASE}/user/password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser, oldPassword, newPassword })
        });
        const data = await res.json();
        if(res.ok) {
            if (data.token) localStorage.setItem('userToken', data.token);
            showToast(t('msg_pwd_success'));
            closePasswordModal();
        } else {
            alert('Failed: ' + data.error);
        }
    } catch (err) {
        alert(t('msg_err_network'));
    }
}

// 把原始余额（人民币）渲染到仪表盘余额卡片 / 顶部用户菜单
//   - 汇率与货币符号统一在这里处理，充值成功后静默刷新也复用同一逻辑
function renderBalanceDisplay(rawBalance) {
    const isEn = currentLang === 'en';
    const exchangeRate = isEn ? 0.14 : 1.0; // 1元人民币 = 0.14美元
    const symbol = t('currency_symbol');   // 获取 ￥ 或 $

    const convertedBalance = (Number(rawBalance) * exchangeRate).toFixed(4);

    // 渲染 dashboard 卡片余额
    const bs = document.getElementById('balanceSymbol');
    const bd = document.getElementById('balanceDisplay');
    if (bs) bs.innerText = symbol;
    if (bd) bd.innerText = convertedBalance;

    // 顶部 app bar 用户菜单里的余额
    const ubEl = document.getElementById('ucUserBalance');
    if (ubEl) ubEl.innerText = `余额 ${symbol}${convertedBalance}`;

    return convertedBalance;
}

// 静默刷新余额与账单（不切换页签 / 不清空当前页面）
//   - 用于充值成功后自动更新余额，避免用户以为「钱付了没到账」
async function refreshBalanceSilently() {
    if (!currentUser) return;
    try {
        const res = await fetch(`${API_BASE}/user/info?userId=${encodeURIComponent(currentUser)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data && typeof data.balance !== 'undefined') {
            renderBalanceDisplay(data.balance || 0);
        }
        try { loadRecentBilling(_billingPager.page); } catch (_) {}
    } catch (_) {}
}

// 2026-12-14：控制台余额/流水自动轮询
//   背景：用户反馈「调用一直扣费，但页面上余额始终不变」。
//   旧实现只在「进页面」和「充值成功」时读一次 /user/info，用户开着控制台跑任务时
//   余额数字永远停在上一次进入页面的时刻，看着像「扣费没生效」。
//   现在：登录态下每 15 秒静默刷新一次余额+最近流水；页面隐藏时暂停，回到前台立即补一次。
let _balancePollTimer = null;

function startBalancePolling(intervalMs = 15000) {
    stopBalancePolling();
    if (!currentUser) return;
    _balancePollTimer = setInterval(() => {
        // 页面在后台时跳过，避免无意义的请求堆积（回到前台会立刻补一次）
        if (typeof document !== 'undefined' && document.hidden) return;
        refreshBalanceSilently();
    }, Math.max(5000, Number(intervalMs) || 15000));
}

function stopBalancePolling() {
    if (_balancePollTimer) {
        clearInterval(_balancePollTimer);
        _balancePollTimer = null;
    }
}

// 从后台切回前台时立即刷新一次，避免用户看到十几秒前的旧余额
if (typeof document !== 'undefined' && !window.__balancePollVisibleBound) {
    window.__balancePollVisibleBound = true;
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && currentUser) refreshBalanceSilently();
    });
}

// ============================================================
// ★ 2026-12-26：用户仪表盘安全合规提醒（每 24 小时强制展示一次）
//   - 登录成功进入仪表盘 / 已登录刷新页面时触发；
//   - localStorage 按用户记录上次确认时间，关闭后 24 小时内不再弹出；
//   - 自带样式与无障碍属性，主站 / 分站共用。
// ============================================================
const SAFETY_NOTICE_ACK_PREFIX = 'uc_safety_compliance_ack_v1:';
const SAFETY_NOTICE_INTERVAL_MS = 24 * 60 * 60 * 1000;
let _safetyNoticeActiveKey = '';

function _safetyNoticeStorageKey() {
    let uid = currentUser || '';
    if (!uid) {
        try { uid = localStorage.getItem('userId') || ''; } catch (_) {}
    }
    return SAFETY_NOTICE_ACK_PREFIX + (uid ? String(uid) : 'anonymous');
}

function _injectSafetyNoticeStyles() {
    if (document.getElementById('ucSafetyNoticeStyles')) return;
    const style = document.createElement('style');
    style.id = 'ucSafetyNoticeStyles';
    style.textContent = `
@keyframes ucSafetyFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes ucSafetyPop { from { opacity: 0; transform: translateY(14px) scale(.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
#ucSafetyComplianceModal {
    position: fixed; inset: 0; z-index: 100000;
    display: flex; align-items: center; justify-content: center;
    padding: 20px;
    background: rgba(15, 23, 42, .58);
    -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
    animation: ucSafetyFade .22s ease both;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
#ucSafetyComplianceModal *, #ucSafetyComplianceModal *::before, #ucSafetyComplianceModal *::after { box-sizing: border-box; }
.uc-safety-panel {
    position: relative; width: min(720px, 100%); max-height: min(88vh, 780px);
    display: flex; flex-direction: column;
    background: #fff; border-radius: 24px; overflow: hidden;
    box-shadow: 0 30px 80px rgba(2, 6, 23, .38), 0 0 0 1px rgba(255, 255, 255, .35);
    animation: ucSafetyPop .28s cubic-bezier(.2, .8, .2, 1) both;
}
.uc-safety-head {
    position: relative; flex-shrink: 0;
    padding: 26px 58px 24px 28px;
    color: #fff;
    background:
        radial-gradient(circle at 88% -10%, rgba(96, 165, 250, .55), transparent 44%),
        radial-gradient(circle at 0% 110%, rgba(45, 212, 191, .26), transparent 42%),
        linear-gradient(135deg, #0f172a 0%, #172554 52%, #1d4ed8 100%);
}
.uc-safety-head-main { display: flex; align-items: flex-start; gap: 16px; }
.uc-safety-icon {
    flex-shrink: 0; width: 52px; height: 52px; border-radius: 16px;
    display: flex; align-items: center; justify-content: center;
    color: #fff;
    background: rgba(255, 255, 255, .12);
    border: 1px solid rgba(255, 255, 255, .28);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .18);
}
.uc-safety-kicker {
    display: inline-flex; align-items: center; gap: 6px;
    margin-bottom: 7px; padding: 3px 9px; border-radius: 999px;
    font-size: 11px; font-weight: 700; letter-spacing: .04em;
    color: #dbeafe; background: rgba(255, 255, 255, .12);
    border: 1px solid rgba(255, 255, 255, .18);
}
.uc-safety-kicker i { width: 6px; height: 6px; border-radius: 50%; background: #34d399; box-shadow: 0 0 0 3px rgba(52, 211, 153, .18); }
.uc-safety-title { margin: 0; font-size: 21px; line-height: 1.35; font-weight: 800; letter-spacing: .01em; }
.uc-safety-subtitle { margin: 6px 0 0; font-size: 13px; line-height: 1.55; color: rgba(219, 234, 254, .86); }
.uc-safety-close {
    position: absolute; top: 18px; right: 18px;
    width: 34px; height: 34px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    border: 1px solid rgba(255, 255, 255, .22);
    background: rgba(255, 255, 255, .10); color: #fff;
    cursor: pointer; transition: background .18s ease, transform .18s ease;
}
.uc-safety-close:hover { background: rgba(255, 255, 255, .22); transform: rotate(90deg); }
.uc-safety-body {
    flex: 1 1 auto; min-height: 0; overflow-y: auto;
    padding: 20px 28px 18px;
    background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
}
.uc-safety-alert {
    display: flex; align-items: flex-start; gap: 11px;
    padding: 12px 14px; border-radius: 14px;
    background: #fff7ed; border: 1px solid #fed7aa;
    color: #9a3412; font-size: 13px; line-height: 1.65;
}
.uc-safety-alert svg { flex-shrink: 0; margin-top: 2px; color: #ea580c; }
.uc-safety-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 14px; }
.uc-safety-card {
    display: flex; align-items: flex-start; gap: 11px;
    padding: 14px; border-radius: 16px;
    background: #fff; border: 1px solid #e2e8f0;
    box-shadow: 0 1px 2px rgba(15, 23, 42, .03);
}
.uc-safety-card-icon {
    flex-shrink: 0; width: 34px; height: 34px; border-radius: 11px;
    display: flex; align-items: center; justify-content: center;
}
.uc-safety-card-icon.red { color: #dc2626; background: #fee2e2; }
.uc-safety-card-icon.blue { color: #2563eb; background: #dbeafe; }
.uc-safety-card-icon.green { color: #16a34a; background: #dcfce7; }
.uc-safety-card-icon.purple { color: #7c3aed; background: #ede9fe; }
.uc-safety-card h4 { margin: 0 0 4px; font-size: 14px; line-height: 1.4; font-weight: 700; color: #0f172a; }
.uc-safety-card p { margin: 0; font-size: 12.5px; line-height: 1.65; color: #64748b; }
.uc-safety-note {
    display: flex; align-items: flex-start; gap: 8px;
    margin-top: 14px; padding: 10px 12px; border-radius: 12px;
    background: #f1f5f9; color: #64748b; font-size: 12px; line-height: 1.6;
}
.uc-safety-note svg { flex-shrink: 0; margin-top: 2px; color: #64748b; }
.uc-safety-foot {
    flex-shrink: 0;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    padding: 14px 28px; background: #fff; border-top: 1px solid #e2e8f0;
}
.uc-safety-foot-text { font-size: 12px; line-height: 1.5; color: #94a3b8; }
.uc-safety-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 11px 20px; border: none; border-radius: 12px;
    color: #fff; font-size: 14px; font-weight: 700; cursor: pointer;
    background: linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%);
    box-shadow: 0 8px 20px rgba(29, 78, 216, .24);
    transition: transform .18s ease, box-shadow .18s ease, filter .18s ease;
}
.uc-safety-btn:hover { transform: translateY(-1px); box-shadow: 0 10px 24px rgba(29, 78, 216, .32); filter: brightness(1.04); }
.uc-safety-btn:active { transform: translateY(0); }
.uc-safety-btn:focus-visible, .uc-safety-close:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
@media (max-width: 640px) {
    #ucSafetyComplianceModal { padding: 12px; }
    .uc-safety-panel { border-radius: 20px; max-height: 92vh; }
    .uc-safety-head { padding: 22px 50px 20px 20px; }
    .uc-safety-head-main { gap: 12px; }
    .uc-safety-icon { width: 44px; height: 44px; border-radius: 14px; }
    .uc-safety-title { font-size: 18px; }
    .uc-safety-body { padding: 16px 18px 14px; }
    .uc-safety-grid { grid-template-columns: 1fr; gap: 10px; }
    .uc-safety-foot { padding: 12px 18px; }
    .uc-safety-btn { width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
    #ucSafetyComplianceModal, .uc-safety-panel { animation: none; }
    .uc-safety-close, .uc-safety-btn { transition: none; }
}
`;
    document.head.appendChild(style);
}

function closeSafetyComplianceNotice() {
    const modal = document.getElementById('ucSafetyComplianceModal');
    if (!modal) return;
    try {
        if (_safetyNoticeActiveKey) {
            localStorage.setItem(_safetyNoticeActiveKey, String(Date.now()));
        }
    } catch (_) {}
    _safetyNoticeActiveKey = '';
    modal.remove();
    if (window.__ucSafetyPrevOverflow !== undefined) {
        document.body.style.overflow = window.__ucSafetyPrevOverflow;
        window.__ucSafetyPrevOverflow = undefined;
    }
    if (window.__ucSafetyEscHandler) {
        document.removeEventListener('keydown', window.__ucSafetyEscHandler);
        window.__ucSafetyEscHandler = null;
    }
}

function maybeShowSafetyComplianceNotice() {
    if (document.getElementById('ucSafetyComplianceModal')) return;
    let storageKey = '';
    try {
        storageKey = _safetyNoticeStorageKey();
        const last = Number(localStorage.getItem(storageKey) || 0);
        const elapsed = Date.now() - last;
        if (Number.isFinite(last) && last > 0 && elapsed >= 0 && elapsed < SAFETY_NOTICE_INTERVAL_MS) {
            return;
        }
    } catch (_) {}

    _injectSafetyNoticeStyles();
    _safetyNoticeActiveKey = storageKey;
    window.__ucSafetyPrevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const modal = document.createElement('div');
    modal.id = 'ucSafetyComplianceModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'ucSafetyNoticeTitle');
    modal.setAttribute('aria-describedby', 'ucSafetyNoticeSubtitle');
    modal.innerHTML = `
<div class="uc-safety-panel">
    <div class="uc-safety-head">
        <button type="button" class="uc-safety-close" id="ucSafetyNoticeClose" aria-label="关闭，24 小时内不再提示" title="关闭，24 小时内不再提示">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
        <div class="uc-safety-head-main">
            <div class="uc-safety-icon" aria-hidden="true">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 3v5.4c0 4.8-3.1 8.7-7.5 10.1-4.4-1.4-7.5-5.3-7.5-10.1V6L12 3z"/><path d="M9 12.1l2.1 2.1 4-4.2"/></svg>
            </div>
            <div>
                <div class="uc-safety-kicker"><i></i>每日安全合规提醒 · 24H</div>
                <h3 class="uc-safety-title" id="ucSafetyNoticeTitle">安全合规使用告知</h3>
                <p class="uc-safety-subtitle" id="ucSafetyNoticeSubtitle">请在使用本平台 API 前阅读以下内容，共同维护安全、合法、可信的 AI 服务环境。</p>
            </div>
        </div>
    </div>
    <div class="uc-safety-body">
        <div class="uc-safety-alert">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.6L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.6a2 2 0 00-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
            <div><strong>平台已启用内容安全前置审核。</strong>任何违法违规请求将被直接拦截，请勿尝试通过越狱提示词、角色扮演或其他方式绕过审核规则。</div>
        </div>
        <div class="uc-safety-grid">
            <div class="uc-safety-card">
                <div class="uc-safety-card-icon red" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.4-2.8 8.1-7 9.5-4.2-1.4-7-5.1-7-9.5V6l7-3z"/><path d="M9 9l6 6M15 9l-6 6"/></svg>
                </div>
                <div>
                    <h4>严禁违法违规内容</h4>
                    <p>不得利用本平台生成、上传或传播危害国家安全、恐怖主义、暴力犯罪、色情低俗、赌博诈骗、毒品武器、侵犯隐私、网络攻击等违法违规模块与素材。</p>
                </div>
            </div>
            <div class="uc-safety-card">
                <div class="uc-safety-card-icon blue" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 3v5.4c0 4.8-3.1 8.7-7.5 10.1-4.4-1.4-7.5-5.3-7.5-10.1V6L12 3z"/><path d="M9 12.1l2.1 2.1 4-4.2"/></svg>
                </div>
                <div>
                    <h4>内容安全审核</h4>
                    <p>请确保输入内容、上传文件及模型输出均符合法律法规与平台规则；违规请求会被直接拦截，并可能触发账号限制或封禁。</p>
                </div>
            </div>
            <div class="uc-safety-card">
                <div class="uc-safety-card-icon green" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M15 8l3 3M18 5l3 3"/></svg>
                </div>
                <div>
                    <h4>账号与密钥安全</h4>
                    <p>妥善保管账号密码与 API Key，不要转借、公开或泄露。因账号或密钥被他人使用产生的调用与责任，由账号持有人承担。</p>
                </div>
            </div>
            <div class="uc-safety-card">
                <div class="uc-safety-card-icon purple" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v13H7a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/></svg>
                </div>
                <div>
                    <h4>使用责任与义务</h4>
                    <p>您需对通过本平台 API 调用的全部内容及生成结果负责，并依法履行内容审核、AI 生成内容标识等义务。</p>
                </div>
            </div>
        </div>
        <div class="uc-safety-note">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>
            <div>本提醒每 24 小时展示一次；点击确认或关闭后，24 小时内不再弹出。平台有权对违规账号采取限流、限制功能、封禁等措施。</div>
        </div>
    </div>
    <div class="uc-safety-foot">
        <div class="uc-safety-foot-text">关闭后 24 小时内不再弹出，逾期将再次提醒。</div>
        <button type="button" class="uc-safety-btn" id="ucSafetyNoticeConfirm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 6.8"/></svg>
            我已知悉，24 小时内不再提示
        </button>
    </div>
</div>`;
    document.body.appendChild(modal);

    const confirmBtn = document.getElementById('ucSafetyNoticeConfirm');
    const closeBtn = document.getElementById('ucSafetyNoticeClose');
    if (confirmBtn) confirmBtn.addEventListener('click', closeSafetyComplianceNotice);
    if (closeBtn) closeBtn.addEventListener('click', closeSafetyComplianceNotice);
    window.__ucSafetyEscHandler = (e) => {
        if (e.key === 'Escape') closeSafetyComplianceNotice();
    };
    document.addEventListener('keydown', window.__ucSafetyEscHandler);
    if (confirmBtn) setTimeout(() => { try { confirmBtn.focus(); } catch (_) {} }, 60);
}

// 加载仪表盘数据
async function loadDashboard() {
    // 切换为"已登录"侧栏 SPA：隐藏 landing + 顶导航，展示 dashboardView 整体容器
    //   - 加防御：缺失元素跳过，避免单个 null.classList 让整个流程崩溃（修复余额/账单/调用日志为空）
    const _hide = (id) => { const el = document.getElementById(id); if (el) el.classList.add('hidden'); };
    const _show = (id) => { const el = document.getElementById(id); if (el) el.classList.remove('hidden'); };
    _hide('mainLandingView');
    _show('dashboardView');
    _hide('topNav');
    _hide('navLoginBtn');
    // 2026-12-14：控制台模式（浅色主题只在控制台内生效，落地页保持暗色）
    if (typeof ucApplyConsoleTheme === 'function') ucApplyConsoleTheme(true);

    // 如果登录模态框开着，关掉它
    closeAuthModal();

    // 顶部用户菜单（新 SPA 已经把它放到 app bar 里，无需 userMenu 切换）

    try {
        const res = await fetch(`${API_BASE}/user/info?userId=${currentUser}`);
        const data = await res.json();
        if (res.ok) {
            // 原始余额转换为展示余额并渲染（汇率 / 货币符号统一由 renderBalanceDisplay 处理）
            const convertedBalance = renderBalanceDisplay(data.balance || 0);

            // 渲染 API Key 列表（页面里有两个 tbody：原 dashboardView + #ucPageApikeys 都指向 #apiKeyList）
            renderApiKeys(data.keys);
            // 2026-12-13：仪表盘顶部统计卡片 — API 密钥数量
            try {
                const keysStatEl = document.getElementById('ucStatKeys');
                if (keysStatEl) keysStatEl.textContent = (Array.isArray(data.keys) ? data.keys.length : 0).toLocaleString();
            } catch (_) {}

            // 顶部 app bar 用户菜单
            //   - email 字段优先取后端 /user/info 返回的真实邮箱（数据库存储的 userId）
            //   - 若接口没返回 email（异常/旧逻辑兼容），退回到 currentUser
            const realEmail = (data && (data.email || data.userId)) || currentUser || 'user@example.com';
            console.log('[loadDashboard] currentUser=', currentUser, 'data=', data, '→ realEmail=', realEmail);
            const avEl = document.getElementById('ucAvatar');
            const unEl = document.getElementById('ucUserName');
            const ueEl = document.getElementById('ucUserEmail');
            if (avEl) avEl.innerText = (realEmail || '?').charAt(0).toUpperCase();
            if (unEl) unEl.innerText = realEmail;
            if (ueEl) ueEl.innerText = realEmail;
            // 2026-12-13：左侧栏底部用户卡片
            try {
                const sideAv = document.getElementById('ucSideAvatar');
                const sideName = document.getElementById('ucSideName');
                const initial = (realEmail || '?').charAt(0).toUpperCase();
                if (sideAv) sideAv.innerText = initial;
                if (sideName) sideName.innerText = realEmail;
            } catch (_) {}

            // 邮箱在 dashboard 卡片里（旧 id 保留）
            const edEl = document.getElementById('userEmailDisplay');
            if (edEl) edEl.innerText = realEmail;

            // 同步缓存到 localStorage，方便下次冷启动直接拿到（之前缓存的可能是 userId 形态）
            try { localStorage.setItem('userEmail', realEmail); } catch (_) {}

            // 首次默认停在 dashboard 页签
            ucSwitchPage('dashboard');

            // 2026-12-26：登录成功进入仪表盘后，每 24 小时展示一次安全合规提醒
            try { maybeShowSafetyComplianceNotice(); } catch (e) { console.warn('安全合规提醒展示失败', e); }

            // 异步加载调用日志 + 充值记录（仪表盘卡片）
            loadLogs();
            loadRecentBilling();

            // 2026-12-14：进入控制台后开启余额/流水自动刷新（15s），避免余额长期显示旧值
            startBalancePolling(15000);

            // 登录完成 / 页面刷新后：若存在未确认到账的充值订单，立即主动对账
            resumePendingRecharge();

            // 加载主站同步的系统通知（有新通知时自动弹窗）
            fetchSystemNotices();
            startSystemNoticePolling();
        } else {
            logout();
        }
    } catch (err) {
        console.error("加载数据失败", err);
    }
}

// ─────────────────────────────────────────────────────────
//  分页状态（用户仪表盘「充值与余额变动」卡片）
// ─────────────────────────────────────────────────────────
const _billingPager = { page: 1, totalPages: 1, total: 0, pageSize: 10 };

// 加载用户账单分页数据（仪表盘卡片）
async function loadRecentBilling(page = 1) {
    const box     = document.getElementById('ucRecentBilling');
    const summary = document.getElementById('ucBillingSummary');
    const pagerEl = document.getElementById('ucBillingPager');
    if (!box) return;

    _billingPager.page = Math.max(1, page);
    const p  = _billingPager.page;
    const ps = _billingPager.pageSize;

    // 显示骨架屏
    box.innerHTML = `
        <div class="uc-empty" style="padding:16px 0;">
            <div class="uc-skeleton" style="height:16px;width:60%;margin:0 auto 10px;"></div>
            <div class="uc-skeleton" style="height:16px;width:45%;margin:0 auto 10px;"></div>
            <div class="uc-skeleton" style="height:16px;width:55%;margin:0 auto 10px;"></div>
        </div>`;
    if (pagerEl) pagerEl.innerHTML = '';

    try {
        const res = await fetch(
            `${API_BASE}/user/billing-paginated?userId=${encodeURIComponent(currentUser)}&page=${p}&pageSize=${ps}`
        );
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            box.innerHTML = `<div class="uc-empty" style="padding:24px;color:#ef4444;">
                <div style="font-weight:500;color:#b91c1c;">无法加载数据</div>
                <div style="margin-top:4px;color:#94a3b8;font-size:12px;">HTTP ${res.status} ${escapeHtml(errText.slice(0, 80))}</div>
            </div>`;
            if (summary) summary.textContent = '加载失败';
            return;
        }
        const data = await res.json();
        const records = (data && data.records) || [];

        // 更新分页状态
        _billingPager.total      = data.total      || 0;
        _billingPager.totalPages = data.totalPages || 1;
        _billingPager.pageSize   = data.pageSize   || ps;

        // 更新摘要
        if (summary) {
            const wd = Number((data && data.windowDays) || 30);
            summary.textContent = _billingPager.total > 0
                ? `近 ${wd} 天共 ${_billingPager.total} 条 · 第 ${p}/${_billingPager.totalPages} 页`
                : `近 ${wd} 天暂无记录`;
        }

        if (records.length === 0) {
            box.innerHTML = `
                <div class="uc-empty" style="padding:24px;">
                    <div class="uc-empty-icon" style="width:48px;height:48px;">
                        <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>
                    </div>
                    <div style="margin-top:6px;">暂无充值或调整记录</div>
                </div>`;
            if (pagerEl) pagerEl.innerHTML = '';
            return;
        }

        const symbol = t('currency_symbol');
        box.innerHTML = records.map(r => renderRecentBillingRow(r, symbol)).join('');

        // 渲染分页控件
        if (pagerEl) {
            pagerEl.innerHTML = renderBillingPager(_billingPager);
            bindBillingPager();
        }
    } catch (e) {
        console.error('加载账单失败', e);
        box.innerHTML = `<div class="uc-empty" style="padding:24px;color:#ef4444;">
            <div style="font-weight:500;color:#b91c1c;">无法加载数据</div>
            <div style="margin-top:4px;color:#94a3b8;font-size:12px;">网络异常：${escapeHtml(e.message || String(e))}</div>
        </div>`;
        if (pagerEl) pagerEl.innerHTML = '';
        if (summary) summary.textContent = '加载失败';
    }
}

// 渲染账单分页控件
function renderBillingPager(pager) {
    if (pager.totalPages <= 1) return '';
    const { page, totalPages, total, pageSize } = pager;
    const prevDisabled = page <= 1 ? 'opacity-40 pointer-events-none' : 'hover:bg-slate-100';
    const nextDisabled = page >= totalPages ? 'opacity-40 pointer-events-none' : 'hover:bg-slate-100';
    const totalLabel = total > 0 ? `共 ${total} 条` : '';
    return `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0 4px;border-top:1px solid #f1f5f9;margin-top:4px;">
            <span style="font-size:12px;color:#94a3b8;">${totalLabel}</span>
            <div style="display:flex;align-items:center;gap:4px;">
                <button onclick="billingGoPage(${page - 1})" class="uc-btn uc-btn-ghost uc-btn-xs ${prevDisabled}" style="min-width:28px;padding:2px 6px;">
                    ‹
                </button>
                ${renderBillingPagerPages(page, totalPages)}
                <button onclick="billingGoPage(${page + 1})" class="uc-btn uc-btn-ghost uc-btn-xs ${nextDisabled}" style="min-width:28px;padding:2px 6px;">
                    ›
                </button>
            </div>
        </div>`;
}

// 渲染账单分页页码按钮（最多显示 5 个页码）
function renderBillingPagerPages(current, total) {
    const pages = [];
    let start = Math.max(1, current - 2);
    let end = Math.min(total, start + 4);
    if (end - start < 4) start = Math.max(1, end - 4);
    for (let i = start; i <= end; i++) {
        const active = i === current ? 'background:#3b82f6;color:#fff;' : '';
        pages.push(`<button onclick="billingGoPage(${i})" style="min-width:28px;padding:2px 6px;border-radius:6px;border:none;background:transparent;cursor:pointer;font-size:12px;${active}" class="hover:bg-slate-100">${i}</button>`);
    }
    return pages.join('');
}

// 绑定账单分页点击
function bindBillingPager() {
    // 分页按钮通过 onclick 直接调用 billingGoPage，无需额外绑定
}

// 账单分页跳转
function billingGoPage(page) {
    loadRecentBilling(page);
}

function renderRecentBillingRow(r, symbol) {
    const date = new Date(r.createdAt).toLocaleString('zh-CN', { hour12: false });
    const amt  = Number(r.amount || 0);
    const sign = amt > 0 ? '+' : '';
    const isIn = amt > 0;

    // 类型徽章（颜色与管理员后台对齐）
    let badge;
    if (r.type === 'recharge') {
        badge = `<span class="uc-badge uc-badge-success">在线充值</span>`;
    } else if (r.type === 'refund') {
        badge = `<span class="uc-badge uc-badge-success">任务失败退费</span>`;
    } else if (r.type === 'adjust') {
        badge = `<span class="uc-badge uc-badge-info">管理员调整</span>`;
    } else {
        badge = `<span class="uc-badge uc-badge-neutral">API 扣费</span>`;
    }

    // 描述：充值优先显示订单号/交易号；调整显示 description；扣费显示 description
    let desc = '';
    if (r.type === 'recharge') {
        desc = r.transaction_id ? `微信交易号 ${String(r.transaction_id).slice(-10)}` : (r.description || '微信支付充值');
    } else {
        desc = r.description || (r.type === 'adjust' ? '管理员调整余额' : (r.type === 'refund' ? '任务失败自动退费' : 'API 调用扣费'));
    }

    const operator = r.operator ? ` · ${r.operator === 'admin' ? '管理员' : r.operator}` : '';
    return `
        <div class="uc-row">
            <div class="uc-row-main">
                <div class="uc-row-line1">
                    ${badge}
                    <span class="uc-row-desc">${escapeHtml(desc)}</span>
                </div>
                <div class="uc-row-line2">${escapeHtml(date + operator)}</div>
            </div>
            <div class="uc-row-amount ${isIn ? 'uc-amount-in' : 'uc-amount-out'}">${sign}${symbol}${ucFmtNumber(Math.abs(amt), 6)}</div>
        </div>
    `;
}

// API Key 脱敏展示：保留前缀 sk- 与首尾少量字符，中间段用 * 替代
//   - 例：sk-f1b7bf6ca…d2a336c4 → sk-f1b7bf6ca********************d2a336c4
//   - 复制按钮仍复制完整明文（data-copy-key 传原始 k.apiKey），仅页面展示脱敏
function maskApiKeyForDisplay(apiKey) {
    const s = String(apiKey || '');
    if (!s) return '';
    if (s.length <= 12) return s.slice(0, 2) + '****' + s.slice(-2);
    const headLen = s.startsWith('sk-') ? 11 : 6;   // sk- + 前 8 位
    const tailLen = 8;
    const middleLen = Math.max(4, s.length - headLen - tailLen);
    return s.slice(0, headLen) + '*'.repeat(middleLen) + s.slice(-tailLen);
}

// 创建时间展示（毫秒时间戳 → YYYY-MM-DD HH:mm:ss；未知返回 ''）
function formatKeyCreatedAt(ts) {
    const n = Number(ts || 0);
    if (!n) return '';
    const d = new Date(n);
    if (isNaN(d.getTime())) return '';
    const p = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// 渲染 API Key
function renderApiKeys(keys) {
    const tbody = document.getElementById('apiKeyList');
    tbody.innerHTML = '';
    keys.forEach(k => {
        // 计算配额展示逻辑，注意 js 浮点数格式化
        let quotaText = t('dash_apikey_unlimited');
        let progressHtml = '';
        if (k.quota !== null) {
            const usedStr = Number(k.used || 0).toFixed(4);
            const quotaStr = Number(k.quota).toFixed(4);
            quotaText = `￥${usedStr} / ￥${quotaStr}`;

            // 计算进度条比例 (最大100%)
            const percent = Math.min((k.used / k.quota) * 100, 100).toFixed(1);
            let barColor = 'bg-emerald-500';
            if (percent > 75) barColor = 'bg-orange-400';
            if (percent > 95) barColor = 'bg-red-500';

            progressHtml = `
                <div class="w-full bg-slate-100 rounded-full h-1.5 mt-1.5 overflow-hidden">
                    <div class="${barColor} h-1.5 rounded-full" style="width: ${percent}%"></div>
                </div>
            `;
        }

        const maskedKey = maskApiKeyForDisplay(k.apiKey);
        const createdAtText = formatKeyCreatedAt(k.createdAt);
        const keyName = String(k.label || '').trim();

        tbody.innerHTML += `
            <tr class="hover:bg-blue-50/50 transition-colors">
                <td data-label="名称" class="py-4 px-5 text-sm uc-key-name-cell">
                    <span class="uc-key-name${keyName ? '' : ' is-empty'}" title="${escapeHtml(keyName)}">${keyName ? escapeHtml(keyName) : '—'}</span>
                </td>
                <td data-label="API Key" class="py-4 px-5 font-mono text-sm text-slate-700 bg-slate-50/50 break-all uc-key-cell">
                    <span class="uc-key-value">${escapeHtml(maskedKey)}</span>
                    <div class="uc-key-quota-mobile">
                        <div class="flex items-center justify-between gap-2 mt-1.5">
                            <span class="font-medium text-slate-600">${quotaText}</span>
                        </div>
                        ${progressHtml}
                    </div>
                </td>
                <td data-label="创建时间" class="py-4 px-5 text-sm uc-key-created-cell">
                    <span class="uc-key-created">${createdAtText ? escapeHtml(createdAtText) : '—'}</span>
                </td>
                <td data-label="额度" class="py-4 px-5 text-sm uc-key-quota-cell">
                    <span class="font-medium text-slate-600">${quotaText}</span>
                    ${progressHtml}
                </td>
                <td data-label="操作" class="py-4 px-5 uc-key-actions-cell">
                    <div class="uc-key-actions">
                        <button data-copy-key="${escapeHtml(k.apiKey)}" class="uc-key-btn uc-key-btn-copy" title="复制完整密钥">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
                            <span>${t('btn_copy')}</span>
                        </button>
                        <span class="uc-key-amount" title="${k.quota === null ? '无限额' : '已用 / 总额'}">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1"/></svg>
                            <span class="uc-key-amount-text">${quotaText}</span>
                        </span>
                        <button data-del-key="${escapeHtml(k.apiKey)}" class="uc-key-btn uc-key-btn-del" title="删除">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M9 7V4a2 2 0 012-2h2a2 2 0 012 2v3"/></svg>
                            <span>${t('btn_del')}</span>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });
    // 给 API Key 表格附加移动端卡片样式 class
    const tbl = tbody.closest('table');
    if (tbl) tbl.classList.add('uc-table-mobile-cards');
    tbody.querySelectorAll('[data-copy-key]').forEach(btn => btn.addEventListener('click', () => copyToClipboard(btn.dataset.copyKey)));
    tbody.querySelectorAll('[data-del-key]').forEach(btn => btn.addEventListener('click', () => removeApiKey(btn.dataset.delKey)));
}

// ────────── 创建 API 密钥：邮箱验证码（2026-12-18 新增） ──────────
let _keyCodeTimer = null;
let _keyCodeSeconds = 0;

function _keyCodeHint(text, isError) {
    const el = document.getElementById('newKeyEmailHint');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('error', !!isError);
}

function _keyCodeResetSendBtn() {
    const btn = document.getElementById('sendKeyCodeBtn');
    if (!btn) return;
    btn.disabled = false;
    btn.textContent = '获取验证码';
}

function _keyCodeStartCountdown(seconds) {
    const btn = document.getElementById('sendKeyCodeBtn');
    if (!btn) return;
    if (_keyCodeTimer) { clearInterval(_keyCodeTimer); _keyCodeTimer = null; }
    _keyCodeSeconds = seconds;
    btn.disabled = true;
    btn.textContent = `${_keyCodeSeconds}s 后重发`;
    _keyCodeTimer = setInterval(() => {
        _keyCodeSeconds -= 1;
        if (_keyCodeSeconds <= 0) {
            clearInterval(_keyCodeTimer);
            _keyCodeTimer = null;
            _keyCodeResetSendBtn();
            return;
        }
        btn.textContent = `${_keyCodeSeconds}s 后重发`;
    }, 1000);
}

function openCreateKeyModal() {
    document.getElementById('createKeyModal').classList.remove('hidden');
    const nameEl = document.getElementById('newKeyName');
    if (nameEl) { nameEl.value = ''; nameEl.focus(); }
    document.getElementById('newKeyQuota').value = ''; // 默认留空无限制
    const codeEl = document.getElementById('newKeyEmailCode');
    if (codeEl) { codeEl.value = ''; if (!nameEl) codeEl.focus(); }
    const email = currentUser || '';
    _keyCodeHint(email ? `验证码将发送至 ${email}，5 分钟内有效` : '验证码将发送至当前账号绑定的邮箱，5 分钟内有效', false);
    // 倒计时未结束时保留发送按钮的禁用状态
    if (_keyCodeSeconds > 0 && _keyCodeTimer) {
        const btn = document.getElementById('sendKeyCodeBtn');
        if (btn) { btn.disabled = true; btn.textContent = `${_keyCodeSeconds}s 后重发`; }
    } else {
        _keyCodeResetSendBtn();
    }
}

function closeCreateKeyModal() {
    document.getElementById('createKeyModal').classList.add('hidden');
}

async function sendCreateKeyCode() {
    const btn = document.getElementById('sendKeyCodeBtn');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = '发送中...';
    try {
        const res = await fetch(`${API_BASE}/user/keys/send-code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        let data = {};
        try { data = await res.json(); } catch (_) {}
        if (!res.ok) {
            const raw = data && data.error;
            const msg = (raw && (raw.message || raw)) || '验证码发送失败，请稍后重试';
            const text = typeof msg === 'string' ? msg : '验证码发送失败，请稍后重试';
            _keyCodeResetSendBtn();
            if (res.status === 429) {
                // 冷却中：按服务端提示的秒数继续倒计时
                const m = text.match(/(\d+)\s*秒/);
                _keyCodeStartCountdown(m ? Math.min(60, Math.max(1, parseInt(m[1], 10))) : 60);
            }
            _keyCodeHint(text, true);
            showToast(text);
            return;
        }
        const sentEmail = (data && data.email) || currentUser || '';
        _keyCodeHint(sentEmail ? `验证码已发送至 ${sentEmail}，5 分钟内有效` : '验证码已发送，5 分钟内有效', false);
        showToast('验证码已发送，请查收邮箱');
        _keyCodeStartCountdown(60);
        const codeEl = document.getElementById('newKeyEmailCode');
        if (codeEl) codeEl.focus();
    } catch (err) {
        _keyCodeResetSendBtn();
        _keyCodeHint('网络异常，验证码发送失败', true);
        showToast(t('msg_err_network'));
    }
}

// 仅刷新 API Key 列表（不切换页签、不跳回仪表盘）
async function refreshApiKeysOnly() {
    if (!currentUser) return;
    try {
        const res = await fetch(`${API_BASE}/user/info?userId=${encodeURIComponent(currentUser)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.keys)) {
            renderApiKeys(data.keys);
            const keysStatEl = document.getElementById('ucStatKeys');
            if (keysStatEl) keysStatEl.textContent = data.keys.length.toLocaleString();
        }
    } catch (_) {}
}

async function submitCreateKey(e) {
    e.preventDefault();
    const nameEl = document.getElementById('newKeyName');
    const labelVal = String((nameEl && nameEl.value) || '').trim().slice(0, 40);
    const quotaVal = document.getElementById('newKeyQuota').value;
    const codeEl = document.getElementById('newKeyEmailCode');
    const codeVal = String((codeEl && codeEl.value) || '').trim();
    if (!/^\d{6}$/.test(codeVal)) {
        _keyCodeHint('请输入 6 位邮箱验证码', true);
        showToast('请输入 6 位邮箱验证码');
        if (codeEl) codeEl.focus();
        return;
    }
    const submitBtn = document.getElementById('newKeySubmitBtn');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '创建中...'; }

    try {
        const res = await fetch(`${API_BASE}/user/keys`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: currentUser,
                quota: quotaVal, // 若为空字符串，则后端解析为 null
                label: labelVal,
                code: codeVal
            })
        });
        let data = {};
        try { data = await res.json(); } catch (_) {}
        if (res.ok) {
            if (codeEl) codeEl.value = '';
            if (nameEl) nameEl.value = '';
            closeCreateKeyModal();
            showToast("密钥生成成功");
            // 停留在当前页面，仅刷新密钥列表（不跳转到仪表盘）
            await refreshApiKeysOnly();
        } else {
            const raw = data && data.error;
            const msg = (raw && (raw.message || raw)) || '创建失败，请重试';
            const text = typeof msg === 'string' ? msg : '创建失败，请重试';
            _keyCodeHint(text, true);
            showToast(text);
        }
    } catch (err) {
        showToast(t('msg_err_network'));
    } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '确认创建'; }
    }
}

async function removeApiKey(apiKey) {
    if (!confirm(t('msg_del_confirm'))) return;
    try {
        const res = await fetch(`${API_BASE}/user/keys`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser, apiKey })
        });
        if (res.ok) {
            showToast(t('msg_del_success'));
            await refreshApiKeysOnly();
        } else {
            showToast(t('msg_del_fail'));
        }
    } catch (err) {
        showToast(t('msg_err_network'));
    }
}

function showToast(message, subtitle = '') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'bg-slate-800/90 backdrop-blur text-white px-5 py-3 rounded-xl shadow-xl text-sm transition-all duration-300 opacity-0 transform translate-y-[-10px] font-medium flex flex-col gap-1 max-w-sm';
    const sub = subtitle ? `<div class="text-slate-300 text-xs font-normal leading-relaxed">${escapeHtml(subtitle)}</div>` : '';
    toast.innerHTML = `<div class="flex items-center gap-2"><svg class="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg> ${escapeHtml(message)}</div>${sub}`;
    container.appendChild(toast);
    requestAnimationFrame(() => {
        toast.classList.remove('opacity-0', 'translate-y-[-10px]');
    });
    setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-[-10px]');
        setTimeout(() => toast.remove(), 300);
    }, 4500);
}

function escapeHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

// ────────── URL 分析工具（2026-07-25 新增） ──────────
// 与后台 admin.js 保持一致：区分 OSS 公网 / 公网 / 本站 / 本地 / 其它
// 用户可以在「我的调用日志」里一眼看出结果是 OSS 公网 URL 还是本地 /public/ 路径
function analyzeResultUrl(url) {
    if (!url || typeof url !== 'string') {
        return { kind: 'empty', label: '', shortText: '', tipText: '' };
    }
    if (/^https?:\/\//i.test(url)) {
        const m = url.match(/^https?:\/\/([^\/]+)(\/.+)$/);
        const host = m ? m[1] : '';
        let kind = 'public';
        let label = '公网';
        if (/oss-.*\.aliyuncs\.(com|cn)$/.test(host) || host.includes('.aliyuncs.')) {
            kind = 'oss';
            label = 'OSS';
        } else if (host.split(':')[0] === location.hostname || host.split(':')[0].endsWith('.' + location.hostname)) {
            kind = 'site';
            label = '本站';
        }
        return {
            kind,
            label,
            shortText: url.length > 50 ? url.slice(0, 47) + '...' : url,
            tipText: url,
        };
    }
    if (url.startsWith('/public/') || url.startsWith('public/')) {
        return {
            kind: 'local',
            label: '本地',
            shortText: url.length > 50 ? url.slice(0, 47) + '...' : url,
            tipText: url,
        };
    }
    return {
        kind: 'other',
        label: 'URL',
        shortText: url.length > 50 ? url.slice(0, 47) + '...' : url,
        tipText: url,
    };
}

// Tailwind 风格的 URL 类型徽章
function renderUrlBadge(url) {
    const info = analyzeResultUrl(url);
    if (info.kind === 'empty') return '';
    const colorMap = {
        oss:    { bg: 'bg-orange-100',  fg: 'text-orange-700',  bd: 'border-orange-200' },    // 橙色 — OSS
        public: { bg: 'bg-indigo-100',  fg: 'text-indigo-700',  bd: 'border-indigo-200' },   // 紫色 — 公网
        site:   { bg: 'bg-sky-100',     fg: 'text-sky-700',     bd: 'border-sky-200' },      // 蓝色 — 本站
        local:  { bg: 'bg-amber-100',   fg: 'text-amber-700',   bd: 'border-amber-200' },    // 琥珀 — 本地
        other:  { bg: 'bg-slate-100',   fg: 'text-slate-700',   bd: 'border-slate-200' },    // 灰色
    };
    const c = colorMap[info.kind] || colorMap.other;
    return `<span class="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded border ${c.bg} ${c.fg} ${c.bd} ml-1 align-middle cursor-help"
        title="${escapeHtml(info.tipText)}">${escapeHtml(info.label)}</span>`;
}

function logout() {
    // 2026-12-14：退出登录时停掉余额轮询，避免已登出还在后台打接口
    try { stopBalancePolling(); } catch (_) {}
    localStorage.removeItem('userId');
    localStorage.removeItem('userToken');
    location.reload();
}

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast(t('msg_copy_success'));
    }).catch(err => {
        showToast(t('msg_copy_fail'));
    });
}

// ==========================================
// 4. 充值与支付逻辑
// ==========================================
let orderPollingTimer = null;

// 本地保存"最近一笔待支付订单"（2026-12-07 新增）
//   用户扫码付款后常见行为：关掉弹窗 / 切到微信 / 刷新页面。之前的轮询只存在于弹窗内，
//   一旦页面离开或刷新，即使微信已扣款也不会再查订单，余额不会自动到账。
//   这里把 orderId 持久化，页面重新可见 / 获得焦点 / 重新加载时继续主动对账。
const PENDING_PAY_KEY = 'pendingPayOrder';
const PENDING_PAY_MAX_AGE_MS = 60 * 60 * 1000; // 超过 1 小时视为失效
const _paidHandledOrders = new Set();          // 防止同一订单重复触发成功回调

function getPendingOrderRaw() {
    try {
        const raw = localStorage.getItem(PENDING_PAY_KEY);
        if (!raw) return null;
        const obj = JSON.parse(raw);
        if (!obj || !obj.orderId) return null;
        return obj;
    } catch (_) {
        return null;
    }
}

function savePendingOrder(orderId) {
    try {
        localStorage.setItem(PENDING_PAY_KEY, JSON.stringify({
            orderId,
            userId: currentUser || '',
            createdAt: Date.now(),
        }));
    } catch (_) {}
}

// 清除待支付记录；传 orderId 时只在记录仍是该订单时清除（避免清掉别的订单）
function clearPendingOrder(orderId) {
    try {
        if (orderId) {
            const pending = getPendingOrderRaw();
            if (pending && pending.orderId !== orderId) return;
        }
        localStorage.removeItem(PENDING_PAY_KEY);
    } catch (_) {}
}

// 读取有效的待支付订单（校验归属用户与时效）
function getPendingOrder() {
    const obj = getPendingOrderRaw();
    if (!obj) return null;
    if (obj.userId && currentUser && obj.userId !== currentUser) { clearPendingOrder(); return null; }
    if (!obj.createdAt || Date.now() - obj.createdAt > PENDING_PAY_MAX_AGE_MS) { clearPendingOrder(); return null; }
    return obj;
}

function openRechargeModal() {
    document.getElementById('rechargeModal').classList.remove('hidden');
    document.getElementById('rechargeInputStep').classList.remove('hidden');
    document.getElementById('rechargeQrStep').classList.add('hidden');
    document.getElementById('rechargeAmount').value = "100.00";
    // 打开弹窗时按最新配置刷新支付按钮 / 加微信提示的可见性
    applyWxpaySwitchToDOM();
    if (orderPollingTimer) clearInterval(orderPollingTimer);
    // 上一次充值若还处于待确认状态，打开弹窗时立即向微信对账一次
    resumePendingRecharge({ force: true });
}

function closeRechargeModal() {
    document.getElementById('rechargeModal').classList.add('hidden');
    if (orderPollingTimer) clearInterval(orderPollingTimer);
}

async function submitRecharge() {
    const amount = parseFloat(document.getElementById('rechargeAmount').value);
    if (isNaN(amount) || amount < 0.01) return showToast('请输入有效的充值金额');

    const btn = document.getElementById('getQrBtn');
    btn.disabled = true;
    btn.innerText = "生成中...";

    try {
        const res = await fetch(`${API_BASE}/pay/recharge`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser, amount: amount })
        });
        const data = await res.json();

        if (res.ok && data.code_url) {
            // 记录待支付订单，页面刷新 / 返回后可继续对账
            savePendingOrder(data.orderId);

            // 切换到二维码展示页
            document.getElementById('rechargeInputStep').classList.add('hidden');
            document.getElementById('rechargeQrStep').classList.remove('hidden');
            // ★ 2026-11-03：金额统一保留 4 位小数（实际扣款仍按后端原始值计算）
            document.getElementById('displayPayAmount').innerText = amount.toFixed(4);

            // 清理并重新生成二维码
            document.getElementById('qrcode').innerHTML = '';
            new QRCode(document.getElementById("qrcode"), {
                text: data.code_url,
                width: 180,
                height: 180,
                colorDark : "#000000",
                colorLight : "#ffffff",
                correctLevel : QRCode.CorrectLevel.H
            });

            // 开始轮询查询订单状态
            startOrderPolling(data.orderId);
        } else {
            showToast(data.error || '获取二维码失败', data.detail ? `原因: ${data.detail}` : '');
        }
    } catch (err) {
        showToast(t('msg_err_network'));
    } finally {
        btn.disabled = false;
        btn.innerText = t('recharge_btn');
    }
}

// 支付成功统一处理：关闭轮询、清理本地待支付记录、提示并刷新余额/账单
function handleRechargePaid(orderId) {
    if (orderId && _paidHandledOrders.has(orderId)) return;
    if (orderId) _paidHandledOrders.add(orderId);
    clearPendingOrder(orderId);
    if (orderPollingTimer) { clearInterval(orderPollingTimer); orderPollingTimer = null; }

    const modal = document.getElementById('rechargeModal');
    const modalOpen = !!(modal && !modal.classList.contains('hidden'));

    if (modalOpen) {
        const statusText = document.getElementById('rechargeStatusText');
        if (statusText) {
            statusText.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg> 支付成功！`;
            statusText.className = 'text-emerald-600 text-base font-bold flex items-center justify-center gap-1.5';
        }
    }

    showToast('充值成功，余额已更新');

    if (modalOpen) {
        // 1.2 秒后自动关闭弹窗并刷新余额
        setTimeout(() => {
            closeRechargeModal();
            refreshBalanceSilently();
        }, 1200);
    } else {
        refreshBalanceSilently();
    }
}

function startOrderPolling(orderId) {
    const statusText = document.getElementById('rechargeStatusText');
    if (statusText) {
        statusText.innerHTML = `<svg class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> 等待支付结果...`;
        statusText.className = 'text-blue-600 text-sm font-medium flex items-center justify-center gap-1.5';
    }

    // 避免重复轮询：开始新的轮询前先清掉旧定时器
    if (orderPollingTimer) { clearInterval(orderPollingTimer); orderPollingTimer = null; }

    const startedAt = Date.now();
    const timeoutMs = 10 * 60 * 1000; // 单笔二维码最多轮询 10 分钟
    let finished = false;

    const check = async () => {
        if (finished) return;
        try {
            const res = await fetch(`${API_BASE}/pay/status?orderId=${encodeURIComponent(orderId)}`);
            if (res.status === 404) {
                finished = true;
                if (orderPollingTimer) { clearInterval(orderPollingTimer); orderPollingTimer = null; }
                clearPendingOrder(orderId);
                if (statusText) {
                    statusText.innerHTML = '订单不存在或已失效，请重新发起充值';
                    statusText.className = 'text-rose-600 text-sm font-medium text-center';
                }
                return;
            }
            if (res.ok) {
                const data = await res.json();
                if (data.status === 'success') {
                    finished = true;
                    handleRechargePaid(orderId);
                    return;
                }
                if (data.status === 'closed' || data.status === 'expired' || data.status === 'cancel') {
                    finished = true;
                    if (orderPollingTimer) { clearInterval(orderPollingTimer); orderPollingTimer = null; }
                    clearPendingOrder(orderId);
                    if (statusText) {
                        statusText.innerHTML = '订单已关闭，请重新发起充值';
                        statusText.className = 'text-rose-600 text-sm font-medium text-center';
                    }
                    return;
                }
            }
        } catch (e) {
            // 轮询中的网络错误直接忽略，等待下一轮
        }

        // 超时兜底：停止轮询，但保留待支付记录，用户返回页面时会自动再对账
        if (!finished && Date.now() - startedAt > timeoutMs) {
            finished = true;
            if (orderPollingTimer) { clearInterval(orderPollingTimer); orderPollingTimer = null; }
            if (statusText) {
                statusText.innerHTML = '等待超时：若已支付，系统会自动核对到账，请稍后刷新余额';
                statusText.className = 'text-amber-600 text-sm font-medium text-center';
            }
        }
    };

    // 立即先查一次（防止扫码/付款很快，第一次查询要等 3 秒）
    check();
    orderPollingTimer = setInterval(check, 3000); // 每 3 秒轮询一次
}

// 页面重新可见 / 获得焦点 / 重新加载后，对上一次未确认到账的订单主动对账
//   - 服务端 /pay/status 在订单 pending 时会主动向微信查询，命中 SUCCESS 立即入账
//   - 覆盖「微信异步回调未到达 → 余额不自动到账」的场景
let _lastResumeAt = 0;
let _resumingPending = false;

async function resumePendingRecharge(opts = {}) {
    if (!currentUser) return;
    const now = Date.now();
    if (!opts.force && (now - _lastResumeAt < 3000 || _resumingPending)) return;
    _lastResumeAt = now;

    const pending = getPendingOrder();
    if (!pending) return;

    _resumingPending = true;
    try {
        const res = await fetch(`${API_BASE}/pay/status?orderId=${encodeURIComponent(pending.orderId)}`);
        if (res.status === 404) {
            clearPendingOrder(pending.orderId);
            return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === 'success') {
            handleRechargePaid(pending.orderId);
        } else if (data.status === 'closed' || data.status === 'expired' || data.status === 'cancel') {
            clearPendingOrder(pending.orderId);
        }
        // 仍 pending：保留记录，等待下一次返回页面 / 弹窗打开时再查
    } catch (_) {
        // 网络异常忽略
    } finally {
        _resumingPending = false;
    }
}

// 用户从微信付款完成后切回浏览器 / 重新聚焦页面时自动核对到账
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resumePendingRecharge();
});
window.addEventListener('focus', () => resumePendingRecharge());


// ==========================================
// 余额预警提醒功能（2026-07-16 新增）
// ==========================================

async function openAlertModal() {
    document.getElementById('alertModal').classList.remove('hidden');
    document.getElementById('alertStatusInfo').classList.add('hidden');
    document.getElementById('alertDeleteBtn').classList.add('hidden');
    document.getElementById('alertSubmitBtn').innerHTML = `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
        保存设置
    `;

    // 加载已有设置
    try {
        const res = await fetch(`${API_BASE}/balance-alert?userId=${encodeURIComponent(currentUser)}`);
        const data = await res.json();

        if (data.hasAlert) {
            document.getElementById('alertEmail').value = data.email || '';
            document.getElementById('alertThreshold').value = data.threshold || '';
            document.getElementById('alertDeleteBtn').classList.remove('hidden');

            // 显示发送状态
            const statusInfo = document.getElementById('alertStatusInfo');
            statusInfo.classList.remove('hidden');
            const sentCount = data.sentCount || 0;
            const lastSent = data.lastSentDate || '从未发送';
            statusInfo.innerHTML = `
                <div class="flex items-center justify-between">
                    <span>已发送 <strong class="text-amber-600">${sentCount}/3</strong> 次预警</span>
                    <span class="text-amber-600/70">最后发送: ${lastSent}</span>
                </div>
            `;
        } else {
            document.getElementById('alertEmail').value = currentUser || '';
            document.getElementById('alertThreshold').value = '10.00';
        }
    } catch (e) {
        console.error('加载预警设置失败', e);
        document.getElementById('alertEmail').value = currentUser || '';
        document.getElementById('alertThreshold').value = '10.00';
    }
}

function closeAlertModal() {
    document.getElementById('alertModal').classList.add('hidden');
}

async function submitAlertSettings() {
    const email = document.getElementById('alertEmail').value.trim();
    const threshold = parseFloat(document.getElementById('alertThreshold').value);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast('请输入有效的邮箱地址');
        return;
    }
    if (isNaN(threshold) || threshold < 0.01) {
        showToast('最低金额必须大于 0');
        return;
    }

    const btn = document.getElementById('alertSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = `<svg class="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg> 保存中...`;

    try {
        const res = await fetch(`${API_BASE}/balance-alert`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser, email, threshold })
        });
        const data = await res.json();

        if (res.ok) {
            showToast('预警设置已保存');
            closeAlertModal();
        } else {
            showToast(data.error || '保存失败');
        }
    } catch (e) {
        showToast(t('msg_err_network'));
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg> 保存设置`;
    }
}

async function deleteAlertSettings() {
    if (!confirm('确定要删除余额预警设置吗？')) return;

    try {
        const res = await fetch(`${API_BASE}/balance-alert`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser })
        });
        const data = await res.json();

        if (res.ok) {
            showToast('预警设置已删除');
            closeAlertModal();
        } else {
            showToast(data.error || '删除失败');
        }
    } catch (e) {
        showToast(t('msg_err_network'));
    }
}


// 渲染日志（分页 50/页 + 预览/下载按钮）
let _userLogsState = { page: 1, pageSize: 50, totalPages: 1, total: 0, taskId: '' };

// 填充用户端模型筛选下拉（2026-10-20 修复筛选模型不全）
//   - 数据源改为 /api/models（modelPool 全量模型，自动跟随后台配置，新增模型不遗漏）
//   - 旧数据源 /api/models/list 为硬编码列表，缺少大量模型（如 baokuan、img2video 等）
//   - 展示优先 displayName（管理员自定义名），提交值仍为 alias，与后端 /api/user/logs 过滤口径一致
async function loadUserLogModelOptions() {
    const sel = document.getElementById('userLogFilterModel');
    if (!sel || sel.dataset.loaded) return;
    try {
        const res = await fetch('/api/models');
        const arr = Array.isArray(res) ? res : await res.json();
        // 去重（alias 唯一），按名称排序；保留 displayName 供显示
        const seen = new Set();
        const items = [];
        (Array.isArray(arr) ? arr : []).forEach(m => {
            const alias = String(m.model || m.alias || '').trim();
            if (!alias || seen.has(alias)) return;
            seen.add(alias);
            items.push({ alias, label: String(m.displayName || alias).trim() });
        });
        items.sort((a, b) => a.alias.localeCompare(b.alias));
        items.forEach(it => {
            const opt = document.createElement('option');
            opt.value = it.alias;
            opt.textContent = it.label === it.alias ? it.alias : `${it.label} (${it.alias})`;
            sel.appendChild(opt);
        });
    } catch (e) {
        console.warn('加载模型列表失败', e);
    }
    sel.dataset.loaded = '1';
}

// ─────────────────────────────────────────────
// 用户仪表盘 · 真实统计（今日/本周/本月/全年）
// ─────────────────────────────────────────────
let _ucDashRange = 'month';
let _ucDashMetric = 'calls';
let _ucDashTrendState = null;
let _ucDashReqSeq = 0;

function ucDashCompact(n) {
    const v = Number(n || 0);
    if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(Math.round(v));
}

function ucPickDashboardRange(btn, range) {
    const group = btn && btn.parentElement;
    if (group) group.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
    _ucDashRange = range || 'month';
    ucLoadDashboardStats(_ucDashRange);
}

function ucPickDashMetric(metric, btn) {
    _ucDashMetric = metric === 'cost' ? 'cost' : 'calls';
    const group = btn && btn.parentElement;
    if (group) group.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
    if (_ucDashTrendState) {
        ucRenderDashTrend(_ucDashTrendState.series, _ucDashTrendState.prevSeries, _ucDashTrendState.prevCostSeries);
    }
}

async function ucLoadDashboardStats(range = _ucDashRange) {
    if (!currentUser) return;
    _ucDashRange = range;
    const seq = ++_ucDashReqSeq;
    try {
        const res = await fetch(`/api/user/dashboard-stats?userId=${encodeURIComponent(currentUser)}&range=${encodeURIComponent(range)}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (seq !== _ucDashReqSeq) return;
        const totals = data.totals || {};
        const series = Array.isArray(data.series) ? data.series : [];
        const prevSeries = Array.isArray(data.prevSeries) ? data.prevSeries : [];
        const prevCostSeries = Array.isArray(data.prevCostSeries) ? data.prevCostSeries : [];
        const models = Array.isArray(data.models) ? data.models : [];

        const callsEl = document.getElementById('ucStatCalls');
        if (callsEl) callsEl.textContent = Number(totals.calls || 0).toLocaleString();
        const rateEl = document.getElementById('ucStatRate');
        if (rateEl) rateEl.textContent = totals.successRate == null ? '—' : Number(totals.successRate).toFixed(1);

        const rangeText = { today: '今日', week: '本周', month: '本月', year: '全年' }[range] || '本月';
        const subEl = document.getElementById('ucDashTrendSub');
        if (subEl) {
            const costText = Number(totals.cost || 0) > 0 ? ` · ¥${Number(totals.cost).toFixed(4)}` : '';
            subEl.textContent = `${rangeText} · ${range === 'today' ? '按小时' : range === 'year' ? '按月' : '按天'} · ${Number(totals.calls || 0).toLocaleString()} 次${costText}`;
        }
        const footEl = document.getElementById('ucStatCallsFoot');
        if (footEl) footEl.textContent = `${rangeText}统计`;
        const rateFootEl = document.getElementById('ucStatRateFoot');
        if (rateFootEl) rateFootEl.textContent = `${rangeText}样本`;

        ucRenderDashTrend(series, prevSeries, prevCostSeries);
        ucRenderDashDonut(models, Number(totals.calls || 0));
    } catch (e) {
        console.error('加载仪表盘统计失败', e);
        const subEl = document.getElementById('ucDashTrendSub');
        if (subEl) subEl.textContent = '数据加载失败';
    }
}

function ucFmtDashAxis(v, metric) {
    const n = Number(v || 0);
    if (metric === 'cost') {
        if (n >= 10000) return '¥' + (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
        if (n >= 1000) return '¥' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
        if (n >= 10) return '¥' + n.toFixed(1);
        return '¥' + n.toFixed(2);
    }
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return Math.round(n).toLocaleString();
}

function ucRenderDashTrend(series, prevSeries, prevCostSeries) {
    const box = document.getElementById('ucDashTrendChart');
    if (!box) return;
    if (!series.length) {
        box.innerHTML = '<div class="uc-empty" style="padding:40px 0;text-align:center;color:var(--dt-muted);font-size:12px;">暂无调用数据</div>';
        return;
    }
    _ucDashTrendState = {
        series,
        prevSeries: Array.isArray(prevSeries) ? prevSeries : [],
        prevCostSeries: Array.isArray(prevCostSeries) ? prevCostSeries : [],
    };
    const metric = _ucDashMetric;
    const values = series.map(s => metric === 'cost' ? Number(s.cost || 0) : Number(s.calls || 0));
    const prevValues = metric === 'cost' ? _ucDashTrendState.prevCostSeries : _ucDashTrendState.prevSeries;

    const W = 720, H = 220;
    const max = Math.max(1, ...values);
    const n = Math.max(2, series.length);
    const xAt = i => (i / (n - 1)) * W;
    const yAt = v => 190 - (Number(v || 0) / max) * 150;

    const line = values.map((v, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
    const area = `${line} L${W},220 L0,220 Z`;
    const prevMax = prevValues.length ? Math.max(0, ...prevValues.map(v => Number(v || 0))) : 0;
    const showPrev = prevValues.length > 0 && prevMax > 0 && prevMax <= max * 2.5;
    const prevLine = showPrev
        ? prevValues.map((v, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ')
        : '';

    const yLabels = [max, max * 2 / 3, max / 3, 0].map((v, i) => {
        const topPct = ([40, 90, 140, 190][i] / 220) * 100;
        return `<span style="top:${topPct}%">${ucFmtDashAxis(v, metric)}</span>`;
    }).join('');

    const step = Math.max(1, Math.ceil(series.length / 8));
    const xLabels = series.map((s, i) => {
        if (i % step !== 0 && i !== series.length - 1) return '<span></span>';
        return `<span>${escapeHtml(s.label)}</span>`;
    }).join('');
    const dots = series.map((s, i) => {
        if (!values[i]) return '';
        return `<circle class="dt-chart-dot" data-idx="${i}" cx="${xAt(i).toFixed(1)}" cy="${yAt(values[i]).toFixed(1)}" r="3" stroke-width="2"><title>${escapeHtml(s.label)} · ${Number(s.calls || 0).toLocaleString()} 次 · ¥${Number(s.cost || 0).toFixed(4)}</title></circle>`;
    }).join('');

    box.innerHTML = `
        <div class="dt-chart-plot-wrap">
            <div class="dt-chart-y-axis">${yLabels}</div>
            <div class="dt-chart-plot" id="ucDashPlot">
                <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="调用趋势图">
                    <defs>
                        <linearGradient id="ucArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color="#6366F1" stop-opacity=".10"/>
                            <stop offset="100%" stop-color="#6366F1" stop-opacity="0"/>
                        </linearGradient>
                    </defs>
                    <g class="dt-chart-grid" stroke-width="1">
                        <line x1="0" y1="40" x2="${W}" y2="40"/>
                        <line x1="0" y1="90" x2="${W}" y2="90"/>
                        <line x1="0" y1="140" x2="${W}" y2="140"/>
                        <line x1="0" y1="190" x2="${W}" y2="190"/>
                    </g>
                    <path d="${area}" fill="url(#ucArea)"/>
                    ${prevLine ? `<path class="dt-chart-prev" d="${prevLine}" fill="none" stroke-width="1.5" stroke-dasharray="5 5"/>` : ''}
                    <path class="dt-chart-line" d="${line}" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                    ${dots}
                </svg>
                <div class="dt-chart-x">${xLabels}</div>
                <div class="dt-chart-hover-line" id="ucDashHoverLine"></div>
                <div class="dt-chart-hover-dot" id="ucDashHoverDot"></div>
                <div class="dt-chart-tooltip" id="ucDashTooltip">
                    <strong id="ucDashTipLabel"></strong>
                    <span id="ucDashTipCalls"></span>
                    <span class="amount" id="ucDashTipCost"></span>
                </div>
            </div>
        </div>`;

    const plot = document.getElementById('ucDashPlot');
    const svg = plot ? plot.querySelector('svg') : null;
    const prevLegend = document.getElementById('ucDashPrevLegend');
    if (prevLegend) prevLegend.style.display = showPrev ? '' : 'none';
    const lineEl = document.getElementById('ucDashHoverLine');
    const dotEl = document.getElementById('ucDashHoverDot');
    const tooltip = document.getElementById('ucDashTooltip');
    const tipLabel = document.getElementById('ucDashTipLabel');
    const tipCalls = document.getElementById('ucDashTipCalls');
    const tipCost = document.getElementById('ucDashTipCost');
    if (!plot || !svg || !lineEl || !dotEl || !tooltip) return;

    const hide = () => {
        lineEl.style.opacity = '0';
        dotEl.style.opacity = '0';
        tooltip.classList.remove('show');
    };
    const onMove = (e) => {
        const rect = svg.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const idx = Math.min(series.length - 1, Math.max(0, Math.round(ratio * (series.length - 1))));
        const s = series[idx];
        const xPct = series.length > 1 ? (idx / (series.length - 1)) * 100 : 50;
        const yPx = (yAt(values[idx]) / 220) * rect.height;
        lineEl.style.left = xPct + '%';
        lineEl.style.opacity = '1';
        dotEl.style.left = xPct + '%';
        dotEl.style.top = Math.max(4, Math.min(rect.height - 4, yPx)) + 'px';
        dotEl.style.opacity = '1';
        tooltip.style.left = Math.min(92, Math.max(8, xPct)) + '%';
        tooltip.style.top = Math.max(26, yPx - 10) + 'px';
        tooltip.classList.add('show');
        if (tipLabel) tipLabel.textContent = s.label;
        if (tipCalls) tipCalls.textContent = `调用 ${Number(s.calls || 0).toLocaleString()} 次`;
        if (tipCost) tipCost.textContent = `金额 ¥${Number(s.cost || 0).toFixed(4)}`;
    };
    plot.addEventListener('pointermove', onMove);
    plot.addEventListener('pointerleave', hide);
    plot.addEventListener('pointerdown', onMove);
}

function ucRenderDashDonut(models, totalCalls) {
    const donut = document.getElementById('ucDashDonut');
    const totalEl = document.getElementById('ucDashDonutTotal');
    const legend = document.getElementById('ucDashDonutLegend');
    if (!donut || !totalEl || !legend) return;
    const total = Number(totalCalls || models.reduce((s, m) => s + Number(m.calls || 0), 0));
    totalEl.textContent = total > 0 ? ucDashCompact(total) : '0';
    if (!models.length || total <= 0) {
        donut.classList.add('is-empty');
        donut.style.background = '';
        legend.innerHTML = '<div><i style="background:#CBD5E1"></i><span>暂无调用</span><strong>0</strong><em>0%</em></div>';
        return;
    }
    donut.classList.remove('is-empty');
    const colors = ['#6366F1', '#EC4899', '#22C55E', '#F59E0B', '#3B82F6'];
    let acc = 0;
    const segs = models.map((m, i) => {
        const start = (acc / total) * 100;
        acc += Number(m.calls || 0);
        const end = (acc / total) * 100;
        return `${colors[i % colors.length]} ${start.toFixed(2)}% ${end.toFixed(2)}%`;
    });
    donut.style.background = `conic-gradient(${segs.join(', ')})`;
    legend.innerHTML = models.map((m, i) => {
        const pct = total > 0 ? (Number(m.calls || 0) / total * 100) : 0;
        const label = (typeof getDisplayModelName === 'function') ? getDisplayModelName(m.name) : m.name;
        return `<div><i style="background:${colors[i % colors.length]}"></i><span>${escapeHtml(label)}</span><strong>${Number(m.calls || 0).toLocaleString()}</strong><em>${pct.toFixed(1)}%</em></div>`;
    }).join('');
}

async function loadLogs(page = 1) {
    _userLogsState.page = page;
    try {
        // 首次进入日志页时填充模型下拉（幂等）
        loadUserLogModelOptions();
        const params = new URLSearchParams({ userId: currentUser, page, pageSize: _userLogsState.pageSize });
        if (_userLogsState.taskId) params.set('taskId', _userLogsState.taskId);
        const modelSel = document.getElementById('userLogFilterModel');
        const modelVal = modelSel ? modelSel.value : '';
        if (modelVal) params.set('model', modelVal);
        const res = await fetch(`/api/user/logs?${params.toString()}`);
        const data = await res.json();
        const logs = data.logs || [];
        _userLogsState.totalPages = data.totalPages || 1;
        _userLogsState.total = data.total || 0;
        renderLogs(logs);
        renderLogsPager();
        // 仪表盘"最近调用"卡片：取最近 5 条
        renderRecentCalls(logs.slice(0, 5));
    } catch (error) {
        console.error("加载调用日志失败", error);
    }
}

// 仪表盘"最近调用"卡片渲染（最近 5 条）
function renderRecentCalls(logs) {
    const box = document.getElementById('ucRecentCalls');
    if (!box) return;
    if (!logs || logs.length === 0) {
        box.innerHTML = `
            <div class="uc-empty" style="padding:24px;">
                <div class="uc-empty-icon" style="width:48px;height:48px;">
                    <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
                </div>
                <div style="margin-top:6px;">暂无调用记录</div>
            </div>
        `;
        return;
    }
    const symbol = t('currency_symbol');
    box.innerHTML = logs.map(log => renderRecentCallRow(log, symbol)).join('');
}

// 2026-11-15：tokens 展示容错
//   - 后端历史脏数据可能把对象 String() 成 "[object Object]"（如 mimo-v2.5-asr）
//   - 同时兼容对象 {in,out} 直接返回的情况
function ucFmtTokens(v) {
    if (v == null) return '-';
    if (typeof v === 'object') {
        const i = Number(v.in != null ? v.in : (v.input != null ? v.input : 0)) || 0;
        const o = Number(v.out != null ? v.out : (v.output != null ? v.output : 0)) || 0;
        return (i > 0 || o > 0) ? `in:${i} / out:${o}` : '-';
    }
    const s = String(v).trim();
    if (!s || s === '[object Object]' || s === 'undefined' || s === 'null') return '-';
    return s;
}

function renderRecentCallRow(log, symbol) {
    const date = new Date(log.createdAt).toLocaleString('zh-CN', { hour12: false });
    const hasResult = !!log.result_url;
    const IN_PROGRESS_STATUSES = ['running', 'pending', 'queued', 'in_progress'];
    const isInProgress = IN_PROGRESS_STATUSES.includes(log.status);
    const effectiveStatus = (hasResult && log.status === 'failed') ? 'success'
                            : isInProgress ? 'running'
                            : log.status;

    let statusBadge;
    if (effectiveStatus === 'success') {
        statusBadge = `<span class="uc-badge uc-badge-success">成功</span>`;
    } else if (effectiveStatus === 'running') {
        statusBadge = `<span class="uc-badge uc-badge-info">进行中</span>`;
    } else {
        statusBadge = `<span class="uc-badge uc-badge-danger">失败</span>`;
    }

    const cost = Number(log.cost || 0);
    // 使用截断保留6位小数，与API响应中的x_costs.total_cost保持一致
    const costText = cost > 0 ? `${symbol}${ucFmtNumber(cost, 6)}` : escapeHtml(ucFmtTokens(log.tokens));

    return `
        <div class="uc-row">
            <div class="uc-row-main">
                <div class="uc-row-line1">
                    <span class="uc-row-model">${escapeHtml(getDisplayModelName(log.model))}</span>
                    ${statusBadge}
                </div>
                <div class="uc-row-line2">${date}</div>
            </div>
            <div class="uc-row-cost">${costText}</div>
        </div>
    `;
}

// 按任务 ID 精确查询订单/调用日志（2026-07-13 新增）
async function loadLogsByTaskId() {
    const inp = document.getElementById('userLogFilterTaskId');
    const hint = document.getElementById('userLogTaskHint');
    if (!inp) return;
    const v = inp.value.trim();
    if (!v) { loadLogs(1); return; }
    _userLogsState.taskId = v;
    _userLogsState.page = 1;
    await loadLogs(1);
    if (hint) {
        hint.textContent = _userLogsState.total === 0
            ? `未找到任务 ID 为「${v}」的记录`
            : `已按任务 ID 查询 · 命中 ${_userLogsState.total} 条`;
        hint.className = _userLogsState.total === 0
            ? 'text-xs text-amber-600'
            : 'text-xs text-emerald-600';
    }
}

function clearUserLogTaskId() {
    const inp = document.getElementById('userLogFilterTaskId');
    const hint = document.getElementById('userLogTaskHint');
    if (inp) inp.value = '';
    if (hint) hint.textContent = '';
    _userLogsState.taskId = '';
    loadLogs(1);
}

// 用户端模型筛选变化（2026-09-24 新增）：清掉任务 ID 状态后按模型过滤刷新
function onUserLogModelChange() {
    _userLogsState.taskId = '';
    const hint = document.getElementById('userLogTaskHint');
    if (hint) hint.textContent = '';
    loadLogs(1);
}

function renderLogs(logs) {
    const tbody = document.getElementById('apiLogList');
        tbody.innerHTML = '';
    if (!logs || logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-slate-400">暂无调用记录</td></tr>`;
        return;
    }

    const symbol = t('currency_symbol');

    logs.forEach(log => {
        const date = new Date(log.createdAt).toLocaleString();
        const isEn = currentLang === 'en';
        const exchangeRate = isEn ? 0.14 : 1.0;
        let costDisplay = '-';
        if (log.cost > 0) {
            costDisplay = `${symbol}${ucFmtNumber(log.cost * exchangeRate, 6)}`;
        }

        // 与超级管理员后台一致的状态映射（2026-07-12 同步）：
        //   - 之前只判 success / failed 二元，会把占位行（status='running'）+ 老数据（status='failed' 但有 result_url）
        //     都误判为"失败"，导致用户前台和管理员后台对同一任务的状态显示不一致
        //   - 现在复用 admin.js 第 876-885 行的 effectiveStatus 算法：
        //     ① hasResult && status==='failed' → 视为成功（URL 已被回填，真实结果是成功）
        //     ② status ∈ {running, pending, queued, in_progress} → "进行中"
        //     ③ 其它 → 原 status（即 success 或 真 failed）
        const hasResult = !!log.result_url;
        const IN_PROGRESS_STATUSES = ['running', 'pending', 'queued', 'in_progress'];
        const isInProgress = IN_PROGRESS_STATUSES.includes(log.status);
        const effectiveStatus = (hasResult && log.status === 'failed') ? 'success'
                                : isInProgress ? 'running'
                                : log.status;
        let statusHtml;
        if (effectiveStatus === 'success') {
            statusHtml = `<span class="bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-md text-xs font-semibold">${t('status_success')}</span>`;
        } else if (effectiveStatus === 'running') {
            statusHtml = `<span class="bg-blue-100 text-blue-700 px-2.5 py-1 rounded-md text-xs font-semibold">${t('status_running')}</span>`;
        } else {
            statusHtml = `<span class="bg-red-100 text-red-700 px-2.5 py-1 rounded-md text-xs font-semibold">${t('status_failed')}</span>`;
        }

        // 与 admin 一致：有结果 URL 就允许预览（不论 succeeded 还是 failed-with-URL）
        // 2026-07-25：加 URL 类型徽章 + title 显示完整 URL，让用户知道是 OSS 公网还是本地
        // 2026-08-20：增加「查看完整提示词」按钮（用户后台）。
        //   - 满足以下任一条件显示：有 task_id / 是 sd/eh/router/video_h3_human/chat 任务，
        //   - 让用户能查看当时发送给大模型的完整提示词（与管理员后台对齐）。
        // 2026-09-22：新增 lconai-image 系列（gpt-image-2/gpt-image-2-pro/gpt-image-2.5-flare/gpt-image-2.5-sunburst）
        // 2026-11-11：新增 GPT Image 2.6 系列（gpt-image-2.6-flare/gpt-image-2.6-sunburst）
        const lconaiImageModels = ['gpt-image-2', 'gpt-image-2-pro', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst'];
        const isLconaiImage = lconaiImageModels.includes(log.model || '');
        // 2026-10-01：图片特价版（texpress）图像模型也支持查看提示词
        // 2026-11-19：图片特价版 2.5 系列已下线，覆盖 GPT Image 2.6 系列（texpress-gpt-image-2.6 / gpt-2.6-*）
        const isTexpressImage = (log.model || '').startsWith('texpress-gpt-image-2.6') ||
            ['gpt-2.6-flare', 'gpt-2.6-sunburst'].includes(log.model || '');
        const showPromptBtn = !!log.id && (
            !!log.task_id
            || /^sd-/.test(log.model || '')
            || /^eh-/.test(log.model || '')
            || /^video-/.test(log.model || '')
            || /^router-/.test(log.model || '')
            || /^chat_/.test(log.id || '')
            || isLconaiImage  // 智创API图像模型
            || isTexpressImage  // 图片特价版图像模型
        );
        const promptBtnHtml = showPromptBtn
            ? `<button onclick='openUserPromptModal(${escapeHtml(JSON.stringify(log.id))})'
                title="查看完整提示词"
                class="ml-1 inline-flex items-center gap-1 bg-slate-50 text-slate-600 hover:bg-slate-100 px-2 py-1 rounded-md text-xs font-medium transition">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/></svg>
                提示词
               </button>`
            : '';
        const actionHtml = hasResult
            ? (() => {
                const badge = renderUrlBadge(log.result_url);
                const tip = `完整 URL：\n${log.result_url}\n\n类型：${analyzeResultUrl(log.result_url).label}`;
                return `<button onclick='openUserPreview(${escapeHtml(JSON.stringify(log.result_url))}, ${escapeHtml(JSON.stringify(log.result_type || ""))})'
                    title="${escapeHtml(tip)}"
                    class="inline-flex items-center gap-1 bg-blue-50 text-blue-600 hover:bg-blue-100 px-2.5 py-1 rounded-md text-xs font-medium transition">🔍 预览下载</button>${badge}${promptBtnHtml}`;
            })()
            : (effectiveStatus === 'running' ? '<span class="text-slate-300 text-xs">⏳</span>' + promptBtnHtml : (promptBtnHtml || '-'));

        const taskIdHtml = log.task_id
            ? `<span class="font-mono text-xs text-slate-500" title="${escapeHtml(log.task_id)}">${escapeHtml(log.task_id.substring(0, 14))}…</span>
               <button onclick='userCopyText(${escapeHtml(JSON.stringify(log.task_id))}, "任务 ID")' class="ml-1 text-slate-400 hover:text-blue-600 transition" title="复制">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
               </button>`
            : '<span class="text-slate-300 text-xs">-</span>';

        const duration = Number(log.duration || 0);
        const durationDisplay = duration > 0 ? duration.toFixed(1) + 's' : '-';

        // 增强列（2026-07-21 新增）
        //   - sd 路径：enhance_cost / enhance_status / enhance_task_id 来自 seedance_tasks 增强流程
        //   - eh 路径（纯增强任务）：自身就是增强，cost 就是全部费用，模型列显示 eh-* 别名
        const ec = Number(log.enhance_cost || 0);
        const es = log.enhance_status || 'none';
        const eti = log.enhance_task_id || '';
        const isEhTask = /^eh-(std|pro|fast|llm)$/.test(log.model || '');
        let enhanceHtml;
        if (isEhTask) {
            // 纯增强任务：显示模型名称 + 状态
            const badge = es === 'success'
                ? `<span class="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-xs">增强</span>`
                : es === 'failed'
                ? `<span class="bg-red-100 text-red-700 px-2 py-0.5 rounded text-xs">失败</span>`
                : `<span class="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs">${escapeHtml(es)}</span>`;
            enhanceHtml = `<span class="font-mono text-xs text-blue-500">${escapeHtml(getDisplayModelName(log.model))}</span> ${badge}`;
        } else if (ec > 0 || (es && es !== 'none')) {
            // sd 路径有增强费用
            const badge = es === 'succeeded'
                ? `<span class="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-xs">增强</span>`
                : es === 'enhancing'
                ? `<span class="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs">增强中</span>`
                : `<span class="bg-red-100 text-red-700 px-2 py-0.5 rounded text-xs">增强失败</span>`;
            enhanceHtml = `<span class="font-mono text-xs text-emerald-600">+${symbol}${ucFmtNumber(ec, 6)}</span> ${badge}`;
        } else {
            enhanceHtml = '<span class="text-slate-300 text-xs">—</span>';
        }

        tbody.innerHTML += `
            <tr class="hover:bg-slate-50 transition-colors">
                <td data-label="时间" class="py-3 px-5 text-slate-500 text-xs whitespace-nowrap">${date}</td>
                <td data-label="模型" class="py-3 px-5 font-mono text-sm text-blue-600 font-medium">${escapeHtml(getDisplayModelName(log.model))}</td>
                <td data-label="Tokens" class="py-3 px-5 text-slate-600 text-sm whitespace-nowrap">${escapeHtml(ucFmtTokens(log.tokens))}</td>
                <td data-label="参数" class="py-3 px-5 text-slate-500 text-xs whitespace-nowrap">
                    ${(() => {
                        const td = log.task_duration;
                        const tr = log.task_resolution;
                        const od = log.output_resolution;
                        const parts = [];
                        if (td) parts.push(`${Number(td).toFixed(1)}s`);
                        // 目标分辨率 + 实际输出分辨率（两者一致时只显示一次，不一致时用箭头区分）
                        if (tr && od && tr !== od) {
                            parts.push(`${tr} → ${od}`);
                        } else if (tr) {
                            parts.push(tr);
                        } else if (od) {
                            parts.push(od);
                        }
                        return parts.length > 0
                            ? `<span title="目标参数：时长·分辨率${od && tr !== od ? '\n实际输出分辨率：' + od : ''}">${escapeHtml(parts.join(' · '))}</span>`
                            : '<span class="text-slate-300">—</span>';
                    })()}
                </td>
                <td data-label="时长" class="py-3 px-5 text-slate-600 text-sm whitespace-nowrap">${durationDisplay}</td>
                <td data-label="消耗" class="py-3 px-5 text-emerald-600 font-medium text-sm whitespace-nowrap">${costDisplay}</td>
                <td data-label="增强" class="py-3 px-5 text-sm whitespace-nowrap">${enhanceHtml}</td>
                <td data-label="状态" class="py-3 px-5 whitespace-nowrap">${statusHtml}</td>
                <td data-label="任务 ID" class="py-3 px-5 whitespace-nowrap">${taskIdHtml}</td>
                <td data-label="操作" class="py-3 px-5">${actionHtml}</td>
            </tr>
        `;
    });
    // 给日志表格附加移动端卡片样式 class
    const tbl = tbody.closest('table');
    if (tbl) tbl.classList.add('uc-table-mobile-cards');
}

function renderLogsPager() {
    const s = _userLogsState;
    const el = document.getElementById('logsPagination');
    const info = document.getElementById('logsPagerInfo');
    if (info) info.textContent = `共 ${s.total} 条 · 每页 ${s.pageSize} 条`;
    if (!el) return;
    if (s.totalPages <= 1) {
        el.innerHTML = `<span class="text-slate-400">第 1 / 1 页</span><div></div>`;
        return;
    }
    el.innerHTML = `
        <span class="text-slate-500">第 ${s.page} / ${s.totalPages} 页</span>
        <div class="flex gap-2">
            <button onclick="loadLogs(${s.page - 1})" ${s.page <= 1 ? 'disabled' : ''} class="px-3 py-1.5 border border-slate-200 rounded-lg text-sm hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition">‹ 上一页</button>
            <button onclick="loadLogs(${s.page + 1})" ${s.page >= s.totalPages ? 'disabled' : ''} class="px-3 py-1.5 border border-slate-200 rounded-lg text-sm hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition">下一页 ›</button>
        </div>
    `;
}

function openUserPreview(url, type) {
    const modal = document.getElementById('userPreviewModal');
    const container = document.getElementById('userPreviewContainer');
    const dl = document.getElementById('userPreviewDownloadBtn');
    dl.href = url;

    const lower = (url + '').toLowerCase();
    const isVideo = type === 'video' || /\.(mp4|webm|mov|avi|m3u8)(\?|$)/.test(lower);
    const isImage = type === 'image' || /\.(png|jpg|jpeg|gif|webp|bmp|svg)(\?|$)/.test(lower) || !isVideo;

    // 2026-07-25 新增：填充 URL 信息横幅
    const urlInfo = analyzeResultUrl(url);
    const banner = document.getElementById('userPreviewUrlBanner');
    const badgeEl = document.getElementById('userPreviewUrlBadge');
    const textEl = document.getElementById('userPreviewUrlText');
    const copyBtn = document.getElementById('userPreviewUrlCopyBtn');
    if (banner && badgeEl && textEl && copyBtn) {
        // 用浅色背景适配，转换 Tailwind 配色到内联 style
        const inlineColors = {
            oss:    { bg: '#FFEDD5', fg: '#C2410C', bd: '#FDBA74' },
            public: { bg: '#E0E7FF', fg: '#4338CA', bd: '#A5B4FC' },
            site:   { bg: '#E0F2FE', fg: '#0369A1', bd: '#7DD3FC' },
            local:  { bg: '#FEF3C7', fg: '#B45309', bd: '#FCD34D' },
            other:  { bg: '#F1F5F9', fg: '#475569', bd: '#CBD5E1' },
        };
        const c = inlineColors[urlInfo.kind] || inlineColors.other;
        badgeEl.innerHTML = `<span style="display:inline-flex;align-items:center;font-size:10px;font-weight:700;padding:2px 8px;border-radius:4px;background:${c.bg};color:${c.fg};border:1px solid ${c.bd};">${escapeHtml(urlInfo.label)}</span>`;
        textEl.textContent = url;
        textEl.title = url;
        copyBtn.onclick = async () => {
            try {
                await navigator.clipboard.writeText(url);
                const orig = copyBtn.textContent;
                copyBtn.textContent = '✓ 已复制';
                setTimeout(() => { copyBtn.textContent = orig; }, 1500);
            } catch (e) {
                const ta = document.createElement('textarea');
                ta.value = url;
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch (_) {}
                document.body.removeChild(ta);
            }
        };
        banner.style.display = 'flex';
    }

    // 文件名推断
    const fileName = (() => {
        try {
            const u = new URL(url);
            const last = u.pathname.split('/').filter(Boolean).pop() || (isVideo && !isImage ? 'video.mp4' : 'image.png');
            return last + (last.includes('.') ? '' : (isVideo && !isImage ? '.mp4' : '.png'));
        } catch (e) { return isVideo && !isImage ? 'video.mp4' : 'image.png'; }
    })();
    dl.setAttribute('download', fileName);
    dl.title = `下载（${urlInfo.label}）：${url}`;
    dl.onclick = async (ev) => {
        ev.preventDefault();
        try {
            const resp = await fetch(url, { mode: 'cors' });
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            const blob = await resp.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl; a.download = fileName;
            document.body.appendChild(a); a.click();
            setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(blobUrl); }, 100);
        } catch (e) {
            window.open(url, '_blank', 'noopener');
        }
    };

    if (isVideo && !isImage) {
        container.innerHTML = `<video src="${escapeHtml(url)}" controls autoplay class="rounded-xl shadow-2xl object-contain" style="max-width:92vw;max-height:88vh;"></video>`;
    } else {
        container.innerHTML = `<img src="${escapeHtml(url)}" alt="预览" class="rounded-xl shadow-2xl object-contain" style="max-width:92vw;max-height:88vh;">`;
    }
    modal.classList.add('show');
}

function closeUserPreview() {
    const modal = document.getElementById('userPreviewModal');
    if (modal) modal.classList.remove('show');
    document.getElementById('userPreviewContainer').innerHTML = '';
    // 隐藏 URL 横幅
    const banner = document.getElementById('userPreviewUrlBanner');
    if (banner) banner.style.display = 'none';
}

// 「查看完整提示词」弹窗（2026-08-20 新增）
//   - 与管理员后台的 showPromptModal 逻辑对齐，但走 /api/user/logs/:id/prompt
//   - 后端有 userId 校验：只能查看自己的日志，避免越权
let _currentUserPromptContent = '';

async function openUserPromptModal(logId) {
    if (!logId) return;
    const modal = document.getElementById('userPromptModal');
    const contentEl = document.getElementById('userPromptModalContent');
    const titleEl = document.getElementById('userPromptModalTitle');
    const subEl = document.getElementById('userPromptModalSub');
    if (!modal || !contentEl) return;

    contentEl.textContent = '加载中…';
    titleEl.textContent = '完整提示词';
    subEl.textContent = '';
    _currentUserPromptContent = '';
    modal.style.display = 'flex';

    try {
        const params = new URLSearchParams({ userId: currentUser || '' });
        const res = await fetch(`/api/user/logs/${encodeURIComponent(logId)}/prompt?${params.toString()}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            contentEl.textContent = `加载失败: ${data.error || res.statusText || '未知错误'}`;
            return;
        }
        const sourceLabel = {
            seedance: '豆包视频生成',
            enhance: '画质增强',
            router: 'Router API / 图像生成',
            video_h3_human: '全驱数字人',
            chat: '文本对话',
            lconai_image: 'GPT 图像生成',
        }[data.source] || data.source || '未知来源';
        titleEl.textContent = '完整提示词';
        subEl.textContent = `${sourceLabel} · 模型: ${data.model || '—'}`;

        let displayContent = data.prompt || '';
        if (!displayContent || displayContent === '[画质增强任务]\n输入图片: 无\n任务ID: 无') {
            // enhance 类型 fallback：把 task_params 格式化输出
            displayContent = (data.task_params && typeof data.task_params === 'object')
                ? JSON.stringify(data.task_params, null, 2)
                : '无参数';
        }
        _currentUserPromptContent = displayContent;
        contentEl.textContent = displayContent;
    } catch (e) {
        contentEl.textContent = `加载失败: ${e.message}`;
    }
}

function closeUserPromptModal() {
    const modal = document.getElementById('userPromptModal');
    if (modal) modal.style.display = 'none';
    _currentUserPromptContent = '';
}

function copyUserPromptContent() {
    if (!_currentUserPromptContent) return;
    userCopyText(_currentUserPromptContent, '提示词');
}

// 复制文本（前台用）
async function userCopyText(text, label) {
    if (!text) return;
    try {
        await navigator.clipboard.writeText(text);
        showToast && showToast('success', '已复制', `${label || '文本'}: ${text.substring(0, 30)}${text.length > 30 ? '...' : ''}`);
    } catch (e) {
        try {
            const ta = document.createElement('textarea');
            ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select(); document.execCommand('copy');
            document.body.removeChild(ta);
        } catch (e2) {}
    }
}

function closeUserPreview() {
    document.getElementById('userPreviewModal').classList.remove('show');
    document.getElementById('userPreviewContainer').innerHTML = '';
    // 2026-07-25：隐藏 URL 横幅
    const banner = document.getElementById('userPreviewUrlBanner');
    if (banner) banner.style.display = 'none';
}

// 点击遮罩或按 ESC 关闭
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        const m = document.getElementById('userPreviewModal');
        if (m && m.classList.contains('show')) closeUserPreview();
    }
});

document.addEventListener('DOMContentLoaded', () => {
    const m = document.getElementById('userPreviewModal');
    if (m) m.addEventListener('click', e => { if (e.target.id === 'userPreviewModal') closeUserPreview(); });
});

// ==========================================
// USER CONSOLE — 多页签切换 / 侧栏折叠 / 用户菜单 (2026-07-13 新增)
// ==========================================

// 获取当前激活页签（默认 dashboard）
let _ucCurrentPage = 'dashboard';

// 页面 → 显示 section / breadcrumb 文本
const UC_PAGE_META = {
    dashboard: { label: '仪表盘' },
    apikeys:   { label: 'API 密钥' },
    pricing:   { label: '模型与价格' },
    'model-health': { label: '模型健康检测' },
    cost:      { label: '成本核算' },
    'balance-alert': { label: '余额预警提醒' },
    logs:      { label: '调用日志' },
    docs:      { label: '开发文档' },
};

// 每页签首次进入时的 loader（lazy-load，避免一次性拉所有数据）
const UC_PAGE_LOADERS = {
    dashboard: () => ucLoadDashboardStats(_ucDashRange),  // 仪表盘统计（今日/本周/本月/全年）
    apikeys:   () => {},                                  // apikey 列表在 loadDashboard() 已渲染
    pricing:   () => fetchModels(),                       // 复用 fetchModels()，保证首页表格 + 这里都同步
    'model-health': () => ucLoadModelHealth(),
    cost:      () => ucLoadCostSummary(),
    'balance-alert': () => ucLoadBalanceAlert(),
    logs:      () => loadLogs(1),
};

function ucSwitchPage(page) {
    _ucCurrentPage = page;

    // 侧栏高亮
    document.querySelectorAll('.uc-nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.page === page);
    });

    // 显示对应 section
    const map = {
        dashboard: 'ucPageDashboard',
        apikeys:   'ucPageApikeys',
        pricing:   'ucPagePricing',
        'model-health': 'ucPageModelHealth',
        'texpress-image': 'ucPageTexpressImage',
        cost:      'ucPageCost',
        'balance-alert': 'ucPageBalanceAlert',
        logs:      'ucPageLogs',
    };
    Object.entries(map).forEach(([k, id]) => {
        const el = document.getElementById(id);
        if (el) el.style.display = (k === page) ? '' : 'none';
    });

    // 面包屑
    const bc = document.getElementById('ucBcCurrent');
    if (bc && UC_PAGE_META[page]) bc.innerText = UC_PAGE_META[page].label;

    // 触发 lazy load
    try { UC_PAGE_LOADERS[page] && UC_PAGE_LOADERS[page](); } catch (e) { console.error(e); }
}

function ucToggleSidebar() {
    // 桌面端：折叠/展开侧栏；移动端：作为抽屉开关
    if (window.matchMedia('(max-width: 900px)').matches) {
        const sb = document.getElementById('ucSidebar');
        const mask = document.getElementById('ucDrawerMask');
        if (!sb) return;
        const isOpen = sb.classList.contains('mobile-open');
        if (isOpen) ucCloseMobileSidebar();
        else ucOpenMobileSidebar();
    } else {
        const sb = document.getElementById('ucSidebar');
        if (sb) sb.classList.toggle('collapsed');
    }
}

function ucOpenMobileSidebar() {
    const sb = document.getElementById('ucSidebar');
    const mask = document.getElementById('ucDrawerMask');
    if (sb) sb.classList.add('mobile-open');
    if (mask) mask.classList.add('show');
    document.body.style.overflow = 'hidden';
}

function ucCloseMobileSidebar() {
    const sb = document.getElementById('ucSidebar');
    const mask = document.getElementById('ucDrawerMask');
    if (sb) sb.classList.remove('mobile-open');
    if (mask) mask.classList.remove('show');
    document.body.style.overflow = '';
}

// 底部 Tab 切换：移动端用 TabBar 触发页面切换
function ucTabSwitch(page) {
    // 统一接口：调用原有 ucSwitchPage
    if (typeof ucSwitchPage === 'function') {
        ucSwitchPage(page);
    }
    // 同步底部 Tab 高亮
    document.querySelectorAll('.uc-tabbar-item').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === page);
    });
    // 移动端：滚动到顶部
    if (window.matchMedia('(max-width: 900px)').matches) {
        const main = document.querySelector('.uc-main');
        if (main) main.scrollTop = 0;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

// 当侧栏切换页面时：移动端自动关闭抽屉 + 同步 TabBar
(function() {
    const origSwitch = window.ucSwitchPage;
    window.ucSwitchPage = function(page) {
        if (typeof origSwitch === 'function') origSwitch(page);
        try { ucCloseMobileSidebar(); } catch (e) {}
        try {
            // 映射 'dashboard' / 'apikeys' / 'pricing' / 'cost' / 'texpress-image' / 'balance-alert' / 'logs' / 'docs'
            const tabMap = {
                'dashboard': 'dashboard',
                'apikeys': 'apikeys',
                'pricing': 'pricing',
                'cost': 'cost',
                'texpress-image': 'pricing'  // 图生图归到"价格" Tab 下
            };
            const tab = tabMap[page];
            document.querySelectorAll('.uc-tabbar-item').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.tab === tab);
            });
        } catch (e) {}
    };
})();

// 特价图片模型页面 Tab 切换
function switchTexpressTab(btn, tabName) {
    // 切换 tab 按钮样式
    btn.parentElement.querySelectorAll('.uc-tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    // 切换内容
    document.querySelectorAll('.texpress-tab-content').forEach(c => c.style.display = 'none');
    const content = document.getElementById('texpressTab' + tabName.charAt(0).toUpperCase() + tabName.slice(1));
    if (content) content.style.display = 'block';
}

// 尺寸表 Tab 切换
function switchSizeTab(btn, tabName) {
    btn.parentElement.querySelectorAll('.uc-tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.size-tab-content').forEach(c => c.style.display = 'none');
    const content = document.getElementById('sizeTab' + tabName);
    if (content) content.style.display = 'block';
}

// 响应示例 Tab 切换
function switchRespTab(btn, tabName) {
    btn.parentElement.querySelectorAll('.uc-tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.resp-tab-content').forEach(c => c.style.display = 'none');
    const content = document.getElementById('respTab' + tabName.charAt(0).toUpperCase() + tabName.slice(1));
    if (content) content.style.display = 'block';
}

let _ucMql = window.matchMedia('(max-width: 900px)');
function _ucOnMqlChange() {
    if (!_ucMql.matches) {
        ucCloseMobileSidebar();
    }
}
if (_ucMql.addEventListener) {
    _ucMql.addEventListener('change', _ucOnMqlChange);
} else if (_ucMql.addListener) {
    _ucMql.addListener(_ucOnMqlChange);
}

function ucToggleUserMenu(e) {
    if (e) e.stopPropagation();
    const m = document.getElementById('ucUserMenu');
    if (m) m.classList.toggle('open');
}

function ucCloseUserMenu() {
    const m = document.getElementById('ucUserMenu');
    if (m) m.classList.remove('open');
}

// 点击其它位置关闭
window.addEventListener('click', function(e) {
    const m = document.getElementById('ucUserMenu');
    if (m && m.classList.contains('open') && !m.contains(e.target)) ucCloseUserMenu();
});

// ─────────────────────────────────────────────
//  COST SUMMARY (成本核算) —— 2026-07-13 新增（用户版）
//  - 数据源：/api/user/cost-summary（仅返回当前用户自己的 deduct 记录）
//  - 视觉对齐管理员后台 /admin/cost-summary
// ─────────────────────────────────────────────
let _ucCostChart = null;

function ucFmtNumber(n, digits = 6) {
    const v = Number(n || 0);
    // 使用截断而非四舍五入，与API响应中的x_costs.total_cost保持一致
    const factor = Math.pow(10, digits);
    const truncated = Math.trunc(v * factor) / factor;
    return truncated.toFixed(digits);
}

function ucSetDefaultCostDates() {
    const today = new Date();
    const start = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000); // 默认近 30 天
    const sd = document.getElementById('ucCostStartDate');
    const ed = document.getElementById('ucCostEndDate');
    if (sd && !sd.value) sd.value = start.toISOString().slice(0, 10);
    if (ed && !ed.value) ed.value = today.toISOString().slice(0, 10);
}

async function ucLoadCostSummary() {
    ucSetDefaultCostDates();

    const sd = document.getElementById('ucCostStartDate').value;
    const ed = document.getElementById('ucCostEndDate').value;
    const statGrid = document.getElementById('ucCostStatGrid');
    const table = document.getElementById('ucCostTable');

    statGrid.innerHTML = Array(3).fill(0).map(() => `
        <div class="uc-stat">
            <div class="uc-skeleton" style="height:32px;width:60%;margin-bottom:14px;"></div>
            <div class="uc-skeleton" style="height:16px;width:40%;"></div>
        </div>`);
    table.innerHTML = `<tr><td colspan="3" style="padding:32px;text-align:center;"><span class="uc-spinner"></span></td></tr>`;

    try {
        const params = new URLSearchParams({ userId: currentUser });
        if (sd) params.set('startDate', new Date(sd + 'T00:00:00').getTime());
        if (ed) params.set('endDate',   new Date(ed + 'T23:59:59').getTime());
        const res = await fetch(`/api/user/cost-summary?${params.toString()}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        const rows = (data && data.daily) || [];

        // 汇总指标卡（与管理员后台视觉一致，仅标题略改）
        //   - daily 明细仅最近 30 天（后端硬性窗口）
        //   - 所有统计卡（累计消耗 / 日均 / 累计调用次数）一律取后端全量历史 totals，
        //     不能用页面上这 30 天明细现场累加
        const rowsCost = rows.reduce((s, r) => s + Number(r.total_cost || 0), 0);
        const rowsCalls = rows.reduce((s, r) => s + Number(r.call_count || 0), 0);
        const totals = (data && data.totals) || {};
        const hasLifetimeTotals = (totals.totalCost != null) || (totals.totalCalls != null);
        const lifetimeCost  = hasLifetimeTotals ? Number(totals.totalCost  || 0) : rowsCost;
        const lifetimeCalls = hasLifetimeTotals ? Number(totals.totalCalls || 0) : rowsCalls;
        const lifetimeDays  = hasLifetimeTotals ? Number(totals.totalDays  || 0) : rows.length;
        const avgCost = hasLifetimeTotals
            ? Number(totals.avgCost != null ? totals.avgCost : (lifetimeDays > 0 ? lifetimeCost / lifetimeDays : 0))
            : (rows.length > 0 ? rowsCost / rows.length : 0);
        const windowDays = Number((data && data.windowDays) || 30);
        statGrid.innerHTML = `
            <div class="uc-stat" style="--accent: linear-gradient(135deg,#ef4444 0%,#f97316 100%); --accent-bg: rgba(239,68,68,.12); --accent-color:#ef4444;">
                <div class="uc-stat-head">
                    <span class="uc-stat-label">累计消耗</span>
                    <div class="uc-stat-icon" style="background:rgba(239,68,68,.12);color:#ef4444;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                    </div>
                </div>
                <p class="uc-stat-value" style="color:#ef4444;">¥${ucFmtNumber(lifetimeCost, 6)}</p>
                <div class="uc-stat-meta">全量历史 · 明细近 ${windowDays} 天</div>
            </div>
            <div class="uc-stat" style="--accent: linear-gradient(135deg,#3b82f6 0%,#6366f1 100%); --accent-bg: rgba(59,130,246,.12); --accent-color:#3b82f6;">
                <div class="uc-stat-head">
                    <span class="uc-stat-label">日均消耗</span>
                    <div class="uc-stat-icon" style="background:rgba(59,130,246,.12);color:#3b82f6;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
                    </div>
                </div>
                <p class="uc-stat-value" style="color:#3b82f6;">¥${ucFmtNumber(avgCost, 6)}</p>
                <div class="uc-stat-meta">全量历史 · ${lifetimeDays} 天有消耗</div>
            </div>
            <div class="uc-stat" style="--accent: linear-gradient(135deg,#f59e0b 0%,#eab308 100%); --accent-bg: rgba(245,158,11,.12); --accent-color:#f59e0b;">
                <div class="uc-stat-head">
                    <span class="uc-stat-label">累计调用次数</span>
                    <div class="uc-stat-icon" style="background:rgba(245,158,11,.12);color:#f59e0b;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
                    </div>
                </div>
                <p class="uc-stat-value" style="color:#f59e0b;">${Number(lifetimeCalls).toLocaleString()}</p>
                <div class="uc-stat-meta">全量历史 · 明细近 ${windowDays} 天</div>
            </div>`;

        // 柱状图
        ucRenderCostChart(rows);

        // 明细表（按日期倒序展示，最新一天在最上面）
        if (rows.length === 0) {
            table.innerHTML = `<tr><td colspan="3"><div class="uc-empty"><div class="uc-empty-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg></div><p>暂无消耗数据</p></div></td></tr>`;
        } else {
            const sorted = rows.slice().sort((a, b) => (b.day || '').localeCompare(a.day || ''));
            table.innerHTML = sorted.map(r => `
                <tr>
                    <td data-label="日期">${escapeHtml(r.day || '')}</td>
                    <td data-label="消耗金额" style="text-align:right;color:#ef4444;font-weight:600;font-variant-numeric:tabular-nums;">¥${ucFmtNumber(r.total_cost || 0, 6)}</td>
                    <td data-label="调用次数" style="text-align:right;font-variant-numeric:tabular-nums;">${Number(r.call_count || 0).toLocaleString()}</td>
                </tr>`).join('');
            const tblEl = document.getElementById('ucCostTable')?.closest('table');
            if (tblEl) tblEl.classList.add('uc-table-mobile-cards');
        }
    } catch (e) {
        statGrid.innerHTML = '';
        table.innerHTML = `<tr><td colspan="3"><div class="uc-empty"><div class="uc-empty-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg></div><p>加载失败：${escapeHtml(e.message)}</p></div></td></tr>`;
        showToast && showToast('加载失败：' + e.message, '');
    }
}

function ucRenderCostChart(rows) {
    const ctx = document.getElementById('ucCostChart');
    if (!ctx) return;
    if (_ucCostChart) { _ucCostChart.destroy(); _ucCostChart = null; }
    if (!rows || rows.length === 0) {
        ctx.getContext('2d').clearRect(0, 0, ctx.width, ctx.height);
        return;
    }
    const labels = rows.map(r => r.day || '');
    const values = rows.map(r => Number(r.total_cost || 0));
    _ucCostChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: '每日消耗 (¥)',
                data: values,
                backgroundColor: 'rgba(99,102,241,.65)',
                borderColor: 'rgb(99,102,241)',
                borderWidth: 1,
                borderRadius: 6,
                maxBarThickness: 36,
            }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `¥${ucFmtNumber(c.parsed.y, 6)}` } } },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 11 } } },
                y: { ticks: { color: '#64748b', font: { size: 11 }, callback: (v) => '¥' + Number(v).toFixed(4) }, grid: { color: '#e2e8f0' }, beginAtZero: true },
            },
        },
    });
}

// ─────────────────────────────────────────────
//  BALANCE ALERT (余额预警提醒) —— 2026-07-16 新增
// ─────────────────────────────────────────────
async function ucLoadBalanceAlert() {
    // 回填表单默认值
    const thrIn = document.getElementById('ucBalanceThreshold');
    const emailIn = document.getElementById('ucAlertEmailAddr');
    const emailChk = document.getElementById('ucAlertEmail');
    const siteChk = document.getElementById('ucAlertSite');
    if (thrIn) thrIn.value = '';
    if (emailIn) emailIn.value = '';
    if (emailChk) emailChk.checked = true;
    if (siteChk) siteChk.checked = true;

    // 设置状态为加载中
    const statusThr = document.getElementById('ucStatusThreshold');
    const statusBal = document.getElementById('ucStatusBalance');
    const statusEmail = document.getElementById('ucStatusEmail');
    const statusTrig = document.getElementById('ucStatusTriggered');
    const statusBadge = document.getElementById('ucStatusBadge');
    const tbl = document.getElementById('ucBalanceAlertTable');
    if (statusThr) statusThr.innerText = '—';
    if (statusBal) statusBal.innerText = '—';
    if (statusEmail) statusEmail.innerText = '—';
    if (statusTrig) statusTrig.innerText = '—';
    if (statusBadge) { statusBadge.className = 'uc-status-badge'; statusBadge.innerHTML = '<span class="uc-status-dot"></span> 加载中'; }
    if (tbl) tbl.innerHTML = '<tr><td colspan="4" class="text-center text-slate-400 py-6">加载中...</td></tr>';

    // 读取用户余额
    let balance = '—';
    try {
        const r = await fetch(`${API_BASE}/user/info?userId=${encodeURIComponent(currentUser)}`);
        if (r.ok) {
            const d = await r.json();
            balance = d.balance ?? d.data?.balance ?? '—';
        }
    } catch (e) { console.error(e); }

    // 读取预警配置
    let alertConfig = null;
    try {
        const r2 = await fetch(`${API_BASE}/balance-alert?userId=${encodeURIComponent(currentUser)}`);
        if (r2.ok) alertConfig = await r2.json();
    } catch (e) { console.error(e); }

    const threshold = alertConfig?.threshold ?? '未设置';
    const email = alertConfig?.email ?? '—';
    // 只要 hasAlert=true 且有效 email/threshold 就视为"已配置/监控中"（与后端 register.js 一致）
    const hasAlert = alertConfig?.hasAlert === true;
    const enabled = hasAlert;
    const lastTriggered = alertConfig?.lastSentDate ?? '—';
    const notifyEmail = document.getElementById('ucAlertEmail')?.checked ?? true;
    const notifySite = document.getElementById('ucAlertSite')?.checked ?? true;

    // 回填表单
    if (thrIn) thrIn.value = alertConfig?.threshold ?? '';
    if (emailIn) emailIn.value = alertConfig?.email ?? '';
    if (emailChk) emailChk.checked = notifyEmail;
    if (siteChk) siteChk.checked = notifySite;

    // 更新状态区
    if (statusThr) statusThr.innerText = threshold;
    if (statusBal) {
        // 2026-12-13：余额按 4 位小数展示，避免出现 48.303986499999986 这类浮点长尾
        const balNum = Number(balance);
        statusBal.innerText = (balance === '—' || !isFinite(balNum))
            ? '—'
            : `${t('currency_symbol')}${ucFmtNumber(balNum, 4)}`;
    }
    if (statusEmail) statusEmail.innerText = email;
    if (statusTrig) statusTrig.innerText = lastTriggered;

    // 已配置 + 余额有效即可视为监控中；余额低于阈值时显示"已触发"
    const thresholdNum = parseFloat(threshold);
    const balanceNum = parseFloat(balance);
    const isLow = enabled && !isNaN(thresholdNum) && !isNaN(balanceNum) && balanceNum <= thresholdNum;
    const isOff = !enabled || threshold === '未设置' || isNaN(thresholdNum) || thresholdNum <= 0;

    if (statusBadge) {
        if (isOff) {
            statusBadge.className = 'uc-status-badge status-off';
            statusBadge.innerHTML = '<span class="uc-status-dot"></span> 已关闭';
        } else if (isLow) {
            statusBadge.className = 'uc-status-badge status-triggered';
            statusBadge.innerHTML = '<span class="uc-status-dot"></span> 已触发';
        } else {
            statusBadge.className = 'uc-status-badge status-active';
            statusBadge.innerHTML = '<span class="uc-status-dot"></span> 监控中';
        }
    }

    // 渲染历史记录
    const history = alertConfig?.history || [];
    if (tbl) {
        if (history.length === 0) {
            tbl.innerHTML = '<tr><td colspan="4" class="text-center text-slate-400 py-6">暂无记录</td></tr>';
        } else {
            tbl.innerHTML = history.slice(0, 5).map(h => `
                <tr>
                    <td data-label="触发时间" class="text-xs">${h.time || '—'}</td>
                    <td data-label="当时余额" class="uc-row-cost">${h.balance ?? '—'}</td>
                    <td data-label="通知渠道">${[h.notify_email ? '邮件' : '', h.notify_site ? '站内' : ''].filter(Boolean).join(', ') || '—'}</td>
                    <td data-label="状态"><span class="uc-badge uc-badge-success">已发送</span></td>
                </tr>
            `).join('');
            const tblEl = tbl.closest('table');
            if (tblEl) tblEl.classList.add('uc-table-mobile-cards');
        }
    }
}

async function ucSaveBalanceAlert() {
    const threshold = document.getElementById('ucBalanceThreshold')?.value;
    const email = document.getElementById('ucAlertEmailAddr')?.value?.trim();
    const notifyEmail = document.getElementById('ucAlertEmail')?.checked ?? true;
    const notifySite = document.getElementById('ucAlertSite')?.checked ?? true;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast && showToast('error', '保存失败', '请输入有效的邮箱地址');
        return;
    }
    if (!threshold || isNaN(parseFloat(threshold)) || parseFloat(threshold) <= 0) {
        showToast && showToast('error', '保存失败', '请输入大于 0 的预警阈值');
        return;
    }

    try {
        // 兼容新版字段（register.js 仅识别 email/threshold；其它字段会被忽略）
        const r = await fetch(`${API_BASE}/balance-alert`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: currentUser,
                email,
                threshold: parseFloat(threshold),
                notify_email: notifyEmail,
                notify_site: notifySite,
                enabled: true,
            }),
        });
        const d = await r.json();
        if (r.ok || d.success) {
            showToast && showToast('success', '保存成功', '预警设置已更新');
            ucLoadBalanceAlert();
        } else {
            showToast && showToast('error', '保存失败', d.error || '未知错误');
        }
    } catch (e) {
        showToast && showToast('error', '保存失败', String(e));
    }
}

async function ucTestBalanceAlert() {
    try {
        const r = await fetch(`${API_BASE}/balance-alert/test`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser }),
        });
        const d = await r.json();
        showToast && showToast(
            d.success ? 'success' : 'error',
            '测试通知',
            d.message || (d.success ? '测试通知已发送' : '测试失败')
        );
    } catch (e) {
        showToast && showToast('error', '测试失败', String(e));
    }
}

// ─────────────────────────────────────────────
// 模型健康检测页（2026-11-07 新增）
//   - 数据源：/api/models/list（对外可见模型）+ /api/public/model-health（健康快照）
//   - 展示：一排一个模型，按模型名首字母 A→Z 排序
//   - 口径与开发文档页一致：最近 100 次、截止 5 分钟前、用户侧失败不计入健康
// ─────────────────────────────────────────────
let _mhLoadedAt = 0;   // 上次加载时间戳（60s 内重复进入不重复请求）
let _mhLoading = false;

function _mhRateClass(rate) {
    if (rate == null) return '';
    if (rate >= 90) return 'ok';
    if (rate >= 70) return 'warn';
    return 'bad';
}

function _mhFormatTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function _mhFormatDuration(sec) {
    if (sec == null || !Number.isFinite(Number(sec))) return '—';
    const s = Number(sec);
    if (s < 60) return (Math.round(s * 10) / 10) + ' 秒';
    const m = Math.floor(s / 60);
    const rest = Math.round(s - m * 60);
    return rest > 0 ? `${m} 分 ${rest} 秒` : `${m} 分`;
}

function _mhShowTip(html, x, y) {
    const tip = document.getElementById('ucMhTip');
    if (!tip) return;
    tip.innerHTML = html;
    tip.style.display = 'block';
    const r = tip.getBoundingClientRect();
    let left = x - r.width / 2;
    let top = y - r.height - 10;
    if (left < 8) left = 8;
    if (left + r.width > window.innerWidth - 8) left = window.innerWidth - 8 - r.width;
    if (top < 8) top = y + 14;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
}

function _mhHideTip() {
    const tip = document.getElementById('ucMhTip');
    if (tip) tip.style.display = 'none';
}

async function ucLoadModelHealth(force = false) {
    if (_mhLoading) return;
    // 60s 缓存（强制刷新除外）
    if (!force && _mhLoadedAt && Date.now() - _mhLoadedAt < 60000) return;
    _mhLoading = true;
    const listEl = document.getElementById('ucModelHealthList');
    const metaEl = document.getElementById('ucModelHealthMeta');
    if (!listEl) { _mhLoading = false; return; }

    try {
        const [modelsRes, healthRes] = await Promise.all([
            fetch(`${MODELS_API}/list`, { cache: 'no-store' }),
            fetch('/api/public/model-health', { cache: 'no-store' }),
        ]);
        const modelsRaw = await modelsRes.json();
        const health = await healthRes.json();

        // models_visible = '0' 时后端返回 { visible:false, models:[] }
        if (modelsRaw && modelsRaw.visible === false) {
            listEl.innerHTML = '<div class="uc-card"><div style="padding:48px;text-align:center;color:#94a3b8;font-size:13px;">🔒 模型列表暂时不可用</div></div>';
            if (metaEl) metaEl.textContent = '';
            _mhLoading = false;
            return;
        }

        const models = Array.isArray(modelsRaw) ? modelsRaw : (modelsRaw.models || []);
        const healthModels = (health && health.models) || {};

        // 2026-12-07：只展示当前启用且在模型列表中可见的模型。
        // 不再合并健康快照里「有历史调用但已下架/禁用」的模型，
        // 避免 gpt-5.6-terra-max 等已不存在模型继续出现在健康页。
        const seen = new Set();
        const entries = [];
        models.forEach(m => {
            const alias = String(m.alias || m.model || '').trim();
            if (!alias || seen.has(alias)) return;
            seen.add(alias);
            entries.push({ alias, desc: String(m.description || '').trim(), health: healthModels[alias] || null });
        });

        // 按成功率由高到低排列；无调用记录的模型排在最后（名称字母序）
        const rateOf = e => {
            const h = e.health;
            if (!h || !h.total || h.successRate == null) return -1;
            return h.successRate;
        };
        entries.sort((a, b) => {
            const ra = rateOf(a), rb = rateOf(b);
            if (ra !== rb) return rb - ra;
            return a.alias.localeCompare(b.alias);
        });

        if (metaEl) {
            const updated = health && health.updatedAt ? _mhFormatTime(health.updatedAt) : '—';
            metaEl.textContent = `共 ${entries.length} 个模型 · 数据更新于 ${updated}（服务端缓存 60 秒）`;
        }

        if (!entries.length) {
            listEl.innerHTML = '<div class="uc-card"><div style="padding:48px;text-align:center;color:#94a3b8;font-size:13px;">暂无模型数据</div></div>';
            _mhLoading = false;
            return;
        }

        const MH_STATE_LABEL = { success: '成功', failed: '失败（计入健康）', excluded: '用户侧失败（不计入健康）' };
        const legend = `
            <div class="mh-legend">
                <span><i style="background:#10b981"></i>≥90% 正常</span>
                <span><i style="background:#f59e0b"></i>70-90% 波动</span>
                <span><i style="background:#ef4444"></i>&lt;70% 异常</span>
                <span><i style="background:#ef4444"></i>失败（计入健康）</span>
                <span><i style="background:#cbd5e1"></i>用户侧失败（不计入健康）</span>
            </div>`;

        listEl.innerHTML = entries.map(e => {
            const h = e.health;
            if (!h || !h.total) {
                return `<div class="mh-page-card" data-mh-alias="${escapeHtml(e.alias)}">
                    <div class="mh-top">
                        <span class="mh-dot"></span>
                        <span class="mh-name">${escapeHtml(e.alias)}</span>
                        <div class="mh-stats"><span class="mh-stat">暂无调用记录</span></div>
                    </div>
                    ${e.desc ? `<div class="mh-desc">${escapeHtml(e.desc)}</div>` : ''}
                </div>`;
            }
            const rate = h.successRate;
            const rateHtml = rate == null ? '—' : Number(rate).toFixed(1) + '%';
            const bars = (h.bars || []).map((st, i) =>
                `<span class="mh-bar ${st}" data-st="${st}" data-i="${i}"></span>`).join('');
            const times = Array.isArray(h.times) ? h.times : [];
            const total = (h.bars || []).length;
            const descHtml = e.desc ? `<div class="mh-desc">${escapeHtml(e.desc)}</div>` : '';
            return `<div class="mh-page-card" data-mh-alias="${escapeHtml(e.alias)}">
                <div class="mh-top">
                    <span class="mh-dot ${_mhRateClass(rate)}"></span>
                    <span class="mh-name">${escapeHtml(e.alias)}</span>
                    <div class="mh-stats">
                        <span class="mh-stat">成功率：<b>${rateHtml}</b></span>
                        <span class="mh-stat">不计入健康：<b class="mh-excluded">${h.excluded}</b></span>
                        <span class="mh-stat">平均耗时：<b>${_mhFormatDuration(h.avgDuration)}</b></span>
                        <span class="mh-stat">最近成功：<b>${h.lastSuccessAt ? _mhFormatTime(h.lastSuccessAt) : '—'}</b></span>
                    </div>
                </div>
                ${descHtml}
                <div class="mh-bars">${bars}</div>
                ${legend}
            </div>`;
        }).join('');

        // 柱状图悬停提示（事件委托）
        listEl.querySelectorAll('.mh-bars').forEach(host => {
            host.addEventListener('mousemove', ev => {
                const el = ev.target.closest('.mh-bar');
                if (!el) return;
                const card = host.closest('.mh-page-card');
                const alias = card ? card.dataset.mhAlias : '';
                const entry = entries.find(x => x.alias === alias);
                const h2 = entry && entry.health;
                const i = Number(el.dataset.i);
                const times2 = h2 && Array.isArray(h2.times) ? h2.times : [];
                const total2 = h2 && Array.isArray(h2.bars) ? h2.bars.length : 0;
                const state = el.dataset.st;
                const color = state === 'success' ? '#34d399' : (state === 'failed' ? '#f87171' : '#cbd5e1');
                const seq = total2 > 1 ? `第 ${i + 1}/${total2} 次 · ` : '';
                _mhShowTip(
                    `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${color};margin-right:5px;"></span>` +
                    `${seq}${MH_STATE_LABEL[state] || state}<br>时间：${_mhFormatTime(times2[i] || 0)}`,
                    ev.clientX, ev.clientY
                );
            });
            host.addEventListener('mouseleave', _mhHideTip);
        });

        _mhLoadedAt = Date.now();
    } catch (e) {
        console.error('[模型健康检测] 加载失败:', e);
        if (listEl) listEl.innerHTML = '<div class="uc-card"><div style="padding:48px;text-align:center;color:#94a3b8;font-size:13px;">模型健康状态暂时无法获取，请稍后刷新重试</div></div>';
        if (metaEl) metaEl.textContent = '';
    }
    _mhLoading = false;
}

// ─────────────────────────────────────────────
//  LOGOUT 调整：退出后回到落地页 + 关闭侧栏 + 重置页签
// ─────────────────────────────────────────────
const _origLogout = logout;
// 重新定义 logout：清理侧栏 SPA 状态
logout = function () {
    try { _origLogout && _origLogout(); } catch (e) {}
    // 关闭 dashboard SPA + 显示落地页 + 显示原顶导航
    const dv = document.getElementById('dashboardView');
    if (dv) dv.classList.add('hidden');
    // 2026-12-14：退出控制台 → 卸载浅色主题作用域（落地页保持暗色）
    if (typeof ucApplyConsoleTheme === 'function') ucApplyConsoleTheme(false);
    const mv = document.getElementById('mainLandingView');
    if (mv) mv.classList.remove('hidden');
    const tn = document.getElementById('topNav');
    if (tn) tn.classList.remove('hidden');
    const nb = document.getElementById('navLoginBtn');
    if (nb) nb.classList.remove('hidden');
    ucCloseUserMenu();
};

// ═══════════════════════════════════════════════════════════
//  系统通知（主站发布 → 分站用户控制台自动弹窗）
//  - 关闭弹窗后记录已读通知 ID；只有出现新的通知 ID 才会再次自动弹窗
//  - 点击铃铛可随时手动查看全部通知
// ═══════════════════════════════════════════════════════════
const SYSTEM_NOTICE_SEEN_KEY = 'sub_notice_seen_ids_v1';
let _systemNotices = [];
let _systemNoticeLoading = false;
let _systemNoticePollTimer = null;
let _systemNoticeVisibilityBound = false;

function _getSeenNoticeIds() {
    try {
        const raw = localStorage.getItem(SYSTEM_NOTICE_SEEN_KEY) || '[]';
        const arr = JSON.parse(raw);
        return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch (_) { return new Set(); }
}
function _markNoticesSeen(list) {
    try {
        const seen = _getSeenNoticeIds();
        (list || _systemNotices || []).forEach(n => { if (n && n.id) seen.add(String(n.id)); });
        const arr = Array.from(seen).slice(-200);
        localStorage.setItem(SYSTEM_NOTICE_SEEN_KEY, JSON.stringify(arr));
    } catch (_) {}
}
function refreshNoticeBadge(list) {
    const dot = document.getElementById('ucNoticeDot');
    if (!dot) return;
    const seen = _getSeenNoticeIds();
    const unread = (list || []).filter(n => n && n.id && !seen.has(String(n.id))).length;
    if (unread > 0) {
        dot.textContent = unread > 99 ? '99+' : String(unread);
        dot.style.display = '';
    } else {
        dot.textContent = '0';
        dot.style.display = 'none';
    }
    const btn = document.getElementById('ucNoticeBtn');
    if (btn) btn.title = unread > 0 ? `系统通知（${unread} 条未读）` : '系统通知';
}
function _isSystemNoticeModalOpen() {
    const modal = document.getElementById('systemNoticeModal');
    return !!(modal && modal.style.display !== 'none' && modal.style.display !== '');
}
function renderSystemNotices(list, auto) {
    const modal = document.getElementById('systemNoticeModal');
    const listEl = document.getElementById('systemNoticeList');
    const subEl = document.getElementById('systemNoticeModalSub');
    if (!modal || !listEl) return;
    const seen = _getSeenNoticeIds();
    const notices = Array.isArray(list) ? list : [];
    const unseen = notices.filter(n => n && n.id && !seen.has(String(n.id))).length;
    if (subEl) subEl.textContent = auto && unseen > 0 ? `有 ${unseen} 条新的系统通知` : `共 ${notices.length} 条通知`;
    if (!notices.length) {
        listEl.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:24px 0;font-size:13px;">暂无系统通知</div>';
    } else {
        listEl.innerHTML = notices.map(n => {
            const isNew = n && n.id && !seen.has(String(n.id));
            const time = Number(n.createdAt || 0) > 0 ? new Date(Number(n.createdAt)).toLocaleString('zh-CN', { hour12: false }) : '';
            return `<div style="border:1px solid ${isNew ? '#bfdbfe' : '#e2e8f0'};background:${isNew ? '#eff6ff' : '#f8fafc'};border-radius:12px;padding:14px 16px;">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
                    <b style="font-size:14px;color:#0f172a;word-break:break-word;">${escapeHtml(n.title || '系统通知')}</b>
                    ${isNew ? '<span style="font-size:10px;font-weight:700;color:#fff;background:#3b82f6;border-radius:999px;padding:2px 7px;">新</span>' : ''}
                    <span style="margin-left:auto;font-size:11px;color:#94a3b8;white-space:nowrap;">${escapeHtml(time)}</span>
                </div>
                <div style="font-size:13px;line-height:1.75;color:#334155;white-space:pre-wrap;word-break:break-word;">${escapeHtml(n.content || '')}</div>
            </div>`;
        }).join('');
    }
    modal.style.display = 'flex';
    modal.classList.add('show');
}
function closeSystemNotices() {
    // 关闭后记录当前全部通知为已读，下次有新通知发送前不再自动弹窗
    _markNoticesSeen(_systemNotices);
    refreshNoticeBadge(_systemNotices);
    const modal = document.getElementById('systemNoticeModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('show');
    }
}
async function fetchSystemNotices() {
    if (_systemNoticeLoading) return;
    _systemNoticeLoading = true;
    try {
        const res = await fetch('/api/notifications', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const list = (data && Array.isArray(data.notifications)) ? data.notifications : [];
        _systemNotices = list;
        refreshNoticeBadge(list);
        if (!list.length) return;
        const seen = _getSeenNoticeIds();
        const hasNew = list.some(n => n && n.id && !seen.has(String(n.id)));
        if (hasNew && !_isSystemNoticeModalOpen()) {
            renderSystemNotices(list, true);
        }
    } catch (_) {
        // Silently ignore network errors; keep cached UI state.
    } finally {
        _systemNoticeLoading = false;
    }
}
async function openSystemNotices() {
    await fetchSystemNotices();
    renderSystemNotices(_systemNotices, false);
}
function startSystemNoticePolling() {
    if (_systemNoticePollTimer) return;
    _systemNoticePollTimer = setInterval(() => {
        if (currentUser && document.visibilityState !== 'hidden') fetchSystemNotices();
    }, 15000);
    if (!_systemNoticeVisibilityBound) {
        _systemNoticeVisibilityBound = true;
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && currentUser) fetchSystemNotices();
        });
    }
}
