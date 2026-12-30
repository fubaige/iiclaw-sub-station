/* ============================================================
   Nebula API · Sub Station Admin
   Vanilla JS: dashboard, charts, tables, navigation.
   ============================================================ */
(function () {
  'use strict';

  const $ = (s, root) => (root || document).querySelector(s);
  const $$ = (s, root) => Array.from((root || document).querySelectorAll(s));

  const CATEGORY_LABELS = {
    chat: '文本对话', image: '图片生成', video: '视频生成', audio: '音频',
    music: '音乐', embedding: '向量', rerank: '重排', enhance: '画质增强',
    tool: '工具', other: '其他',
  };
  const PRICING_TYPE_LABELS = {
    per_token: '按 Token', per_request: '按次', per_second: '按秒',
    per_minute: '按分钟', per_hour: '按小时', per_1k_pages: '按千页',
    per_10k_chars: '按万字', per_fixed: '固定价',
    token: '按 Token', second: '按秒', minute: '按分钟', hour: '按小时', request: '按次',
  };
  const PAGE_META = {
    dashboard: { label: '仪表盘', group: '概览' },
    users: { label: '用户管理', group: '业务' },
    logs: { label: '调用日志', group: '业务' },
    billing: { label: '账户流水', group: '业务' },
    pricing: { label: '模型计费', group: '系统' },
    recharge: { label: '在线充值', group: '系统' },
    apikeys: { label: '创建API密钥', group: '系统' },
    config: { label: '系统配置', group: '系统' },
    account: { label: '账号安全', group: '系统' },
  };
  const CHANNEL_COLORS = ['#6366F1', '#EC4899', '#22C55E', '#38BDF8', '#F59E0B', '#8B5CF6'];

  const state = {
    token: localStorage.getItem('sub_admin_token') || '',
    user: '',
    page: 'dashboard',
    tabs: ['dashboard'],
    range: 'month',
    metric: 'calls',
    ordersFilter: 'all',
    dashboard: null,
    usersPage: 1,
    usersPages: 1,
    logsPage: 1,
    logsPages: 1,
    billingPage: 1,
    billingPages: 1,
    pricingPage: 1,
    pricingPages: 1,
    pricingPageSize: 12,
    masterRechargePage: 1,
    masterRechargePages: 1,
    masterRechargePageSize: 10,
    models: [],
    pricingCategory: 'all',
    configSchema: null,
    configValues: {},
    configDraft: {},
    configGroup: 'general',
    salesPoints: [],
    donutSegments: [],
    theme: localStorage.getItem('sub_admin_theme') || 'light',
    masterStatus: null,
    masterQrOrder: null,
    masterRechargeTimer: null,
    masterRechargePolls: 0,
  };

  // ── helpers ───────────────────────────────────────────────
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n, digits = 2) => '¥' + Number(n || 0).toFixed(digits);
  const num = (n) => Number(n || 0).toLocaleString('zh-CN');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const pctChange = (cur, prev) => {
    const c = Number(cur) || 0, p = Number(prev) || 0;
    if (p <= 0) return c > 0 ? 100 : 0;
    return Number(((c - p) / p * 100).toFixed(1));
  };
  const pad = (n) => String(n).padStart(2, '0');
  const dateLabel = (d) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fullTime = (ts) => {
    if (!ts) return '-';
    const d = new Date(Number(ts));
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const timeAgo = (ts) => {
    const t = Number(ts || 0);
    if (!t) return '-';
    const diff = Math.max(0, Date.now() - t);
    if (diff < 60e3) return '刚刚';
    if (diff < 3600e3) return Math.floor(diff / 60e3) + ' 分钟前';
    if (diff < 86400e3) return Math.floor(diff / 3600e3) + ' 小时前';
    if (diff < 7 * 86400e3) return Math.floor(diff / 86400e3) + ' 天前';
    return fullTime(t);
  };
  const initial = (s) => {
    const t = String(s || '?').trim();
    return (t[0] || '?').toUpperCase();
  };
  function categoryLabel(v) {
    const k = String(v || '').toLowerCase();
    return CATEGORY_LABELS[k] || v || '-';
  }
  function pricingTypeLabel(v) {
    const k = String(v || '').toLowerCase();
    return PRICING_TYPE_LABELS[k] || v || '-';
  }
  function markupUnit(m) {
    const t = String(m.pricingType || '').toLowerCase();
    if (t === 'per_token' || t === 'token') {
      return m.isInputTokenPriced ? '元/M（输入）' : '元/M（仅输出）';
    }
    if (t === 'per_second' || t === 'second') return '元/秒';
    if (t === 'per_minute' || t === 'minute') return '元/分钟';
    if (t === 'per_hour' || t === 'hour') return '元/小时';
    if (t === 'per_1k_pages') return '元/千页';
    if (t === 'per_10k_chars') return '元/万字';
    return '元/次';
  }
  // 2026-12-22：加价比例（加价 ÷ 基础价 × 100%，同一模型多个加价只按第一个基础价）
  //   基础价格缓存：内存 Map + localStorage，避免重复推导
  const ADDON_RATIO_CACHE_KEY = 'sub_admin_addon_ratio_base_cache_v1';
  let _addonRatioBaseCache = (() => {
    try {
      const raw = localStorage.getItem(ADDON_RATIO_CACHE_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return new Map(Object.entries(obj && typeof obj === 'object' ? obj : {}));
    } catch (_) { return new Map(); }
  })();
  function addonRatioCacheGet(alias) {
    const v = Number(_addonRatioBaseCache.get(String(alias || '')) || 0);
    return Number.isFinite(v) && v > 0 ? v : 0;
  }
  function addonRatioCacheSet(alias, base) {
    const a = String(alias || '').trim();
    const b = Number(base || 0);
    if (!a || !(b > 0)) return;
    _addonRatioBaseCache.set(a, b);
    try {
      const obj = {};
      _addonRatioBaseCache.forEach((v, k) => { obj[k] = v; });
      localStorage.setItem(ADDON_RATIO_CACHE_KEY, JSON.stringify(obj));
    } catch (_) {}
  }
  function formatAddonRatioText(addon, base) {
    const a = Number(addon || 0);
    const b = Number(base || 0);
    if (!(b > 0) || !Number.isFinite(a)) return '--';
    const pct = a / b * 100;
    if (!Number.isFinite(pct)) return '--';
    let s = pct.toFixed(2);
    s = s.replace(/\.?0+$/, '');
    if (s === '' || s === '-0') s = '0';
    return s + '%';
  }
  // 解析模型「第一个基础价格」（按模型类型口径：token→输出价元/M；其余→基础价）
  function resolveModelFirstBase(m) {
    if (!m) return 0;
    const t = String(m.pricingType || '').toLowerCase();
    if (t === 'per_token' || t === 'token') {
      const outPerM = Number(m.outputPrice || 0);
      if (outPerM > 0) return outPerM;
      const inPerM = Number(m.inputPrice || 0);
      if (inPerM > 0) return inPerM;
      // 按分辨率 tokens 计费（rd-* 等）：取分辨率价第一档
      if (m.resolutionPricing && Array.isArray(m.resolutionPricing.rows) && m.resolutionPricing.rows.length) {
        const r0 = m.resolutionPricing.rows[0];
        const v = Number(r0.totalPerSecond != null ? r0.totalPerSecond : (r0.total || 0));
        if (v > 0) return v;
      }
      const dp = Number(m.displayPrice || 0);
      if (dp > 0) return dp;
    }
    const base = Number(m.basePrice || 0);
    if (base > 0) return base;
    // 按分辨率/分档/生图价的模型（rd-* / 视频按分辨率 / happywan / 智能剪辑等）：
    // 接口返回的 displayPrice / displayLabel 为分站最终单价，取第一档基础价兜底
    const disp = Number(m.displayPrice || 0);
    if (disp > 0) return disp;
    const label = String(m.displayLabel || '');
    const mm = label.match(/[¥￥]\s*([0-9]+(?:\.[0-9]+)?)/);
    if (mm && Number(mm[1]) > 0) return Number(mm[1]);
    return 0;
  }
  function addonRatioBadgeHtml(m) {
    const firstBase = resolveModelFirstBase(m);
    if (firstBase > 0) addonRatioCacheSet(m.alias, firstBase);
    // 多基础价模型（按分辨率/分档/生图价）：接口返回的 displayPrice 为含加价的最终单价，
    // 用来推导「第一个基础价」= 最终价 - 当前加价（一次性加价，避免把加价部分算进比例）
    const baseFromModel = firstBase > 0 ? firstBase : addonRatioCacheGet(m.alias);
    let base = baseFromModel;
    if (base > 0 && isFinalDisplayPricedModel(m)) {
      const a = Number(m.fixedCost || 0);
      const derived = Number((base - a).toFixed(8));
      if (derived > 0) base = derived;
    }
    const addon = Number(m.fixedCost || 0);
    const text = formatAddonRatioText(addon, base);
    return `<span class="addon-ratio" data-addon-ratio="${esc(text)}" data-base-price="${esc(String(base || 0))}" title="${base > 0 ? esc('加价比例 = 分站加价 ÷ 基础价 × 100%（基础价 ¥' + base + '）') : '基础价为 0 或未配置，无法计算加价比例'}">比例：${esc(text)}</span>`;
  }
  // 当前模型的基础价是否来自「最终展示价（含加价）」：按分辨率 / 分档 / 按张等（非 basePrice 直接配置）
  function isFinalDisplayPricedModel(m) {
    if (!m) return false;
    if (Number(m.basePrice || 0) > 0) return false;
    const t = String(m.pricingType || '').toLowerCase();
    if (t === 'per_token' || t === 'token') return false;
    return true;
  }
  function updateSubCardAddonRatio(card, m) {
    if (!card || !m) return;
    const firstBase = resolveModelFirstBase(m);
    if (firstBase > 0) addonRatioCacheSet(m.alias, firstBase);
    let base = firstBase > 0 ? firstBase : addonRatioCacheGet(m.alias);
    if (base > 0 && isFinalDisplayPricedModel(m)) {
      const a0 = Number(m.fixedCost || 0);
      const derived = Number((base - a0).toFixed(8));
      if (derived > 0) base = derived;
    }
    const inp = card.querySelector('input.markup');
    const addon = Number(inp ? (inp.value || 0) : (m.fixedCost || 0));
    let badge = card.querySelector('.addon-ratio');
    if (!badge) {
      const label = card.querySelector('.model-field label em') || card.querySelector('.model-field label');
      if (label && label.textContent.indexOf('加价') >= 0) {
        badge = document.createElement('span');
        badge.className = 'addon-ratio';
        label.appendChild(badge);
      }
    }
    if (!badge) return;
    const text = formatAddonRatioText(addon, base);
    badge.textContent = '比例：' + text;
    badge.dataset.addonRatio = text;
    badge.dataset.basePrice = String(base || 0);
    badge.title = base > 0
      ? `加价比例 = 分站加价 ÷ 基础价 × 100%（基础价 ¥${base}）`
      : '基础价为 0 或未配置，无法计算加价比例';
  }
  function toast(msg, type) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show ' + (type || '');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.className = 'toast'; }, 2600);
  }

  // ── API ───────────────────────────────────────────────────
  async function api(path, opts) {
    const headers = Object.assign({}, (opts && opts.headers) || {});
    if (state.token) headers['x-admin-token'] = state.token;
    if (opts && opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const res = await fetch(path, Object.assign({}, opts, { headers }));
    // A failed login is HTTP 401 too; do not treat it as an expired session.
    if (res.status === 401 && !String(path).includes('/admin/login')) {
      logout();
      throw new Error('登录已过期');
    }
    let data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    if (!res.ok) {
      const msg = (data && (data.error && (data.error.message || data.error) || data.error)) || '请求失败';
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
    return data;
  }

  // ── Sample dashboard (shown until the station has real data) ──
  function sampleLabels(range) {
    const now = new Date();
    if (range === 'today') return Array.from({ length: 24 }, (_, h) => `${pad(h)}:00`);
    if (range === 'week') return Array.from({ length: 7 }, (_, i) => dateLabel(new Date(now - (6 - i) * 864e5)));
    if (range === 'year') {
      return Array.from({ length: 12 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      });
    }
    return Array.from({ length: 30 }, (_, i) => dateLabel(new Date(now - (29 - i) * 864e5)));
  }
  function sampleDashboard(range) {
    const labels = sampleLabels(range);
    const seed = range === 'today' ? 7 : range === 'week' ? 5 : range === 'year' ? 3 : 4;
    const series = labels.map((label, i) => {
      const wave = Math.sin(i / 2.4 + seed) * .5 + Math.cos(i / 5.7) * .3;
      const calls = Math.round(160 + wave * 90 + (i * 17 + seed * 13) % 55);
      const cost = Number((calls * (0.62 + (i % 5) * 0.03)).toFixed(2));
      return { label, calls, cost };
    });
    const prevSeries = labels.map((_, i) => {
      const wave = Math.sin(i / 2.9 + seed + 1.2) * .45 + Math.cos(i / 6.1) * .25;
      const calls = Math.round(140 + wave * 80 + (i * 11 + 23) % 40);
      return { calls, cost: Number((calls * 0.66).toFixed(2)) };
    });
    const totalCalls = series.reduce((s, x) => s + x.calls, 0);
    const totalCost = series.reduce((s, x) => s + x.cost, 0);
    const channels = [
      { name: '文本对话', calls: 4820, amount: 12840.5, percent: 42.1 },
      { name: '图片生成', calls: 1940, amount: 7320.0, percent: 24.0 },
      { name: '视频生成', calls: 860, amount: 5490.0, percent: 18.0 },
      { name: '音频', calls: 620, amount: 2745.0, percent: 9.0 },
      { name: '其他', calls: 210, amount: 2105.5, percent: 6.9 },
    ];
    const now = Date.now();
    const customers = ['chen.mo@example.com', 'lin.xiao@example.com', 'zhou.yuan@example.com', 'su.wan@example.com', 'gu.yan@example.com', 'xu.zhiyuan@example.com', 'shen.xinghe@example.com', 'jiang.li@example.com'];
    const models = ['deepseek-flash', 'gpt-image-2', 'happywan', 'doubao-seedream-5-0-pro', 'qwen3.7-text-embedding', 'suno-v6'];
    const statuses = ['success', 'success', 'running', 'success', 'failed', 'success', 'running', 'success'];
    const orders = customers.map((customer, i) => ({
      id: 'req_' + (8842 - i) + 'f3a2',
      orderNo: 'NB-' + (20261213 - i) + '-' + (840 - i),
      customer,
      model: models[i % models.length],
      amount: [128.4, 96.0, 42.5, 318.0, 18.9, 76.2, 205.6, 54.0][i],
      status: statuses[i],
      createdAt: now - (i * 17 + 3) * 60e3,
    }));
    const activity = orders.slice(0, 7).map(o => ({
      customer: o.customer, model: o.model, amount: o.amount, status: o.status, createdAt: o.createdAt,
    }));
    return {
      hasData: true,
      sample: true,
      overview: {
        userCount: 1286,
        todayCalls: series[series.length - 1].calls,
        todayCost: series[series.length - 1].cost,
        totalRecharge: 186420.5,
        totalCalls: totalCalls,
      },
      series,
      prevSeries,
      channels,
      orders,
      activity,
      goals: [
        { name: '本期消费目标', current: totalCost, target: 5000, unit: '元' },
        { name: '本期调用目标', current: totalCalls, target: 10000, unit: '次' },
        { name: '新增用户目标', current: 86, target: 100, unit: '人' },
      ],
    };
  }

  // ── Auth ──────────────────────────────────────────────────
  async function login(e) {
    e.preventDefault();
    try {
      const out = await api('/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username: $('#loginUser').value.trim(), password: $('#loginPass').value }),
      });
      state.token = out.token;
      state.user = out.username;
      localStorage.setItem('sub_admin_token', out.token);
      showApp();
    } catch (err) {
      $('#loginHint').textContent = err.message;
    }
  }
  function logout() {
    stopRechargePolling();
    stopAdminNoticePolling();
    state.token = '';
    state.user = '';
    localStorage.removeItem('sub_admin_token');
    $('#loginView').classList.remove('hidden');
    $('#app').classList.add('hidden');
  }
  function showApp(initialPage) {
    $('#loginView').classList.add('hidden');
    $('#app').classList.remove('hidden');
    const name = state.user || '管理员';
    $('#sideUserName').textContent = name;
    $('#welcomeName').textContent = name;
    $('#sideAvatarText').textContent = initial(name);
    $('#topAvatarText').textContent = initial(name);
    const page = initialPage && PAGE_META[initialPage] ? initialPage : 'dashboard';
    openPage(page, { force: true });
    initAdminNotices();
  }

  // ── Navigation / tabs ─────────────────────────────────────
  function openPage(page, opts = {}) {
    if (!PAGE_META[page]) page = 'dashboard';
    state.page = page;
    if (!state.tabs.includes(page)) state.tabs.push(page);
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
    $$('.nav-sub-item').forEach(b => b.classList.toggle('active', b.dataset.page === page && b.dataset.scroll === opts.scroll));
    $$('.page').forEach(p => p.classList.toggle('active', p.dataset.page === page));
    renderTabs();
    renderBreadcrumb();
    if (page === 'dashboard') loadDashboard();
    if (page === 'users') loadUsers(1);
    if (page === 'logs') loadLogs(1);
    if (page === 'billing') loadBilling(1);
    if (page === 'pricing') loadPricing();
    if (page === 'recharge') loadMasterRecharge();
    if (page === 'apikeys') loadApiKeys();
    if (page === 'config') loadConfig();
    if (opts.scroll) setTimeout(() => {
      const el = document.getElementById(opts.scroll);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }
  function renderTabs() {
    const box = $('#tabs');
    box.innerHTML = state.tabs.map(page => {
      const meta = PAGE_META[page] || { label: page };
      const active = page === state.page;
      // 当前页高亮，不可关闭；其余页签带关闭 ×
      return `<button class="tab ${active ? 'active' : ''}" data-tab="${page}">
        <span class="tab-dot"></span>${esc(meta.label)}
        ${active ? '' : `<span class="tab-close" data-close="${page}" title="关闭"><svg class="icon"><use href="#i-close"/></svg></span>`}
      </button>`;
    }).join('');
    $$('#tabs .tab').forEach(btn => btn.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return;
      openPage(btn.dataset.tab);
    }));
    $$('#tabs [data-close]').forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(btn.dataset.close);
    }));
  }
  function closeTab(page) {
    if (state.tabs.length <= 1) return;
    state.tabs = state.tabs.filter(p => p !== page);
    if (state.page === page) openPage(state.tabs[state.tabs.length - 1]);
    else renderTabs();
  }
  function renderBreadcrumb() {
    const meta = PAGE_META[state.page] || { label: '仪表盘', group: '概览' };
    $('#breadcrumb').innerHTML = `<span>首页</span><i>/</i><span>${esc(meta.group)}</span><i>/</i><b>${esc(meta.label)}</b>`;
  }

  // ── Dashboard ─────────────────────────────────────────────
  async function loadDashboard() {
    try {
      const data = await api('/admin/dashboard?range=' + encodeURIComponent(state.range)) || {};
      state.dashboard = data;
      const ov = data.overview || {};
      $('#navUserBadge').textContent = num(ov.userCount || 0);
      renderStats(data);
      renderSalesChart();
      renderDonut();
      renderOrders();
      renderActivity();
      renderGoals();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  function trendHtml(cur, prev) {
    const v = pctChange(cur, prev);
    const up = v >= 0;
    return `<span class="trend ${up ? 'up' : 'down'}"><svg class="icon"><use href="#i-arrow-${up ? 'up' : 'down'}"/></svg>${Math.abs(v).toFixed(1)}%</span><span>较上期</span>`;
  }

  function sparkline(values, color) {
    const w = 78, h = 26;
    const max = Math.max(1, ...values), min = Math.min(...values);
    const span = Math.max(1, max - min);
    const pts = values.map((v, i) => {
      const x = (i / Math.max(1, values.length - 1)) * (w - 2) + 1;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/></svg>`;
  }

  function renderStats(data) {
    const ov = data.overview || {};
    const series = data.series || [];
    const prev = data.prevSeries || [];
    const curCalls = series.reduce((s, x) => s + Number(x.calls || 0), 0);
    const prevCalls = prev.reduce((s, x) => s + Number(x.calls || 0), 0);
    const curCost = series.reduce((s, x) => s + Number(x.cost || 0), 0);
    const prevCost = prev.reduce((s, x) => s + Number(x.cost || 0), 0);
    const trends = data.trends || {};
    const callsTrend = trendHtml(curCalls, prevCalls);
    const costTrend = trendHtml(curCost, prevCost);
    const userTrend = trendHtml(trends.newUsersCurrent, trends.newUsersPrev);
    const rechargeTrend = trendHtml(trends.rechargeCurrent, trends.rechargePrev);
    const sparkCalls = series.slice(-12).map(x => Number(x.calls || 0));
    const sparkCost = series.slice(-12).map(x => Number(x.cost || 0));
    const rangeLabels = { today: '今日', week: '本周', month: '本月', year: '全年' };
    const rangeLabel = rangeLabels[data.range] || '本期';

    const cards = [
      { name: '用户总数', value: num(ov.userCount || 0), unit: '人', icon: 'i-users', tone: 'brand', trend: userTrend, spark: sparkCalls, color: '#6366F1' },
      { name: `${rangeLabel}调用`, value: num(curCalls), unit: '次', icon: 'i-pulse', tone: 'green', trend: callsTrend, spark: sparkCalls, color: '#22C55E' },
      { name: `${rangeLabel}消费`, value: Number(curCost).toFixed(2), unit: '元', icon: 'i-coins', tone: 'pink', trend: costTrend, spark: sparkCost, color: '#EC4899' },
      { name: '本期充值', value: Number(trends.rechargeCurrent || 0).toFixed(2), unit: '元', icon: 'i-cart', tone: 'amber', trend: rechargeTrend, spark: sparkCost, color: '#F59E0B' },
    ];
    $('#statGrid').innerHTML = cards.map((c, i) => `
      <div class="card stat-card ${i === 0 ? 'beam' : ''}">
        <div class="stat-top">
          <div class="stat-icon ${c.tone === 'brand' ? '' : c.tone}"><svg class="icon"><use href="#${c.icon}"/></svg></div>
          <div class="stat-name">${esc(c.name)}</div>
          <button class="stat-more" data-more="${esc(c.name)}" title="更多"><svg class="icon"><use href="#i-more"/></svg></button>
        </div>
        <div class="stat-value">${esc(c.value)}<span class="unit">${esc(c.unit)}</span></div>
        <div class="stat-foot">
          <div class="stat-trend">${c.trend}</div>
          ${sparkline(c.spark.length ? c.spark : [1, 2, 3, 2, 4], c.color)}
        </div>
      </div>`).join('');

    $$('#statGrid .stat-more').forEach(btn => btn.addEventListener('click', () => toast(`${btn.dataset.more} · 详细报表已生成`, 'ok')));
  }

  // ── Canvas helpers ────────────────────────────────────────
  function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, rect.width), h = Math.max(80, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }
  function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }
  function fmtMetric(v, metric) {
    return metric === 'cost' ? '¥' + Number(v || 0).toFixed(2) : num(v);
  }

  function renderSalesChart() {
    const canvas = $('#salesChart');
    if (!canvas || !state.dashboard) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const data = state.dashboard;
    const series = data.series || [];
    const prev = data.prevSeries || [];
    const metric = state.metric;
    const vals = series.map(x => Number(x[metric] || 0));
    const prevVals = prev.map(x => Number(x[metric] || 0));
    const max = Math.max(1, ...vals, ...prevVals) * 1.15;
    const padL = 38, padR = 12, padT = 14, padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = Math.max(1, series.length);
    const x = i => padL + (plotW * i) / Math.max(1, n - 1);
    const y = v => padT + plotH - (v / max) * plotH;

    ctx.font = '10px ' + cssVar('--mono', 'monospace');
    ctx.fillStyle = cssVar('--text-3', '#5C5E66');
    ctx.strokeStyle = cssVar('--border', '#26272B');
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const yy = padT + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(padL + plotW, yy);
      ctx.stroke();
      const val = max * (1 - i / 4);
      ctx.textAlign = 'right';
      ctx.fillText(metric === 'cost' ? val.toFixed(0) : Math.round(val), padL - 8, yy + 3);
    }

    // previous dashed line
    if (prevVals.length) {
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = cssVar('--text-3', '#5C5E66');
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      prevVals.forEach((v, i) => { const xx = x(i), yy = y(v); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // current area + line (主色实线 + 10% 面积)
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, 'rgba(99,102,241,.10)');
    grad.addColorStop(1, 'rgba(99,102,241,0)');
    ctx.beginPath();
    vals.forEach((v, i) => { const xx = x(i), yy = y(v); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.lineTo(padL, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    vals.forEach((v, i) => { const xx = x(i), yy = y(v); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
    ctx.strokeStyle = cssVar('--brand', '#6366F1');
    ctx.lineWidth = 2;
    ctx.stroke();

    // x labels (sparse)
    ctx.fillStyle = cssVar('--text-3', '#5C5E66');
    ctx.textAlign = 'center';
    const step = Math.max(1, Math.ceil(n / 8));
    series.forEach((p, i) => {
      if (i % step !== 0 && i !== n - 1) return;
      ctx.fillText(String(p.label || ''), x(i), h - 7);
    });

    if (vals.every(v => Number(v) === 0)) {
      ctx.fillStyle = cssVar('--text-3', '#5C5E66');
      ctx.font = '12px ' + cssVar('--font', 'sans-serif');
      ctx.textAlign = 'center';
      ctx.fillText('暂无调用数据', padL + plotW / 2, padT + plotH / 2);
    }

    state.salesPoints = series.map((p, i) => ({ x: x(i), y: y(vals[i]), label: p.label, value: vals[i], prev: prevVals[i] || 0 }));
    canvas._chart = { ctx, w, h, padL, padR, padT, padB, max, metric };
  }

  function renderDonut() {
    const canvas = $('#donutChart');
    if (!canvas || !state.dashboard) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const data = state.dashboard;
    const channels = (data.channels || []).filter(c => Number(c.amount || 0) > 0 || Number(c.percent || 0) > 0);
    const total = channels.reduce((s, c) => s + Number(c.amount || 0), 0);
    $('#donutTotal').textContent = total > 0 ? '¥' + total.toLocaleString('zh-CN', { maximumFractionDigits: 0 }) : '¥0';
    const cx = w / 2, cy = h / 2, outer = Math.min(w, h) / 2 - 8, inner = outer * 0.68;

    if (!channels.length || total <= 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, outer, 0, Math.PI * 2);
      ctx.arc(cx, cy, inner, 0, Math.PI * 2, true);
      ctx.closePath();
      ctx.fillStyle = cssVar('--surface-3', '#1C1D21');
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, inner - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = cssVar('--border', '#26272B');
      ctx.lineWidth = 1;
      ctx.stroke();
      state.donutSegments = [];
      $('#channelLegend').innerHTML = '<div class="muted small" style="padding:8px 0">暂无渠道数据</div>';
      return;
    }

    let start = -Math.PI / 2;
    state.donutSegments = [];
    channels.forEach((c, i) => {
      const frac = total > 0 ? Number(c.amount || 0) / total : (Number(c.percent || 0) / 100 || 1 / channels.length);
      const angle = frac * Math.PI * 2;
      const color = CHANNEL_COLORS[i % CHANNEL_COLORS.length];
      ctx.beginPath();
      ctx.arc(cx, cy, outer, start, start + angle);
      ctx.arc(cx, cy, inner, start + angle, start, true);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      state.donutSegments.push({ start, end: start + angle, color, item: c, index: i });
      start += angle;
    });
    // center hole already transparent; draw subtle inner ring
    ctx.beginPath();
    ctx.arc(cx, cy, inner - 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = cssVar('--border', '#26272B');
    ctx.lineWidth = 1;
    ctx.stroke();

    $('#channelLegend').innerHTML = channels.map((c, i) => `
      <div class="legend-item">
        <span class="legend-color" style="background:${CHANNEL_COLORS[i % CHANNEL_COLORS.length]}"></span>
        <span class="name">${esc(c.name || categoryLabel(c.category))}</span>
        <span class="val">${money(c.amount, 0)}</span>
        <span class="pct">${Number(c.percent || 0).toFixed(1)}%</span>
      </div>`).join('');
  }

  // ── Orders / activity / goals ─────────────────────────────
  function orderStatus(status) {
    const s = String(status || '').toLowerCase();
    if (s === 'success' || s === 'succeeded') return { label: '已完成', cls: 'success' };
    if (s === 'running' || s === 'pending' || s === 'queued') return { label: '处理中', cls: 'running' };
    if (s === 'insufficient_balance') return { label: '余额不足', cls: 'after' };
    if (s === 'failed' || s === 'cancelled') return { label: '售后', cls: 'after' };
    return { label: s || '未知', cls: '' };
  }
  function renderOrders() {
    const data = state.dashboard;
    if (!data) return;
    let orders = data.orders || [];
    if (state.ordersFilter === 'pending') orders = orders.filter(o => ['running', 'pending', 'queued'].includes(String(o.status || '').toLowerCase()));
    if (state.ordersFilter === 'after') orders = orders.filter(o => ['failed', 'cancelled', 'insufficient_balance'].includes(String(o.status || '').toLowerCase()));
    orders = orders.slice(0, 8);
    $('#ordersBody').innerHTML = orders.map(o => {
      const st = orderStatus(o.status);
      return `<tr>
        <td><span class="order-no">${esc(o.orderNo || o.id || '-')}</span></td>
        <td><div class="customer"><span class="avatar">${esc(initial(o.customer))}</span><span class="info"><b>${esc(o.customer || '-')}</b><span>${esc(o.model || '-')}</span></span></div></td>
        <td class="right mono">${money(o.amount, 2)}</td>
        <td><span class="status ${st.cls}"><i></i>${esc(st.label)}</span></td>
        <td class="muted mono">${timeAgo(o.createdAt)}</td>
        <td class="right"><button class="link-btn" data-order="${esc(o.id || '')}">查看</button></td>
      </tr>`;
    }).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:28px">暂无订单数据</td></tr>';
    $$('#ordersBody [data-order]').forEach(btn => btn.addEventListener('click', () => {
      const o = orders.find(x => String(x.id) === String(btn.dataset.order));
      if (!o) return;
      toast(`订单 ${o.orderNo || o.id} · ${o.customer} · ${money(o.amount)}`, 'ok');
    }));
  }
  function renderActivity() {
    const data = state.dashboard;
    if (!data) return;
    const list = (data.activity || []).slice(0, 7);
    $('#activityTimeline').innerHTML = list.map(a => {
      const st = orderStatus(a.status);
      return `<div class="tl-item ${st.cls}">
        <div class="tl-text"><b>${esc(a.customer || '用户')}</b> 调用了 <b>${esc(a.model || '模型')}</b>，消费 <b>${money(a.amount, 2)}</b></div>
        <div class="tl-time">${esc(st.label)} · ${timeAgo(a.createdAt)}</div>
      </div>`;
    }).join('') || '<div class="muted small" style="padding:8px 0">暂无动态</div>';
  }
  function renderGoals() {
    const data = state.dashboard;
    if (!data) return;
    const goals = data.goals || [];
    $('#goalsList').innerHTML = goals.map(g => {
      const current = Number(g.current || 0), target = Number(g.target || 0);
      const pct = target > 0 ? clamp(current / target * 100, 0, 100) : 0;
      return `<div class="goal-item">
        <div class="goal-head"><span>${esc(g.name)}</span><b>${Number(current).toLocaleString('zh-CN', { maximumFractionDigits: 2 })} / ${Number(target).toLocaleString('zh-CN', { maximumFractionDigits: 2 })} ${esc(g.unit || '')}</b></div>
        <div class="goal-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
      </div>`;
    }).join('');
  }

  // ── Line chart hover ──────────────────────────────────────
  function bindSalesHover() {
    const canvas = $('#salesChart');
    const tip = $('#salesTip');
    if (!canvas) return;
    canvas.addEventListener('mousemove', (e) => {
      if (!state.salesPoints.length) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      let best = null, bestDist = Infinity;
      state.salesPoints.forEach(p => {
        const d = Math.abs(p.x - mx);
        if (d < bestDist) { bestDist = d; best = p; }
      });
      if (!best) return;
      const canvasRect = canvas.getBoundingClientRect();
      const wrapRect = canvas.parentElement.getBoundingClientRect();
      tip.innerHTML = `<b>${esc(best.label)}</b>
        <div class="row"><span>本期</span><b>${fmtMetric(best.value, state.metric)}</b></div>
        <div class="row"><span>上期</span><b>${fmtMetric(best.prev, state.metric)}</b></div>`;
      tip.style.left = (canvasRect.left - wrapRect.left + best.x + 12) + 'px';
      tip.style.top = Math.max(38, canvasRect.top - wrapRect.top + best.y - 8) + 'px';
      tip.classList.remove('hidden');
    });
    canvas.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  }
  function bindDonutHover() {
    const canvas = $('#donutChart');
    const tip = $('#donutTip');
    if (!canvas) return;
    canvas.addEventListener('mousemove', (e) => {
      if (!state.donutSegments.length) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      const r = Math.sqrt(x * x + y * y);
      const outer = Math.min(rect.width, rect.height) / 2 - 8;
      const inner = outer * 0.68;
      if (r < inner || r > outer) { tip.classList.add('hidden'); return; }
      let ang = Math.atan2(y, x);
      if (ang < -Math.PI / 2) ang += Math.PI * 2;
      const seg = state.donutSegments.find(s => ang >= s.start && ang <= s.end);
      if (!seg) { tip.classList.add('hidden'); return; }
      const c = seg.item;
      const wrapRect = canvas.parentElement.getBoundingClientRect();
      tip.innerHTML = `<b>${esc(c.name || categoryLabel(c.category))}</b>
        <div class="row"><span>消费</span><b>${money(c.amount)}</b></div>
        <div class="row"><span>占比</span><b>${Number(c.percent || 0).toFixed(1)}%</b></div>`;
      tip.style.left = (e.clientX - wrapRect.left + 14) + 'px';
      tip.style.top = (e.clientY - wrapRect.top - 10) + 'px';
      tip.classList.remove('hidden');
    });
    canvas.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  }

  // ── Users ─────────────────────────────────────────────────
  async function loadUsers(page) {
    const keyword = $('#userSearch').value.trim();
    try {
      const out = await api(`/admin/users?page=${page}&pageSize=20&keyword=${encodeURIComponent(keyword)}`);
      state.usersPage = out.page || 1;
      state.usersPages = out.totalPages || 1;
      $('#usersBody').innerHTML = (out.users || []).map(u => `
        <tr>
          <td><div class="customer"><span class="avatar">${esc(initial(u.userId))}</span><span class="info"><b>${esc(u.userId)}</b><span>注册于 ${fullTime(u.createdAt)}</span></span></div></td>
          <td class="mono">${money(u.balance, 4)}</td>
          <td class="mono">${num(u.keyCount)}</td>
          <td class="right mono">${money(u.totalCost, 4)}</td>
          <td>${Number(u.disabled) ? '<span class="status after"><i></i>已禁用</span>' : '<span class="status success"><i></i>正常</span>'}${Number(u.pricingExempt) ? ' <span class="status running"><i></i>豁免加价</span>' : ''}</td>
          <td class="actions">
            <button class="link-btn" data-act="balance" data-id="${esc(u.userId)}">调整余额</button>
            <button class="link-btn" data-act="detail" data-id="${esc(u.userId)}">详情</button>
            <button class="link-btn" data-act="${Number(u.disabled) ? 'enable' : 'disable'}" data-id="${esc(u.userId)}">${Number(u.disabled) ? '启用' : '禁用'}</button>
            <button class="link-btn" data-act="reset" data-id="${esc(u.userId)}">重置密码</button>
            <button class="link-btn" style="color:var(--red)" data-act="delete" data-id="${esc(u.userId)}">删除</button>
          </td>
        </tr>`).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:28px">暂无用户</td></tr>';
      renderPager('#usersPager', state.usersPage, state.usersPages, loadUsers);
      $$('#usersBody [data-act]').forEach(b => b.addEventListener('click', () => userAction(b.dataset.act, b.dataset.id)));
    } catch (e) { toast(e.message, 'err'); }
  }

  async function userAction(act, userId) {
    try {
      if (act === 'balance') {
        const r = await modal({
          title: '调整余额 · ' + userId,
          fields: [
            { name: 'amount', label: '金额（正数充值，负数扣款）', type: 'number', placeholder: '例如 10 或 -5' },
            { name: 'desc', label: '备注', placeholder: '管理员调整' },
          ],
        });
        if (!r) return;
        const amount = Number($('#mf_amount').value);
        if (!amount) return toast('请输入非零金额', 'warn');
        await api(`/admin/users/${encodeURIComponent(userId)}/adjust-balance`, {
          method: 'POST',
          body: JSON.stringify({ amount, description: $('#mf_desc').value || '管理员调整' }),
        });
        toast('余额已调整', 'ok');
        loadUsers(state.usersPage);
      } else if (act === 'detail') {
        const d = await api(`/admin/users/${encodeURIComponent(userId)}`);
        const logs = (d.logs || []).slice(0, 5).map(l => `${fullTime(l.createdAt)} · ${l.model} · ${money(l.cost)} · ${l.status}`).join('\n') || '暂无调用';
        const bills = (d.billing || []).slice(0, 5).map(b => `${fullTime(b.createdAt)} · ${b.type} · ${Number(b.amount).toFixed(4)}`).join('\n') || '暂无流水';
        alert(`用户：${userId}\n余额：${money(d.user.balance, 4)}\n\n最近调用：\n${logs}\n\n最近流水：\n${bills}`);
      } else if (act === 'disable' || act === 'enable') {
        await api(`/admin/users/${encodeURIComponent(userId)}/${act}`, { method: 'POST' });
        toast(act === 'disable' ? '已禁用' : '已启用', 'ok');
        loadUsers(state.usersPage);
      } else if (act === 'reset') {
        const r = await modal({
          title: '重置密码 · ' + userId,
          fields: [{ name: 'pwd', label: '新密码（至少 6 位）', type: 'password' }],
          okText: '重置',
        });
        if (!r) return;
        await api(`/admin/users/${encodeURIComponent(userId)}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({ newPassword: $('#mf_pwd').value }),
        });
        toast('密码已重置', 'ok');
      } else if (act === 'delete') {
        if (!confirm(`确定删除用户 ${userId}？其 API Key 会一并删除，历史日志保留。`)) return;
        await api(`/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
        toast('用户已删除', 'ok');
        loadUsers(state.usersPage);
      }
    } catch (e) { toast(e.message, 'err'); }
  }

  // ── Logs / billing ────────────────────────────────────────
  async function loadLogs(page) {
    const keyword = $('#logSearch').value.trim();
    const model = $('#logModel').value.trim();
    const status = $('#logStatus').value;
    try {
      const out = await api(`/admin/logs?page=${page}&pageSize=30&keyword=${encodeURIComponent(keyword)}&model=${encodeURIComponent(model)}&status=${encodeURIComponent(status)}`);
      state.logsPage = out.page || 1;
      state.logsPages = out.totalPages || 1;
      $('#logsBody').innerHTML = (out.logs || []).map(l => {
        const st = orderStatus(l.status);
        return `<tr>
          <td class="muted mono">${fullTime(l.createdAt)}</td>
          <td><code>${esc(l.userId)}</code></td>
          <td><code>${esc(l.model || '-')}</code></td>
          <td class="right mono">${money(l.station_cost, 4)}</td>
          <td class="right mono">${money(l.station_addon, 4)}</td>
          <td class="right mono">${money(l.cost, 4)}</td>
          <td><span class="status ${st.cls}"><i></i>${esc(st.label)}</span></td>
        </tr>`;
      }).join('') || '<tr><td colspan="7" class="muted" style="text-align:center;padding:28px">暂无日志</td></tr>';
      renderPager('#logsPager', state.logsPage, state.logsPages, loadLogs);
    } catch (e) { toast(e.message, 'err'); }
  }

  async function loadBilling(page) {
    const keyword = $('#billSearch').value.trim();
    const type = $('#billType').value;
    try {
      const out = await api(`/admin/billing?page=${page}&pageSize=30&keyword=${encodeURIComponent(keyword)}&type=${encodeURIComponent(type)}`);
      state.billingPage = out.page || 1;
      state.billingPages = out.totalPages || 1;
      $('#billingBody').innerHTML = (out.records || []).map(b => {
        const amount = Number(b.amount || 0);
        return `<tr>
          <td class="muted mono">${fullTime(b.createdAt)}</td>
          <td><code>${esc(b.userId)}</code></td>
          <td>${b.model ? `<code>${esc(b.model)}</code>` : '<span class="muted">-</span>'}</td>
          <td>${billingType(b.type)}</td>
          <td class="right mono" style="color:${amount >= 0 ? 'var(--green)' : 'var(--red)'}">${amount >= 0 ? '+' : ''}${amount.toFixed(4)}</td>
          <td class="right mono">${money(b.balance_after, 4)}</td>
          <td class="muted">${esc(b.description || '-')}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="7" class="muted" style="text-align:center;padding:28px">暂无流水</td></tr>';
      renderPager('#billingPager', state.billingPage, state.billingPages, loadBilling);
    } catch (e) { toast(e.message, 'err'); }
  }
  function billingType(t) {
    if (t === 'recharge') return '<span class="status success"><i></i>充值</span>';
    if (t === 'deduct') return '<span class="status after"><i></i>扣费</span>';
    return '<span class="status"><i></i>调整</span>';
  }

  // ── Pricing ───────────────────────────────────────────────
  async function loadPricing() {
    try {
      const out = await api('/admin/model-pricing');
      state.models = out.models || [];
      renderPricing();
    } catch (e) { toast(e.message, 'err'); }
  }
  function pricingCategoryBucket(category) {
    const c = String(category || '').toLowerCase();
    if (c === 'chat') return 'chat';
    if (c === 'image') return 'image';
    if (c === 'video') return 'video';
    if (c === 'audio' || c === 'music') return 'audio';
    return 'other';
  }
  // 2026-12-19：预扣口径判定
  //   - 文本对话 token 模型（无按分辨率/分档/生图定价）与画质增强 eh-*：沿用固定预扣成本 prepaidCost
  //   - 其余模型：按 (基础价 + 分站加价) × 本次计费数量 动态校验余额
  function isFixedPrepaidModel(m) {
    const a = String((m && m.alias) || '').toLowerCase();
    if (a.startsWith('eh-')) return true;
    const pt = String((m && m.pricingType) || '').toLowerCase();
    if (pt !== 'token' && pt !== 'per_token') return false;
    if (m && (m.resolutionPricing || m.tierPricing || m.seedreamPricing)) return false;
    return true;
  }
  function prepaidPreviewHtml(m) {
    if (isFixedPrepaidModel(m)) {
      return money(m.prepaidCost, 4);
    }
    const addon = Number(m.fixedCost || 0);
    const pt = String(m.pricingType || '').toLowerCase();
    if (m.resolutionPricing && Array.isArray(m.resolutionPricing.rows) && m.resolutionPricing.rows.length) {
      const fmtNum = (n) => '¥' + Number(n || 0).toFixed(4);
      if (pt === 'per_token' || pt === 'token') {
        const parts = m.resolutionPricing.rows.map(r => {
          const tps = Number(r.tokensPerSecond || 0);
          const subPerSec = (tps > 0 && addon > 0) ? (addon * tps / 1000000) : 0;
          const base = Number(r.totalPerSecond || 0) + subPerSec;
          let s = `${r.label || r.resolution} ${fmtNum(base)}/秒`;
          const withVideo = Number(r.totalPerSecondWithVideo || 0);
          if (withVideo > 0 && withVideo !== Number(r.totalPerSecond || 0)) s += `（含参考视频 ${fmtNum(withVideo + subPerSec)}/秒）`;
          return s;
        });
        return `动态校验：${parts.join(' · ')} ×（生成秒数 + 参考视频总秒数；无参考视频仅生成秒数）`;
      }
      const parts = m.resolutionPricing.rows.map(r => {
        let s = `${r.label || r.resolution} ${fmtNum(Number(r.totalPerSecond != null ? r.totalPerSecond : (r.total || 0)) + addon)}/秒`;
        const withVideo = Number(r.totalPerSecondWithVideo || 0);
        const isRefVideoPack = ['happywan', 'happywan-deal', 'happywan-prime', 'pixverse-video-v7-y'].includes(String(m.alias || '').toLowerCase());
        if (String(m.alias || '').toLowerCase() === 'muse2') {
          if (withVideo > 0) s += ` + 参考视频 ${fmtNum(withVideo)}/秒`;
          return s;
        }
        if (withVideo > 0 && withVideo !== Number(r.totalPerSecond || 0)) s += isRefVideoPack
          ? `（有参考视频：参考秒 ${fmtNum(withVideo + addon)}/秒，仅按参考实测秒计）`
          : `（含参考视频 ${fmtNum(withVideo + addon)}/秒）`;
        return s;
      });
      return `动态校验：${parts.join(' · ')} × 秒数`;
    }
    if (m.seedreamPricing && Array.isArray(m.seedreamPricing.rows) && m.seedreamPricing.rows.length) {
      const parts = m.seedreamPricing.rows.map(r => `${r.label || r.resolution} ¥${(Number(r.total || 0) + addon).toFixed(4)}/张`);
      return `动态校验：${parts.join(' · ')} × 张数`;
    }
    if (m.tierPricing && Array.isArray(m.tierPricing.rows) && m.tierPricing.rows.length) {
      return `动态校验：按所选时长/模式档位价（+ 分站加价）`;
    }
    let unit = markupUnit(m);
    if (pt === 'per_token') unit = '元/M tokens';
    return `动态校验：(${money(m.displayPrice, 4)} + ${money(addon, 4)}) × 计费数量（${unit}）`;
  }
  function prepaidPreviewTitle(m) {
    if (isFixedPrepaidModel(m)) return '提交前固定余额门槛（仅文本对话 token 模型 / 画质增强保留固定门槛）';
    if (m && m.resolutionPricing && Array.isArray(m.resolutionPricing.rows) && m.resolutionPricing.rows.length) {
      if (String(m.pricingType || '').toLowerCase() === 'per_token' || String(m.pricingType || '').toLowerCase() === 'token') {
        return '按所选分辨率每秒价（基础价 + 分站加价）× 计费秒数动态校验余额（计费秒数 = 生成秒数 + 参考视频总秒数；无参考视频时仅生成秒数）';
      }
      return '按所选分辨率每秒价（基础价 + 分站加价）× 输出秒数动态校验余额；happywan / PixVerse 有参考视频时改按「参考视频实测秒数 × 含视频每秒价」校验（不再叠加输出秒）；wan3.0 仅按输出秒数';
    }
    if (m && m.seedreamPricing && Array.isArray(m.seedreamPricing.rows) && m.seedreamPricing.rows.length) {
      return '按所选分辨率每张价（基础价 + 分站加价）× 张数（及计费输入图）动态校验余额';
    }
    if (m && m.tierPricing && Array.isArray(m.tierPricing.rows) && m.tierPricing.rows.length) {
      return '按所选时长/模式的档位总价（基础价 + 分站加价）动态校验余额';
    }
    return '按 (基础价 + 分站加价) × 本次计费数量动态校验余额';
  }
  function pricingDetailHtml(m) {
    const lines = [];
    // ★ 2026-12-30：GPT 6.3 Astra 阶梯计费（标准档 ≤272K / 长上下文档 >272K × 输入/输出/缓存读取/缓存写入，元/1M tokens）
    const cp = m.contextPricing;
    if (cp && (cp.standard || cp.longContext)) {
      const th = Number(cp.contextThreshold || 272000);
      const thLabel = th >= 1000 ? (th / 1000) + 'K' : String(th);
      const fmt = (v) => Number(v || 0).toFixed(4);
      const st = cp.standard || {};
      const lc = cp.longContext || {};
      lines.push(`标准（上下文 ≤ ${thLabel}）：输入 ¥${fmt(st.input)} / 输出 ¥${fmt(st.output)} / 缓存读取 ¥${fmt(st.cacheRead)} / 缓存写入 ¥${fmt(st.cacheWrite)}（元/1M tokens；输出含分站加价）`);
      lines.push(`长上下文（上下文 > ${thLabel}）：输入 ¥${fmt(lc.input)} / 输出 ¥${fmt(lc.output)} / 缓存读取 ¥${fmt(lc.cacheRead)} / 缓存写入 ¥${fmt(lc.cacheWrite)}（元/1M tokens；输出含分站加价）`);
    }
    // 2026-12-28：优先展示按主站自由路由/当前渠道计算后的分时段价格（已含分站加价）
    const dcp = m.deepseekChannelPricing;
    if (dcp && Array.isArray(dcp.channels) && dcp.channels.length) {
      const cur = dcp.channels.find(c => c.isCurrent) || dcp.channels[0];
      const curLabel = cur ? (cur.label || cur.id) : '';
      if (dcp.mode === 'auto') lines.push(`自由路由（当前走 ${curLabel}）：按渠道低价优先，请求失败自动切换`);
      else if (curLabel) lines.push(`当前渠道：${curLabel}`);
      if (cur && cur.peak && cur.offpeak) {
        lines.push(`高峰：输入 ¥${Number(cur.peak.input || 0).toFixed(4)} / 输出 ¥${Number(cur.peak.output || 0).toFixed(4)} / 缓存读取 ¥${Number(cur.peak.inputCached || 0).toFixed(4)}（元/M tokens）`);
        lines.push(`空闲：输入 ¥${Number(cur.offpeak.input || 0).toFixed(4)} / 输出 ¥${Number(cur.offpeak.output || 0).toFixed(4)} / 缓存读取 ¥${Number(cur.offpeak.inputCached || 0).toFixed(4)}（元/M tokens）`);
      }
    } else if (m.deepseekPricing) {
      const dp = m.deepseekPricing || {};
      const pk = dp.peak || {};
      const op = dp.offpeak || {};
      if (pk.input != null) lines.push(`高峰：输入 ¥${Number(pk.input).toFixed(2)} / 输出 ¥${Number(pk.output || 0).toFixed(2)} / 缓存命中 ¥${Number(pk.inputCached || 0).toFixed(3)}（元/M tokens）`);
      if (op.input != null) lines.push(`空闲：输入 ¥${Number(op.input).toFixed(2)} / 输出 ¥${Number(op.output || 0).toFixed(2)} / 缓存命中 ¥${Number(op.inputCached || 0).toFixed(3)}（元/M tokens）`);
    }
    if (m.seedreamPricing && Array.isArray(m.seedreamPricing.rows) && m.seedreamPricing.rows.length) {
      lines.push('分辨率价：' + m.seedreamPricing.rows.map(r => `${r.label} ¥${Number(r.total || 0).toFixed(4)}/张`).join(' · '));
      if (Number(m.seedreamPricing.inputImagePrice || 0) > 0) {
        const free = Number(m.seedreamPricing.inputImageFree || 0);
        lines.push('输入图：' + `¥${Number(m.seedreamPricing.inputImagePrice).toFixed(4)}/张` + (free > 0 ? `（首${free}张免费）` : ''));
      }
    }
    if (m.tierPricing && Array.isArray(m.tierPricing.rows) && m.tierPricing.rows.length) {
      lines.push('分档价：' + m.tierPricing.rows.map(r => `${r.modeLabel || r.mode} ${r.durationLabel || ''} ¥${Number(r.total || 0).toFixed(4)}/次`).join(' · '));
    }
    if (m.resolutionPricing && Array.isArray(m.resolutionPricing.rows) && m.resolutionPricing.rows.length) {
      lines.push('分辨率价：' + m.resolutionPricing.rows.map(r => {
        let s = `${r.label || r.resolution} ¥${Number(r.totalPerSecond != null ? r.totalPerSecond : (r.total || 0)).toFixed(4)}/秒`;
        if (Number(r.totalPerSecondWithVideo || 0) > 0 && Number(r.totalPerSecondWithVideo) !== Number(r.totalPerSecond)) s += `（含参考视频 ¥${Number(r.totalPerSecondWithVideo).toFixed(4)}/秒）`;
        return s;
      }).join(' · '));
      if (m.pricingType === 'per_token') {
        const r0 = m.resolutionPricing.rows.find(r => r.unitPrice != null);
        if (r0) lines.push(`按 tokens 计费：单价 ¥${Number(r0.unitPrice).toFixed(2)}/百万tokens × 每秒 ${Number(r0.tokensPerSecond || 0).toFixed(0)} tokens ÷ 100万`);
      }
    }
    if (!lines.length) return '';
    return `<div class="model-price-detail">${lines.map(x => `<div>${esc(x)}</div>`).join('')}</div>`;
  }
  function capturePricingEdits() {
    $$('#pricingGrid input.markup').forEach(el => {
      const alias = el.dataset.alias;
      const m = state.models.find(x => String(x.alias || '') === String(alias || ''));
      if (m) m.fixedCost = Number(el.value || 0);
    });
  }
  function renderPricing() {
    const q = $('#pricingSearch').value.trim().toLowerCase();
    const cat = state.pricingCategory || 'all';
    let list = state.models.filter(m => {
      if (cat !== 'all' && pricingCategoryBucket(m.category) !== cat) return false;
      if (!q) return true;
      return String(m.alias || '').toLowerCase().includes(q)
        || String(m.displayName || '').toLowerCase().includes(q)
        || String(m.description || '').toLowerCase().includes(q)
        || categoryLabel(m.category).includes(q);
    });
    // 按模型首字母排序（忽略大小写，数字优先）
    list = list.slice().sort((a, b) => String(a.alias || '').localeCompare(String(b.alias || ''), 'en', { sensitivity: 'base', numeric: true }));

    const pageSize = Math.max(1, Number(state.pricingPageSize) || 12);
    const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
    state.pricingPages = totalPages;
    if (state.pricingPage > totalPages) state.pricingPage = totalPages;
    if (state.pricingPage < 1) state.pricingPage = 1;
    const page = state.pricingPage;
    const pageList = list.slice((page - 1) * pageSize, page * pageSize);

    $('#pricingCount').textContent = list.length
      ? `共 ${list.length} / ${state.models.length} 个模型 · 第 ${page} / ${totalPages} 页`
      : `共 0 / ${state.models.length} 个模型`;
    $('#pricingGrid').innerHTML = pageList.map(m => `
      <div class="model-card" data-alias="${esc(m.alias)}">
        <div class="model-card-head">
          <div class="model-title">
            <b>${esc(m.displayName || m.alias)}</b>
            <span>${esc(m.alias)}</span>
          </div>
          <div class="model-tags">
            <span class="model-tag cat">${esc(categoryLabel(m.category))}</span>
            <span class="model-tag type">${esc(pricingTypeLabel(m.pricingType))}</span>
          </div>
        </div>
        <div class="model-fields">
          <div class="model-field">
            <label>计费方式</label>
            <div class="readonly" title="自动同步">${esc(pricingTypeLabel(m.pricingType))}</div>
          </div>
          <div class="model-field">
            <label>基础价</label>
            <div class="readonly mono price-value" title="${esc(priceText(m))}">${esc(priceText(m))}</div>
          </div>
          <div class="model-field">
            <label>分站加价 <em>${esc(markupUnit(m))}</em>${addonRatioBadgeHtml(m)}</label>
            <div class="markup-wrap">
              <input class="markup" data-alias="${esc(m.alias)}" type="number" min="0" step="0.0001" value="${Number(m.fixedCost || 0).toFixed(4)}">
            </div>
          </div>
        </div>
        ${pricingDetailHtml(m)}
      </div>`).join('') || '<div class="empty-state">暂无模型</div>';
    renderPager('#pricingPager', page, totalPages, (p) => {
      capturePricingEdits();
      state.pricingPage = p;
      renderPricing();
    });
  }
  function priceText(m) {
    if (m.pricingType === 'per_token' || m.pricingType === 'token') {
      return `输入 ${Number(m.inputPrice || 0).toFixed(4)} / 输出 ${Number(m.outputPrice || 0).toFixed(4)} 元/M`;
    }
    if (m.displayLabel) return m.displayLabel;
    return money(m.basePrice, 4);
  }
  async function savePricing() {
    capturePricingEdits();
    const items = state.models.map(m => ({ alias: m.alias, fixedCost: Number(m.fixedCost || 0) }));
    try {
      const out = await api('/admin/model-pricing', { method: 'POST', body: JSON.stringify({ models: items }) });
      toast(`已保存 ${out.updated || items.length} 个模型加价`, 'ok');
      loadPricing();
    } catch (e) { toast(e.message, 'err'); }
  }

  // ── Master docking: status / online recharge / API key ────
  async function loadMasterStatus() {
    const status = await api('/admin/master/status');
    state.masterStatus = status;
    renderMasterRechargeStatus(status);
    return status;
  }

  function renderMasterRechargeStatus(status) {
    if (!status) return;
    const pill = $('#mrConnPill');
    if (pill) {
      if (status.ok) { pill.textContent = '已对接'; pill.className = 'pill live'; }
      else if (!status.configured) { pill.textContent = '未配置'; pill.className = 'pill demo'; }
      else { pill.textContent = '对接失败'; pill.className = 'pill demo'; pill.title = status.error || ''; }
    }
    const balanceEl = $('#mrBalance');
    if (balanceEl) balanceEl.textContent = status.ok ? money(status.balance, 4) : '¥0.00';
    const setText = (sel, text) => { const el = $(sel); if (el) el.textContent = text || '-'; };
    setText('#mrStationName', status.station && status.station.name);
    setText('#mrKeyPrefix', status.keyPrefix || (status.apiKey ? String(status.apiKey).slice(0, 12) + '…' : '-'));
    const tip = $('#mrUnconfiguredTip');
    if (tip) tip.classList.toggle('hidden', !!status.ok);
    const btn = $('#mrCreateBtn');
    if (btn) btn.disabled = !status.ok;
  }

  function renderMasterStatusGrid(status) {
    const grid = $('#apiKeyStatusGrid');
    if (!grid) return;
    const items = [
      ['对接状态', status.ok ? '已对接成功' : (status.configured ? ('对接失败：' + (status.error || '')) : '未配置主站 API 密钥')],
      ['分站名称', (status.station && status.station.name) || '-'],
      ['分站 ID', status.stationId || '-'],
      ['当前分站余额', status.ok ? money(status.balance, 4) : '-'],
      ['可用模型', status.models && status.models.count != null ? num(status.models.count) + ' 个' : '-'],
      ['密钥前缀', status.keyPrefix || '-'],
    ];
    grid.innerHTML = items.map(([k, v]) => `<div class="master-status-item"><span>${esc(k)}</span><b title="${esc(v)}">${esc(v)}</b></div>`).join('');
  }

  async function loadMasterRecharge() {
    try {
      const status = await loadMasterStatus();
      if (!status.ok && status.configured) toast('主站对接异常：' + (status.error || '请检查密钥'), 'warn');
      await loadMasterRechargeRecords(1);
    } catch (e) { toast(e.message, 'err'); }
  }

  async function loadMasterRechargeRecords(page = 1) {
    const tbody = $('#mrRecordsBody');
    if (!tbody) return;
    const pageSize = Math.max(1, Number(state.masterRechargePageSize) || 10);
    const p = Math.max(1, parseInt(page, 10) || 1);
    state.masterRechargePage = p;
    try {
      const out = await api(`/admin/master/recharges?page=${p}&pageSize=${pageSize}`);
      const rows = (out && out.data) || [];
      state.masterRechargePage = Number(out.page) || p;
      state.masterRechargePages = Math.max(1, Number(out.totalPages) || Math.ceil((Number(out.total) || rows.length) / pageSize));
      if (!out.configured) {
        tbody.innerHTML = '<tr><td colspan="6" class="muted" style="text-align:center;padding:28px">尚未配置主站 API 密钥，暂无充值记录</td></tr>';
        renderPager('#mrRecordsPager', 1, 1, loadMasterRechargeRecords);
        return;
      }
      tbody.innerHTML = rows.map(r => {
        const st = masterChargeStatus(r.status);
        return `<tr>
          <td class="muted mono">${fullTime(r.createdAt)}</td>
          <td><code>${esc(r.orderId || '-')}</code></td>
          <td class="right mono">${money(r.amount, 2)}</td>
          <td><span class="status ${st.cls}"><i></i>${esc(st.label)}</span></td>
          <td><code>${esc(r.transaction_id || '-')}</code></td>
          <td class="muted mono">${r.paid_at ? fullTime(r.paid_at) : '-'}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:28px">暂无充值记录</td></tr>';
      renderPager('#mrRecordsPager', state.masterRechargePage, state.masterRechargePages, loadMasterRechargeRecords);
    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="6" class="muted" style="text-align:center;padding:28px">${esc(e.message || '加载失败')}</td></tr>`;
      renderPager('#mrRecordsPager', 1, 1, loadMasterRechargeRecords);
    }
  }

  function stopRechargePolling() {
    if (state.masterRechargeTimer) {
      clearInterval(state.masterRechargeTimer);
      state.masterRechargeTimer = null;
    }
  }
  function setPayStatus(text, cls) {
    const el = $('#mrPayStatus');
    if (el) { el.textContent = text; el.className = cls || 'pill'; }
  }
  function resetMasterQrState() {
    const panel = $('#mrQrPanel');
    if (panel) panel.classList.remove('paid');
    const qr = $('#mrQrcode');
    if (qr) { qr.classList.remove('hidden'); qr.innerHTML = ''; }
    const ok = $('#mrPaySuccess');
    if (ok) ok.classList.add('hidden');
    const title = $('#mrPayTitle');
    if (title) title.textContent = '请使用微信扫码支付';
    const actions = $('#mrQrActions');
    if (actions) actions.classList.remove('hidden');
  }
  function markMasterRechargePaid() {
    const panel = $('#mrQrPanel');
    if (panel) panel.classList.add('paid');
    const qr = $('#mrQrcode');
    if (qr) qr.classList.add('hidden');
    const ok = $('#mrPaySuccess');
    if (ok) ok.classList.remove('hidden');
    const title = $('#mrPayTitle');
    if (title) title.textContent = '已完成支付';
    const actions = $('#mrQrActions');
    if (actions) actions.classList.add('hidden');
    setPayStatus('支付成功，余额已到账', 'pill live');
  }
  function renderMasterQr(codeUrl) {
    const box = $('#mrQrcode');
    if (!box) return;
    box.innerHTML = '';
    if (window.QRCode) {
      try {
        new QRCode(box, {
          text: codeUrl,
          width: 176,
          height: 176,
          colorDark: '#111214',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.H,
        });
        return;
      } catch (_) {}
    }
    box.innerHTML = `<div class="master-qr-fallback">二维码组件加载失败，请复制支付链接：<code>${esc(codeUrl)}</code></div>`;
  }
  async function createMasterRecharge() {
    const status = state.masterStatus;
    if (!status || !status.ok) {
      toast('请先在系统配置填写主站 API 密钥，或到「创建API密钥」页申请', 'warn');
      return;
    }
    const amount = Number(($('#mrAmount') || {}).value);
    if (!Number.isFinite(amount) || amount < 0.01) {
      toast('请输入正确的充值金额（最低 0.01 元）', 'warn');
      return;
    }
    const btn = $('#mrCreateBtn');
    if (btn) btn.disabled = true;
    try {
      const out = await api('/admin/master/recharge', { method: 'POST', body: JSON.stringify({ amount }) });
      state.masterQrOrder = { orderId: out.orderId, amount: out.amount || amount };
      state.masterRechargePolls = 0;
      resetMasterQrState();
      renderMasterQr(out.code_url);
      const panel = $('#mrQrPanel'); const ph = $('#mrQrPlaceholder');
      if (ph) ph.classList.add('hidden');
      if (panel) panel.classList.remove('hidden');
      const idEl = $('#mrOrderId'); if (idEl) idEl.textContent = out.orderId;
      const amEl = $('#mrOrderAmount'); if (amEl) amEl.textContent = money(out.amount || amount, 2);
      setPayStatus('等待支付...', 'pill');
      stopRechargePolling();
      state.masterRechargeTimer = setInterval(() => checkMasterRechargeStatus(), 2500);
      toast('支付二维码已生成，请使用微信扫码', 'ok');
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      if (btn) btn.disabled = !(state.masterStatus && state.masterStatus.ok);
    }
  }
  async function checkMasterRechargeStatus() {
    const order = state.masterQrOrder;
    if (!order) return;
    state.masterRechargePolls++;
    if (state.masterRechargePolls > 240) {
      stopRechargePolling();
      setPayStatus('二维码可能已过期，请重新生成', 'pill demo');
      return;
    }
    try {
      const out = await api('/admin/master/recharge/status?orderId=' + encodeURIComponent(order.orderId));
      const st = String(out.status || '').toLowerCase();
      if (st === 'success') {
        stopRechargePolling();
        markMasterRechargePaid();
        toast('充值成功，分站余额已到账', 'ok');
        loadMasterStatus().catch(() => {});
        loadMasterRechargeRecords(1);
      } else if (st === 'closed') {
        stopRechargePolling();
        setPayStatus('订单已关闭或过期，请重新生成二维码', 'pill demo');
      }
    } catch (_) { /* transient network / master error: keep polling */ }
  }
  function cancelMasterRechargeQr() {
    stopRechargePolling();
    state.masterQrOrder = null;
    const panel = $('#mrQrPanel'); const ph = $('#mrQrPlaceholder');
    if (panel) panel.classList.add('hidden');
    if (ph) ph.classList.remove('hidden');
    resetMasterQrState();
  }

  async function loadApiKeys() {
    try {
      const status = await loadMasterStatus();
      renderApiKeys(status);
      renderMasterStatusGrid(status);
    } catch (e) { toast(e.message, 'err'); }
  }

  function renderApiKeys(status) {
    const pill = $('#akStatusPill');
    if (pill) {
      if (status.ok) { pill.textContent = '已对接'; pill.className = 'pill live'; }
      else if (!status.configured) { pill.textContent = '未创建'; pill.className = 'pill demo'; }
      else { pill.textContent = '校验失败'; pill.className = 'pill demo'; pill.title = status.error || ''; }
    }
    const tbody = $('#apiKeysBody');
    if (tbody) {
      if (status.hasApiKey || status.configured) {
        const stHtml = status.ok
          ? '<span class="status success"><i></i>已对接</span>'
          : `<span class="status after"><i></i>${esc(status.error || '校验失败')}</span>`;
        tbody.innerHTML = `<tr>
          <td><code class="api-key-code">${esc(status.keyPrefix || '已保存（不显示完整密钥）')}</code></td>
          <td><code>${esc(status.stationId || '-')}</code></td>
          <td>${stHtml}</td>
          <td class="right" style="white-space:nowrap;">
            <button class="link-btn" data-ak-copy title="出于安全考虑后台不再回显完整密钥；如需新密钥请点击右上角创建新密钥">已脱敏</button>
            <button class="link-btn" style="color:var(--red)" data-ak-delete>删除</button>
          </td>
        </tr>`;
        tbody.querySelectorAll('[data-ak-delete]').forEach(b => b.addEventListener('click', deleteApiKey));
      } else {
        tbody.innerHTML = '<tr><td colspan="4" class="muted" style="text-align:center;padding:28px">暂未创建主站 API 密钥，点击右上角「创建新密钥」向主站申请</td></tr>';
      }
    }
    renderMasterStatusGrid(status);
  }

  async function createApiKey() {
    const existing = state.masterStatus && (state.masterStatus.hasApiKey || state.masterStatus.configured);
    const msg = existing
      ? '将向主站申请轮换新的 API 密钥，当前密钥会立即失效，确定继续？'
      : '将向主站申请一个新的分站 API 密钥并自动写入系统配置，确定继续？';
    if (!confirm(msg)) return;
    const btn = $('#apiKeyCreateBtn');
    if (btn) btn.disabled = true;
    try {
      const out = await api('/admin/master/apply-key', { method: 'POST', body: JSON.stringify({}) });
      // 新密钥只在创建/轮换响应里返回一次，后台列表只显示前缀。
      if (out.apiKey) {
        try { window.prompt('新密钥已创建并保存（仅本次显示，请复制留存）：', out.apiKey); } catch (_) {}
      }
      toast(out.rotated ? '新密钥已创建并自动生效' : '主站 API 密钥申请成功', 'ok');
      const status = await loadMasterStatus();
      renderApiKeys(status);
      if (status.ok) toast('主站对接成功' + (status.station && status.station.name ? '：' + status.station.name : ''), 'ok');
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function deleteApiKey() {
    if (!confirm('确定删除本地保存的主站 API 密钥？删除后分站将无法调用主站接口（可随时重新申请或填写）。')) return;
    try {
      await api('/admin/master/key', { method: 'DELETE' });
      toast('已删除本地主站 API 密钥', 'ok');
      const status = await loadMasterStatus();
      renderApiKeys(status);
    } catch (e) { toast(e.message, 'err'); }
  }

  function renderConfigMasterBox() {
    const box = $('#masterConnBox span');
    if (!box) return;
    const ms = state.masterStatus;
    if (!ms) { box.textContent = '正在读取对接状态...'; return; }
    if (ms.ok) {
      box.innerHTML = `已对接成功 · 模型 ${num((ms.models && ms.models.count) || 0)} 个`;
    } else if (ms.configured) {
      box.textContent = '对接失败：' + (ms.error || '请检查主站地址与 API 密钥');
    } else {
      box.textContent = '尚未配置主站 API 密钥';
    }
  }

  // ── Config ────────────────────────────────────────────────
  const CONFIG_GROUP_LABELS = {
    general: '全局配置',
    master: '主站对接',
    playground: '在线体验存储',
    security: '安全',
    wxpay: '微信支付',
    smtp: '邮件配置',
    oss: '阿里云OSS存储',
  };

  const MASTER_CHARGE_STATUS = {
    pending: { label: '待支付', cls: 'running' },
    success: { label: '已到账', cls: 'success' },
    closed: { label: '已关闭', cls: 'after' },
  };
  function masterChargeStatus(status) {
    return MASTER_CHARGE_STATUS[String(status || '').toLowerCase()] || { label: status || '-', cls: '' };
  }
  async function copyToClipboard(text, label) {
    if (!text) return;
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
      }
      toast((label || '内容') + '已复制', 'ok');
    } catch (e) { toast('复制失败：' + e.message, 'err'); }
  }

  async function loadConfig() {
    try {
      const out = await api('/admin/configs');
      state.configSchema = out.schema || {};
      state.configValues = out.values || {};
      state.configDraft = Object.assign({}, state.configValues);
      const groups = Object.keys(state.configSchema);
      const qpGroup = new URLSearchParams(location.search).get('group');
      if (qpGroup && state.configSchema[qpGroup]) state.configGroup = qpGroup;
      if (!groups.includes(state.configGroup)) state.configGroup = groups[0] || 'general';
      renderConfigTabs();
      renderConfigFields();
      if (state.configGroup === 'master') {
        loadMasterStatus().then(renderConfigMasterBox).catch(() => {});
      }
    } catch (e) { toast(e.message, 'err'); }
  }

  function renderConfigTabs() {
    const groups = Object.keys(state.configSchema || {});
    $('#configTabs').innerHTML = groups.map(group => `
      <button type="button" data-group="${esc(group)}" class="${group === state.configGroup ? 'active' : ''}">${esc(CONFIG_GROUP_LABELS[group] || group)}</button>`).join('');
    $$('#configTabs button[data-group]').forEach(btn => btn.addEventListener('click', () => {
      state.configGroup = btn.dataset.group;
      renderConfigTabs();
      renderConfigFields();
      if (state.configGroup === 'master') {
        loadMasterStatus().then(renderConfigMasterBox).catch(() => {});
      }
    }));
  }

  function renderConfigFields() {
    const fields = (state.configSchema || {})[state.configGroup] || [];
    const fieldsHtml = fields.map(([key, label, type, desc, control]) => {
      if (type === 'section') {
        return `<div class="config-section-title">${esc(label)}</div>`;
      }
      const raw = state.configDraft[key];
      const val = raw == null ? '' : String(raw);
      const isSecret = type === 'secret';
      const masked = isSecret && val === '******';
      const isMulti = control === 'textarea' || key === 'wx_private_key';
      let inputHtml;
      if (isMulti) {
        inputHtml = `<textarea data-key="${esc(key)}" spellcheck="false" placeholder="${masked ? '已配置，留空表示不修改；如需更换请粘贴新私钥或上传文件' : '粘贴 PEM 内容，或点击右侧上传文件'}">${esc(masked ? '' : val)}</textarea>
          <button type="button" class="btn btn-ghost btn-sm config-upload-btn" data-upload="${esc(key)}">上传文件</button>
          <input type="file" class="config-file" data-file-for="${esc(key)}" accept=".pem,.key,.txt,text/plain">`;
      } else if (type === 'boolean') {
        inputHtml = `<select data-key="${esc(key)}">
          <option value="true" ${val === 'true' ? 'selected' : ''}>启用</option>
          <option value="false" ${val !== 'true' ? 'selected' : ''}>关闭</option>
        </select>`;
      } else {
        // Secrets are only visible to the authenticated admin (the master
        // console does the same); show the saved value so it can be verified.
        inputHtml = `<input data-key="${esc(key)}" type="${type === 'number' ? 'number' : 'text'}" value="${esc(masked ? '' : val)}" placeholder="${isSecret ? '已配置，留空表示不修改' : ''}">`;
      }
      const status = masked ? '已配置' : (val ? `已配置（${val.length} 字符）` : '');
      let warning = '';
      if (key === 'wx_serial_no' && val && !/^[0-9A-Fa-f]{8,64}$/.test(val)) {
        warning = '证书序列号应为十六进制字符串，不能是邮箱地址';
      } else if (key === 'wx_api_v3_key' && val && val.length !== 32) {
        warning = 'APIv3 密钥应为 32 位字符，当前长度 ' + val.length;
      } else if (key === 'wx_private_key' && val && !val.includes('BEGIN')) {
        warning = '商户私钥应包含 BEGIN PRIVATE KEY';
      }
      return `<div class="config-field-card">
        <div class="config-field-head">
          <div><code>${esc(key)}</code><span class="config-field-label">${esc(label)}</span></div>
          <span class="type-badge ${isSecret ? 'secret' : esc(type)}">${isSecret ? '敏感' : esc(type)}</span>
        </div>
        ${desc ? `<p class="config-desc">${esc(desc)}</p>` : ''}
        <div class="config-input-wrap">${inputHtml}</div>
        ${warning ? `<div class="config-warning">${esc(warning)}</div>` : ''}
        <div class="config-field-foot">${status ? `<span class="muted small">${esc(status)}</span>` : ''}</div>
      </div>`;
    }).join('');
    const groupNote = state.configGroup === 'oss'
      ? '分站精简版暂未接入 OSS，以下为预留配置。'
      : (state.configGroup === 'master'
        ? '填写主站地址与主站 API 密钥后点击「保存所有修改」即可自动检测对接；也可在「创建API密钥」页向主站申请密钥。'
        : '');
    const masterBox = state.configGroup === 'master'
      ? `<div class="master-conn-box" id="masterConnBox"><span>正在读取对接状态...</span><button type="button" class="btn btn-ghost btn-sm" id="masterTestBtn">保存并测试对接</button></div>`
      : '';
    $('#configFields').innerHTML = (groupNote ? `<div class="config-group-note">${groupNote}</div>` : '')
      + masterBox
      + (fieldsHtml || '<div class="empty-state">该分组暂无配置项</div>');
    if (state.configGroup === 'master') renderConfigMasterBox();
    const masterTestBtn = $('#masterTestBtn');
    if (masterTestBtn) {
      masterTestBtn.addEventListener('click', async () => {
        try {
          $$('#configFields [data-key]').forEach(el => { state.configDraft[el.dataset.key] = el.value; });
          const out = await api('/admin/configs', { method: 'POST', body: JSON.stringify(state.configDraft) });
          state.masterStatus = out.master || null;
          renderConfigMasterBox();
          if (out.master && out.master.ok) toast('主站对接成功', 'ok');
          else toast('主站对接失败：' + ((out.master && out.master.error) || '请检查配置'), 'err');
        } catch (e) { toast(e.message, 'err'); }
      });
    }

    $$('#configFields [data-key]').forEach(el => {
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        state.configDraft[el.dataset.key] = el.value;
        const card = el.closest('.config-field-card');
        const foot = card && card.querySelector('.config-field-foot');
        if (foot && el.tagName !== 'SELECT' && el.type !== 'password') {
          foot.innerHTML = el.value ? `<span class="muted small">已配置（${el.value.length} 字符）</span>` : '';
        }
      });
    });
    $$('#configFields [data-upload]').forEach(btn => btn.addEventListener('click', () => {
      const fileInput = document.querySelector(`[data-file-for="${btn.dataset.upload}"]`);
      if (fileInput) fileInput.click();
    }));
    $$('#configFields [data-file-for]').forEach(input => input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const key = input.dataset.fileFor;
        const text = String(reader.result || '');
        const target = document.querySelector(`[data-key="${key}"]`);
        if (target) target.value = text;
        state.configDraft[key] = text;
        toast('私钥文件已读取', 'ok');
      };
      reader.readAsText(file);
    }));
  }

  async function saveConfigAll() {
    try {
      // Keep values from the active group, then POST every allowed key.
      $$('#configFields [data-key]').forEach(el => { state.configDraft[el.dataset.key] = el.value; });
      const out = await api('/admin/configs', { method: 'POST', body: JSON.stringify(state.configDraft) });
      if (out && out.master) state.masterStatus = out.master;
      if (out && out.master && out.master.configured) {
        if (out.master.ok) toast('配置已保存，主站对接成功', 'ok');
        else toast('配置已保存，但主站对接失败：' + (out.master.error || ''), 'warn');
      } else {
        toast('配置已保存', 'ok');
      }
      loadAdminBrand();
      await loadConfig();
    } catch (e) { toast(e.message, 'err'); }
  }

  function resetConfig() {
    loadConfig();
    toast('已恢复为已保存配置', 'ok');
  }

  // ── Pager / modal ─────────────────────────────────────────
  function renderPager(sel, page, pages, onGo) {
    const el = $(sel);
    if (!el) return;
    if (!pages || pages <= 1) { el.innerHTML = ''; return; }
    el.innerHTML = `
      <button class="btn btn-ghost btn-sm" ${page <= 1 ? 'disabled' : ''} data-p="${page - 1}">上一页</button>
      <span class="muted small mono">${page} / ${pages}</span>
      <button class="btn btn-ghost btn-sm" ${page >= pages ? 'disabled' : ''} data-p="${page + 1}">下一页</button>`;
    el.querySelectorAll('button[data-p]').forEach(b => b.addEventListener('click', () => onGo(Number(b.dataset.p))));
  }
  let modalResolve = null;
  function modal({ title, fields, okText }) {
    $('#modalTitle').textContent = title || '操作';
    $('#modalOk').textContent = okText || '确定';
    $('#modalBody').innerHTML = fields.map(f => `
      <label>${esc(f.label)}</label>
      <input id="mf_${esc(f.name)}" type="${esc(f.type || 'text')}" value="${esc(f.value == null ? '' : f.value)}" placeholder="${esc(f.placeholder || '')}">`).join('');
    $('#modal').classList.remove('hidden');
    return new Promise(resolve => { modalResolve = resolve; });
  }
  function closeModal(result) {
    $('#modal').classList.add('hidden');
    if (modalResolve) { modalResolve(result); modalResolve = null; }
  }

  // ── Date range / export ───────────────────────────────────
  function setDateDefaults() {
    const end = new Date();
    const start = new Date(Date.now() - 29 * 864e5);
    const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    $('#dateStart').value = iso(start);
    $('#dateEnd').value = iso(end);
  }
  function applyDateRange() {
    const a = $('#dateStart').value, b = $('#dateEnd').value;
    if (a && b) $('#dateRangeLabel').textContent = `${a} ~ ${b}`;
    $('#datePopover').classList.remove('open');
    toast('日期范围已应用', 'ok');
    loadDashboard();
  }
  function exportReport() {
    const data = state.dashboard;
    if (!data) return toast('暂无可导出的数据', 'warn');
    const rows = [['日期', '调用次数', '消费金额']];
    (data.series || []).forEach(x => rows.push([x.label, x.calls, x.cost]));
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dashboard-${state.range}-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('报表已导出', 'ok');
  }

  // ── Theme / collapse / dropdowns ──────────────────────────
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const use = state.theme === 'dark' ? '#i-sun' : '#i-moon';
    const btn = $('#themeBtn');
    if (btn) btn.querySelector('use').setAttribute('href', use);
    setTimeout(() => {
      if (state.page === 'dashboard' && state.dashboard) {
        renderSalesChart();
        renderDonut();
      }
    }, 30);
  }
  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('sub_admin_theme', state.theme);
    applyTheme();
  }
  function toggleCollapse() {
    const app = $('#app');
    app.classList.toggle('collapsed');
    localStorage.setItem('sub_admin_collapsed', app.classList.contains('collapsed') ? '1' : '0');
    setTimeout(() => { if (state.page === 'dashboard' && state.dashboard) { renderSalesChart(); renderDonut(); } }, 320);
  }

  // ── Event binding ─────────────────────────────────────────
  function bind() {
    $('#loginForm').addEventListener('submit', login);
    $$('.nav-item[data-page]').forEach(btn => {
      btn.addEventListener('click', () => openPage(btn.dataset.page));
    });
    $$('.nav-sub-item').forEach(btn => btn.addEventListener('click', () => openPage(btn.dataset.page, { scroll: btn.dataset.scroll })));
    $('#reportsToggle').addEventListener('click', () => {
      $('#reportsToggle').classList.toggle('open');
      $('#reportsSub').classList.toggle('open');
    });
    $('#collapseBtn').addEventListener('click', toggleCollapse);
    $('#themeBtn').addEventListener('click', toggleTheme);
    $('#sideUserMore').addEventListener('click', () => toast('账号菜单：个人中心 / 账号设置 / 退出登录', 'ok'));

    // dropdowns
    const toggleDropdown = (btn, drop) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = drop.classList.contains('open');
        $$('.dropdown.open').forEach(d => d.classList.remove('open'));
        if (!open) drop.classList.add('open');
      });
    };
    toggleDropdown($('#bellBtn'), $('#notifyDropdown'));
    toggleDropdown($('#avatarBtn'), $('#avatarDropdown'));
    toggleDropdown($('#dateRangeBtn'), $('#datePopover'));
    document.addEventListener('click', () => {
      $$('.dropdown.open').forEach(d => d.classList.remove('open'));
    });
    $$('#notifyDropdown, #avatarDropdown, #datePopover').forEach(el => el.addEventListener('click', e => e.stopPropagation()));
    $('#bellBtn').addEventListener('click', () => { fetchAdminNotices(); });
    $$('#avatarDropdown [data-goto]').forEach(btn => btn.addEventListener('click', () => {
      $('#avatarDropdown').classList.remove('open');
      openPage(btn.dataset.goto);
    }));
    $('#logoutBtn').addEventListener('click', logout);

    // search
    $('#globalSearch').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const q = e.target.value.trim();
      if (!q) return;
      if (state.page === 'users') { $('#userSearch').value = q; loadUsers(1); }
      else if (state.page === 'logs') { $('#logSearch').value = q; loadLogs(1); }
      else if (state.page === 'pricing') { $('#pricingSearch').value = q; state.pricingPage = 1; renderPricing(); }
      else toast(`搜索：${q}`, 'ok');
    });
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        $('#globalSearch').focus();
      }
    });

    // dashboard controls
    $('#rangeSeg').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-range]');
      if (!btn) return;
      state.range = btn.dataset.range;
      $$('#rangeSeg button').forEach(b => b.classList.toggle('active', b === btn));
      const label = { today: '今日', week: '最近 7 天', month: '最近 30 天', year: '最近 12 个月' }[state.range] || '最近 30 天';
      $('#dateRangeLabel').textContent = label;
      loadDashboard();
    });
    $('#metricSeg').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-metric]');
      if (!btn) return;
      state.metric = btn.dataset.metric;
      $$('#metricSeg button').forEach(b => b.classList.toggle('active', b === btn));
      renderSalesChart();
    });
    $('#orderTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      state.ordersFilter = btn.dataset.filter;
      $$('#orderTabs button').forEach(b => b.classList.toggle('active', b === btn));
      renderOrders();
    });
    $('#exportBtn').addEventListener('click', exportReport);
    $('#dateApplyBtn').addEventListener('click', applyDateRange);

    // users / logs / billing / pricing
    $('#refreshUsersBtn').addEventListener('click', () => loadUsers(1));
    $('#userSearchBtn').addEventListener('click', () => loadUsers(1));
    $('#userSearch').addEventListener('keydown', e => { if (e.key === 'Enter') loadUsers(1); });
    $('#refreshLogsBtn').addEventListener('click', () => loadLogs(1));
    $('#logSearchBtn').addEventListener('click', () => loadLogs(1));
    $('#logSearch').addEventListener('keydown', e => { if (e.key === 'Enter') loadLogs(1); });
    $('#refreshBillingBtn').addEventListener('click', () => loadBilling(1));
    $('#billSearchBtn').addEventListener('click', () => loadBilling(1));
    $('#billSearch').addEventListener('keydown', e => { if (e.key === 'Enter') loadBilling(1); });
    $('#pricingSearch').addEventListener('input', () => { capturePricingEdits(); state.pricingPage = 1; renderPricing(); });
    $('#pricingTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cat]');
      if (!btn) return;
      capturePricingEdits();
      state.pricingCategory = btn.dataset.cat;
      state.pricingPage = 1;
      $$('#pricingTabs button').forEach(b => b.classList.toggle('active', b === btn));
      renderPricing();
    });
    $('#pricingSaveBtn').addEventListener('click', savePricing);
    // 2026-12-22：加价输入实时刷新「加价比例」（按缓存的第一个基础价计算）
    $('#pricingGrid').addEventListener('input', (e) => {
      const inp = e.target && e.target.closest ? e.target.closest('input.markup') : null;
      if (!inp) return;
      const card = inp.closest('.model-card');
      const alias = inp.dataset.alias;
      const m = state.models.find(x => String(x.alias || '') === String(alias || ''));
      if (card && m) updateSubCardAddonRatio(card, m);
    });
    $('#configSaveAllBtn').addEventListener('click', saveConfigAll);
    $('#configResetBtn').addEventListener('click', resetConfig);
    $('#pricingSyncBtn').addEventListener('click', async () => {
      try {
        const out = await api('/admin/station/sync-catalog', { method: 'POST' });
        toast(`同步完成：${out.models || 0} 个模型`, 'ok');
        loadPricing();
      } catch (e) { toast(e.message, 'err'); }
    });

    // master docking: online recharge
    $('#masterRechargeRefreshBtn').addEventListener('click', () => loadMasterRecharge());
    $('#mrCreateBtn').addEventListener('click', createMasterRecharge);
    $('#mrCheckBtn').addEventListener('click', () => checkMasterRechargeStatus());
    $('#mrCancelQrBtn').addEventListener('click', cancelMasterRechargeQr);
    $('#mrAmountQuick').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-amount]');
      if (!btn) return;
      state.mrAmount = btn.dataset.amount;
      $('#mrAmount').value = btn.dataset.amount;
      $$('#mrAmountQuick button').forEach(b => b.classList.toggle('active', b === btn));
    });
    $('#mrAmount').addEventListener('input', () => {
      const v = String($('#mrAmount').value);
      $$('#mrAmountQuick button').forEach(b => b.classList.toggle('active', b.dataset.amount === v));
    });
    $$('.page [data-goto]').forEach(btn => btn.addEventListener('click', () => openPage(btn.dataset.goto)));

    // master docking: API key
    $('#apiKeyRefreshBtn').addEventListener('click', () => loadApiKeys());
    $('#apiKeyCreateBtn').addEventListener('click', createApiKey);

    // account
    $('#passwordForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/admin/password', {
          method: 'POST',
          body: JSON.stringify({ oldPassword: $('#oldPass').value, newPassword: $('#newPass').value }),
        });
        toast('密码已更新，请重新登录', 'ok');
        logout();
      } catch (err) { toast(err.message, 'err'); }
    });

    // modal
    $('#modalClose').addEventListener('click', () => closeModal(false));
    $('#modalCancel').addEventListener('click', () => closeModal(false));
    $('#modalOk').addEventListener('click', () => closeModal(true));

    // charts hover
    bindSalesHover();
    bindDonutHover();
    window.addEventListener('resize', () => {
      if (state.page === 'dashboard' && state.dashboard) {
        renderSalesChart();
        renderDonut();
      }
    });
  }

  // ── Brand / document title from DB (brand_name / site_title) ──
  async function loadAdminBrand() {
    try {
      const res = await fetch('/api/public/config');
      const cfg = await res.json();
      const brand = String((cfg && cfg.brand_name) || '').trim();
      const siteTitle = String((cfg && cfg.site_title) || '').trim();
      if (brand) {
        $$('.admin-brand-name').forEach(el => { el.textContent = brand; });
      }
      if (siteTitle) document.title = siteTitle;
      else if (brand) document.title = brand + ' 管理后台';
    } catch (_) { /* keep static fallback */ }
  }

  // ── Boot ──────────────────────────────────────────────────
