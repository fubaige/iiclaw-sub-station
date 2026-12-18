/* ==========================================================================
   落地页交互 · 仅视觉与演示交互，不涉及任何业务逻辑
   ========================================================================== */
(function () {
    'use strict';

    /* ── 吸顶导航阴影 ───────────────────────────────────── */
    const nav = document.getElementById('topNav');
    const onScroll = () => {
        if (!nav) return;
        nav.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* ── 移动端导航 ────────────────────────────────────── */
    window.lpToggleMobileNav = function (btn) {
        const links = document.getElementById('lpNavLinks');
        if (!links) return;
        const open = links.classList.toggle('open');
        if (btn) btn.setAttribute('aria-expanded', String(open));
        if (!open) {
            links.querySelectorAll('.lp-nav-item.open').forEach(el => {
                el.classList.remove('open');
                const b = el.querySelector('[aria-haspopup]');
                if (b) b.setAttribute('aria-expanded', 'false');
            });
        }
    };

    document.querySelectorAll('#lpNavLinks .lp-nav-item > [aria-haspopup]').forEach(btn => {
        btn.addEventListener('click', function (e) {
            const item = btn.closest('.lp-nav-item');
            if (!item) return;
            const isMobile = window.matchMedia('(max-width: 1024px)').matches;
            if (!isMobile) return;
            e.preventDefault();
            const willOpen = !item.classList.contains('open');
            item.parentElement.querySelectorAll('.lp-nav-item.open').forEach(el => {
                if (el === item) return;
                el.classList.remove('open');
                const b = el.querySelector('[aria-haspopup]');
                if (b) b.setAttribute('aria-expanded', 'false');
            });
            item.classList.toggle('open', willOpen);
            btn.setAttribute('aria-expanded', String(willOpen));
        });
    });

    document.querySelectorAll('#lpNavLinks a').forEach(a => {
        a.addEventListener('click', () => {
            const links = document.getElementById('lpNavLinks');
            const toggle = document.querySelector('.lp-mobile-toggle');
            if (links && links.classList.contains('open')) {
                links.classList.remove('open');
                if (toggle) toggle.setAttribute('aria-expanded', 'false');
            }
        });
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            const links = document.getElementById('lpNavLinks');
            if (links) links.classList.remove('open');
            document.querySelectorAll('.lp-nav-item.open').forEach(el => el.classList.remove('open'));
        }
    });

    /* ── 定价周期切换 ──────────────────────────────────── */
    window.lpSetPeriod = function (period, btn) {
        document.querySelectorAll('.lp-switch button').forEach(b => {
            b.classList.toggle('on', b === btn);
        });
        document.querySelectorAll('.lp-price-num').forEach(el => {
            const next = el.getAttribute(period === 'yearly' ? 'data-yearly' : 'data-monthly');
            if (next == null) return;
            const wrap = el.closest('.lp-price');
            if (wrap) wrap.classList.add('is-switching');
            window.setTimeout(() => {
                el.textContent = next;
                if (next === '定制') el.style.fontSize = '34px';
                else el.style.fontSize = '';
                if (wrap) wrap.classList.remove('is-switching');
            }, 140);
        });
    };

    /* ── FAQ 手风琴 ────────────────────────────────────── */
    const faqItems = Array.from(document.querySelectorAll('.lp-faq-item'));
    const setPanel = (item, open) => {
        const panel = item.querySelector('.lp-faq-a');
        const q = item.querySelector('.lp-faq-q');
        if (!panel || !q) return;
        item.classList.toggle('open', open);
        q.setAttribute('aria-expanded', String(open));
        panel.style.maxHeight = open ? panel.scrollHeight + 'px' : '0px';
    };
    faqItems.forEach(item => {
        const q = item.querySelector('.lp-faq-q');
        if (!q) return;
        q.addEventListener('click', () => {
            const willOpen = !item.classList.contains('open');
            faqItems.forEach(other => {
                if (other !== item) setPanel(other, false);
            });
            setPanel(item, willOpen);
        });
    });
    // 初始展开项
    faqItems.forEach(item => setPanel(item, item.classList.contains('open')));
    window.addEventListener('resize', () => {
        faqItems.forEach(item => {
            if (item.classList.contains('open')) {
                const panel = item.querySelector('.lp-faq-a');
                if (panel) panel.style.maxHeight = panel.scrollHeight + 'px';
            }
        });
    });

    /* ── 控制台仪表盘：分段控制 / 表格页签（纯视觉状态） ── */
    window.dtPickSegment = function (btn) {
        const group = btn && btn.parentElement;
        if (!group) return;
        group.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
    };
    window.dtPickTab = function (btn) {
        const group = btn && btn.parentElement;
        if (!group) return;
        group.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
    };

    /* ── 平滑锚点（兼容固定导航高度） ──────────────────── */
    document.querySelectorAll('a[href^="#"]').forEach(a => {
        a.addEventListener('click', function (e) {
            const href = a.getAttribute('href');
            if (!href || href === '#') return;
            const target = document.querySelector(href);
            if (!target) return;
            e.preventDefault();
            const top = target.getBoundingClientRect().top + window.scrollY - 78;
            window.scrollTo({ top, behavior: 'smooth' });
            history.replaceState(null, '', href);
        });
    });
})();
