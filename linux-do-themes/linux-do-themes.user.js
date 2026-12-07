// ==UserScript==
// @name         linux.do themes: old.reddit, lobste.rs, Hacker News
// @namespace    https://github.com/aromaw/browser-scripts
// @version      0.1.1
// @description  Reskin linux.do (Discourse) as old.reddit, lobste.rs or Hacker News, in light or dark, without removing any forum feature.
// @author       aromaw
// @match        *://linux.do/*
// @updateURL    https://raw.githubusercontent.com/aromaw/browser-scripts/main/linux-do-themes/linux-do-themes.user.js
// @downloadURL  https://raw.githubusercontent.com/aromaw/browser-scripts/main/linux-do-themes/linux-do-themes.user.js
// @run-at       document-start
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// ==/UserScript==

/*
 * How this stays safe for a live Discourse app:
 * - It only adds classes to <html>, one <style> element, and one small switcher
 *   chip appended to <body>. It never removes, moves or re-renders Discourse
 *   nodes and never intercepts Discourse events.
 * - Every themed rule is scoped under html.ldt-on, so "Off" (removing the
 *   classes) restores stock linux.do instantly, without a reload.
 * - Colors go through Discourse's own color-scheme variables (--primary,
 *   --secondary, --tertiary, ...), so menus, the composer, user cards, modals,
 *   the timeline, polls and admin pages all follow the theme.
 * - The stylesheet never hides anything: no display:none, visibility:hidden,
 *   opacity:0, pointer-events:none, zero heights or overflow clipping.
 */
