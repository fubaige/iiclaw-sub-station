/* ==========================================================================
   JIUYE · 用户控制台主题切换 (2026-12-14)
   - 默认浅色；右上角「主题」按钮在 浅色 / 深色 之间切换
   - 深色沿用 dark-tech.css 的完整深色层，浅色由 console-theme.css 提供
   - 主题标记：html[data-theme]；body.uc-console-active 表示当前处于已登录控制台
   - 落地页（营销首页）永远保持暗色，不写入 uc-console-active
   ========================================================================== */
(function () {
    'use strict';

    var STORAGE_KEY = 'user_theme';
    var THEME_COLOR = { light: '#F5F7FB', dark: '#08090A' };

    function normalize(t) {
        return t === 'dark' ? 'dark' : 'light';
    }

    function current() {
        return normalize(document.documentElement.getAttribute('data-theme'));
    }

    function syncIcon(theme) {
        var icon = document.getElementById('ucThemeIcon');
        if (!icon) return;
        // 浅色时显示「月亮（切到深色）」，深色时显示「太阳（切到浅色）」
        icon.innerHTML = theme === 'dark'
            ? '<path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/>'
            : '<path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/>';
        var btn = document.getElementById('ucThemeBtn');
        if (btn) btn.title = theme === 'dark' ? '切换到浅色主题' : '切换到深色主题';
    }

    function syncMeta(theme) {
        var meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) {
            meta = document.createElement('meta');
            meta.setAttribute('name', 'theme-color');
            document.head.appendChild(meta);
        }
        meta.setAttribute('content', THEME_COLOR[theme] || THEME_COLOR.light);
    }

    function apply(theme, persist) {
        theme = normalize(theme);
        document.documentElement.setAttribute('data-theme', theme);
        if (persist) {
            try { localStorage.setItem(STORAGE_KEY, theme); } catch (e) {}
        }
        syncIcon(theme);
        syncMeta(theme);
    }

    /* 已登录控制台 ↔ 落地页 互斥切换时调用：
       控制台可见时打上 body.uc-console-active，浅色主题才会作用 */
    function setActive(active) {
        document.body.classList.toggle('uc-console-active', !!active);
        if (active) {
            apply(current(), false);
        } else {
            document.body.classList.remove('uc-console-active');
        }
    }

    /* 主题切换按钮（右上角） */
    function cycle() {
        var next = current() === 'dark' ? 'light' : 'dark';
        apply(next, true);
        var label = next === 'dark' ? '深色' : '浅色';
        try {
            if (typeof showToast === 'function') showToast('已切换到' + label + '主题');
        } catch (e) {}
        document.dispatchEvent(new CustomEvent('uc-theme-change', { detail: { theme: next } }));
    }

    window.ucCycleTheme = cycle;
    window.ucSetTheme = function (t) { apply(t, true); };
    window.ucApplyConsoleTheme = setActive;

    document.addEventListener('DOMContentLoaded', function () {
        apply(current(), false);
    });
})();