// ── Admin system notices (master → sub admin only) ────────
  const ADMIN_NOTICE_SEEN_KEY = 'sub_admin_notice_seen_ids_v1';
  let _adminNotices = [];
  let _adminNoticeLoading = false;
  let _adminNoticeTimer = null;
  let _adminNoticeBound = false;

  function _adminNoticeSeenIds() {
    try {
      const arr = JSON.parse(localStorage.getItem(ADMIN_NOTICE_SEEN_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch (_) { return new Set(); }
  }
  function _markAdminNoticesSeen() {
    try {
      const seen = _adminNoticeSeenIds();
      _adminNotices.forEach(n => { if (n && n.id) seen.add(String(n.id)); });
      localStorage.setItem(ADMIN_NOTICE_SEEN_KEY, JSON.stringify(Array.from(seen).slice(-200)));
    } catch (_) {}
  }
  function refreshAdminNoticeBadge() {
    const badge = $('#bellBadge');
    if (!badge) return;
    const seen = _adminNoticeSeenIds();
    const unread = _adminNotices.filter(n => n && n.id && !seen.has(String(n.id))).length;
    if (unread > 0) {
      badge.textContent = unread > 99 ? '99+' : String(unread);
      badge.style.display = '';
    } else {
      badge.textContent = '0';
      badge.style.display = 'none';
    }
    const btn = $('#bellBtn');
    if (btn) btn.title = unread > 0 ? `系统通知（${unread} 条未读）` : '系统通知';
  }
  function renderAdminNoticeDropdown() {
    const list = $('#notifyList');
    const sub = $('#notifyHeadSub');
    if (!list) return;
    const seen = _adminNoticeSeenIds();
    const unread = _adminNotices.filter(n => !seen.has(String(n.id))).length;
    if (sub) sub.textContent = _adminNotices.length ? `${unread > 0 ? unread + ' 条未读 · ' : ''}共 ${_adminNotices.length} 条` : '暂无通知';
    if (!_adminNotices.length) {
      list.innerHTML = '<div class="notify-item"><div><b>暂无通知</b><span>主站发布的分站管理员通知会显示在这里。</span></div></div>';
      return;
    }
    list.innerHTML = _adminNotices.slice(0, 8).map(n => {
      const isNew = !seen.has(String(n.id));
      const time = Number(n.createdAt || 0) > 0 ? fullTime(n.createdAt) : '';
      return `<div class="notify-item" style="cursor:pointer;" data-notice-id="${esc(n.id)}">
        <i class="dot ${isNew ? 'brand' : 'green'}"></i>
        <div style="min-width:0;">
          <b>${esc(n.title || '系统通知')}${isNew ? ' <span style="font-size:10px;color:var(--brand);">NEW</span>' : ''}</b>
          <span style="display:block;white-space:pre-wrap;word-break:break-word;">${esc(n.content || '')}</span>
          ${time ? `<span style="display:block;margin-top:3px;font-size:10px;color:var(--text-3);">${esc(time)}</span>` : ''}
        </div>
      </div>`;
    }).join('');
    $$('#notifyList [data-notice-id]').forEach(el => el.addEventListener('click', () => openAdminNoticesModal()));
  }
  function _isAdminNoticeModalOpen() {
    const m = $('#adminNoticeModal');
    return !!(m && !m.classList.contains('hidden'));
  }
  function openAdminNoticesModal(auto) {
    const modal = $('#adminNoticeModal');
    const listEl = $('#adminNoticeList');
    const subEl = $('#adminNoticeModalSub');
    if (!modal || !listEl) return;
    const seen = _adminNoticeSeenIds();
    const unseen = _adminNotices.filter(n => n && n.id && !seen.has(String(n.id))).length;
    if (subEl) subEl.textContent = auto && unseen > 0 ? `有 ${unseen} 条新的系统通知` : `共 ${_adminNotices.length} 条通知`;
    if (!_adminNotices.length) {
      listEl.innerHTML = '<div style="text-align:center;color:var(--text-3);padding:24px 0;">暂无系统通知</div>';
    } else {
      listEl.innerHTML = _adminNotices.map(n => {
        const isNew = !seen.has(String(n.id));
        const time = Number(n.createdAt || 0) > 0 ? fullTime(n.createdAt) : '';
        return `<div style="border:1px solid ${isNew ? 'var(--brand)' : 'var(--border)'};background:${isNew ? 'var(--brand-soft)' : 'var(--bg)'};border-radius:10px;padding:12px 14px;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <b style="font-size:13px;">${esc(n.title || '系统通知')}</b>
            ${isNew ? '<span style="font-size:10px;font-weight:700;color:#fff;background:var(--brand);border-radius:999px;padding:2px 7px;">新</span>' : ''}
            <span style="margin-left:auto;font-size:11px;color:var(--text-3);white-space:nowrap;">${esc(time)}</span>
          </div>
          <div style="font-size:12.5px;line-height:1.7;color:var(--text-2);white-space:pre-wrap;word-break:break-word;">${esc(n.content || '')}</div>
        </div>`;
      }).join('');
    }
    modal.classList.remove('hidden');
  }
  function closeAdminNotices() {
    _markAdminNoticesSeen();
    refreshAdminNoticeBadge();
    renderAdminNoticeDropdown();
    const modal = $('#adminNoticeModal');
    if (modal) modal.classList.add('hidden');
  }
  // 供 HTML 内联 onclick（我知道了 / 关闭按钮 / 点击遮罩）调用；
  // 本文件包在 IIFE 内，不挂到 window 上内联事件会报 ReferenceError 导致弹窗无法关闭
  window.closeAdminNotices = closeAdminNotices;
  window.openAdminNoticesModal = openAdminNoticesModal;
  async function fetchAdminNotices() {
    if (_adminNoticeLoading || !state.token) return;
    _adminNoticeLoading = true;
    try {
      const out = await api('/admin/notifications');
      const list = (out && Array.isArray(out.notifications)) ? out.notifications : [];
      _adminNotices = list;
      refreshAdminNoticeBadge();
      renderAdminNoticeDropdown();
      if (list.length) {
        const seen = _adminNoticeSeenIds();
        const hasNew = list.some(n => n && n.id && !seen.has(String(n.id)));
        if (hasNew && !_isAdminNoticeModalOpen()) openAdminNoticesModal(true);
      }
    } catch (_) {
      // keep previous cached UI state
    } finally {
      _adminNoticeLoading = false;
    }
  }
  function stopAdminNoticePolling() {
    if (_adminNoticeTimer) {
      clearInterval(_adminNoticeTimer);
      _adminNoticeTimer = null;
    }
  }
  function initAdminNotices() {
    if (!_adminNoticeBound) {
      _adminNoticeBound = true;
      const btn = $('#adminNoticeAllBtn');
      if (btn) btn.addEventListener('click', () => openAdminNoticesModal(false));
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && state.token) fetchAdminNotices();
      });
    }
    if (state.token) fetchAdminNotices();
    if (!_adminNoticeTimer) {
      _adminNoticeTimer = setInterval(() => {
        if (state.token && document.visibilityState !== 'hidden') fetchAdminNotices();
      }, 15000);
    }
  }

  bind();
  loadAdminBrand();
  applyTheme();
  setDateDefaults();
  if (localStorage.getItem('sub_admin_collapsed') === '1') $('#app').classList.add('collapsed');
  // Show login until the stored token is validated.
  $('#app').classList.add('hidden');
  if (state.token) {
    api('/admin/check').then(out => {
      state.user = out.username;
      const qp = new URLSearchParams(location.search).get('page');
      showApp(qp);
    }).catch(() => logout());
  }
})();