(function () {
    'use strict';

    const VERSION = '0.1.1';
    const THEMES = ['reddit', 'lobsters', 'hn'];
    const CHOICES = THEMES.concat(['off']);
    const MODES = ['auto', 'light', 'dark'];
    const LABELS = { reddit: 'old.reddit', lobsters: 'lobste.rs', hn: 'Hacker News', off: 'Off (stock linux.do)' };
    const SHORT = { reddit: 'reddit', lobsters: 'lobsters', hn: 'HN', off: 'off' };
    const MODE_LABELS = { auto: 'Auto (follow linux.do)', light: 'Light', dark: 'Dark' };
    const KEYS = { theme: 'ldt_theme', mode: 'ldt_mode', chip: 'ldt_chip' };
    const ROOT_CLASSES = ['ldt-on', 'ldt-light', 'ldt-dark'].concat(THEMES.map((t) => 'ldt-' + t));

    function gmGet(key, fallback) {
        try { return typeof GM_getValue === 'function' ? GM_getValue(key, fallback) : fallback; } catch (e) { return fallback; }
    }
    function gmSet(key, value) {
        try { if (typeof GM_setValue === 'function') GM_setValue(key, value); } catch (e) { /* storage unavailable */ }
    }

    const store = {
        get theme() { const v = gmGet(KEYS.theme, 'reddit'); return CHOICES.includes(v) ? v : 'reddit'; },
        set theme(v) { gmSet(KEYS.theme, CHOICES.includes(v) ? v : 'reddit'); },
        get mode() { const v = gmGet(KEYS.mode, 'auto'); return MODES.includes(v) ? v : 'auto'; },
        set mode(v) { gmSet(KEYS.mode, MODES.includes(v) ? v : 'auto'); },
        get chip() { return gmGet(KEYS.chip, true) !== false; },
        set chip(v) { gmSet(KEYS.chip, !!v); },
    };

    /* ---------- palette ---------- */

    function hex(c) {
        const s = c.replace('#', '');
        const f = s.length === 3 ? s.split('').map((x) => x + x).join('') : s;
        return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16));
    }
    function css(rgb) { return '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join(''); }
    // mix(a, b, t): t = share of a over b.
    function mix(a, b, t) { const x = hex(a), y = hex(b); return css(x.map((v, i) => v * t + y[i] * (1 - t))); }
    function rgbList(c) { return hex(c).join(', '); }

    // Base colors per theme and mode. Light values follow each site's real
    // colors; dark values follow reddit night mode, lobste.rs's own dark
    // tokens, and a plain dark take on Hacker News.
    const BASE = {
        reddit: {
            light: { primary: '#222222', secondary: '#ffffff', tertiary: '#336699', quaternary: '#ff4500', header: '#cee3f8', headerText: '#336699', highlight: '#fff3a0', danger: '#cc0000', success: '#228822', love: '#ff4500',
                title: '#0000ff', read: '#551a8b', meta: '#888888', rank: '#c6c6c6', user: '#336699', tagBg: '#f5f5f5', tagBorder: '#dedede', tagText: '#545452',
                tabBg: '#eff7ff', tabBorder: '#5f99cf', tabActive: '#ff4500', opBg: '#fafafa', opBorder: '#336699', thread: '#ddddff', link: '#336699', headerBorder: '#5f99cf' },
            dark: { primary: '#d7dadc', secondary: '#1a1a1b', tertiary: '#4fbcff', quaternary: '#ff4500', header: '#1e3348', headerText: '#cee3f8', highlight: '#5c4f00', danger: '#ff585b', success: '#46d160', love: '#ff4500',
                title: '#4fbcff', read: '#c58af9', meta: '#818384', rank: '#5c5c5e', user: '#4fbcff', tagBg: '#272729', tagBorder: '#3a3b3c', tagText: '#c8cbcd',
                tabBg: '#232324', tabBorder: '#343536', tabActive: '#ff8b60', opBg: '#23283a', opBorder: '#3d5a80', thread: '#343536', link: '#4fbcff', headerBorder: '#343536' },
        },
        lobsters: {
            light: { primary: '#333333', secondary: '#fefefe', tertiary: '#1c59d1', quaternary: '#ac130d', header: '#fefefe', headerText: '#333333', highlight: '#fffcd7', danger: '#8b0000', success: '#008000', love: '#ac130d',
                title: '#1c59d1', read: '#5f86d4', meta: '#868686', rank: '#bbbbbb', user: '#6081bd', tagBg: '#fffcd7', tagBorder: '#d5d458', tagText: '#434343',
                tabBg: 'transparent', tabBorder: '#e2e2e2', tabActive: '#333333', opBg: '#ffffff', opBorder: '#cccccc', thread: '#e2e2e2', link: '#1c59d1', headerBorder: '#e2e2e2' },
            dark: { primary: '#dedede', secondary: '#0c0c0c', tertiary: '#8ab1ff', quaternary: '#cf3631', header: '#0c0c0c', headerText: '#dedede', highlight: '#3d350b', danger: '#be2d2d', success: '#2ab42a', love: '#cf3631',
                title: '#8ab1ff', read: '#4f8aff', meta: '#a0a0a0', rank: '#505050', user: '#5070b1', tagBg: '#3b320d', tagBorder: '#665501', tagText: '#dedede',
                tabBg: 'transparent', tabBorder: '#303030', tabActive: '#dedede', opBg: '#141414', opBorder: '#303030', thread: '#303030', link: '#8ab1ff', headerBorder: '#303030' },
        },
        hn: {
            light: { primary: '#000000', secondary: '#f6f6ef', tertiary: '#cc5200', quaternary: '#ff6600', header: '#ff6600', headerText: '#000000', highlight: '#ffffaa', danger: '#cc0000', success: '#2a7a2a', love: '#ff6600',
                title: '#000000', read: '#828282', meta: '#828282', rank: '#828282', user: '#828282', tagBg: 'transparent', tagBorder: 'transparent', tagText: '#828282',
                tabBg: 'transparent', tabBorder: 'transparent', tabActive: '#ff6600', opBg: 'transparent', opBorder: 'transparent', thread: '#e0e0d6', link: '#000000', headerBorder: '#ff6600' },
            dark: { primary: '#dcdcdc', secondary: '#1d1d1b', tertiary: '#ff8533', quaternary: '#ff6600', header: '#cc5200', headerText: '#000000', highlight: '#4d4500', danger: '#ff6b6b', success: '#5cc45c', love: '#ff6600',
                title: '#e8e8e8', read: '#8a8a8a', meta: '#8f8f8f', rank: '#8f8f8f', user: '#a0a0a0', tagBg: 'transparent', tagBorder: 'transparent', tagText: '#8f8f8f',
                tabBg: 'transparent', tabBorder: 'transparent', tabActive: '#ff8533', opBg: 'transparent', opBorder: 'transparent', thread: '#33332f', link: '#dcdcdc', headerBorder: '#cc5200' },
        },
    };

    const CJK = '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei",sans-serif';
    const FONTS = {
        // A Latin fallback comes before the CJK fonts so Linux machines without
        // Verdana or Helvetica don't render Latin punctuation full-width.
        reddit: 'verdana,arial,helvetica,"DejaVu Sans","Liberation Sans",' + CJK,
        lobsters: '"helvetica neue",arial,"Liberation Sans","DejaVu Sans",' + CJK,
        hn: 'Verdana,Geneva,"DejaVu Sans",Arial,"Liberation Sans",' + CJK,
    };
    const RADIUS = { reddit: '3px', lobsters: '3px', hn: '0px' };

    // Discourse's color-scheme variables, derived from the base colors the
    // way Discourse derives them (blends of primary over secondary, etc.).
    function discourseVars(b, dark) {
        const p = b.primary, s = b.secondary, t = b.tertiary;
        const pm = (k) => mix(p, s, k);
        const tm = (k) => mix(t, s, k);
        const v = {
            '--primary': p, '--secondary': s, '--tertiary': t, '--quaternary': b.quaternary,
            '--header_background': b.header, '--header_primary': b.headerText,
            '--highlight': b.highlight, '--danger': b.danger, '--success': b.success, '--love': b.love,
            '--primary-rgb': rgbList(p), '--secondary-rgb': rgbList(s), '--tertiary-rgb': rgbList(t),
            '--header_background-rgb': rgbList(b.header), '--highlight-rgb': rgbList(b.highlight), '--success-rgb': rgbList(b.success),
            '--primary-very-low': pm(0.03), '--primary-low': pm(0.1), '--primary-low-mid': pm(0.3), '--primary-medium': pm(0.5),
            '--primary-high': pm(0.7), '--primary-very-high': pm(0.85),
            '--primary-low-rgb': rgbList(pm(0.1)), '--primary-very-low-rgb': rgbList(pm(0.03)),
            '--primary-50': pm(0.03), '--primary-100': pm(0.06), '--primary-200': pm(0.1), '--primary-300': pm(0.2), '--primary-400': pm(0.3),
            '--primary-500': pm(0.4), '--primary-600': pm(0.5), '--primary-700': pm(0.6), '--primary-800': pm(0.7), '--primary-900': pm(0.85),
            '--secondary-low': mix(s, p, 0.3), '--secondary-medium': mix(s, p, 0.5), '--secondary-high': mix(s, p, 0.65), '--secondary-very-high': mix(s, p, 0.93),
            '--header_primary-low': mix(b.headerText, b.header, 0.08), '--header_primary-low-mid': mix(b.headerText, b.header, 0.25),
            '--header_primary-medium': mix(b.headerText, b.header, 0.45), '--header_primary-high': mix(b.headerText, b.header, 0.65),
            '--header_primary-very-high': mix(b.headerText, b.header, 0.85),
            '--tertiary-very-low': tm(0.07), '--tertiary-low': tm(0.12), '--tertiary-medium': tm(0.4), '--tertiary-high': tm(0.7),
            '--tertiary-hover': dark ? mix(t, '#ffffff', 0.8) : mix(t, '#000000', 0.8),
            '--tertiary-25': tm(0.04), '--tertiary-50': tm(0.07), '--tertiary-100': tm(0.09), '--tertiary-200': tm(0.1), '--tertiary-300': tm(0.12),
            '--tertiary-400': tm(0.2), '--tertiary-500': tm(0.3), '--tertiary-600': tm(0.4), '--tertiary-700': tm(0.5), '--tertiary-800': tm(0.6), '--tertiary-900': tm(0.7),
            '--quaternary-low': mix(b.quaternary, s, 0.25),
            '--highlight-bg': mix(b.highlight, s, 0.4), '--highlight-low': mix(b.highlight, s, 0.4), '--highlight-medium': mix(b.highlight, s, 0.7), '--highlight-high': mix(b.highlight, p, 0.6),
            '--danger-low': mix(b.danger, s, 0.12), '--danger-low-mid': mix(b.danger, s, 0.5), '--danger-medium': mix(b.danger, s, 0.8), '--danger-hover': mix(b.danger, dark ? '#ffffff' : '#000000', 0.8),
            '--success-very-low': mix(b.success, s, 0.08), '--success-low': mix(b.success, s, 0.2), '--success-medium': mix(b.success, s, 0.6), '--success-hover': mix(b.success, dark ? '#ffffff' : '#000000', 0.8),
            '--love-low': mix(b.love, s, 0.12),
            '--d-selected': tm(0.12), '--d-selected-hover': tm(0.16), '--d-hover': pm(0.06), '--d-selected-text-color': p,
            '--blend-primary-secondary-5': pm(0.05),
            '--primary-med-or-secondary-med': dark ? mix(s, p, 0.5) : pm(0.5),
            '--primary-med-or-secondary-high': dark ? mix(s, p, 0.65) : pm(0.5),
            '--primary-high-or-secondary-low': dark ? mix(s, p, 0.3) : pm(0.7),
            '--primary-low-mid-or-secondary-high': dark ? mix(s, p, 0.65) : pm(0.3),
            '--primary-low-mid-or-secondary-low': dark ? mix(s, p, 0.3) : pm(0.3),
            '--primary-or-primary-low-mid': dark ? pm(0.3) : p,
            '--highlight-low-or-medium': dark ? mix(b.highlight, s, 0.7) : mix(b.highlight, s, 0.4),
            '--tertiary-or-tertiary-low': dark ? tm(0.12) : t,
            '--tertiary-low-or-tertiary-high': dark ? tm(0.7) : tm(0.12),
            '--tertiary-med-or-tertiary': dark ? t : tm(0.4),
            '--secondary-or-primary': dark ? p : s,
            '--tertiary-or-white': dark ? '#ffffff' : t,
            '--d-link-color': b.link, '--title-color': b.title, '--title-color--read': b.read, '--title-color--header': b.headerText,
            '--content-border-color': pm(0.1), '--input-border-color': pm(0.3), '--table-border-color': pm(0.1),
            '--metadata-color': b.meta, '--excerpt-color': pm(0.7), '--mention-background-color': pm(0.1),
            '--d-badge-card-background-color': s,
            '--inline-code-bg': pm(0.06), '--hljs-bg': pm(0.06), '--hljs-comment': pm(0.45),
            '--hljs-attr': dark ? '#8ab4f8' : '#015692', '--hljs-attribute': dark ? '#d7a0e0' : '#803378',
            '--hljs-addition': dark ? '#7ccf8f' : '#2f6f44', '--hljs-deletion': dark ? '#ff8080' : '#c02d2e',
            '--hljs-keyword': dark ? '#8ab4f8' : '#015692', '--hljs-title': dark ? '#f0a35e' : '#b75501',
            '--hljs-name': dark ? '#f0a35e' : '#b75501', '--hljs-punctuation': pm(0.75),
            '--hljs-symbol': dark ? '#a5d36a' : '#54790d', '--hljs-variable': dark ? '#a5d36a' : '#54790d', '--hljs-string': dark ? '#a5d36a' : '#54790d',
            '--topic-timeline-border-color': tm(0.3), '--topic-timeline-handle-color': t,
            '--float-kit-arrow-stroke-color': pm(0.1), '--float-kit-arrow-fill-color': s,
            '--d-sidebar-background': s, '--d-content-background': s,
            '--d-nav-color': b.meta, '--d-nav-color--hover': b.title, '--d-nav-color--active': b.tabActive,
            '--chat-skeleton-animation-rgb': rgbList(pm(0.03)),
        };
        return v;
    }

    // Sidebar column colors. linux.do's sidebar did not follow the base palette in
    // light mode, so the sidebar gets its own explicit surface per theme.
    const SIDE = {
        reddit: { light: { bg: '#f5f9fd', border: '#cee3f8' }, dark: { bg: '#161617', border: '#343536' } },
        lobsters: { light: { bg: '#f5f5f5', border: '#e2e2e2' }, dark: { bg: '#141414', border: '#303030' } },
        hn: { light: { bg: '#efefe6', border: '#e0e0d6' }, dark: { bg: '#242422', border: '#33332f' } },
    };

    function lum(c) {
        const v = hex(c).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }
    function contrastOf(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    // White text on the accent when it reads, otherwise black.
    function onAccent(c) { return contrastOf('#ffffff', c) >= 4.5 ? '#ffffff' : '#000000'; }

    // Discourse sets many component variables from light-dark(), which picks the
    // stock dark value whenever color-scheme is dark. Set the ones we care about
    // explicitly, for the root and again on the elements that use them.
    function componentVars(theme, mode, b) {
        const side = SIDE[theme][mode];
        const dark = mode === 'dark';
        const bg = side.bg, p = b.primary, t = b.tertiary;
        const link = mix(p, bg, 0.85), faint = mix(p, bg, 0.6);
        const active = mix(t, bg, 0.16), hover = mix(p, bg, 0.07), press = mix(p, bg, 0.12);
        const on = onAccent(t);
        const hoverAccent = dark ? mix(t, '#ffffff', 0.85) : mix(t, '#000000', 0.85);
        return {
            '--ldt-side-bg': bg, '--ldt-side-border': side.border, '--ldt-side-link': link, '--ldt-side-active-bg': active,
            '--ldt-on-accent': on,
            '--d-sidebar-background': bg, '--d-sidebar-border-color': side.border, '--d-sidebar-section-border-color': side.border,
            '--d-sidebar-footer-fade': bg,
            '--d-sidebar-link-color': link, '--d-sidebar-link-icon-color': link, '--d-sidebar-link-badge-color': faint,
            '--d-sidebar-header-color': faint, '--d-sidebar-header-icon-color': faint, '--d-sidebar-suffix-color': faint,
            '--d-sidebar-prefix-color': link, '--d-sidebar-prefix-background': press,
            '--d-sidebar-active-background': active, '--d-sidebar-active-color': p, '--d-sidebar-active-icon-color': t,
            '--d-sidebar-active-prefix-background': press, '--d-sidebar-active-suffix-color': faint,
            '--d-sidebar-highlight-background': active, '--d-sidebar-highlight-color': p, '--d-sidebar-highlight-hover-background': press,
            '--d-sidebar-highlight-prefix-background': press, '--d-sidebar-highlight-prefix-color': link, '--d-sidebar-highlight-hover-icon': link,
            '--d-sidebar-row-hover-background': hover,
            '--d-button-primary-bg-color': t, '--d-button-primary-bg-color--hover': hoverAccent,
            '--d-button-primary-text-color': on, '--d-button-primary-text-color--hover': on,
            '--d-button-primary-icon-color': on, '--d-button-primary-icon-color--hover': on,
            '--d-button-primary-border': '1px solid transparent', '--d-button-primary-border--hover': '1px solid transparent',
            '--topic-timeline-handle-color': t, '--topic-timeline-border-color': mix(t, b.secondary, 0.35),
        };
    }

    function themeVars(theme, b) {
        return {
            '--ldt-title': b.title, '--ldt-read': b.read, '--ldt-meta': b.meta, '--ldt-rank': b.rank, '--ldt-user': b.user,
            '--ldt-tag-bg': b.tagBg, '--ldt-tag-border': b.tagBorder, '--ldt-tag-text': b.tagText,
            '--ldt-tab-bg': b.tabBg, '--ldt-tab-border': b.tabBorder, '--ldt-tab-active': b.tabActive,
            '--ldt-op-bg': b.opBg, '--ldt-op-border': b.opBorder, '--ldt-thread': b.thread, '--ldt-header-border': b.headerBorder,
            '--ldt-link': b.link, '--ldt-header-bg': b.header, '--ldt-surface': b.secondary,
            '--font-family': FONTS[theme], '--heading-font-family': FONTS[theme],
            '--d-border-radius': RADIUS[theme], '--d-border-radius-large': RADIUS[theme], '--d-button-border-radius': RADIUS[theme],
            '--d-input-border-radius': RADIUS[theme], '--d-nav-pill-border-radius': RADIUS[theme],
        };
    }

    function block(selector, vars) {
        return selector + '{' + Object.keys(vars).map((k) => k + ':' + vars[k] + ' !important;').join('') + '}';
    }

    // Elements that Discourse (or linux.do's own theme) may scope these variables on.
    const VAR_SCOPES = [
        '.sidebar-wrapper', '.sidebar-container', '.sidebar-footer-wrapper', '.sidebar-sections', '.sidebar-section-wrapper',
        '.d-header', '.d-header-wrap', '.btn', '.auth-buttons', '.show-more', '.alert',
        '.timeline-container', '.topic-timeline', '.timeline-scrollarea', '.timeline-scroller', '.timeline-handle',
    ];

    function paletteCss() {
        let out = '';
        for (const theme of THEMES) {
            for (const mode of ['light', 'dark']) {
                const b = BASE[theme][mode];
                const root = 'html.ldt-on.ldt-' + theme + '.ldt-' + mode;
                const comp = componentVars(theme, mode, b);
                const vars = Object.assign({}, discourseVars(b, mode === 'dark'), themeVars(theme, b), comp);
                out += block(root, vars) + '\n';
                out += root + '{color-scheme:' + mode + ';}\n';
                out += block(VAR_SCOPES.map((t) => root + ' ' + t).join(','), comp) + '\n';
            }
        }
        return out;
    }

    /* ---------- layout and typography ---------- */
    // All rules only restyle (color, font, border, spacing). Nothing is hidden.

    const COMMON_CSS = `
html.ldt-on, html.ldt-on body { background-color: var(--secondary); }
html.ldt-on body, html.ldt-on input, html.ldt-on textarea, html.ldt-on button, html.ldt-on select { font-family: var(--font-family); }
html.ldt-on .d-header { background-color: var(--header_background); box-shadow: 0 1px 0 var(--ldt-header-border); }
html.ldt-on .topic-list .main-link a.title { color: var(--title-color); }
html.ldt-on .topic-list .topic-list-item.visited .main-link a.title,
html.ldt-on .topic-list .main-link a.title.visited,
html.ldt-on .topic-list .main-link a.title:visited { color: var(--title-color--read); }
html.ldt-on .topic-list .link-bottom-line, html.ldt-on .topic-list .topic-excerpt { color: var(--ldt-meta); }
html.ldt-on .topic-list td.num, html.ldt-on .topic-list td.activity, html.ldt-on .topic-list th { color: var(--ldt-meta); }
html.ldt-on .topic-list .num .number, html.ldt-on .topic-list td.activity a { color: inherit; }
html.ldt-on .discourse-tag { color: var(--ldt-tag-text); }
html.ldt-on .discourse-tag.box { background-color: var(--ldt-tag-bg); border: 1px solid var(--ldt-tag-border); }
html.ldt-on .topic-meta-data .names a, html.ldt-on .topic-meta-data .names .username a { color: var(--ldt-user); }
html.ldt-on .topic-meta-data .post-infos, html.ldt-on .topic-meta-data .post-date { color: var(--ldt-meta); }
html.ldt-on .cooked a:not(.mention):not(.hashtag-cooked):not(.lightbox):not(.badge-category__wrapper) { color: var(--ldt-link); }
html.ldt-on .cooked { line-height: 1.6; }
html.ldt-on .embedded-posts { border-left: 2px solid var(--ldt-thread); }
html.ldt-on #reply-control { border-top: 2px solid var(--ldt-header-border); }
/* Sidebar: explicit surfaces, links, hover and active states. */
html.ldt-on .sidebar-wrapper, html.ldt-on .sidebar-container, html.ldt-on .sidebar-footer-wrapper, html.ldt-on .sidebar-footer-container {
    background-color: var(--ldt-side-bg) !important;
}
html.ldt-on .sidebar-wrapper { box-shadow: inset -1px 0 0 var(--ldt-side-border); }
html.ldt-on .sidebar-section-header, html.ldt-on .sidebar-section-header-text, html.ldt-on .sidebar-section-header .d-icon { color: var(--d-sidebar-header-color) !important; }
html.ldt-on .sidebar-section-link, html.ldt-on .sidebar-section-link-content-text, html.ldt-on .sidebar-section-link .sidebar-section-link-prefix.icon,
html.ldt-on .sidebar-section-link-prefix .d-icon { color: var(--ldt-side-link) !important; }
html.ldt-on .sidebar-section-link:hover, html.ldt-on .sidebar-section-link:focus-visible { background-color: var(--d-sidebar-row-hover-background) !important; }
html.ldt-on .sidebar-section-link.active, html.ldt-on .sidebar-section-link.sidebar-row--selected,
html.ldt-on .sidebar-section-link[aria-current="page"] { background-color: var(--ldt-side-active-bg) !important; color: var(--primary) !important; font-weight: bold; }
html.ldt-on .sidebar-section-link.active .sidebar-section-link-content-text, html.ldt-on .sidebar-section-link[aria-current="page"] .sidebar-section-link-content-text { color: var(--primary) !important; }
html.ldt-on .sidebar-section-link.active .d-icon, html.ldt-on .sidebar-section-link[aria-current="page"] .d-icon { color: var(--tertiary) !important; }
html.ldt-on .sidebar-footer-wrapper .d-icon, html.ldt-on .sidebar-footer-actions .btn { color: var(--ldt-side-link); }

/* Primary buttons (header Log In / Sign Up, composer Reply, ...). */
html.ldt-on .btn-primary, html.ldt-on .btn.btn-primary, html.ldt-on .login-button, html.ldt-on .sign-up-button {
    background-color: var(--tertiary) !important; color: var(--ldt-on-accent) !important; border-color: transparent !important;
}
html.ldt-on .btn-primary:hover, html.ldt-on .btn-primary:focus-visible, html.ldt-on .login-button:hover, html.ldt-on .sign-up-button:hover {
    background-color: var(--tertiary-hover) !important; color: var(--ldt-on-accent) !important;
}
html.ldt-on .btn-primary .d-icon, html.ldt-on .btn-primary .d-button-label, html.ldt-on .login-button .d-icon, html.ldt-on .sign-up-button .d-icon { color: var(--ldt-on-accent) !important; }

/* "See N new or updated topics" pill and clickable info alerts. */
html.ldt-on .show-more .alert, html.ldt-on .show-more .alert.alert-info, html.ldt-on .show-mores .alert-info, html.ldt-on .alert.alert-info.clickable {
    background-color: var(--tertiary-low) !important; color: var(--primary) !important; border: 1px solid var(--tertiary) !important;
}
html.ldt-on .show-more .alert a, html.ldt-on .show-more .alert .d-icon, html.ldt-on .show-mores .alert-info a { color: var(--primary) !important; }

/* Topic timeline handle and rail. */
html.ldt-on .timeline-container .topic-timeline .timeline-handle { background-color: var(--tertiary) !important; }
html.ldt-on .timeline-container .topic-timeline .timeline-scrollarea { border-color: var(--topic-timeline-border-color); }
html.ldt-on .timeline-container .topic-timeline .timeline-scroller { border-color: var(--tertiary); }
html.ldt-on .timeline-container .topic-timeline .start-date, html.ldt-on .timeline-container .topic-timeline .now-date { color: var(--ldt-meta); }
html.ldt-on .search-highlight { background-color: var(--highlight-medium); color: var(--primary); }
html.ldt-on .fps-result .search-link .topic-title { color: var(--title-color); }
html.ldt-on .fps-result .search-link:visited .topic-title { color: var(--title-color--read); }
`;

    const REDDIT_CSS = `
html.ldt-on.ldt-reddit .d-header { border-bottom: 1px solid var(--ldt-header-border); }
html.ldt-on.ldt-reddit #navigation-bar { border-bottom: 1px solid var(--ldt-tab-border); gap: 2px; }
html.ldt-on.ldt-reddit #navigation-bar > li > a {
    background: var(--ldt-tab-bg); color: var(--tertiary); font-weight: bold; font-size: 0.9em;
    border: 1px solid transparent; border-bottom: 0; border-radius: 3px 3px 0 0; padding: 0.3em 0.7em; min-height: 0;
}
html.ldt-on.ldt-reddit #navigation-bar > li > a.active { background: var(--secondary); color: var(--ldt-tab-active); border-color: var(--ldt-tab-border); }
html.ldt-on.ldt-reddit .topic-list .main-link a.title { font-size: 1.07em; font-weight: normal; }
html.ldt-on.ldt-reddit .topic-list .link-bottom-line,
html.ldt-on.ldt-reddit .topic-list .topic-excerpt { font-size: 0.85em; }
html.ldt-on.ldt-reddit .topic-list .badge-category__name { color: var(--tertiary); }
html.ldt-on.ldt-reddit .topic-list td.num, html.ldt-on.ldt-reddit .topic-list td.activity { font-size: 0.85em; }
html.ldt-on.ldt-reddit .topic-list .topic-list-item { border-bottom: 1px solid var(--primary-very-low); }
html.ldt-on.ldt-reddit .discourse-tag {
    background-color: var(--ldt-tag-bg); border: 1px solid var(--ldt-tag-border); border-radius: 2px;
    padding: 0 0.35em; font-size: 0.8em; line-height: 1.5;
}
html.ldt-on.ldt-reddit .discourse-tag::before { color: var(--ldt-tag-text); }
html.ldt-on.ldt-reddit #topic-title h1, html.ldt-on.ldt-reddit #topic-title .fancy-title { color: var(--title-color); font-weight: normal; }
html.ldt-on.ldt-reddit .topic-meta-data .names a { font-weight: bold; }
html.ldt-on.ldt-reddit .topic-meta-data { font-size: 0.85em; }
html.ldt-on.ldt-reddit .topic-post .topic-body { border-top: 0; }
html.ldt-on.ldt-reddit #post_1 .regular .cooked {
    background: var(--ldt-op-bg); border: 1px solid var(--ldt-op-border); border-radius: 7px; padding: 5px 10px;
}
html.ldt-on.ldt-reddit .embedded-posts { border-left: 1px dotted var(--ldt-thread); }
html.ldt-on.ldt-reddit .post-controls .actions button,
html.ldt-on.ldt-reddit .post-controls .actions .btn { --d-post-control-text-color: var(--ldt-meta); --d-post-control-icon-color: var(--ldt-meta); font-weight: bold; }
`;

    const LOBSTERS_CSS = `
html.ldt-on.ldt-lobsters .d-header { border-bottom: 1px solid var(--ldt-header-border); box-shadow: none; }
html.ldt-on.ldt-lobsters #navigation-bar > li > a { background: transparent; color: var(--ldt-meta); padding: 0.3em 0.5em; min-height: 0; }
html.ldt-on.ldt-lobsters #navigation-bar > li > a:hover { color: var(--primary); }
html.ldt-on.ldt-lobsters #navigation-bar > li > a.active { color: var(--ldt-tab-active); font-weight: bold; background: transparent; }
html.ldt-on.ldt-lobsters .topic-list .main-link a.title { font-size: 1.05em; font-weight: normal; }
html.ldt-on.ldt-lobsters .topic-list .topic-list-item { border-bottom: 0; }
html.ldt-on.ldt-lobsters .topic-list .topic-list-item > td { padding-top: 0.45em; padding-bottom: 0.45em; }
html.ldt-on.ldt-lobsters .topic-list .link-bottom-line,
html.ldt-on.ldt-lobsters .topic-list .topic-excerpt { font-size: 0.85em; }
html.ldt-on.ldt-lobsters .topic-list td.num, html.ldt-on.ldt-lobsters .topic-list td.activity { font-size: 0.85em; }
html.ldt-on.ldt-lobsters .topic-list .badge-category__name { color: var(--ldt-meta); }
html.ldt-on.ldt-lobsters .discourse-tag {
    background-color: var(--ldt-tag-bg); border: 1px solid var(--ldt-tag-border); border-radius: 5px;
    color: var(--ldt-tag-text); padding: 0 0.4em; font-size: 0.75em; line-height: 1.5;
}
html.ldt-on.ldt-lobsters #topic-title h1, html.ldt-on.ldt-lobsters #topic-title .fancy-title { color: var(--title-color); font-weight: bold; }
html.ldt-on.ldt-lobsters .topic-meta-data { font-size: 0.85em; }
html.ldt-on.ldt-lobsters .topic-meta-data .names a { font-weight: normal; }
html.ldt-on.ldt-lobsters .topic-post .topic-body { border-top: 1px solid var(--primary-low); }
html.ldt-on.ldt-lobsters .embedded-posts { border-left: 1px solid var(--ldt-thread); }
html.ldt-on.ldt-lobsters .post-controls .actions button,
html.ldt-on.ldt-lobsters .post-controls .actions .btn { --d-post-control-text-color: var(--ldt-meta); --d-post-control-icon-color: var(--ldt-meta); }
`;

    const HN_CSS = `
html.ldt-on.ldt-hn .d-header { box-shadow: none; }
html.ldt-on.ldt-hn .d-header .d-header-icons .icon, html.ldt-on.ldt-hn .d-header .header-sidebar-toggle button { color: var(--header_primary); }
html.ldt-on.ldt-hn #navigation-bar { gap: 0; }
html.ldt-on.ldt-hn #navigation-bar > li + li::before { content: "|"; color: var(--ldt-meta); padding: 0 0.15em; align-self: center; }
html.ldt-on.ldt-hn #navigation-bar > li > a { background: transparent; color: var(--primary); padding: 0.25em 0.4em; min-height: 0; font-size: 0.95em; }
html.ldt-on.ldt-hn #navigation-bar > li > a.active { color: var(--ldt-tab-active); font-weight: bold; background: transparent; }
html.ldt-on.ldt-hn .topic-list .main-link a.title { font-size: 1.07em; font-weight: normal; }
html.ldt-on.ldt-hn .topic-list .topic-list-item { border-bottom: 0; background: transparent; }
html.ldt-on.ldt-hn .topic-list .topic-list-item > td { padding-top: 0.3em; padding-bottom: 0.3em; }
html.ldt-on.ldt-hn .topic-list .link-bottom-line,
html.ldt-on.ldt-hn .topic-list .topic-excerpt { font-size: 0.8em; }
html.ldt-on.ldt-hn .topic-list td.num, html.ldt-on.ldt-hn .topic-list td.activity, html.ldt-on.ldt-hn .topic-list th { font-size: 0.8em; }
html.ldt-on.ldt-hn .topic-list .badge-category__name { color: var(--ldt-meta); }
html.ldt-on.ldt-hn .discourse-tag { background: transparent; border: 0; color: var(--ldt-tag-text); font-size: 0.8em; padding: 0; }
html.ldt-on.ldt-hn #topic-title h1, html.ldt-on.ldt-hn #topic-title .fancy-title { color: var(--title-color); font-weight: normal; }
html.ldt-on.ldt-hn .topic-meta-data { font-size: 0.8em; }
html.ldt-on.ldt-hn .topic-meta-data .names a { font-weight: normal; }
html.ldt-on.ldt-hn .topic-post .topic-body { border-top: 0; }
html.ldt-on.ldt-hn .cooked a:not(.mention):not(.hashtag-cooked):not(.lightbox):not(.badge-category__wrapper) { text-decoration: underline; }
html.ldt-on.ldt-hn .embedded-posts { border-left: 1px solid var(--ldt-thread); }
html.ldt-on.ldt-hn .post-controls .actions button,
html.ldt-on.ldt-hn .post-controls .actions .btn { --d-post-control-text-color: var(--ldt-meta); --d-post-control-icon-color: var(--ldt-meta); }
`;

    // Rank numbers in the desktop topic list (reddit and HN). CSS counters keep
    // counting as infinite scroll appends rows; no DOM is added.
    const RANK_CSS = ['reddit', 'hn'].map((t) => `
html.ldt-on.ldt-${t}.desktop-view .topic-list tbody { counter-reset: ldt-rank; }
html.ldt-on.ldt-${t}.desktop-view .topic-list .topic-list-item { counter-increment: ldt-rank; }
html.ldt-on.ldt-${t}.desktop-view .topic-list .topic-list-item > td.main-link { position: relative; padding-left: 2.9em; }
html.ldt-on.ldt-${t}.desktop-view .topic-list .topic-list-item > td.main-link::before {
    content: counter(ldt-rank) "."; position: absolute; left: 0; top: 0.8em; width: 2.4em; text-align: right;
    color: var(--ldt-rank); font-size: ${t === 'reddit' ? '1.05em' : '0.95em'}; font-weight: normal;
}
html.ldt-on.ldt-${t}.desktop-view .topic-list .topic-list-header th.default { padding-left: 2.9em; }
`).join('');

    // The switcher chip is not part of any theme, so it is styled even when Off.
    const CHIP_CSS = `
#ldt-chip { position: fixed; right: 10px; bottom: 10px; z-index: 350; font: 12px/1.4 system-ui, sans-serif; }
#ldt-chip .ldt-chip-btn { all: unset; box-sizing: border-box; cursor: pointer; padding: 2px 8px; border-radius: 10px;
    background: rgba(127,127,127,.16); color: inherit; opacity: .55; border: 1px solid rgba(127,127,127,.35); }
#ldt-chip .ldt-chip-btn:hover, #ldt-chip .ldt-chip-btn:focus-visible { opacity: 1; }
#ldt-chip .ldt-panel { position: absolute; right: 0; bottom: 28px; min-width: 190px; padding: 6px; border-radius: 6px;
    background: Canvas; color: CanvasText; border: 1px solid rgba(127,127,127,.4); box-shadow: 0 4px 16px rgba(0,0,0,.2); }
#ldt-chip .ldt-panel .ldt-group { padding: 2px 0; }
#ldt-chip .ldt-panel .ldt-group + .ldt-group { border-top: 1px solid rgba(127,127,127,.3); margin-top: 4px; padding-top: 6px; }
#ldt-chip .ldt-panel button { all: unset; box-sizing: border-box; display: block; width: 100%; cursor: pointer; padding: 3px 8px; border-radius: 4px; }
#ldt-chip .ldt-panel button:hover, #ldt-chip .ldt-panel button:focus-visible { background: rgba(127,127,127,.2); }
#ldt-chip .ldt-panel button[aria-checked="true"] { font-weight: bold; }
#ldt-chip .ldt-panel button[aria-checked="true"]::before { content: "\\2713  "; }
#ldt-chip .ldt-hint { opacity: .7; padding: 4px 8px 0; font-size: 11px; }
`;

    function fullCss() {
        return '/* linux-do-themes ' + VERSION + ' */\n' + paletteCss() + COMMON_CSS + REDDIT_CSS + LOBSTERS_CSS + HN_CSS + RANK_CSS + CHIP_CSS;
    }

    /* ---------- applying ---------- */

    const STYLE_ID = 'ldt-style';
    let styleEl = null;

    function ensureStyle() {
        if (!styleEl) styleEl = document.getElementById(STYLE_ID);
        if (!styleEl) {
            // GM_addStyle also works under a strict Content-Security-Policy.
            if (typeof GM_addStyle === 'function') {
                try { styleEl = GM_addStyle(fullCss()) || null; } catch (e) { styleEl = null; }
            }
            if (!styleEl || !styleEl.nodeType) {
                styleEl = document.createElement('style');
                styleEl.textContent = fullCss();
            }
            styleEl.id = STYLE_ID;
        }
        // Keep it in <head> (it may start on <html> at document-start).
        const parent = document.head || document.documentElement;
        if (styleEl.parentNode !== parent) parent.appendChild(styleEl);
    }

    // "auto" follows the color scheme linux.do itself is showing, which it
    // reports through its --scheme-type variable (this script never sets it).
    function siteIsDark() {
        try {
            const v = getComputedStyle(document.documentElement).getPropertyValue('--scheme-type').trim();
            if (v === 'dark') return true;
            if (v === 'light') return false;
        } catch (e) { /* not ready */ }
        try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
    }

    function resolvedMode() {
        const m = store.mode;
        if (m === 'light' || m === 'dark') return m;
        return siteIsDark() ? 'dark' : 'light';
    }

    function wantedClasses() {
        const theme = store.theme;
        if (theme === 'off') return [];
        return ['ldt-on', 'ldt-' + theme, 'ldt-' + resolvedMode()];
    }

    function apply() {
        ensureStyle();
        const cl = document.documentElement.classList;
        const want = wantedClasses();
        for (const c of ROOT_CLASSES) {
            const on = want.includes(c);
            if (cl.contains(c) !== on) cl.toggle(c, on);
        }
        renderChip();
    }

    let scheduled = false;
    function schedule() {
        if (scheduled) return;
        scheduled = true;
        Promise.resolve().then(() => { scheduled = false; apply(); });
    }

    /* ---------- switching ---------- */

    function setTheme(t) { store.theme = t; apply(); refreshMenu(); }
    function setMode(m) { store.mode = m; apply(); refreshMenu(); }
    function cycleTheme() { const i = CHOICES.indexOf(store.theme); setTheme(CHOICES[(i + 1) % CHOICES.length]); }
    function cycleMode() { const i = MODES.indexOf(store.mode); setMode(MODES[(i + 1) % MODES.length]); }

    let menuIds = [];
    function refreshMenu() {
        if (typeof GM_registerMenuCommand !== 'function') return;
        if (typeof GM_unregisterMenuCommand === 'function') {
            for (const id of menuIds) { try { GM_unregisterMenuCommand(id); } catch (e) { /* ignore */ } }
        } else if (menuIds.length) {
            return; // cannot relabel; the existing commands still work
        }
        menuIds = [];
        const add = (label, fn) => { try { menuIds.push(GM_registerMenuCommand(label, fn)); } catch (e) { /* ignore */ } };
        const theme = store.theme, mode = store.mode;
        for (const t of CHOICES) add((t === theme ? '✓ ' : '   ') + 'Theme: ' + LABELS[t], () => setTheme(t));
        for (const m of MODES) add((m === mode ? '✓ ' : '   ') + 'Mode: ' + MODE_LABELS[m], () => setMode(m));
        add((store.chip ? 'Hide' : 'Show') + ' the switcher chip', () => { store.chip = !store.chip; apply(); refreshMenu(); });
    }

    function isEditable(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.isContentEditable) return true;
        const tag = el.tagName;
        if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
        if (tag === 'INPUT') {
            const type = (el.getAttribute('type') || 'text').toLowerCase();
            return !['button', 'checkbox', 'radio', 'submit', 'reset', 'image', 'range', 'color', 'file'].includes(type);
        }
        return !!(el.closest && el.closest('[contenteditable=""],[contenteditable="true"],.d-editor-input,.ProseMirror'));
    }

    // Alt+Shift+K cycles themes (including Off); Alt+Shift+N cycles Auto/Light/Dark.
    // Ignored while typing, so the composer, search and IME input are untouched.
    // (Alt+Shift+L belongs to Readable Theme, which also runs on every site.)
    function onKeydown(e) {
        if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.isComposing) return;
        if (e.code !== 'KeyK' && e.code !== 'KeyN') return;
        if (isEditable(e.target) || isEditable(document.activeElement)) return;
        e.preventDefault();
        if (e.code === 'KeyK') cycleTheme(); else cycleMode();
    }

    /* ---------- switcher chip ---------- */

    let chipEl = null;
    function buildChip() {
        const root = document.createElement('div');
        root.id = 'ldt-chip';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ldt-chip-btn';
        btn.setAttribute('aria-haspopup', 'true');
        btn.setAttribute('aria-expanded', 'false');
        const panel = document.createElement('div');
        panel.className = 'ldt-panel';
        panel.setAttribute('role', 'menu');
        panel.hidden = true;
        const group = (items, current, onPick) => {
            const g = document.createElement('div');
            g.className = 'ldt-group';
            for (const [value, label] of items) {
                const b = document.createElement('button');
                b.type = 'button';
                b.setAttribute('role', 'menuitemradio');
                b.dataset.value = value;
                b.textContent = label;
                b.addEventListener('click', (ev) => { ev.stopPropagation(); onPick(value); });
                g.appendChild(b);
            }
            g.dataset.kind = current;
            return g;
        };
        panel.appendChild(group(CHOICES.map((t) => [t, LABELS[t]]), 'theme', setTheme));
        panel.appendChild(group(MODES.map((m) => [m, MODE_LABELS[m]]), 'mode', setMode));
        const hint = document.createElement('div');
        hint.className = 'ldt-hint';
        hint.textContent = 'Alt+Shift+K theme · Alt+Shift+N light/dark';
        panel.appendChild(hint);
        btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            panel.hidden = !panel.hidden;
            btn.setAttribute('aria-expanded', String(!panel.hidden));
        });
        document.addEventListener('click', (ev) => {
            if (!panel.hidden && !root.contains(ev.target)) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
        }, true);
        root.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape' && !panel.hidden) {
                ev.stopPropagation();
                panel.hidden = true;
                btn.setAttribute('aria-expanded', 'false');
                btn.focus();
            }
        });
        root.appendChild(panel);
        root.appendChild(btn);
        return root;
    }

    function renderChip() {
        if (!document.body) return;
        if (!store.chip) {
            if (chipEl && chipEl.isConnected) chipEl.remove(); // our own node only
            return;
        }
        if (!chipEl) chipEl = buildChip();
        if (!chipEl.isConnected) document.body.appendChild(chipEl);
        const theme = store.theme, mode = store.mode;
        const btn = chipEl.querySelector('.ldt-chip-btn');
        const text = theme === 'off' ? 'theme: off' : SHORT[theme] + ' · ' + (mode === 'auto' ? 'auto' : mode);
        if (btn.textContent !== text) btn.textContent = text;
        btn.title = 'linux.do theme: ' + LABELS[theme] + ', ' + MODE_LABELS[mode];
        for (const g of chipEl.querySelectorAll('.ldt-group')) {
            const cur = g.dataset.kind === 'theme' ? theme : mode;
            for (const b of g.querySelectorAll('button')) {
                const on = String(b.dataset.value === cur);
                if (b.getAttribute('aria-checked') !== on) b.setAttribute('aria-checked', on);
            }
        }
    }

    /* ---------- watching the SPA ---------- */

    function watch() {
        // Discourse rewrites <html> classes and head stylesheets on some route
        // and color-scheme changes; put ours back and re-resolve auto mode.
        const mo = new MutationObserver(schedule);
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        const watchHead = () => { if (document.head) mo.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['media', 'href', 'disabled'] }); };
        const watchBody = () => { if (document.body) mo.observe(document.body, { childList: true }); };
        watchHead();
        watchBody();
        if (!document.head || !document.body) {
            const early = new MutationObserver(() => {
                if (document.head && document.body) { early.disconnect(); watchHead(); watchBody(); schedule(); }
            });
            early.observe(document.documentElement, { childList: true });
        }
        document.addEventListener('DOMContentLoaded', schedule);
        window.addEventListener('load', schedule);
        document.addEventListener('load', (e) => { if (e.target && e.target.tagName === 'LINK') schedule(); }, true);
        try {
            const mq = window.matchMedia('(prefers-color-scheme: dark)');
            if (mq.addEventListener) mq.addEventListener('change', schedule); else if (mq.addListener) mq.addListener(schedule);
        } catch (e) { /* no matchMedia */ }
    }

    function boot() {
        apply();
        refreshMenu();
        watch();
        window.addEventListener('keydown', onKeydown, true);
    }

    if (globalThis.__LDT_TEST) {
        globalThis.__ldt = { componentVars, onAccent, SIDE, boot, apply, store, fullCss, paletteCss, discourseVars, BASE, THEMES, CHOICES, MODES, cycleTheme, cycleMode, setTheme, setMode, isEditable, VERSION };
    } else if (document.documentElement) {
        boot();
    } else {
        // At document-start the <html> element may not exist yet.
        const wait = new MutationObserver(() => {
            if (document.documentElement) { wait.disconnect(); boot(); }
        });
        wait.observe(document, { childList: true });
    }
})();
