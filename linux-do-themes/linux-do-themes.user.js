// ==UserScript==
// @name         linux.do themes: old.reddit, lobste.rs, Hacker News
// @namespace    https://github.com/aromaw/browser-scripts
// @version      0.2.3
// @description  Rebuild linux.do (Discourse) as old.reddit, lobste.rs or Hacker News, in light or dark; the stock page is one keystroke away.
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
// @grant        unsafeWindow
// ==/UserScript==

/*
 * Two layers, both removable at any time:
 *
 * 1. Rebuilt view (0.2.0). On the routes it knows (topic lists, categories,
 *    category and tag pages, topics, search, user summary) the page is covered
 *    by #ldd-root, a fresh old.reddit / lobste.rs / Hacker News view fed by
 *    Discourse's own same-origin JSON endpoints. The Ember app keeps running
 *    underneath, covered and not removed, so the composer, modals, menus and
 *    every route that is not rebuilt (admin, preferences, messages, ...) are
 *    the stock ones. Writing actions (reply, quote, like, bookmark, flag, edit,
 *    new topic, login) click the stock controls; nothing is ever posted by
 *    this script itself. Press ` (backtick) or click "native view" to see the
 *    stock page again instantly; the URLs are identical, so deep links work
 *    both ways.
 * 2. Recolour (0.1.x). Everything else, and the stock page when the rebuilt
 *    view is off, keeps the theme through Discourse's colour variables.
 */
(function () {
    'use strict';

    const VERSION = '0.2.3';
    const THEMES = ['reddit', 'lobsters', 'hn'];
    const CHOICES = THEMES.concat(['off']);
    const MODES = ['auto', 'light', 'dark'];
    const LABELS = { reddit: 'old.reddit', lobsters: 'lobste.rs', hn: 'Hacker News', off: 'Off (stock linux.do)' };
    const SHORT = { reddit: 'reddit', lobsters: 'lobsters', hn: 'HN', off: 'off' };
    const MODE_LABELS = { auto: 'Auto (follow linux.do)', light: 'Light', dark: 'Dark' };
    const KEYS = { theme: 'ldt_theme', mode: 'ldt_mode', chip: 'ldt_chip', on: 'ldt_on', autopage: 'ldt_autopage' };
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
        get on() { return gmGet(KEYS.on, true) !== false; },
        set on(v) { gmSet(KEYS.on, !!v); },
        get autopage() { return gmGet(KEYS.autopage, true) !== false; },
        set autopage(v) { gmSet(KEYS.autopage, !!v); },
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
                title: '#ececec', read: '#a8a8a0', meta: '#b8b8b0', rank: '#b8b8b0', user: '#c4c4bc', tagBg: 'transparent', tagBorder: 'transparent', tagText: '#b8b8b0',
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
    const DD_STYLE_ID = 'ldd-style';
    const styleEls = {};

    function ensureSheet(id, cssText) {
        let el = styleEls[id] || document.getElementById(id);
        if (!el) {
            // GM_addStyle also works under a strict Content-Security-Policy.
            if (typeof GM_addStyle === 'function') {
                try { el = GM_addStyle(cssText) || null; } catch (e) { el = null; }
            }
            if (!el || !el.nodeType) {
                el = document.createElement('style');
                el.textContent = cssText;
            }
            el.id = id;
        }
        styleEls[id] = el;
        // Keep it in <head> (it may start on <html> at document-start).
        const parent = document.head || document.documentElement;
        if (el.parentNode !== parent) parent.appendChild(el);
    }
    function ensureStyle() {
        ensureSheet(STYLE_ID, fullCss());
        ensureSheet(DD_STYLE_ID, disguiseCss());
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
        if (!document || !document.documentElement) return;   // window closed (tests) or not ready
        ensureStyle();
        const cl = document.documentElement.classList;
        const want = wantedClasses();
        for (const c of ROOT_CLASSES) {
            const on = want.includes(c);
            if (cl.contains(c) !== on) cl.toggle(c, on);
        }
        applyDisguise();
        renderChip();
        checkMe();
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
        add((store.on ? 'Show the stock page (`)' : 'Show the rebuilt view (`)'), toggleView);
        add((store.autopage ? '✓ ' : '   ') + 'Auto-load more when scrolling', () => setAuto(!store.autopage));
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
        if (e.isComposing) return;
        if (e.key === 'Escape' && D.root && (q1('.ldd-lightbox', D.root) || (q1('.ldd-notif', D.root) && !q1('.ldd-notif', D.root).hidden))) {
            closeLightbox();
            const nb = q1('.ldd-notif', D.root);
            if (nb) nb.hidden = true;
            return;
        }
        if (!e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === '`' || e.code === 'Backquote') && store.theme !== 'off') {
            if (isEditable(e.target) || isEditable(document.activeElement)) return;
            e.preventDefault();
            e.stopPropagation();
            toggleView();
            return;
        }
        if (e.key === '/' && !e.altKey && !e.ctrlKey && !e.metaKey && disguiseWanted() && D.root) {
            if (isEditable(e.target) || isEditable(document.activeElement)) return;
            const inp = q1('.ldd-search input', D.root);
            if (inp) { e.preventDefault(); e.stopPropagation(); inp.focus(); inp.select(); }
            return;
        }
        if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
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
        panel.appendChild(group([['on', 'Rebuilt view'], ['off', 'Stock page  ( ` )']], 'view', (v) => { store.on = v === 'on'; D.failsafe = false; apply(); refreshMenu(); }));
        panel.appendChild(group([['on', 'Auto-load more'], ['off', 'Load more by click']], 'auto', (v) => setAuto(v === 'on')));
        const hint = document.createElement('div');
        hint.className = 'ldt-hint';
        hint.textContent = 'Alt+Shift+K theme · Alt+Shift+N light/dark · ` stock page';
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
        const viewTag = theme === 'off' ? '' : !store.on ? ' · stock' : D.failsafe ? ' · stock (view failed)' : isRebuilt(here()) ? '' : ' · stock page';
        const text = theme === 'off' ? 'theme: off' : SHORT[theme] + ' · ' + (mode === 'auto' ? 'auto' : mode) + viewTag;
        if (btn.textContent !== text) btn.textContent = text;
        const tip = 'linux.do theme: ' + LABELS[theme] + ', ' + MODE_LABELS[mode];
        if (btn.title !== tip) btn.title = tip;   // setting an attribute is a DOM mutation even when the value is the same
        for (const g of chipEl.querySelectorAll('.ldt-group')) {
            const cur = g.dataset.kind === 'theme' ? theme : g.dataset.kind === 'mode' ? mode : g.dataset.kind === 'auto' ? (store.autopage ? 'on' : 'off') : (store.on ? 'on' : 'off');
            for (const b of g.querySelectorAll('button')) {
                const on = String(b.dataset.value === cur);
                if (b.getAttribute('aria-checked') !== on) b.setAttribute('aria-checked', on);
            }
        }
    }

    /* ================================================================== *
     * Disguise: the page is replaced by a rebuilt old.reddit / lobste.rs / *
     * Hacker News view that is fed by Discourse's own JSON endpoints.     *
     * The native app keeps running underneath (covered, not removed), so  *
     * the composer, modals, menus and every route not rebuilt here still  *
     * work, and one keystroke (`) or click ("native view") reveals it.    *
     * ================================================================== */

    // Discourse's loader (require) lives in the page's own JS world.
    const pageWin = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
    const CFG = {
        gap: 300,        // minimum ms between two requests this script starts
        chunk: 20,       // posts per "load more" in a topic
        maxDepth: 12,    // reply nesting is drawn up to this depth, then stays flat
        guard: 15000,    // ms before a view that never rendered gives the page back
        poll: 400,       // ms between URL checks (SPA route changes)
        wait: 6000,      // ms to wait for a stock control to appear before giving up
    };
    // Timers (URL polling, the view-failed guard) are off under the test harness unless asked for.
    const LIVE = !globalThis.__LDT_TEST || !!globalThis.__LDT_LIVE;
    const D = {
        root: null, href: '', seq: 0, rendered: false, view: null, cool: 0,
        cache: new Map(), pre: null, site: null, me: undefined, scroll: new Map(),
        collapsed: new Set(), guard: 0, pop: false, toast: 0, lastAuto: 0,
    };

    /* ---------- small helpers ---------- */

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const num = (n) => {
        n = +n || 0;
        if (n < 1000) return String(n);
        return (n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, '') + 'k';
    };
    const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
    const UNITS = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
    function ago(iso) {
        const t = Date.parse(iso);
        if (!t) return '';
        const s = (Date.now() - t) / 1000;
        if (s < 60) return 'just now';
        for (const [sec, name] of UNITS) if (s >= sec) return plural(Math.floor(s / sec), name) + ' ago';
        return 'just now';
    }
    function when(iso) {
        let full = iso;
        try { full = new Date(iso).toLocaleString(); } catch (e) { /* keep iso */ }
        return '<time datetime="' + esc(iso) + '" title="' + esc(full) + '">' + esc(ago(iso)) + '</time>';
    }
    function avatarUrl(tpl, size) { return tpl ? String(tpl).replace('{size}', size) : ''; }
    const q1 = (sel, root) => (root || document).querySelector(sel);
    const qa = (sel, root) => Array.from((root || document).querySelectorAll(sel));

    /* ---------- routes (the disguised URLs are Discourse's own URLs) ---------- */

    const LIST_KEYS = ['latest', 'new', 'unread', 'unseen', 'top', 'hot', 'posted', 'read'];
    // Returns {kind: list|categories|topic|search|user|native, ...}. "native" means
    // this route is not rebuilt and the stock Discourse page is shown instead.
    function parseRoute(loc) {
        const path = (loc.pathname || '/').replace(/\/+$/, '') || '/';
        const search = loc.search || '';
        const qs = new URLSearchParams(search);
        let m;
        if (path === '/') return { kind: 'list', key: 'latest', json: '/latest.json' + search, path, search };
        if ((m = path.match(/^\/(latest|new|unread|unseen|top|hot|posted|read)$/))) {
            return { kind: 'list', key: m[1], json: path + '.json' + search, path, search, period: qs.get('period') };
        }
        if ((m = path.match(/^\/top\/(daily|weekly|monthly|quarterly|yearly|all)$/))) {
            return { kind: 'list', key: 'top', json: path + '.json' + search, path, search, period: m[1] };
        }
        if ((m = path.match(/^\/c\/((?:[^/]+\/)*[^/]+)\/(\d+)(?:\/l\/(latest|new|unread|top|hot|posted))?(?:\/(?:none|all))?$/))) {
            return { kind: 'list', key: m[3] || 'latest', cat: +m[2], catPath: m[1], json: path + '.json' + search, path, search, period: qs.get('period') };
        }
        // Newer Discourse puts the tag id in the URL (/tag/name/12). Tags with non-ASCII names get a
        // generated slug ("1461-tag"), and /tag/1461-tag.json is a 404, so when the URL has the id the
        // JSON request keeps it: /tag/<slug>/<id>[/l/<key>].json (the same form as the page URL).
        if ((m = path.match(/^\/tag\/([^/]+)(?:\/(\d+))?(?:\/l\/(latest|new|unread|top|hot))?$/))) {
            const idPart = m[2] ? '/' + m[2] : '';
            return { kind: 'list', key: m[3] || 'latest', tag: decodeURIComponent(m[1]), tagId: m[2] ? +m[2] : 0,
                json: '/tag/' + m[1] + idPart + (m[3] ? '/l/' + m[3] : '') + '.json' + search,
                path: '/tag/' + m[1] + (m[3] ? '/l/' + m[3] : ''), search, period: qs.get('period') };
        }
        if (path === '/categories') return { kind: 'categories', json: '/categories.json?include_subcategories=true', path, search };
        if (path === '/search') return { kind: 'search', q: (qs.get('q') || '').trim(), path, search };
        if (path.startsWith('/t/')) {
            const parts = path.split('/').slice(2);
            const digits = (s) => /^\d+$/.test(s || '');
            let slug = null, id, post = null;
            if (digits(parts[0]) && (parts.length === 1 || (parts.length === 2 && digits(parts[1])))) { id = +parts[0]; post = parts[1] ? +parts[1] : null; }
            else if (parts.length >= 2 && parts.length <= 3 && digits(parts[1]) && (parts.length === 2 || digits(parts[2]))) { slug = parts[0]; id = +parts[1]; post = parts[2] ? +parts[2] : null; }
            if (id) return { kind: 'topic', id, slug, post, path, search };
            return { kind: 'native', path };
        }
        if ((m = path.match(/^\/u\/([^/]+)(?:\/(summary|activity)(?:\/(topics|replies))?)?$/))) {
            const tab = m[2] === 'activity' ? (m[3] || 'topics') : 'summary';
            return { kind: 'user', name: decodeURIComponent(m[1]), tab, path, search };
        }
        return { kind: 'native', path };
    }
    const isRebuilt = (r) => r && r.kind !== 'native';
    const here = () => parseRoute(location);

    const topicPath = (t, post) => '/t/' + (t.slug || 'topic') + '/' + t.id + (post ? '/' + post : '');

    /* ---------- data: Discourse's JSON, same origin, paced ---------- */

    function httpErr(status, wait) {
        const e = new Error('HTTP ' + status);
        e.status = status;
        e.wait = wait || 0;
        return e;
    }
    let nextSlot = 0;
    // Every request this script starts goes through one pacing gate; repeated
    // reads within a minute come from a cache; a 429 pauses everything.
    async function jget(path, opts) {
        const o = opts || {};
        const hit = D.cache.get(path);
        if (hit && !o.fresh && Date.now() - hit.t < 60000) return hit.p;
        const p = (async () => {
            if (D.cool > Date.now()) throw httpErr(429, Math.ceil((D.cool - Date.now()) / 1000));
            const at = Math.max(Date.now(), nextSlot);
            nextSlot = at + CFG.gap;
            if (at > Date.now()) await sleep(at - Date.now());
            const r = await fetch(path, { credentials: 'same-origin', headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } });
            if (r.status === 429) {
                const s = parseInt(r.headers.get('retry-after') || '', 10) || 30;
                D.cool = Date.now() + s * 1000;
                throw httpErr(429, s);
            }
            if (!r.ok) throw httpErr(r.status);
            return r.json();
        })();
        D.cache.set(path, { t: Date.now(), p });
        if (D.cache.size > 60) D.cache.delete(D.cache.keys().next().value);
        p.catch(() => { if (D.cache.get(path) && D.cache.get(path).p === p) D.cache.delete(path); });
        return p;
    }
    const moreJson = (u) => { const x = new URL(u, location.origin); return x.pathname.replace(/\/+$/, '') + '.json' + x.search; };

    // Discourse ships its site data and the current user inside the page itself.
    function preloaded(key) {
        try {
            if (!D.pre) {
                // At document-start the element is not parsed yet. Only a real read is kept, never "nothing yet".
                const el = document.getElementById('data-preloaded');
                const txt = el ? (el.getAttribute('data-preloaded') || el.textContent) : '';
                if (!txt) return null;
                D.pre = JSON.parse(txt);
            }
            const v = D.pre[key];
            return typeof v === 'string' ? JSON.parse(v) : (v || null);
        } catch (e) { return null; }
    }
    async function getSite() {
        if (D.site) return D.site;
        let s = preloaded('site');
        if (!s || !s.categories) { try { s = await jget('/site.json'); } catch (e) { s = { categories: [] }; } }
        const cats = new Map();
        for (const c of s.categories || []) cats.set(c.id, c);
        const ss = preloaded('siteSettings') || {};
        D.site = { cats, list: s.categories || [], title: ss.title || '' };
        return D.site;
    }
    // Who is logged in. Only a found user is remembered (a user cannot change without a page load).
    // "Nobody" is never remembered: Discourse's own data may simply not be there yet, so it is asked
    // again on every call (the preloaded page data first, then Discourse's own user model).
    function getMe() {
        if (D.me) return D.me;
        let u = preloaded('currentUser');
        if (!u && Date.now() - (D.meTry || 0) > 300) {
            D.meTry = Date.now();
            try {
                const mod = pageWin.require && pageWin.require('discourse/models/user');
                u = mod && (mod.default || mod).current && (mod.default || mod).current();
            } catch (e) { u = null; }
        }
        if (u && u.username) D.me = u;
        return D.me || null;
    }
    // The view was drawn before the login state was known: draw it again once it is.
    function checkMe() {
        const now = !!getMe();
        if (D.meSeen !== undefined && now !== D.meSeen && D.rendered && D.view) { D.meSeen = now; repaint(); }
    }
    // Live unread count: read it from the native header (Discourse keeps it fresh).
    function unreadCount() {
        const el = q1('.d-header .badge-notification, .header-dropdown-toggle .badge-notification');
        const n = el ? parseInt(el.textContent, 10) : NaN;
        if (!isNaN(n)) return n;
        const me = getMe();
        return me ? (me.unread_high_priority_notifications || 0) + (me.unread_notifications || 0) : 0;
    }

    function catOf(site, id) { return id != null ? site.cats.get(id) || null : null; }
    function catUrl(site, c) {
        const parts = [];
        for (let x = c, n = 0; x && n < 4; x = x.parent_category_id ? site.cats.get(x.parent_category_id) : null, n++) parts.unshift(x.slug);
        return '/c/' + parts.join('/') + '/' + c.id;
    }
    function catLink(site, id, cls) {
        const c = catOf(site, id);
        if (!c) return '';
        return '<a class="' + (cls || 'ldd-cat') + '" href="' + esc(catUrl(site, c)) + '" style="--ldd-cat:#' + esc(String(c.color || '888').replace(/^#/, '')) + '">' + esc(c.name) + '</a>';
    }
    function tagLinks(tags, cls) {
        // Tag objects carry a slug and id: link the way Discourse does (/tag/<slug>/<id>); a bare name only works for ASCII tags.
        return (tags || []).map((t) => {
            const n = typeof t === 'string' ? t : t.name;
            const href = t && typeof t === 'object' && t.id && t.slug ? '/tag/' + encodeURIComponent(t.slug) + '/' + t.id : '/tag/' + encodeURIComponent(n);
            return '<a class="' + (cls || 'ldd-tag') + '" href="' + href + '">' + esc(n) + '</a>';
        }).join(' ');
    }
    const userLink = (name, cls) => name ? '<a class="' + (cls || 'ldd-user') + '" href="/u/' + encodeURIComponent(name) + '">' + esc(name) + '</a>' : '';
    function domainOf(t) {
        try { return t.featured_link ? new URL(t.featured_link).hostname.replace(/^www\./, '') : ''; } catch (e) { return ''; }
    }

    /* ---------- shared building blocks for the three skins ---------- */

    const THEME_ROOT = { reddit: 'reddit', lobsters: 'lobsters', hn: 'hn' };
    const SORTS = [['default', 'activity'], ['created', 'created'], ['views', 'views'], ['posts', 'replies'], ['likes', 'likes'], ['op_likes', 'OP likes']];
    const PERIOD_LABEL = { daily: 'day', weekly: 'week', monthly: 'month', quarterly: 'quarter', yearly: 'year', all: 'all time' };

    function navItems(c) {
        const items = [['latest', 'Latest', '/latest'], ['new', 'New', '/new']];
        if (c.me) items.push(['unread', 'Unread', '/unread']);
        items.push(['top', 'Top', '/top'], ['hot', 'Hot', '/hot'], ['categories', 'Categories', '/categories']);
        return items;
    }
    function searchForm(c, ph) {
        const q = c.route.kind === 'search' ? c.route.q : '';
        return '<form class="ldd-search" action="/search" role="search" data-form="search"><input name="q" type="search" value="' + esc(q) + '" placeholder="' + esc(ph || 'search') + '" aria-label="search" autocomplete="off"></form>';
    }
    // Mirror the stock header: it shows "Sign Up" only where registration is open. true / false, or null
    // while the stock header has not been drawn yet and the site settings do not say.
    function signupAvailable() {
        if (q1('.sign-up-button')) return true;
        const ss = preloaded('siteSettings') || {};
        if (ss.allow_new_registrations === false || ss.invite_only === true || ss.enable_discourse_connect === true) return false;
        if (q1('.d-header .login-button, header .login-button')) return false;   // header is drawn with Log In only
        return null;
    }
    function dropSignup(note) {
        if (!D.root) return;
        for (const a of qa('[data-act="signup"]', D.root)) {
            const prev = a.previousSibling;
            if (prev && prev.nodeType === 3 && /^[\s|·]*$/.test(prev.textContent)) prev.remove();
            a.remove();
        }
        if (note) toast('This site has no sign-up button on its stock page.', 'open the stock page', 'native');
    }
    function syncSignup() { if (signupAvailable() === false) dropSignup(false); }
    async function signupClick() {
        if (clickNative(['.sign-up-button', 'button.sign-up-button'])) return;
        // the stock header may still be drawing: give it a moment before deciding
        const b = await waitFor(() => q1('.sign-up-button'), 1500);
        if (b) { b.click(); return; }
        dropSignup(true);
    }
    function userBar(c, sep, bell) {
        const bits = [];
        if (c.me) {
            bits.push(userLink(c.me.username, 'ldd-me'));
            const n = unreadCount();
            bits.push('<a href="#" class="ldd-bell" data-act="bell" title="notifications">' + esc(bell || 'notifications') + (n ? ' <b class="ldd-badge">' + n + '</b>' : '') + '</a>');
        } else {
            bits.push('<a href="#" data-act="login">login</a>');
            if (signupAvailable() !== false) bits.push('<a href="#" data-act="signup">sign up</a>');
        }
        bits.push('<a href="#" class="ldd-native" data-act="native" title="Show the stock linux.do page (press `)">native view</a>');
        return bits.join(sep);
    }
    const notifBox = () => '<div class="ldd-notif" hidden></div>';
    const footerLine = () => '<div class="ldd-footer">linux-do-themes ' + VERSION + ' · rebuilt view · press <kbd>`</kbd> or click <a href="#" data-act="native">native view</a> for the stock page</div>';
    const createBtn = (label) => '<a href="#" class="ldd-create" data-act="create">' + esc(label) + '</a>';

    function thumbOf(t) {
        const th = Array.isArray(t.thumbnails) ? t.thumbnails.filter((x) => x && x.url).sort((a, b) => (a.width || 0) - (b.width || 0)) : [];
        const pick = th.find((x) => (x.width || 0) >= 140) || th[th.length - 1];
        return (pick && pick.url) || t.image_url || '';
    }
    function rowInfo(t, c, users) {
        const posters = t.posters || [];
        const opUser = users && posters[0] ? users.get(posters[0].user_id) : null;
        const resume = t.last_read_post_number && t.unread_posts > 0 ? t.last_read_post_number + 1 : 0;
        return {
            url: topicPath(t, resume || 0),
            base: topicPath(t),
            lastUrl: topicPath(t, t.highest_post_number > 1 ? t.highest_post_number : 0),
            op: opUser ? opUser.username : '',
            opAvatar: opUser ? opUser.avatar_template : '',
            last: t.last_poster_username || '',
            replies: Math.max(0, (t.posts_count || 1) - 1),
            unread: t.unread_posts || 0,
            fresh: t.new_posts || 0,
            visited: t.last_read_post_number != null && t.last_read_post_number > 0,
            cat: catLink(c.site, t.category_id),
            dom: domainOf(t),
        };
    }
    const flags = (t) => (t.pinned ? '<span class="ldd-flag ldd-pin">pinned</span> ' : '') + (t.closed ? '<span class="ldd-flag">locked</span> ' : '') + (t.archived ? '<span class="ldd-flag">archived</span> ' : '');
    const titleHtml = (t) => t.fancy_title || esc(t.title);

    function likeInfo(p) {
        if (Array.isArray(p.reactions) && p.reactions.length) {
            const n = p.reaction_users_count != null ? p.reaction_users_count : p.reactions.reduce((s, r) => s + (r.count || 0), 0);
            return { n, acted: !!(p.current_user_reaction || p.current_user_used_main_reaction) };
        }
        const s = (p.actions_summary || []).find((x) => x.id === 2);
        return { n: s ? s.count || 0 : 0, acted: !!(s && s.acted) };
    }
    function cookedHtml(p) {
        if (p.action_code) return '<div class="ldd-cooked ldd-action"><em>' + esc(String(p.action_code).replace(/[._]/g, ' ')) + (p.action_code_who ? ' · ' + esc(p.action_code_who) : '') + '</em></div>';
        const gone = (p.user_deleted || p.deleted_at) && !p.cooked;
        return '<div class="ldd-cooked cooked" data-pid="' + p.id + '">' + (gone ? '<p><em>(post deleted)</em></p>' : (p.cooked || '')) + '</div>';
    }
    function badge(p, V) {
        const out = [];
        if (V && V.topic && p.user_id === V.topic.user_id) out.push('<span class="ldd-op" title="original poster">OP</span>');
        if (p.admin) out.push('<span class="ldd-staff" title="admin">admin</span>');
        else if (p.moderator) out.push('<span class="ldd-staff" title="moderator">mod</span>');
        return out.join(' ');
    }
    function postActions(p, V, L) {
        const t = V.topic, n = p.post_number;
        const act = (a, label, extra) => '<a href="#" data-act="' + a + '" data-post="' + n + '" data-pid="' + p.id + '"' + (extra || '') + '>' + esc(label) + '</a>';
        const out = ['<a class="ldd-permalink" href="' + esc(topicPath(t, n)) + '" data-post="' + n + '">' + esc(L.permalink) + '</a>'];
        const pr = p.reply_to_post_number;
        if (pr && pr !== 1) out.push('<a href="' + esc(topicPath(t, pr)) + '" data-act="parent" data-post="' + pr + '">' + esc(L.parent) + '</a>');
        out.push(act('reply', L.reply), act('quote', L.quote), act('bookmark', p.bookmarked ? L.unsave : L.save));
        if (p.can_edit) out.push(act('edit', L.edit));
        out.push(act('flag', L.flag), act('share', L.share));
        return out;
    }
    function likeBtn(p, cls) {
        const li = likeInfo(p);
        return '<a href="#" class="' + cls + (li.acted ? ' ldd-liked' : '') + '" data-act="like" data-post="' + p.post_number + '" data-pid="' + p.id + '" title="like" aria-label="like" aria-pressed="' + li.acted + '"></a>';
    }

    // Reply tree: reply_to_post_number says which post a reply answers; replies to
    // the original post (or to a post that is not loaded) sit at the top level.
    function buildTree(posts) {
        const byNum = new Map(posts.map((p) => [p.post_number, p]));
        const kids = new Map(), roots = [];
        for (const p of posts) {
            if (p.post_number === 1) continue;
            const r = p.reply_to_post_number;
            if (r && r !== 1 && r < p.post_number && byNum.has(r)) {
                if (!kids.has(r)) kids.set(r, []);
                kids.get(r).push(p);
            } else roots.push(p);
        }
        return { roots, kids };
    }
    function treeHtml(V, skin) {
        const posts = Array.from(V.posts.values()).sort((a, b) => a.post_number - b.post_number);
        const { roots, kids } = buildTree(posts);
        return roots.map((p) => treeNode(V, skin, kids, p, 0)).join('');
    }
    function treeNode(V, skin, kids, p, depth) {
        const ch = (kids.get(p.post_number) || []).map((k) => treeNode(V, skin, kids, k, depth + 1)).join('');
        return skin.comment(p, ch, depth, V, (kids.get(p.post_number) || []).length);
    }
    const collapsedKey = (V, p) => V.topic.id + ':' + p.post_number;
    const depthCls = (d) => ' ldd-d' + Math.min(d, CFG.maxDepth) + (d % 2 ? ' ldd-odd' : ' ldd-even');
    function replyHint(p, V, loaded) {
        const r = p.reply_to_post_number;
        if (!r || r === 1 || loaded) return '';
        return ' <a class="ldd-inreply" href="' + esc(topicPath(V.topic, r)) + '" data-act="parent" data-post="' + r + '">in reply to #' + r + '</a>';
    }

    /* ---------- skin: old.reddit ---------- */

    const SKIN = {};
    SKIN.reddit = {
        L: { permalink: 'permalink', parent: 'parent', reply: 'reply', quote: 'quote', save: 'save', unsave: 'unsave', edit: 'edit', flag: 'report', share: 'share' },
        chrome(c, inner, side) {
            const tabs = navItems(c).map(([k, l, h]) => '<li' + (c.key === k ? ' class="ldd-sel"' : '') + '><a href="' + h + '">' + l.toLowerCase() + '</a></li>').join('');
            const top = c.site.list.filter((x) => !x.parent_category_id).slice(0, 14)
                .map((x) => '<a href="' + esc(catUrl(c.site, x)) + '">' + esc(x.name.toUpperCase()) + '</a>').join(' - ');
            return '<div class="ldd-page"><div id="ldd-srbar"><span>' + (top ? top + ' - ' : '') + '<a href="/categories">MORE »</a></span></div>'
                + '<div id="ldd-header"><a id="ldd-logo" href="/">' + esc(c.brand) + '</a><ul class="ldd-tabmenu">' + tabs + '</ul>'
                + '<div class="ldd-hright">' + userBar(c, ' | ', 'notifications') + '</div></div>'
                + notifBox() + '<div class="ldd-side">' + (side || '') + '</div><div class="ldd-content" role="main">' + inner + '</div><div class="ldd-clear"></div>' + footerLine() + '</div>';
        },
        side(c) {
            const cats = c.site.list.filter((x) => !x.parent_category_id).slice(0, 30)
                .map((x) => '<li>' + catLink(c.site, x.id) + '</li>').join('');
            return searchForm(c, 'search ' + c.brand)
                + '<div class="ldd-sidebtn">' + createBtn('Submit a new topic') + '</div>'
                + '<div class="ldd-sidebox"><h3>categories</h3><ul class="ldd-catlist">' + cats + '</ul><a href="/categories">all categories »</a></div>';
        },
        listWrap: (rows, cls) => '<div class="' + (cls || 'ldd-items') + '" role="list">' + rows + '</div>',
        row(t, rank, c, users) {
            const r = rowInfo(t, c, users);
            const th = thumbOf(t);
            const meta = [
                '<li class="first"><a class="ldd-comments" href="' + esc(r.base) + '">' + plural(r.replies, 'comment') + '</a>' + (r.unread ? ' <b class="ldd-new">' + r.unread + ' new</b>' : '') + '</li>',
                '<li>' + esc(num(t.views)) + ' views</li>',
                r.replies ? '<li><a href="' + esc(r.lastUrl) + '">last comment</a></li>' : '',
                t.bookmarked ? '<li class="ldd-saved">saved</li>' : '',
            ].join('');
            return '<div class="ldd-thing' + (t.pinned ? ' ldd-sticky' : '') + (r.visited ? ' ldd-vis' : '') + '" data-tid="' + t.id + '" role="listitem"><span class="ldd-rank">' + rank + '</span>'
                + '<div class="ldd-midcol" aria-hidden="true"><div class="ldd-arrow ldd-up"></div><div class="ldd-score" title="' + (+t.like_count || 0) + ' likes">' + esc(num(t.like_count)) + '</div><div class="ldd-arrow ldd-down"></div></div>'
                + (th ? '<a class="ldd-thumb" href="' + esc(r.url) + '"><img src="' + esc(th) + '" loading="lazy" alt=""></a>' : '')
                + '<div class="ldd-entry"><p class="ldd-title">' + flags(t) + '<a class="ldd-tl" href="' + esc(r.url) + '">' + titleHtml(t) + '</a> <span class="ldd-domain">(' + (r.dom ? esc(r.dom) : r.cat || 'self') + ')</span> ' + tagLinks(t.tags, 'ldd-flair') + '</p>'
                + '<p class="ldd-tagline">submitted ' + when(t.created_at) + ' by ' + userLink(r.op) + (r.cat ? ' to ' + r.cat : '') + (t.last_posted_at && r.replies ? ' · last comment ' + when(t.last_posted_at) + (r.last ? ' by ' + userLink(r.last) : '') : '') + '</p>'
                + '<ul class="ldd-buttons">' + meta + '</ul></div><div class="ldd-clear"></div></div>';
        },
        more: (label) => '<span class="ldd-nextprev">view more: <a href="#" data-act="more">' + esc(label || 'next ›') + '</a></span>',
        topicHead(c, V) {
            const t = V.topic, op = V.posts.get(1), r = rowInfo(t, c, null);
            const body = op ? '<div class="ldd-usertext">' + cookedHtml(op) + '</div>' : '<div class="ldd-usertext ldd-nop">The original post is not loaded. <a href="#" data-act="load-op">load it</a></div>';
            const acts = op ? postActions(op, V, this.L).filter((x) => !/data-act="reply"/.test(x)) : [];
            return '<div class="ldd-thing ldd-submission" data-tid="' + t.id + '"><div class="ldd-midcol">' + (op ? likeBtn(op, 'ldd-arrow ldd-up') : '<div class="ldd-arrow ldd-up"></div>') + '<div class="ldd-score">' + esc(num(op ? likeInfo(op).n : t.like_count)) + '</div><div class="ldd-arrow ldd-down"></div></div>'
                + '<div class="ldd-entry"><p class="ldd-title">' + flags(t) + '<a class="ldd-tl" href="' + esc(r.base) + '">' + titleHtml(t) + '</a> <span class="ldd-domain">(' + (r.cat || 'self') + ')</span> ' + tagLinks(t.tags, 'ldd-flair') + '</p>'
                + '<p class="ldd-tagline">submitted ' + when(t.created_at) + ' by ' + userLink(op ? op.username : r.op) + (op ? ' ' + badge(op, V) : '') + (r.cat ? ' to ' + r.cat : '') + '</p>'
                + body
                + '<ul class="ldd-buttons"><li class="first"><b>' + plural(r.replies, 'comment') + '</b></li><li>' + esc(num(t.views)) + ' views</li><li><a href="#" data-act="reply-topic">reply to topic</a></li>' + acts.map((x) => '<li>' + x + '</li>').join('') + '</ul></div><div class="ldd-clear"></div></div>';
        },
        commentsHead: (V, shown) => '<div class="ldd-commenthead"><span class="ldd-ctitle">all ' + plural(Math.max(0, V.topic.posts_count - 1), 'comment') + '</span>' + (shown ? ' <span class="ldd-csub">(' + shown + ' loaded, oldest first)</span>' : '') + '</div>'
            + '<div class="ldd-replybox"><a href="#" class="ldd-create" data-act="reply-topic">add a comment</a></div>',
        comment(p, kids, depth, V, nkids) {
            const li = likeInfo(p), key = collapsedKey(V, p);
            return '<div class="ldd-comment' + depthCls(depth) + (D.collapsed.has(key) ? ' ldd-collapsed' : '') + '" id="ldd-p-' + p.post_number + '" data-post="' + p.post_number + '">'
                + '<div class="ldd-midcol">' + likeBtn(p, 'ldd-arrow ldd-up') + '<div class="ldd-arrow ldd-down" aria-hidden="true"></div></div>'
                + '<div class="ldd-entry"><p class="ldd-tagline"><a href="#" class="ldd-expand" data-act="collapse" data-post="' + p.post_number + '" aria-label="collapse">[–]</a> ' + userLink(p.username, 'ldd-author') + ' ' + badge(p, V)
                + ' <span class="ldd-pts">' + plural(li.n, 'point') + '</span> ' + when(p.created_at) + (p.version > 1 ? ' *' : '') + ' <span class="ldd-no">#' + p.post_number + '</span>' + replyHint(p, V, false)
                + (nkids ? '<span class="ldd-hidtxt"> (' + plural(nkids, 'child', 'children') + ')</span>' : '') + '</p>'
                + '<div class="ldd-cbody">' + cookedHtml(p) + '<ul class="ldd-buttons">' + postActions(p, V, this.L).map((x, i) => '<li' + (i ? '' : ' class="first"') + '>' + x + '</li>').join('') + '</ul></div></div>'
                + '<div class="ldd-kids">' + kids + '</div></div>';
        },
    };

    /* ---------- skin: lobste.rs ---------- */

    SKIN.lobsters = {
        L: { permalink: 'link', parent: 'parent', reply: 'reply', quote: 'quote', save: 'save', unsave: 'unsave', edit: 'edit', flag: 'flag', share: 'share' },
        chrome(c, inner) {
            const nav = navItems(c).map(([k, l, h]) => '<a href="' + h + '"' + (c.key === k ? ' class="ldd-cur"' : '') + '>' + l + '</a>').join('');
            return '<div class="ldd-page"><header id="ldd-header"><div class="ldd-hwrap"><a id="ldd-logo" href="/">' + esc(c.brand) + '</a><nav class="ldd-nav">' + nav + '<a href="/search"' + (c.key === 'search' ? ' class="ldd-cur"' : '') + '>Search</a></nav>'
                + '<div class="ldd-hright">' + searchForm(c, 'search') + userBar(c, ' · ', 'notifications') + '</div></div></header>' + notifBox()
                + '<div id="ldd-wrapper"><div id="ldd-inside">' + inner + '</div></div>' + footerLine() + '</div>';
        },
        side: () => '',
        listWrap: (rows, cls) => '<ol class="' + (cls || 'ldd-items') + ' ldd-stories">' + rows + '</ol>',
        row(t, rank, c, users) {
            const r = rowInfo(t, c, users);
            const catTag = r.cat ? r.cat.replace('class="ldd-cat"', 'class="ldd-tag ldd-tagcat"') : '';
            return '<li class="ldd-story' + (t.pinned ? ' ldd-sticky' : '') + (r.visited ? ' ldd-vis' : '') + '" data-tid="' + t.id + '"><div class="ldd-voters" aria-hidden="true"><span class="ldd-uparrow"></span><div class="ldd-score" title="' + (+t.like_count || 0) + ' likes">' + esc(num(t.like_count)) + '</div></div>'
                + '<div class="ldd-details"><span class="ldd-link">' + flags(t) + '<a class="ldd-tl" href="' + esc(r.url) + '">' + titleHtml(t) + '</a></span> <span class="ldd-tags">' + catTag + ' ' + tagLinks(t.tags, 'ldd-tag') + '</span>'
                + (r.dom ? ' <a class="ldd-domain" href="' + esc(r.url) + '">' + esc(r.dom) + '</a>' : '')
                + '<div class="ldd-byline">' + (r.opAvatar ? '<img class="ldd-avatar" src="' + esc(avatarUrl(r.opAvatar, 32)) + '" width="16" height="16" loading="lazy" alt="">' : '')
                + 'via ' + userLink(r.op) + ' ' + when(t.created_at) + ' | <a href="' + esc(r.base) + '">' + plural(r.replies, 'comment') + '</a>' + (r.unread ? ' <b class="ldd-new">' + r.unread + ' new</b>' : '')
                + ' | ' + esc(num(t.views)) + ' views' + (r.replies && r.last ? ' | last by ' + userLink(r.last) + ' ' + when(t.last_posted_at) : '') + (t.bookmarked ? ' | <span class="ldd-saved">saved</span>' : '') + '</div></div></li>';
        },
        more: (label) => '<div class="ldd-pagelinks"><a href="#" data-act="more">' + esc(label || 'Next page »') + '</a></div>',
        topicHead(c, V) {
            const t = V.topic, op = V.posts.get(1), r = rowInfo(t, c, null);
            const catTag = r.cat ? r.cat.replace('class="ldd-cat"', 'class="ldd-tag ldd-tagcat"') : '';
            const acts = op ? postActions(op, V, this.L).filter((x) => !/data-act="reply"/.test(x)) : [];
            return '<div class="ldd-storyhead"><div class="ldd-story" data-tid="' + t.id + '"><div class="ldd-voters">' + (op ? likeBtn(op, 'ldd-uparrow') : '<span class="ldd-uparrow"></span>') + '<div class="ldd-score">' + esc(num(op ? likeInfo(op).n : t.like_count)) + '</div></div>'
                + '<div class="ldd-details"><span class="ldd-link">' + flags(t) + '<a class="ldd-tl" href="' + esc(r.base) + '">' + titleHtml(t) + '</a></span> <span class="ldd-tags">' + catTag + ' ' + tagLinks(t.tags, 'ldd-tag') + '</span>'
                + '<div class="ldd-byline">' + (op ? '<img class="ldd-avatar" src="' + esc(avatarUrl(op.avatar_template, 32)) + '" width="16" height="16" alt="">' : '') + 'via ' + userLink(op ? op.username : r.op) + (op ? ' ' + badge(op, V) : '') + ' ' + when(t.created_at) + ' | ' + plural(r.replies, 'comment') + ' | ' + esc(num(t.views)) + ' views'
                + ' | <a href="#" data-act="reply-topic">reply</a>' + acts.map((x) => ' | ' + x).join('') + '</div></div></div>'
                + (op ? '<div class="ldd-storytext">' + cookedHtml(op) + '</div>' : '<div class="ldd-storytext ldd-nop">The original post is not loaded. <a href="#" data-act="load-op">load it</a></div>') + '</div>';
        },
        commentsHead: (V, shown) => '<div class="ldd-commenthead"><b>' + plural(Math.max(0, V.topic.posts_count - 1), 'comment') + '</b>' + (shown ? ' <span class="ldd-csub">(' + shown + ' loaded)</span>' : '') + ' <a href="#" class="ldd-create" data-act="reply-topic">Post a comment</a></div>',
        comment(p, kids, depth, V, nkids) {
            const li = likeInfo(p), key = collapsedKey(V, p);
            return '<div class="ldd-comment' + depthCls(depth) + (D.collapsed.has(key) ? ' ldd-collapsed' : '') + '" id="ldd-p-' + p.post_number + '" data-post="' + p.post_number + '"><div class="ldd-cbox">'
                + '<div class="ldd-voters">' + likeBtn(p, 'ldd-uparrow') + '</div><div class="ldd-details"><div class="ldd-byline"><a href="#" class="ldd-expand" data-act="collapse" data-post="' + p.post_number + '" aria-label="collapse">[–]</a> '
                + '<img class="ldd-avatar" src="' + esc(avatarUrl(p.avatar_template, 32)) + '" width="16" height="16" loading="lazy" alt=""> ' + userLink(p.username, 'ldd-author') + ' ' + badge(p, V) + ' ' + when(p.created_at) + (p.version > 1 ? ' (edited)' : '')
                + ' | ' + plural(li.n, 'like') + ' | <span class="ldd-no">#' + p.post_number + '</span>' + replyHint(p, V, false) + (nkids ? '<span class="ldd-hidtxt"> (' + plural(nkids, 'reply', 'replies') + ' hidden)</span>' : '') + '</div>'
                + '<div class="ldd-cbody">' + cookedHtml(p) + '<div class="ldd-byline ldd-cacts">' + postActions(p, V, this.L).join(' | ') + '</div></div></div></div>'
                + '<div class="ldd-kids">' + kids + '</div></div>';
        },
    };

    /* ---------- skin: Hacker News ---------- */

    SKIN.hn = {
        L: { permalink: 'link', parent: 'parent', reply: 'reply', quote: 'quote', save: 'favorite', unsave: 'unfavorite', edit: 'edit', flag: 'flag', share: 'share' },
        chrome(c, inner) {
            const nav = navItems(c).map(([k, l, h]) => '<a href="' + h + '"' + (c.key === k ? ' class="ldd-cur"' : '') + '>' + l.toLowerCase() + '</a>').join(' | ');
            return '<div class="ldd-page"><div id="ldd-hnmain"><div id="ldd-header"><a id="ldd-logo" href="/" aria-label="home">Y</a><span class="ldd-pagetop"><b class="ldd-hnname"><a href="/">' + esc(c.brand) + '</a></b> ' + nav + ' | ' + createBtn('submit') + '</span>'
                + '<span class="ldd-hright">' + userBar(c, ' | ', 'notifications') + '</span></div>' + notifBox()
                + '<div id="ldd-pagespace"></div><div class="ldd-hnbody">' + inner + '</div>'
                + '<div class="ldd-hnfoot"><form class="ldd-search" action="/search" data-form="search">Search: <input name="q" type="search" value="' + esc(c.route.kind === 'search' ? c.route.q : '') + '" size="17" autocomplete="off"></form>' + footerLine() + '</div></div></div>';
        },
        side: () => '',
        listWrap: (rows, cls) => '<div class="' + (cls || 'ldd-items') + '">' + rows + '</div>',
        row(t, rank, c, users) {
            const r = rowInfo(t, c, users);
            return '<div class="ldd-athing' + (t.pinned ? ' ldd-sticky' : '') + (r.visited ? ' ldd-vis' : '') + '" data-tid="' + t.id + '"><span class="ldd-rank">' + rank + '.</span><span class="ldd-votelinks" aria-hidden="true"><span class="ldd-votearrow"></span></span>'
                + '<span class="ldd-titleline">' + flags(t) + '<a class="ldd-tl" href="' + esc(r.url) + '">' + titleHtml(t) + '</a><span class="ldd-sitebit"> (' + (r.dom ? esc(r.dom) : r.cat || 'self') + ')</span> ' + tagLinks(t.tags, 'ldd-tag') + '</span>'
                + '<div class="ldd-subtext"><span class="ldd-score">' + plural(+t.like_count || 0, 'point') + '</span> by ' + userLink(r.op) + ' ' + when(t.created_at) + ' | <a href="' + esc(r.base) + '">' + (r.replies ? plural(r.replies, 'comment') : 'discuss') + '</a>'
                + (r.unread ? ' <b class="ldd-new">' + r.unread + ' new</b>' : '') + ' | ' + esc(num(t.views)) + ' views' + (t.bookmarked ? ' | <span class="ldd-saved">favorited</span>' : '') + '</div></div>';
        },
        more: (label) => '<div class="ldd-morerow"><a class="ldd-morelink" href="#" data-act="more">' + esc(label || 'More') + '</a></div>',
        topicHead(c, V) {
            const t = V.topic, op = V.posts.get(1), r = rowInfo(t, c, null);
            const acts = op ? postActions(op, V, this.L).filter((x) => !/data-act="reply"/.test(x)) : [];
            return '<div class="ldd-fatitem" data-tid="' + t.id + '"><div class="ldd-athing"><span class="ldd-votelinks">' + (op ? likeBtn(op, 'ldd-votearrow') : '<span class="ldd-votearrow"></span>') + '</span>'
                + '<span class="ldd-titleline">' + flags(t) + '<a class="ldd-tl" href="' + esc(r.base) + '">' + titleHtml(t) + '</a><span class="ldd-sitebit"> (' + (r.cat || 'self') + ')</span> ' + tagLinks(t.tags, 'ldd-tag') + '</span>'
                + '<div class="ldd-subtext"><span class="ldd-score">' + plural(op ? likeInfo(op).n : +t.like_count || 0, 'point') + '</span> by ' + userLink(op ? op.username : r.op) + (op ? ' ' + badge(op, V) : '') + ' ' + when(t.created_at) + ' | ' + plural(r.replies, 'comment') + ' | ' + esc(num(t.views)) + ' views'
                + acts.map((x) => ' | ' + x).join('') + '</div></div>'
                + (op ? '<div class="ldd-toptext">' + cookedHtml(op) + '</div>' : '<div class="ldd-toptext ldd-nop">The original post is not loaded. <a href="#" data-act="load-op">load it</a></div>')
                + '<div class="ldd-addcomment"><a href="#" class="ldd-create" data-act="reply-topic">add comment</a></div></div>';
        },
        commentsHead: (V, shown) => (shown ? '<div class="ldd-commenthead ldd-csub">' + shown + ' of ' + plural(Math.max(0, V.topic.posts_count - 1), 'comment') + ' loaded</div>' : ''),
        comment(p, kids, depth, V, nkids) {
            const li = likeInfo(p), key = collapsedKey(V, p), d = Math.min(depth, CFG.maxDepth);
            return '<div class="ldd-comtr' + depthCls(depth) + (D.collapsed.has(key) ? ' ldd-collapsed' : '') + '" id="ldd-p-' + p.post_number + '" data-post="' + p.post_number + '"><div class="ldd-comrow" style="padding-left:' + (d * 40) + 'px">'
                + '<span class="ldd-votelinks">' + likeBtn(p, 'ldd-votearrow') + '</span><div class="ldd-defaultcell"><div class="ldd-comhead">' + userLink(p.username, 'ldd-hnuser') + ' ' + badge(p, V) + ' ' + when(p.created_at) + (p.version > 1 ? ' (edited)' : '')
                + ' | ' + plural(li.n, 'point') + ' | <span class="ldd-no">#' + p.post_number + '</span> <a href="#" class="ldd-expand" data-act="collapse" data-post="' + p.post_number + '" aria-label="collapse">[–]</a>' + replyHint(p, V, false)
                + (nkids ? '<span class="ldd-hidtxt"> (' + plural(nkids, 'child', 'children') + ')</span>' : '') + '</div>'
                + '<div class="ldd-cbody">' + cookedHtml(p) + '<div class="ldd-reply">' + postActions(p, V, this.L).join(' | ') + '</div></div></div></div>'
                + '<div class="ldd-kids">' + kids + '</div></div>';
        },
    };

    /* ---------- views: data in, skin markup out ---------- */

    const routeKey = (R) => (R.kind === 'list' && !R.cat && !R.tag ? R.key : R.kind === 'categories' ? 'categories' : R.kind === 'search' ? 'search' : null);
    const brandName = () => location.hostname.replace(/^www\./, '');
    function makeCtx(R) {
        const me = getMe();
        D.meSeen = !!me;
        return { theme: store.theme, route: R, site: D.site || { cats: new Map(), list: [], title: '' }, me, key: routeKey(R), brand: brandName() };
    }
    // The key that decides whether what is painted still matches the URL.
    function viewKey(R) {
        if (R.kind === 'topic') return 'topic:' + R.id + ':' + (R.post && R.post > 1 ? R.post : '');
        return R.kind + ':' + (R.path || '') + (R.search || '') + (R.kind === 'search' ? R.q : '');
    }

    const tagBase = (R) => '/tag/' + encodeURIComponent(R.tag) + (R.tagId ? '/' + R.tagId : '');
    function filterLinks(R) {
        const base = R.cat ? '/c/' + R.catPath + '/' + R.cat : R.tag ? tagBase(R) : '';
        const hrefFor = (k) => (base ? base + (k === 'latest' ? '' : '/l/' + k) : '/' + k);
        return ['latest', 'new', 'unread', 'top', 'hot'].filter((k) => k !== 'unread' || getMe())
            .map((k) => '<a href="' + esc(hrefFor(k)) + '"' + (R.key === k ? ' class="ldd-cur"' : '') + '>' + k + '</a>').join(' ');
    }
    function periodLinks(R) {
        const base = R.cat ? '/c/' + R.catPath + '/' + R.cat + '/l/top' : R.tag ? tagBase(R) + '/l/top' : '/top';
        const cur = R.period || 'all';
        return PERIODS_ALL.map((p) => '<a href="' + esc(R.cat || R.tag ? base + '?period=' + p : '/top/' + p) + '"' + (p === cur ? ' class="ldd-cur"' : '') + '>' + PERIOD_LABEL[p] + '</a>').join(' ');
    }
    const PERIODS_ALL = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'all'];
    // Sorting is plain links, in each site's own idiom: old.reddit's "sorted by: activity ▾" menu,
    // and a row of text links on lobste.rs and Hacker News. The links are Discourse's own ?order=&ascending= URLs.
    function sortHref(R, order, asc) {
        const qs = new URLSearchParams(R.search || '');
        if (order === 'default') qs.delete('order'); else qs.set('order', order);
        if (asc) qs.set('ascending', 'true'); else qs.delete('ascending');
        qs.delete('page');
        const s = qs.toString();
        return R.path + (s ? '?' + s : '');
    }
    function sortBar(R, theme) {
        const qs = new URLSearchParams(R.search || '');
        const cur = qs.get('order') || 'default';
        const asc = qs.get('ascending') === 'true';
        const curLabel = (SORTS.find((x) => x[0] === cur) || SORTS[0])[1];
        const dir = '<a class="ldd-sortdir" href="' + esc(sortHref(R, cur, !asc)) + '" title="reverse the order">' + (asc ? 'ascending' : 'descending') + '</a>';
        if (theme === 'reddit') {
            return '<div class="ldd-sortbar"><span class="ldd-sortlbl">sorted by:</span> <details class="ldd-sortmenu"><summary>' + esc(curLabel) + ' ▾</summary><div class="ldd-sortpop">'
                + SORTS.map(([v, l]) => '<a href="' + esc(sortHref(R, v, asc)) + '"' + (v === cur ? ' class="ldd-cur"' : '') + '>' + esc(l) + '</a>').join('')
                + '</div></details> · ' + dir + '</div>';
        }
        return '<div class="ldd-sortbar">sort: '
            + SORTS.map(([v, l]) => '<a href="' + esc(sortHref(R, v, asc)) + '"' + (v === cur ? ' class="ldd-cur"' : '') + '>' + esc(l) + '</a>').join(theme === 'hn' ? ' | ' : ' · ')
            + ' · ' + dir + '</div>';
    }
    function listHead(c, V) {
        const R = V.route, site = c.site;
        let h = '';
        if (R.cat) {
            const cat = catOf(site, R.cat);
            if (cat) {
                const subs = site.list.filter((x) => x.parent_category_id === cat.id);
                h += '<div class="ldd-pagehead"><h1 class="ldd-h1"><span class="ldd-sw" style="background:#' + esc(String(cat.color || '888').replace(/^#/, '')) + '"></span>' + esc(cat.name) + '</h1>'
                    + (cat.description_text ? '<p class="ldd-desc">' + esc(cat.description_text) + '</p>' : '')
                    + (subs.length ? '<p class="ldd-subcats">subcategories: ' + subs.map((s) => catLink(site, s.id)).join(' ') + '</p>' : '') + '</div>';
            }
        } else if (R.tag) {
            h += '<div class="ldd-pagehead"><h1 class="ldd-h1">tag: ' + esc(V.tagName || R.tag) + '</h1></div>';
        }
        if (R.cat || R.tag) h += '<div class="ldd-subnav">' + filterLinks(R) + '</div>';
        if (R.key === 'top') h += '<div class="ldd-subnav ldd-periods">top: ' + periodLinks(R) + '</div>';
        return h + sortBar(R, c.theme);
    }
    function listRows(c, V, topics, from) {
        const sk = SKIN[c.theme];
        return topics.map((t, i) => sk.row(t, from + i + 1, c, V.users)).join('');
    }
    const moreWrap = (c, V) => (V.more ? SKIN[c.theme].more(V.moreLabel) : '');

    function absorbList(V, data) {
        for (const u of data.users || []) V.users.set(u.id, u);
        const fresh = [];
        for (const t of (data.topic_list && data.topic_list.topics) || []) {
            if (V.seen.has(t.id)) continue;
            V.seen.add(t.id);
            V.topics.push(t);
            fresh.push(t);
        }
        const R = V.route;
        if (R && R.tag && !V.tagName) {
            // The URL only has a slug ("1461-tag" for a non-ASCII tag); the real name is in the data.
            const all = ((data.topic_list && data.topic_list.tags) || []).concat(...V.topics.map((t) => t.tags || []));
            const hit = all.find((x) => x && typeof x === 'object' && ((R.tagId && x.id === R.tagId) || x.slug === R.tag || x.name === R.tag));
            if (hit) V.tagName = hit.name;
        }
        const mu = data.topic_list && data.topic_list.more_topics_url;
        V.more = mu && fresh.length ? moreJson(mu) : null;
        return fresh;
    }

    const LOADERS = {
        async list(R) {
            const [, data] = await Promise.all([getSite(), jget(R.json)]);
            const V = { type: 'list', route: R, topics: [], seen: new Set(), users: new Map(), more: null, loading: false };
            absorbList(V, data);
            V.inner = (c) => listHead(c, V) + (V.topics.length ? SKIN[c.theme].listWrap(listRows(c, V, V.topics, 0)) : '<p class="ldd-empty">Nothing here yet.</p>') + '<div class="ldd-more-wrap">' + moreWrap(c, V) + '</div>';
            V.loadMore = async (c) => {
                const data2 = await jget(V.more);
                const from = V.topics.length;
                const fresh = absorbList(V, data2);
                const box = q1('.ldd-items', D.root);
                if (box && fresh.length) box.insertAdjacentHTML('beforeend', listRows(c, V, fresh, from));
                const mw = q1('.ldd-more-wrap', D.root);
                if (mw) mw.innerHTML = moreWrap(c, V);
                decorate(D.root);
            };
            return V;
        },

        async categories(R) {
            const [, data] = await Promise.all([getSite(), jget(R.json)]);
            const V = { type: 'categories', route: R, cats: (data.category_list && data.category_list.categories) || [] };
            const row = (c, x, sub) => {
                const subs = (x.subcategory_list || []).map((s) => '<li>' + catLink(c.site, s.id) + ' <span class="ldd-n">' + esc(num(s.topic_count)) + '</span></li>').join('');
                return '<div class="ldd-catrow' + (sub ? ' ldd-sub' : '') + '"><div class="ldd-catmain"><span class="ldd-sw" style="background:#' + esc(String(x.color || '888').replace(/^#/, '')) + '"></span><a class="ldd-catname" href="' + esc(catUrl(c.site, x)) + '">' + esc(x.name) + '</a>'
                    + (x.description_text ? '<p class="ldd-desc">' + esc(x.description_text) + '</p>' : '') + (subs ? '<ul class="ldd-subs">' + subs + '</ul>' : '') + '</div>'
                    + '<div class="ldd-catstat"><b>' + esc(num(x.topic_count)) + '</b> topics' + (x.topics_week ? '<br>' + esc(num(x.topics_week)) + ' this week' : '') + '</div></div>';
            };
            V.inner = (c) => '<div class="ldd-pagehead"><h1 class="ldd-h1">Categories</h1></div><div class="ldd-cats">' + V.cats.map((x) => row(c, x, false)).join('') + '</div>';
            return V;
        },

        async topic(R) {
            const [site, data] = await Promise.all([getSite(), jget('/t/' + R.id + (R.post && R.post > 1 ? '/' + R.post : '') + '.json')]);
            const V = { type: 'topic', route: R, topic: data, stream: (data.post_stream && data.post_stream.stream) || [], posts: new Map(), have: new Set(), gone: new Set(), loading: false, target: R.post || null };
            ingest(V, (data.post_stream && data.post_stream.posts) || []);
            if (!V.posts.has(1) && V.stream.length) {
                try { ingest(V, (await jget(postsPath(R.id, [V.stream[0]]))).post_stream.posts); } catch (e) { /* the "load it" link stays */ }
            }
            V.inner = (c) => topicInner(c, V);
            void site;
            return V;
        },

        async search(R) {
            await getSite();
            const V = { type: 'search', route: R, q: R.q, page: 1, items: [], users: new Map(), more: false, loading: false, count: 0 };
            if (R.q) absorbSearch(V, await jget(searchPath(R.q, 1)));
            V.inner = (c) => searchInner(c, V);
            V.loadMore = async (c) => {
                V.page += 1;
                const from = V.items.length;
                const fresh = absorbSearch(V, await jget(searchPath(V.q, V.page)));
                const box = q1('.ldd-sresults', D.root);
                if (box) box.insertAdjacentHTML('beforeend', searchRows(c, V, fresh, from));
                const mw = q1('.ldd-more-wrap', D.root);
                if (mw) mw.innerHTML = V.more ? SKIN[c.theme].more('more results') : '';
                decorate(D.root);
            };
            return V;
        },

        async user(R) {
            await getSite();
            const nm = encodeURIComponent(R.name);
            const u = await jget('/u/' + nm + '.json');
            const V = { type: 'user', route: R, user: u.user || {}, summary: null, topicsById: new Map(), actions: [], offset: 0, more: false, loading: false };
            if (R.tab === 'summary') {
                const s = await jget('/u/' + nm + '/summary.json');
                V.summary = s.user_summary || {};
                for (const t of s.topics || []) V.topicsById.set(t.id, t);
            } else {
                await userActions(V, R);
            }
            V.inner = (c) => userInner(c, V);
            V.loadMore = async (c) => { await userActions(V, R); const body = q1('.ldd-actions', D.root); if (body) body.innerHTML = actionRows(c, V); const mw = q1('.ldd-more-wrap', D.root); if (mw) mw.innerHTML = V.more ? SKIN[c.theme].more('more') : ''; };
            return V;
        },
    };

    /* topics */

    const postsPath = (id, ids) => '/t/' + id + '/posts.json?' + ids.map((i) => 'post_ids[]=' + i).join('&');
    function ingest(V, posts) {
        let n = 0;
        for (const p of posts || []) { if (!V.posts.has(p.post_number)) n++; V.posts.set(p.post_number, p); V.have.add(p.id); }
        return n;
    }
    // Unloaded ranges of the topic, measured against the full post-id stream.
    function gaps(V) {
        let lo = Infinity, hi = -1;
        V.stream.forEach((id, i) => { if (i > 0 && (V.have.has(id) || V.gone.has(id))) { if (i < lo) lo = i; if (i > hi) hi = i; } });
        if (hi < 0) return { before: 0, after: Math.max(0, V.stream.length - 1), lo: 1, hi: 0 };
        return { before: Math.max(0, lo - 1), after: Math.max(0, V.stream.length - 1 - hi), lo, hi };
    }
    // How many comments are on screen, or 0 once everything is (the heads only show "N loaded" while partial).
    function shownCount(V) {
        const loaded = V.posts.size - (V.posts.has(1) ? 1 : 0);
        const total = Math.max(0, (V.topic.posts_count || 1) - 1);
        return loaded < total ? loaded : 0;
    }
    function topicInner(c, V) {
        const sk = SKIN[c.theme], g = gaps(V), T = V.topic;
        const shown = shownCount(V);
        const jump = '<form class="ldd-jump" data-form="jump">go to post <input name="n" size="4" inputmode="numeric" aria-label="post number" placeholder="#"> of ' + (T.highest_post_number || T.posts_count || 1) + ' <button type="submit">go</button></form>';
        return sk.topicHead(c, V) + '<div class="ldd-tools">' + jump + '</div>' + sk.commentsHead(V, shown)
            + '<div class="ldd-gap ldd-gap-before">' + gapLink('earlier', g.before, V) + '</div>'
            + '<div class="ldd-comments">' + treeHtml(V, sk) + '</div>'
            + '<div class="ldd-gap ldd-gap-after">' + gapLink('later', g.after, V) + '</div>';
    }
    function gapLink(dir, n, V) {
        if (!n) return '';
        const k = Math.min(n, V.chunk || CFG.chunk);
        return '<a href="#" class="ldd-gaplink" data-act="' + dir + '">' + (dir === 'earlier' ? '↑ load ' + k + ' earlier' : '↓ load ' + k + ' more') + ' (' + n + ' not loaded)</a>';
    }
    async function loadPosts(V, dir) {
        if (V.loading) return;
        V.loading = true;
        try {
            const g = gaps(V), size = V.chunk || CFG.chunk;
            const ids = dir === 'earlier' ? V.stream.slice(Math.max(1, g.lo - size), g.lo) : V.stream.slice(g.hi + 1, g.hi + 1 + size);
            if (!ids.length) return;
            const data = await jget(postsPath(V.topic.id, ids));
            const had = new Set(V.posts.keys());
            const fresh = (data.post_stream.posts || []).filter((p) => !had.has(p.post_number));
            ingest(V, data.post_stream.posts);
            D.autoHold = 0;
            for (const id of ids) if (!V.have.has(id)) V.gone.add(id);   // deleted or hidden since: do not ask again
            // Posts after the last loaded one never change where the loaded ones sit: only the threads they
            // join (and new top-level comments) are drawn again, so a long topic is not rebuilt, and its
            // images re-decoded, on every chunk. Posts loaded before the others repaint the whole tree.
            if (dir === 'later' && fresh.length) appendTopicTail(V, fresh); else repaintTopicBody(V);
        } finally { V.loading = false; queueAuto(); }
    }
    function topicChrome(V) {
        const sk = SKIN[makeCtx(V.route).theme], g = gaps(V);
        const b = q1('.ldd-gap-before', D.root), a = q1('.ldd-gap-after', D.root);
        if (b) b.innerHTML = gapLink('earlier', g.before, V);
        if (a) a.innerHTML = gapLink('later', g.after, V);
        // The head counts ("20 of 41 comments loaded") follow what is loaded now.
        const head = q1('.ldd-commenthead', D.root);
        if (head) {
            const tmp = document.createElement('div');
            tmp.innerHTML = sk.commentsHead(V, shownCount(V));
            const fresh = q1('.ldd-commenthead', tmp);
            if (fresh) head.outerHTML = fresh.outerHTML; else head.remove();
        }
    }
    function appendTopicTail(V, fresh) {
        const box = q1('.ldd-comments', D.root);
        if (!box) return;
        const sk = SKIN[makeCtx(V.route).theme];
        const all = Array.from(V.posts.values()).sort((a, b) => a.post_number - b.post_number);
        const { kids } = buildTree(all);
        const parentOf = new Map();
        kids.forEach((arr, r) => arr.forEach((k) => parentOf.set(k.post_number, r)));
        const rootOf = (n) => { while (parentOf.has(n)) n = parentOf.get(n); return n; };
        const byNum = new Map(all.map((p) => [p.post_number, p]));
        const isNew = new Set(fresh.map((p) => p.post_number));
        const touched = Array.from(new Set(fresh.map((p) => rootOf(p.post_number)))).sort((a, b) => a - b);
        for (const n of touched) {
            const t = document.createElement('template');
            t.innerHTML = treeNode(V, sk, kids, byNum.get(n), 0);
            const nodes = Array.from(t.content.children);
            const old = isNew.has(n) ? null : q1('#ldd-p-' + n, box);
            if (old) old.replaceWith(...nodes); else box.append(...nodes);
            nodes.forEach((x) => decorate(x));
        }
        topicChrome(V);
    }
    function repaintTopicBody(V) {
        const c = makeCtx(V.route), sk = SKIN[c.theme];
        const box = q1('.ldd-comments', D.root);
        if (!box) return;
        // Keep what the reader is looking at where it is when posts are inserted above it.
        const rootTop = D.root.getBoundingClientRect ? D.root.getBoundingClientRect().top : 0;
        const anchor = qa('.ldd-comment, .ldd-comtr', box).find((e) => e.getBoundingClientRect && e.getBoundingClientRect().bottom > rootTop + 1);
        const before = anchor && anchor.id ? anchor.getBoundingClientRect().top : null;
        box.innerHTML = treeHtml(V, sk);
        topicChrome(V);
        decorate(D.root);
        if (before !== null) {
            const again = q1('#' + anchor.id, D.root);
            if (again) D.root.scrollTop += again.getBoundingClientRect().top - before;
            // Images in the inserted posts have no height yet; keep the pin while they load, until the reader scrolls.
            D.pin = { id: anchor.id, top: before, until: Date.now() + 6000 };
        }
    }
    function holdPin() {
        const pin = D.pin;
        if (!pin || Date.now() > pin.until || !D.root) { D.pin = null; return; }
        const el = q1('#' + pin.id, D.root);
        if (!el) { D.pin = null; return; }
        const d = el.getBoundingClientRect().top - pin.top;
        if (d) D.root.scrollTop += d;
    }

    /* search */

    const searchPath = (q, page) => '/search.json?q=' + encodeURIComponent(q) + (page > 1 ? '&page=' + page : '');
    function absorbSearch(V, data) {
        const topics = new Map((data.topics || []).map((t) => [t.id, t]));
        const fresh = [];
        for (const p of data.posts || []) {
            const t = topics.get(p.topic_id);
            if (!t) continue;
            const uid = -(V.items.length + fresh.length + 1);
            V.users.set(uid, { id: uid, username: p.username, avatar_template: p.avatar_template });
            fresh.push({ post: p, topic: Object.assign({}, t, { posters: [{ user_id: uid }], like_count: p.like_count, created_at: p.created_at || t.created_at }) });
        }
        V.items.push(...fresh);
        const grouped = data.grouped_search_result || {};
        V.more = !!grouped.more_full_page_results && fresh.length > 0;
        return fresh;
    }
    function searchRows(c, V, items, from) {
        const sk = SKIN[c.theme];
        return items.map((it, i) => sk.listWrap(sk.row(it.topic, from + i + 1, c, V.users), 'ldd-sr')
            + '<div class="ldd-blurb">' + esc(it.post.blurb || '') + ' <a href="' + esc(topicPath(it.topic, it.post.post_number > 1 ? it.post.post_number : 0)) + '">post #' + it.post.post_number + '</a></div>').join('');
    }
    function searchInner(c, V) {
        const head = '<div class="ldd-pagehead"><h1 class="ldd-h1">search' + (V.q ? ': ' + esc(V.q) : '') + '</h1>' + searchForm(c, 'search topics and posts') + '</div>';
        if (!V.q) return head + '<p class="ldd-empty">Type something to search.</p>';
        if (!V.items.length) return head + '<p class="ldd-empty">No results.</p>';
        return head + '<div class="ldd-sresults">' + searchRows(c, V, V.items, 0) + '</div><div class="ldd-more-wrap">' + (V.more ? SKIN[c.theme].more('more results') : '') + '</div>';
    }

    /* users */

    async function userActions(V, R) {
        const filter = R.tab === 'replies' ? 5 : 4;
        const d = await jget('/user_actions.json?username=' + encodeURIComponent(R.name) + '&filter=' + filter + '&offset=' + V.offset + '&limit=30');
        const list = d.user_actions || [];
        V.actions.push(...list);
        V.offset += list.length;
        V.more = list.length >= 30;
    }
    function actionRows(c, V) {
        return V.actions.map((a) => '<li class="ldd-act"><a href="' + esc('/t/' + (a.slug || 'topic') + '/' + a.topic_id + (a.post_number > 1 ? '/' + a.post_number : '')) + '">' + esc(a.title || '') + '</a> '
            + catLink(c.site, a.category_id) + ' <span class="ldd-meta">' + when(a.created_at) + '</span>' + (a.excerpt ? '<div class="ldd-excerpt">' + esc(String(a.excerpt).replace(/<[^>]*>/g, ' ')) + '</div>' : '') + '</li>').join('');
    }
    function userInner(c, V) {
        const u = V.user, base = '/u/' + encodeURIComponent(u.username || V.route.name);
        const tabs = [['summary', base + '/summary'], ['topics', base + '/activity/topics'], ['replies', base + '/activity/replies']]
            .map(([k, h]) => '<a href="' + esc(h) + '"' + (V.route.tab === k ? ' class="ldd-cur"' : '') + '>' + k + '</a>').join(' ');
        let h = '<div class="ldd-profile">' + (u.avatar_template ? '<img class="ldd-bigavatar" src="' + esc(avatarUrl(u.avatar_template, 120)) + '" width="80" height="80" alt="">' : '')
            + '<div><h1 class="ldd-h1">' + esc(u.username || V.route.name) + (u.name ? ' <span class="ldd-realname">' + esc(u.name) + '</span>' : '') + '</h1>'
            + (u.title ? '<div class="ldd-meta">' + esc(u.title) + '</div>' : '')
            + '<div class="ldd-meta">joined ' + when(u.created_at) + (u.last_seen_at ? ' · last seen ' + when(u.last_seen_at) : '') + (u.trust_level != null ? ' · trust level ' + u.trust_level : '') + (u.badge_count ? ' · ' + plural(u.badge_count, 'badge') : '') + (u.location ? ' · ' + esc(u.location) : '') + '</div>'
            + (u.bio_cooked ? '<div class="ldd-cooked cooked ldd-bio">' + u.bio_cooked + '</div>' : '') + '</div></div><div class="ldd-subnav">' + tabs + '</div>';
        if (V.route.tab !== 'summary') {
            return h + '<ul class="ldd-ul ldd-actions">' + actionRows(c, V) + '</ul>' + (V.actions.length ? '' : '<p class="ldd-empty">Nothing to show.</p>') + '<div class="ldd-more-wrap">' + (V.more ? SKIN[c.theme].more('more') : '') + '</div>';
        }
        const s = V.summary || {};
        const stat = (k, v) => (v != null ? '<li><b>' + esc(num(v)) + '</b> ' + k + '</li>' : '');
        h += '<ul class="ldd-stats">' + stat('days visited', s.days_visited) + stat('posts read', s.posts_read_count) + stat('likes given', s.likes_given) + stat('likes received', s.likes_received) + stat('topics', s.topic_count) + stat('posts', s.post_count) + '</ul>';
        const topicLi = (t, extra) => '<li><a href="' + esc(topicPath(t)) + '">' + esc(t.title) + '</a> ' + catLink(c.site, t.category_id) + ' <span class="ldd-meta">' + extra + '</span></li>';
        const tops = (s.topic_ids || []).map((id) => V.topicsById.get(id)).filter(Boolean);
        if (tops.length) h += '<h2 class="ldd-h2">top topics</h2><ul class="ldd-ul">' + tops.map((t) => topicLi(t, plural(+t.like_count || 0, 'like') + ' · ' + plural(Math.max(0, (t.posts_count || 1) - 1), 'reply', 'replies'))).join('') + '</ul>';
        const reps = (s.replies || []).map((r) => ({ r, t: V.topicsById.get(r.topic_id) })).filter((x) => x.t);
        if (reps.length) h += '<h2 class="ldd-h2">top replies</h2><ul class="ldd-ul">' + reps.map(({ r, t }) => '<li><a href="' + esc(topicPath(t, r.post_number)) + '">' + esc(t.title) + '</a> <span class="ldd-meta">#' + r.post_number + ' · ' + plural(+r.like_count || 0, 'like') + '</span></li>').join('') + '</ul>';
        const ppl = (arr) => (arr || []).slice(0, 6).map((x) => userLink(x.username)).join(', ');
        if ((s.most_liked_by_users || []).length) h += '<p class="ldd-meta">most liked by: ' + ppl(s.most_liked_by_users) + '</p>';
        if ((s.most_replied_to_users || []).length) h += '<p class="ldd-meta">most replied to: ' + ppl(s.most_replied_to_users) + '</p>';
        const tc = (s.top_categories || []).map((x) => catLink(c.site, x.id)).filter(Boolean).join(' ');
        if (tc) h += '<p class="ldd-meta">top categories: ' + tc + '</p>';
        return h;
    }

    /* ---------- painting ---------- */

    function paint(c, inner) {
        if (!D.root) return;
        const sk = SKIN[c.theme];
        D.root.innerHTML = sk.chrome(c, inner, sk.side(c));
        D.paintedTheme = c.theme;
        decorate(D.root);
    }
    function errorHtml(e, R) {
        let msg = 'Could not load this view.';
        if (e && e.status === 429) msg = 'The forum is rate limiting requests. Try again in ' + (e.wait || 30) + ' seconds.';
        else if (e && e.status === 403) msg = 'This view needs a login (or is not allowed for your account) — HTTP 403.';
        else if (e && e.status === 404) msg = 'Not found, or you may not have access — HTTP 404.';
        else if (e && e.status) msg = 'The forum answered HTTP ' + e.status + '.';
        else if (e) msg = 'Network or parsing error: ' + esc(e.message || e);
        return '<div class="ldd-error"><h2 class="ldd-h2">Rebuilt view unavailable</h2><p>' + msg + '</p><p><a href="#" data-act="retry">retry</a> · <a href="#" data-act="native">show the stock page</a>'
            + (R && R.kind === 'search' ? ' · search may need a login on this forum' : '') + '</p></div>';
    }

    async function renderRoute() {
        const seq = ++D.seq;
        const R = here();
        if (!isRebuilt(R) || !D.root) return;
        const key = viewKey(R);
        const prev = D.shownKey;
        // Same topic, and the wanted post is already on screen: just move there.
        if (D.view && D.view.type === 'topic' && R.kind === 'topic' && D.view.route.id === R.id && (!R.post || R.post <= 1 || D.view.posts.has(R.post)) && D.rendered) {
            D.view.route = R; D.shownKey = key; D.loadingKey = '';
            if (R.post) jumpToPost(R.post, true);
            return;
        }
        D.loadingKey = key;
        if (prev && D.root) D.scroll.set(prev, D.root.scrollTop);
        D.root.classList.add('ldd-busy');
        let V;
        try {
            await getSite();
            V = await LOADERS[R.kind](R);
        } catch (e) {
            if (seq !== D.seq || !document || !document.documentElement) return;
            paint(makeCtx(R), errorHtml(e, R));
            D.view = null; D.shownKey = key; D.loadingKey = ''; D.rendered = true;
            D.root.classList.remove('ldd-busy');
            return;
        }
        if (seq !== D.seq || !document || !document.documentElement) return;
        D.view = V;
        D.shownKey = key; D.loadingKey = '';
        paint(makeCtx(R), V.inner(makeCtx(R)));
        D.rendered = true;
        D.root.classList.remove('ldd-busy');
        if (R.kind === 'topic' && R.post && R.post > 1) jumpToPost(R.post, true);
        else D.root.scrollTop = D.pop && D.scroll.has(key) ? D.scroll.get(key) : 0;
        D.pop = false;
        syncSignup();
        if (!getMe()) setTimeout(() => { if (document && D.root) syncSignup(); }, 1800);
        queueAuto();
    }
    function repaint() {
        if (!D.root || !D.view || !D.rendered) return;
        const top = D.root.scrollTop, R = D.view.route;
        paint(makeCtx(R), D.view.inner(makeCtx(R)));
        D.root.scrollTop = top;
    }
    function jumpToPost(n, flash) {
        if (!D.root || !D.view || D.view.type !== 'topic') return;
        let el = q1('#ldd-p-' + n, D.root);
        if (!el && n > 1) {
            const loaded = Array.from(D.view.posts.keys()).sort((a, b) => a - b);
            const near = loaded.filter((x) => x >= n)[0] || loaded[loaded.length - 1];
            el = near ? q1('#ldd-p-' + near, D.root) : null;
        }
        if (!el) { D.root.scrollTop = 0; return; }
        qa('.ldd-target', D.root).forEach((x) => x.classList.remove('ldd-target'));
        if (flash) el.classList.add('ldd-target');
        try { el.scrollIntoView({ block: 'start' }); } catch (e) { /* jsdom */ }
    }

    // Post-processing of Discourse's cooked HTML (decoration the Ember app would
    // normally do): safe external links, spoilers, code copy buttons, polls.
    function decorate(root) {
        if (!root) return;
        for (const a of qa('.ldd-cooked a[href]', root)) {
            let u;
            try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { continue; }
            if (u.origin !== location.origin && !a.target) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        }
        for (const s of qa('.ldd-cooked .spoiler', root)) s.classList.add('ldd-spoiler');
        for (const pre of qa('.ldd-cooked pre', root)) {
            if (pre.querySelector('.ldd-copy')) continue;
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'ldd-copy'; b.dataset.act = 'copy'; b.textContent = 'copy';
            pre.appendChild(b);
        }
        for (const poll of qa('.ldd-cooked .poll', root)) {
            if (poll.previousElementSibling && poll.previousElementSibling.classList.contains('ldd-pollnote')) continue;
            const n = document.createElement('div');
            n.className = 'ldd-pollnote';
            n.innerHTML = 'Poll: results are shown as text here; to vote, <a href="#" data-act="native">open the native view</a>.';
            poll.parentNode.insertBefore(n, poll);
        }
    }

    /* ---------- navigation: Discourse's own router, so the app stays in sync ---------- */

    function navigate(href) {
        let u;
        try { u = new URL(href, location.href); } catch (e) { return; }
        if (u.origin !== location.origin) { window.open(u.href, '_blank', 'noopener'); return; }
        const target = u.pathname + u.search + u.hash;
        D.userNav = Date.now();   // this URL change was asked for by the reader (see checkUrl)
        try {
            const mod = pageWin.require && pageWin.require('discourse/lib/url');
            const DU = mod && (mod.default || mod);
            if (DU && typeof DU.routeTo === 'function') { DU.routeTo(target); return; }
        } catch (e) { /* fall through */ }
        try {
            pageWin.history.pushState({}, '', target);
            pageWin.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
            return;
        } catch (e) { /* fall through */ }
        location.assign(target);
    }

    /* ---------- reuse the native app for everything that writes ---------- */

    async function waitFor(fn, ms) {
        const end = Date.now() + (ms || CFG.wait);
        for (;;) {
            const v = fn();
            if (v) return v;
            if (Date.now() >= end) return null;
            await sleep(80);
        }
    }
    function toast(msg, linkLabel, act) {
        if (!D.root || !document || !document.createElement) return;
        let el = q1('.ldd-toast', D.root);
        if (!el) { el = document.createElement('div'); el.className = 'ldd-toast'; el.setAttribute('role', 'status'); D.root.appendChild(el); }
        el.innerHTML = esc(msg) + (linkLabel ? ' <a href="#" data-act="' + esc(act || 'native') + '">' + esc(linkLabel) + '</a>' : '');
        el.hidden = false;
        clearTimeout(D.toast);
        D.toast = setTimeout(() => { el.hidden = true; }, 7000);
    }
    const NATIVE_SEL = {
        like: ['button.btn-toggle-reaction-like', '.discourse-reactions-reaction-button button', 'button.post-action-menu__like', 'button.toggle-like', 'button.like'],
        reply: ['button.post-action-menu__reply', 'button.reply', '.post-controls .reply'],
        bookmark: ['button.post-action-menu__bookmark', 'button.bookmark', '.bookmark-menu-trigger'],
        edit: ['button.post-action-menu__edit', 'button.edit'],
        flag: ['button.post-action-menu__flag', 'button.create-flag', 'button.flag'],
    };
    const nativePost = (n) => document.getElementById('post_' + n);
    function findIn(art, sels) {
        for (const s of sels) { const b = q1(s, art); if (b && !b.disabled) return b; }
        return null;
    }
    async function nativeButton(n, kind) {
        const art = nativePost(n);
        if (!art) return null;
        let b = findIn(art, NATIVE_SEL[kind]);
        if (b) return b;
        const more = q1('.show-more-actions', art);   // flag/bookmark/edit live behind the "..." button
        if (more) { more.click(); b = await waitFor(() => findIn(art, NATIVE_SEL[kind]), 1500); }
        return b;
    }
    // Click the stock control for this post. When the stock stream does not hold
    // the post (it loads 20 at a time), move the stock page there first.
    async function postAction(kind, n) {
        const V = D.view;
        if (!V || V.type !== 'topic') return false;
        let b = await nativeButton(n, kind);
        if (!b && !nativePost(n)) {
            toast('Moving the stock page to post #' + n + ' …');
            navigate(topicPath(V.topic, n));
            await waitFor(() => nativePost(n));
            b = await nativeButton(n, kind);
        }
        if (!b) { toast('The stock page has no usable "' + kind + '" control for post #' + n + ' (not logged in, not allowed, or not loaded).', 'open the stock page', 'native'); return false; }
        b.click();
        return true;
    }
    async function replyToTopic() {
        const find = () => q1('#topic-footer-buttons .btn.create, #topic-footer-buttons button.create, .topic-footer-main-buttons button.create');
        let b = find();
        if (!b && !getMe()) { clickNative(['.login-button', 'button.login-button']); return; }
        if (!b) b = await waitFor(find);
        if (b) { b.click(); return; }
        const V = D.view;
        if (V && V.type === 'topic' && (await postAction('reply', 1))) return;
        toast('The stock page has no reply control here.', 'open the stock page', 'native');
    }
    function clickNative(sels) {
        for (const s of sels) { const b = q1(s); if (b) { b.click(); return true; } }
        return false;
    }
    async function createTopic() {
        const find = () => q1('#create-topic, button.create-topic');
        let b = find();
        if (!b && !getMe()) { if (!clickNative(['.login-button', 'button.login-button'])) navigate('/login'); return; }
        if (!b) { navigate('/latest'); b = await waitFor(find); }
        if (b) b.click(); else toast('The stock page has no "new topic" control here.', 'open the stock page', 'native');
    }
    const setNativeValue = (ta, v) => {
        const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(ta), 'value').set;
        set.call(ta, v);
        ta.dispatchEvent(new Event('input', { bubbles: true }));
    };
    async function quotePost(n, pid) {
        const V = D.view, p = V && V.posts && V.posts.get(n);
        if (!p) return;
        let text = '';
        try {
            const sel = window.getSelection && window.getSelection();
            const el = q1('#ldd-p-' + n + ' .ldd-cooked', D.root) || (n === 1 ? q1('.ldd-submission .ldd-cooked, .ldd-storytext .ldd-cooked, .ldd-toptext .ldd-cooked', D.root) : null);
            if (sel && sel.rangeCount && !sel.isCollapsed && el && el.contains(sel.anchorNode)) text = sel.toString();
        } catch (e) { /* no selection */ }
        if (!text) {
            try { text = (await jget('/posts/' + pid + '.json', { fresh: true })).raw || ''; } catch (e) { text = ''; }
        }
        if (!text) { toast('Could not read the post text to quote.'); return; }
        const ok = n === 1 ? (await replyToTopic(), true) : await postAction('reply', n);
        if (!ok) return;
        const ta = await waitFor(() => q1('#reply-control textarea.d-editor-input'));
        if (!ta) { toast('The composer did not open.', 'open the stock page', 'native'); return; }
        const quote = '[quote="' + p.username + ', post:' + n + ', topic:' + V.topic.id + '"]\n' + text.trim() + '\n[/quote]\n\n';
        setNativeValue(ta, (ta.value ? ta.value.replace(/\s*$/, '\n\n') : '') + quote);
    }
    // After a like the post is re-read once, so the arrow and count show the truth.
    async function refreshPost(n, pid) {
        await sleep(900);
        const V = D.view;
        if (!V || V.type !== 'topic') return;
        try {
            const fresh = await jget('/posts/' + pid + '.json', { fresh: true });
            const p = V.posts.get(n);
            if (p && fresh) {
                for (const k of ['actions_summary', 'reactions', 'reaction_users_count', 'current_user_reaction', 'current_user_used_main_reaction', 'bookmarked']) if (k in fresh) p[k] = fresh[k]; else delete p[k];
                if (n === 1) repaint(); else repaintTopicBody(V);
            }
        } catch (e) { /* leave as is */ }
    }

    /* ---------- notifications (opened only by a click) ---------- */

    const NOTIF_VERB = { 1: 'mentioned you in', 2: 'replied to', 3: 'quoted you in', 4: 'edited', 5: 'liked', 6: 'sent you a message:', 9: 'posted in', 12: 'awarded you a badge', 15: 'mentioned your group in', 19: 'reacted to', 25: 'reacted to' };
    function notifHtml(d) {
        const me = getMe();
        const items = (d.notifications || []).map((n) => {
            const dt = n.data || {};
            const who = dt.display_username || dt.username || '';
            const title = n.fancy_title || dt.topic_title || dt.badge_name || '';
            const href = n.topic_id ? topicPath({ id: n.topic_id, slug: n.slug }, n.post_number > 1 ? n.post_number : 0) : (me ? '/u/' + encodeURIComponent(me.username) + '/notifications' : '/');
            return '<a class="ldd-ni' + (n.read ? '' : ' ldd-unread') + '" href="' + esc(href) + '"><b>' + esc(who) + '</b> ' + esc(NOTIF_VERB[n.notification_type] || 'notified you about') + ' ' + (n.fancy_title ? n.fancy_title : esc(title)) + ' ' + when(n.created_at) + '</a>';
        }).join('');
        return (items || '<div class="ldd-ni">No recent notifications.</div>') + (me ? '<a class="ldd-ni ldd-all" href="/u/' + encodeURIComponent(me.username) + '/notifications">all notifications (stock page)</a>' : '');
    }
    async function toggleNotif() {
        const box = q1('.ldd-notif', D.root);
        if (!box) return;
        if (!box.hidden) { box.hidden = true; return; }
        box.hidden = false;
        if (!getMe()) { box.innerHTML = '<div class="ldd-ni">Log in to see notifications.</div>'; return; }
        box.innerHTML = '<div class="ldd-ni">loading…</div>';
        try { box.innerHTML = notifHtml(await jget('/notifications.json?recent=true&limit=20&silent=true', { fresh: true })); }
        catch (e) { box.innerHTML = '<div class="ldd-ni">Could not load notifications' + (e.status ? ' (HTTP ' + e.status + ')' : '') + '.</div>'; }
    }

    /* ---------- events ---------- */

    function openLightbox(href) {
        closeLightbox();
        const o = document.createElement('div');
        o.className = 'ldd-lightbox';
        o.setAttribute('role', 'dialog');
        o.innerHTML = '<img src="' + esc(href) + '" alt=""><a href="' + esc(href) + '" target="_blank" rel="noopener">open original</a>';
        o.addEventListener('click', (ev) => { if (ev.target.tagName !== 'A') closeLightbox(); });
        D.root.appendChild(o);
    }
    function closeLightbox() { const o = q1('.ldd-lightbox', D.root || document); if (o) o.remove(); }

    async function loadMoreClick(el) {
        const V = D.view;
        if (!V || !V.loadMore || V.loading) return;
        V.loading = true;
        const label = el && el.textContent;
        if (el) el.textContent = 'loading…';
        try { await V.loadMore(makeCtx(V.route)); D.autoHold = 0; }
        catch (e) { holdAuto(e); toast(e && e.status === 429 ? 'Rate limited; wait ' + (e.wait || 30) + 's.' : 'Could not load more.'); if (el) el.textContent = label; }
        finally { V.loading = false; queueAuto(); }
    }
    function toggleCollapse(n) {
        const V = D.view;
        if (!V || V.type !== 'topic') return;
        const key = V.topic.id + ':' + n, el = q1('#ldd-p-' + n, D.root);
        if (!el) return;
        const on = !D.collapsed.has(key);
        if (on) D.collapsed.add(key); else D.collapsed.delete(key);
        el.classList.toggle('ldd-collapsed', on);
        const x = q1('.ldd-expand', el);
        if (x) x.textContent = on ? '[+]' : '[–]';
    }
    async function handleAct(el) {
        const act = el.dataset.act, n = +el.dataset.post || 0, pid = +el.dataset.pid || 0, V = D.view;
        switch (act) {
            case 'native': toggleView(); break;
            case 'login': if (!clickNative(['.login-button', 'button.login-button'])) navigate('/login'); break;
            case 'signup': signupClick(); break;
            case 'create': createTopic(); break;
            case 'bell': toggleNotif(); break;
            case 'more': loadMoreClick(el); break;
            case 'earlier': case 'later': if (V && V.type === 'topic') { el.textContent = 'loading…'; loadPosts(V, act).catch((e) => holdAuto(e) || toast(e && e.status === 429 ? 'Rate limited; wait ' + (e.wait || 30) + 's.' : 'Could not load posts.')); } break;
            case 'load-op': if (V && V.type === 'topic' && V.stream.length) { jget(postsPath(V.topic.id, [V.stream[0]])).then((d) => { ingest(V, d.post_stream.posts); repaint(); }).catch(() => toast('Could not load the original post.')); } break;
            case 'collapse': toggleCollapse(n); break;
            case 'parent': {
                const t = q1('#ldd-p-' + n, D.root);
                if (t) { qa('.ldd-target', D.root).forEach((x) => x.classList.remove('ldd-target')); t.classList.add('ldd-target'); try { t.scrollIntoView({ block: 'start' }); } catch (e) { /* jsdom */ } }
                else navigate(el.getAttribute('href'));
                break;
            }
            case 'reply-topic': replyToTopic(); break;
            case 'reply': if (n === 1) replyToTopic(); else postAction('reply', n); break;
            case 'quote': quotePost(n, pid); break;
            case 'like': if (await postAction('like', n)) refreshPost(n, pid); break;
            case 'bookmark': postAction('bookmark', n); break;
            case 'edit': postAction('edit', n); break;
            case 'flag': postAction('flag', n); break;
            case 'share': {
                const url = location.origin + topicPath(V.topic, n);
                try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch (e) { toast(url); }
                break;
            }
            case 'copy': {
                const pre = el.closest('pre'), code = pre && (q1('code', pre) || pre);
                try { await navigator.clipboard.writeText(code ? code.textContent : ''); el.textContent = 'copied'; setTimeout(() => { el.textContent = 'copy'; }, 1500); } catch (e) { /* clipboard blocked */ }
                break;
            }
            case 'retry': D.shownKey = ''; D.loadingKey = ''; D.cache.clear(); renderRoute(); break;
            default: break;
        }
    }
    function onRootClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        const box = q1('.ldd-notif', D.root);
        if (box && !box.hidden && !t.closest('.ldd-notif') && !t.closest('[data-act="bell"]')) box.hidden = true;
        const sp = t.closest('.ldd-spoiler');
        if (sp && !sp.classList.contains('ldd-revealed')) { e.preventDefault(); e.stopPropagation(); sp.classList.add('ldd-revealed'); return; }
        const lb = t.closest('.ldd-cooked a.lightbox, .ldd-cooked .lightbox-wrapper img');
        if (lb && !(e.ctrlKey || e.metaKey || e.shiftKey || e.button)) {
            const a = lb.tagName === 'A' ? lb : lb.closest('a');
            const href = (a && a.getAttribute('href')) || lb.getAttribute('src');
            if (href) { e.preventDefault(); openLightbox(href); return; }
        }
        const actEl = t.closest('[data-act]');
        if (actEl && D.root.contains(actEl)) { e.preventDefault(); handleAct(actEl); return; }
        const a = t.closest('a[href]');
        if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        if (a.target === '_blank' || a.hasAttribute('download')) return;
        const href = a.getAttribute('href');
        if (!href || href.charAt(0) === '#' || /^(mailto|tel|javascript):/i.test(href)) return;
        let u;
        try { u = new URL(a.href, location.href); } catch (err) { return; }
        if (u.origin !== location.origin) return;
        if (/^\/(uploads|secure-uploads|user_avatar|letter_avatar|images|assets|plugins|admin\/plugins\/.*\/download|raw|u\/[^/]+\/card)\b/.test(u.pathname) || /\.(png|jpe?g|gif|webp|svg|pdf|zip|json)$/i.test(u.pathname)) return;
        e.preventDefault();
        navigate(u.pathname + u.search + u.hash);
    }
    function onRootSubmit(e) {
        const f = e.target;
        if (!f || !f.dataset) return;
        const kind = f.dataset.form;
        if (!kind) return;
        e.preventDefault();
        const data = new FormData(f);
        if (kind === 'search') {
            const qv = String(data.get('q') || '').trim();
            if (qv) navigate('/search?q=' + encodeURIComponent(qv));
        } else if (kind === 'jump') {
            const n = parseInt(data.get('n'), 10);
            if (n > 0 && D.view && D.view.type === 'topic') navigate(topicPath(D.view.topic, n));
        }
    }
    // Load the next page / posts when the reader is near the bottom (one request at a time). Called on
    // scroll, and again after every paint and every load: when the content is shorter than the window,
    // or the reader is already at the bottom when a load finishes, no further scroll event will come.
    function maybeAuto() {
        if (!store.autopage || !D.view || D.view.loading || !D.rendered || !D.root) return;
        if (Date.now() < (D.autoHold || 0)) return;                     // a load failed a moment ago: do not hammer
        const r = D.root;
        if (!r.clientHeight) return;                                   // not laid out (hidden, or no layout engine)
        if (r.scrollHeight - r.scrollTop - r.clientHeight > 700) return;
        const wait = 600 - (Date.now() - D.lastAuto);
        if (wait > 0) {                                                  // one request per 600 ms; look again afterwards
            if (!D.autoT) D.autoT = setTimeout(() => { D.autoT = 0; if (document && D.root) maybeAuto(); }, wait + 20);
            return;
        }
        const V = D.view;
        if (V.type === 'topic') {
            const g = gaps(V);
            if (g.after) { D.lastAuto = Date.now(); loadPosts(V, 'later').catch(holdAuto); }
        } else if (V.loadMore && V.more) {
            D.lastAuto = Date.now();
            loadMoreClick(q1('[data-act="more"]', r));
        }
    }
    const onRootScroll = maybeAuto;
    // After a failed load (429 or network) auto-load pauses; the reader's own click, or choosing
    // "Auto-load more" again, clears the pause and tries now.
    function holdAuto(e) {
        const ms = e && e.status === 429 ? (e.wait || 30) * 1000 : 15000;
        D.autoHold = Date.now() + ms;
        setTimeout(() => { if (document && D.root) maybeAuto(); }, ms + 50);
    }
    function setAuto(on) {
        store.autopage = !!on;
        D.autoHold = 0; D.lastAuto = 0;
        refreshMenu(); renderChip();
        if (on) maybeAuto();
    }
    const queueAuto = () => setTimeout(() => { if (document && D.root) maybeAuto(); }, 120);
    function bindRoot(root) {
        if (root.__lddBound) return;
        root.__lddBound = true;
        root.addEventListener('click', onRootClick);
        root.addEventListener('submit', onRootSubmit);
        root.addEventListener('scroll', onRootScroll, { passive: true });
        root.addEventListener('load', holdPin, true);                       // images arriving above the reader
        for (const ev of ['wheel', 'touchstart', 'mousedown', 'keydown']) root.addEventListener(ev, () => { D.pin = null; }, { passive: true, capture: true });
    }

    /* ---------- switching between the rebuilt view and the stock page ---------- */

    function toggleView() {
        store.on = !store.on;
        D.failsafe = false;
        apply();
        refreshMenu();
        settleChip();
    }
    // The label is derived from the saved setting and the URL. It is drawn at once on every change, and
    // again a moment later (the stock app may still be switching routes), so it never shows a past state.
    function settleChip() { for (const ms of [60, 400]) setTimeout(() => { if (document && document.body) renderChip(); }, ms); }
    // The saved setting is shared by every linux.do tab. When this tab is looked at again, read it again.
    function resync() { if (!document.hidden) schedule(); }
    const DD_CLASSES = ['ldd-reddit', 'ldd-lobsters', 'ldd-hn', 'ldd-light', 'ldd-dark'];
    function disguiseWanted() { return store.theme !== 'off' && store.on && !D.failsafe && isRebuilt(here()); }
    function ensureRoot() {
        if (!document.body) return null;
        if (!D.root || !D.root.isConnected) {
            D.root = document.getElementById('ldd-root');
            if (!D.root) {
                D.root = document.createElement('div');
                D.root.id = 'ldd-root';
                D.root.innerHTML = '<div class="ldd-loading">loading…</div>';
                D.rendered = false; D.shownKey = ''; D.loadingKey = '';
                document.body.appendChild(D.root);
            }
            bindRoot(D.root);
        }
        return D.root;
    }
    function applyDisguise() {
        const cl = document.documentElement.classList;
        const wanted = disguiseWanted();
        if (cl.contains('ldd-on') !== wanted) cl.toggle('ldd-on', wanted);
        if (!wanted) return;
        const root = ensureRoot();
        if (!root) return;
        const want = ['ldd-' + store.theme, 'ldd-' + resolvedMode()];
        for (const c of DD_CLASSES) { const on = want.includes(c); if (root.classList.contains(c) !== on) root.classList.toggle(c, on); }
        if (!D.guard && LIVE) {
            D.guard = setTimeout(() => { D.guard = 0; if (!D.rendered && disguiseWanted()) { D.failsafe = true; apply(); } }, CFG.guard);
        }
        const key = viewKey(here());
        if (D.shownKey !== key && D.loadingKey !== key) renderRoute();
        else if (D.rendered && D.paintedTheme && D.paintedTheme !== store.theme) repaint();
    }
    // Chrome's Navigation API tells a new history entry (a click, Back, Forward) from the same entry
    // rewritten in place. Elsewhere it is unknown and every URL change counts as a navigation.
    const entryKey = () => { try { const n = pageWin.navigation; return n && n.currentEntry ? n.currentEntry.key : ''; } catch (e) { return ''; } };
    function checkUrl() {
        checkMe();
        const h = location.pathname + location.search;
        const key = entryKey();
        if (h === D.href) { D.navKey = key; return; }
        const same = key && key === D.navKey && !(Date.now() - (D.userNav || 0) < 3000);
        D.href = h;
        D.navKey = key;
        // The stock topic page rewrites its own URL to the post under the reader (/t/slug/1/7) as it
        // scrolls, with replaceState. That is not a request to go to post 7: moving the view there
        // would scroll it away from the top of a topic that was just opened.
        const R = here();
        if (same && !D.pop && R.kind === 'topic' && D.view && D.view.type === 'topic' && D.view.route.id === R.id && D.rendered) return;
        D.failsafe = false;
        apply();
        settleChip();
    }

    /* ---------- disguise stylesheet ---------- */

    // Page backgrounds: HN's table colour sits on a plain page.
    const PAGE = { hn: { light: '#ffffff', dark: '#121211' } };
    function disguiseVars() {
        let out = '';
        for (const theme of THEMES) {
            for (const mode of ['light', 'dark']) {
                const b = BASE[theme][mode];
                const page = (PAGE[theme] && PAGE[theme][mode]) || b.secondary;
                const pairs = {
                    page, bg: b.secondary, fg: b.primary, link: b.link, title: b.title, visited: b.read, meta: b.meta, rank: b.rank, user: b.user,
                    head: b.header, headtext: b.headerText, headborder: b.headerBorder, tabbg: b.tabBg, tabborder: b.tabBorder, tabactive: b.tabActive,
                    opbg: b.opBg, opborder: b.opBorder, thread: b.thread, tagbg: b.tagBg, tagborder: b.tagBorder, tagtext: b.tagText,
                    accent: b.quaternary, hl: b.highlight, danger: b.danger, love: b.love,
                    alt: mode === 'dark' ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.03)', code: 'rgba(127,127,127,.15)',
                };
                out += '#ldd-root.ldd-' + theme + '.ldd-' + mode + ' {\n' + Object.keys(pairs).map((k) => '  --ldd-' + k + ': ' + pairs[k] + ';').join('\n')
                    + '\n  --ldd-font: ' + FONTS[theme] + ';\n  color-scheme: ' + mode + ';\n}\n';
            }
        }
        return out;
    }

    const DD_BASE = `
html.ldd-on .d-header-wrap, html.ldd-on .footer-nav-widget, html.ldd-on .footer-nav-ipad { display: none !important; }
html.ldd-on #reply-control.closed { visibility: hidden; }
html.ldd-on body { overflow: hidden !important; }
html:not(.ldd-on) #ldd-root { display: none !important; }
#ldd-root { position: fixed; inset: 0; z-index: 300; overflow: auto; overscroll-behavior: contain; background: var(--ldd-page); color: var(--ldd-fg); font-family: var(--ldd-font); -webkit-text-size-adjust: 100%; text-align: left; }
html.ldd-on body:has(#reply-control.open) #ldd-root::after { content: ""; display: block; height: 46vh; }
#ldd-root *, #ldd-root *::before, #ldd-root *::after { box-sizing: border-box; }
#ldd-root.ldd-busy { cursor: progress; }
#ldd-root.ldd-busy .ldd-content, #ldd-root.ldd-busy #ldd-inside, #ldd-root.ldd-busy .ldd-hnbody { opacity: .65; }
#ldd-root a { color: var(--ldd-link); text-decoration: none; cursor: pointer; }
#ldd-root a:hover { text-decoration: underline; }
#ldd-root img { max-width: 100%; }
#ldd-root p { margin: .4em 0; }
#ldd-root .ldd-clear { clear: both; }
#ldd-root .ldd-items > * { content-visibility: auto; contain-intrinsic-size: auto 56px; }
#ldd-root.ldd-hn .ldd-items > * { contain-intrinsic-size: auto 36px; }
#ldd-root .ldd-loading, #ldd-root .ldd-empty, #ldd-root .ldd-error { padding: 24px; color: var(--ldd-meta); }
#ldd-root .ldd-error { color: var(--ldd-fg); }
#ldd-root .ldd-h1 { font-size: 1.5em; margin: .3em 0; font-weight: bold; }
#ldd-root .ldd-h2 { font-size: 1.15em; margin: 1em 0 .3em; }
#ldd-root .ldd-desc, #ldd-root .ldd-meta, #ldd-root .ldd-csub, #ldd-root .ldd-no { color: var(--ldd-meta); }
#ldd-root .ldd-no { font-size: .9em; }
#ldd-root .ldd-sw { display: inline-block; width: .8em; height: .8em; margin-right: .4em; vertical-align: baseline; border-radius: 2px; }
#ldd-root .ldd-cat { color: var(--ldd-link); }
#ldd-root .ldd-cat::before { content: ""; display: inline-block; width: .65em; height: .65em; margin-right: .3em; background: var(--ldd-cat, #888); border-radius: 2px; }
#ldd-root .ldd-new { color: var(--ldd-accent); }
#ldd-root .ldd-flag { font-size: .8em; font-weight: bold; color: var(--ldd-meta); text-transform: uppercase; }
#ldd-root .ldd-pin { color: var(--ldd-accent); }
#ldd-root .ldd-op, #ldd-root .ldd-staff { font-size: .75em; font-weight: bold; padding: 0 .3em; border-radius: 2px; background: var(--ldd-tagbg); border: 1px solid var(--ldd-tagborder); color: var(--ldd-tagtext); }
#ldd-root .ldd-staff { color: var(--ldd-accent); }
#ldd-root .ldd-badge { background: var(--ldd-accent); color: #fff; padding: 0 .35em; border-radius: 8px; font-size: .9em; }
#ldd-root kbd { font: inherit; padding: 0 .3em; border: 1px solid var(--ldd-thread); border-radius: 3px; }
#ldd-root .ldd-search input { font: inherit; font-size: 12px; padding: 2px 4px; border: 1px solid var(--ldd-opborder); background: var(--ldd-bg); color: var(--ldd-fg); border-radius: 2px; max-width: 100%; }
#ldd-root .ldd-create { display: inline-block; font-weight: bold; padding: 3px 10px; border: 1px solid var(--ldd-opborder); background: var(--ldd-tabbg); color: var(--ldd-link); border-radius: 3px; }
#ldd-root .ldd-create:hover { text-decoration: none; filter: brightness(.96); }
#ldd-root .ldd-sortbar, #ldd-root .ldd-subnav, #ldd-root .ldd-tools { font-size: .85em; color: var(--ldd-meta); margin: .5em 0; }
#ldd-root .ldd-tools input, #ldd-root .ldd-tools button { font: inherit; background: var(--ldd-bg); color: var(--ldd-fg); border: 1px solid var(--ldd-opborder); border-radius: 2px; }
#ldd-root .ldd-sortbar a.ldd-cur, #ldd-root .ldd-sortbar summary { font-weight: bold; }
#ldd-root .ldd-sortbar .ldd-cur { color: var(--ldd-fg); text-decoration: none; }
#ldd-root .ldd-sortmenu { display: inline-block; position: relative; }
#ldd-root .ldd-sortmenu summary { display: inline-block; cursor: pointer; list-style: none; color: var(--ldd-link); }
#ldd-root .ldd-sortmenu summary::-webkit-details-marker { display: none; }
#ldd-root .ldd-sortmenu summary::marker { content: ""; }
#ldd-root .ldd-sortmenu summary::before, #ldd-root .ldd-sortmenu[open] summary::before { content: none; display: none; }
#ldd-root .ldd-sortpop { position: absolute; z-index: 6; left: 0; top: 1.5em; min-width: 9em; background: var(--ldd-bg); border: 1px solid var(--ldd-opborder); box-shadow: 0 2px 5px rgba(0,0,0,.25); }
#ldd-root .ldd-sortpop a { display: block; padding: 3px 10px; white-space: nowrap; font-weight: normal; }
#ldd-root .ldd-sortpop a:hover { background: var(--ldd-alt); }
#ldd-root .ldd-subnav a { margin-right: .8em; }
#ldd-root .ldd-subnav .ldd-cur { font-weight: bold; color: var(--ldd-fg); }
#ldd-root .ldd-gap { padding: 6px 0; }
#ldd-root .ldd-gaplink { display: inline-block; padding: 3px 10px; border: 1px dashed var(--ldd-opborder); border-radius: 3px; }
#ldd-root .ldd-more-wrap { padding: 10px 0; }
#ldd-root .ldd-blurb { margin: -2px 0 10px 48px; font-size: .9em; color: var(--ldd-fg); opacity: .85; }
#ldd-root .ldd-target { background: var(--ldd-hl) !important; }
#ldd-root .ldd-footer { padding: 14px 10px; font-size: 11px; color: var(--ldd-meta); text-align: center; clear: both; }
#ldd-root .ldd-toast { position: fixed; left: 12px; bottom: 12px; max-width: 420px; padding: 8px 12px; background: var(--ldd-fg); color: var(--ldd-bg); border-radius: 4px; z-index: 5; font-size: 13px; box-shadow: 0 2px 10px rgba(0,0,0,.3); }
#ldd-root .ldd-toast a { color: inherit; text-decoration: underline; }
#ldd-root .ldd-notif { position: fixed; top: 44px; right: 10px; width: 360px; max-width: calc(100vw - 20px); max-height: 70vh; overflow: auto; background: var(--ldd-bg); color: var(--ldd-fg); border: 1px solid var(--ldd-opborder); box-shadow: 0 4px 16px rgba(0,0,0,.25); z-index: 4; font-size: 13px; }
#ldd-root .ldd-notif[hidden] { display: none; }
#ldd-root .ldd-ni { display: block; padding: 6px 10px; border-bottom: 1px solid var(--ldd-thread); color: var(--ldd-fg); }
#ldd-root .ldd-ni.ldd-unread { background: var(--ldd-hl); }
#ldd-root .ldd-lightbox { position: fixed; inset: 0; z-index: 6; background: rgba(0,0,0,.85); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; }
#ldd-root .ldd-lightbox img { max-width: 94vw; max-height: 88vh; object-fit: contain; }
#ldd-root .ldd-lightbox a { color: #fff; }
#ldd-root .ldd-catrow { display: flex; gap: 16px; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--ldd-thread); }
#ldd-root .ldd-catname { font-size: 1.1em; font-weight: bold; }
#ldd-root .ldd-subs { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: .9em; }
#ldd-root .ldd-n { color: var(--ldd-meta); }
#ldd-root .ldd-catstat { flex: none; text-align: right; color: var(--ldd-meta); font-size: .85em; }
#ldd-root .ldd-profile { display: flex; gap: 14px; align-items: flex-start; margin: 10px 0; }
#ldd-root .ldd-bigavatar { width: 80px; height: 80px; border-radius: 4px; flex: none; }
#ldd-root .ldd-realname { font-weight: normal; color: var(--ldd-meta); font-size: .7em; }
#ldd-root .ldd-stats { list-style: none; padding: 0; margin: 10px 0; display: flex; flex-wrap: wrap; gap: 4px 20px; }
#ldd-root .ldd-ul { margin: 0; padding-left: 1.4em; }
#ldd-root .ldd-ul li { margin: 4px 0; }
#ldd-root .ldd-excerpt { color: var(--ldd-meta); font-size: .9em; }
#ldd-root .ldd-avatar { border-radius: 2px; vertical-align: text-bottom; margin-right: .3em; }

/* Discourse's cooked HTML, kept intact and restyled */
#ldd-root .ldd-cooked { overflow-wrap: anywhere; line-height: 1.45; }
#ldd-root .ldd-cooked > :first-child { margin-top: 0; }
#ldd-root .ldd-cooked img { height: auto; }
#ldd-root .ldd-cooked img.emoji { width: 1.25em; height: 1.25em; vertical-align: text-bottom; }
#ldd-root .ldd-cooked img.avatar { width: 20px; height: 20px; border-radius: 50%; vertical-align: middle; }
#ldd-root .ldd-cooked pre { position: relative; margin: .6em 0; padding: 8px 10px; overflow: auto; background: var(--ldd-code); border: 1px solid var(--ldd-thread); border-radius: 3px; }
#ldd-root .ldd-cooked code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: .9em; background: var(--ldd-code); padding: 0 .25em; border-radius: 2px; }
#ldd-root .ldd-cooked pre code { background: none; padding: 0; }
#ldd-root .ldd-cooked .ldd-copy { position: absolute; top: 3px; right: 3px; font-size: 10px; padding: 0 5px; opacity: .6; cursor: pointer; background: var(--ldd-bg); color: var(--ldd-fg); border: 1px solid var(--ldd-thread); border-radius: 2px; }
#ldd-root .ldd-cooked blockquote { margin: .5em 0; padding: .1em 1em; border-left: 3px solid var(--ldd-thread); }
#ldd-root .ldd-cooked aside.quote { margin: .6em 0; border-left: 3px solid var(--ldd-opborder); background: var(--ldd-opbg); }
#ldd-root .ldd-cooked aside.quote .title { padding: 4px 8px; font-size: .9em; color: var(--ldd-meta); }
#ldd-root .ldd-cooked aside.quote blockquote { margin: 0; border: 0; padding: 2px 10px 6px; }
#ldd-root .ldd-cooked aside.quote .quote-controls { display: none; }
#ldd-root .ldd-cooked aside.onebox { margin: .6em 0; padding: 8px 10px; border: 1px solid var(--ldd-opborder); background: var(--ldd-opbg); overflow: hidden; }
#ldd-root .ldd-cooked aside.onebox header { font-size: .85em; color: var(--ldd-meta); }
#ldd-root .ldd-cooked aside.onebox h3 { margin: .25em 0; font-size: 1.05em; }
#ldd-root .ldd-cooked aside.onebox img.thumbnail, #ldd-root .ldd-cooked aside.onebox .onebox-avatar { float: left; max-width: 90px; max-height: 90px; margin: 0 10px 4px 0; }
#ldd-root .ldd-cooked .lightbox-wrapper .meta { display: none; }
#ldd-root .ldd-cooked .lightbox-wrapper a.lightbox { cursor: zoom-in; }
#ldd-root .ldd-cooked table { border-collapse: collapse; margin: .6em 0; }
#ldd-root .ldd-cooked th, #ldd-root .ldd-cooked td { border: 1px solid var(--ldd-thread); padding: 3px 8px; }
#ldd-root .ldd-cooked details { margin: .5em 0; border: 1px solid var(--ldd-thread); padding: 4px 8px; }
#ldd-root .ldd-cooked summary { cursor: pointer; font-weight: bold; }
#ldd-root .ldd-cooked ul, #ldd-root .ldd-cooked ol { padding-left: 1.7em; margin: .4em 0; }
#ldd-root .ldd-cooked h1, #ldd-root .ldd-cooked h2, #ldd-root .ldd-cooked h3, #ldd-root .ldd-cooked h4 { margin: .9em 0 .3em; line-height: 1.25; }
#ldd-root .ldd-cooked h1 { font-size: 1.4em; } #ldd-root .ldd-cooked h2 { font-size: 1.25em; } #ldd-root .ldd-cooked h3 { font-size: 1.1em; }
#ldd-root .ldd-cooked a.mention, #ldd-root .ldd-cooked a.hashtag-cooked { font-weight: bold; }
#ldd-root .ldd-cooked .ldd-spoiler:not(.ldd-revealed) { filter: blur(6px); cursor: pointer; user-select: none; }
#ldd-root .ldd-cooked .ldd-pollnote { margin: .5em 0; font-size: .85em; color: var(--ldd-meta); }
#ldd-root .ldd-cooked .poll { margin: .4em 0; padding: 6px 10px; border: 1px solid var(--ldd-thread); }
#ldd-root .ldd-cooked video, #ldd-root .ldd-cooked iframe { max-width: 100%; }
#ldd-root .ldd-action { color: var(--ldd-meta); }
`;

    const DD_REDDIT = `
@R { font-size: 12px; line-height: 1.35; }
@R #ldd-srbar { background: var(--ldd-tabbg); border-bottom: 1px solid var(--ldd-tabborder); padding: 2px 8px; font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@R #ldd-srbar a { color: var(--ldd-fg); }
@R #ldd-header { background: var(--ldd-head); border-bottom: 1px solid var(--ldd-headborder); padding: 6px 8px 0; min-height: 42px; display: flex; align-items: flex-end; flex-wrap: wrap; gap: 4px 14px; }
@R #ldd-logo { font: bold 22px/1 var(--ldd-font); color: var(--ldd-headtext); padding: 0 4px 6px 0; }
@R .ldd-tabmenu { list-style: none; margin: 0; padding: 0; display: flex; gap: 3px; }
@R .ldd-tabmenu a { display: block; padding: 2px 8px; font-size: 12px; font-weight: bold; color: var(--ldd-headtext); background: var(--ldd-tabbg); border: 1px solid var(--ldd-tabborder); border-bottom: 0; border-radius: 3px 3px 0 0; margin-bottom: -1px; }
@R .ldd-tabmenu .ldd-sel a { background: var(--ldd-page); color: var(--ldd-tabactive); border-color: var(--ldd-headborder); }
@R .ldd-hright { margin-left: auto; font-size: 10px; padding-bottom: 4px; color: var(--ldd-headtext); }
@R .ldd-hright a { color: var(--ldd-headtext); }
@R .ldd-side { float: right; width: 300px; padding: 10px 10px 0 0; }
@R .ldd-side .ldd-search input { width: 100%; }
@R .ldd-sidebtn { margin: 10px 0; }
@R .ldd-sidebtn .ldd-create { display: block; text-align: center; font-size: 13px; padding: 6px; }
@R .ldd-sidebox { margin: 10px 0; border: 1px solid var(--ldd-tabborder); background: var(--ldd-tabbg); padding: 6px 10px; }
@R .ldd-sidebox h3 { margin: 0 0 4px; font-size: 11px; text-transform: uppercase; color: var(--ldd-meta); }
@R .ldd-catlist { list-style: none; margin: 0 0 6px; padding: 0; columns: 1; }
@R .ldd-content { margin-right: 320px; padding: 8px 10px 20px 8px; min-height: 60vh; }
@R .ldd-thing { display: flex; align-items: flex-start; padding: 3px 0; position: relative; }
@R .ldd-thing.ldd-sticky { background: var(--ldd-alt); }
@R .ldd-rank { width: 32px; flex: none; text-align: right; color: var(--ldd-rank); font-size: 16px; line-height: 34px; margin-right: 2px; }
@R .ldd-midcol { width: 48px; flex: none; text-align: center; }
@R .ldd-arrow { display: block; width: 15px; height: 14px; margin: 0 auto; position: relative; }
@R .ldd-arrow::after { content: ""; position: absolute; left: 0; top: 2px; border: 7px solid transparent; }
@R .ldd-arrow.ldd-up::after { border-bottom: 9px solid var(--ldd-rank); border-top: 0; }
@R .ldd-arrow.ldd-down::after { border-top: 9px solid var(--ldd-rank); border-bottom: 0; }
@R a.ldd-arrow:hover::after { border-bottom-color: var(--ldd-accent); }
@R .ldd-arrow.ldd-liked::after { border-bottom-color: var(--ldd-accent); }
@R .ldd-score { font-size: 10px; font-weight: bold; color: var(--ldd-meta); line-height: 1.2; }
@R .ldd-thumb { flex: none; width: 70px; height: 50px; margin: 0 6px 0 0; overflow: hidden; border: 1px solid var(--ldd-tabborder); background: var(--ldd-tabbg); }
@R .ldd-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
@R .ldd-entry { flex: 1; min-width: 0; }
@R p.ldd-title { margin: 0 0 1px; font-size: 16px; line-height: 1.25; overflow-wrap: anywhere; }
@R a.ldd-tl { color: var(--ldd-title); }
@R .ldd-vis a.ldd-tl, @R a.ldd-tl:visited { color: var(--ldd-visited); }
@R .ldd-domain, @R .ldd-domain a { font-size: 10px; color: var(--ldd-meta); }
@R .ldd-flair { font-size: 10px; padding: 0 4px; border: 1px solid var(--ldd-tagborder); background: var(--ldd-tagbg); color: var(--ldd-tagtext); border-radius: 3px; }
@R .ldd-tagline { margin: 0; font-size: 10px; color: var(--ldd-meta); }
@R .ldd-tagline .ldd-user, @R .ldd-author { color: var(--ldd-user); }
@R .ldd-buttons { list-style: none; margin: 2px 0 0; padding: 0; font-size: 10px; font-weight: bold; color: var(--ldd-meta); }
@R .ldd-buttons li { display: inline-block; margin-right: 8px; }
@R .ldd-buttons a { color: var(--ldd-meta); }
@R .ldd-buttons a.ldd-comments { color: var(--ldd-meta); }
@R .ldd-pagehead { border: 1px solid var(--ldd-tabborder); background: var(--ldd-tabbg); padding: 6px 10px; margin-bottom: 6px; }
@R .ldd-nextprev { font-size: 12px; color: var(--ldd-meta); border: 1px solid var(--ldd-tabborder); background: var(--ldd-tabbg); padding: 3px 8px; border-radius: 3px; }
@R .ldd-submission { padding: 4px 0 8px; }
@R .ldd-submission .ldd-midcol { width: 48px; }
@R .ldd-submission p.ldd-title { font-size: 18px; }
@R .ldd-usertext { margin: 6px 0 4px; padding: 6px 12px; border: 1px solid var(--ldd-opborder); background: var(--ldd-opbg); max-width: 62em; font-size: 14px; }
@R .ldd-commenthead { margin: 12px 0 6px; padding-bottom: 4px; border-bottom: 1px solid var(--ldd-thread); font-size: 13px; }
@R .ldd-ctitle { font-weight: bold; }
@R .ldd-replybox { margin: 8px 0 12px; }
@R .ldd-comment { position: relative; padding: 4px 0 0; margin-top: 4px; }
@R .ldd-comment.ldd-odd { background: var(--ldd-alt); }
@R .ldd-comment > .ldd-midcol { position: absolute; left: 0; top: 6px; width: 16px; }
@R .ldd-comment > .ldd-entry { margin-left: 22px; padding-right: 6px; }
@R .ldd-comment > .ldd-kids { margin-left: 22px; border-left: 1px dotted var(--ldd-thread); padding-left: 2px; }
@R .ldd-comment .ldd-tagline { font-size: 11px; }
@R .ldd-comment .ldd-cooked { font-size: 14px; max-width: 62em; padding: 2px 0; }
@R .ldd-expand { color: var(--ldd-meta) !important; font-weight: bold; }
@R .ldd-pts { color: var(--ldd-meta); }
@R .ldd-hidtxt, @R .ldd-inreply { font-size: 10px; color: var(--ldd-meta); }
@R .ldd-hidtxt { display: none; }
@R .ldd-collapsed .ldd-cbody, @R .ldd-collapsed > .ldd-kids { display: none; }
@R .ldd-collapsed > .ldd-entry .ldd-hidtxt { display: inline; }
@R .ldd-collapsed > .ldd-midcol { display: none; }
@R .ldd-collapsed > .ldd-entry { margin-left: 0; }
@R .ldd-blurb { margin-left: 82px; }
@R .ldd-catrow { max-width: 62em; }
@media (max-width: 800px) {
  @R .ldd-side { float: none; width: auto; padding: 6px 10px; }
  @R .ldd-content { margin-right: 0; }
  @R .ldd-rank { width: 22px; font-size: 13px; }
  @R .ldd-midcol { width: 38px; }
  @R .ldd-thumb { width: 50px; height: 40px; }
}
`;

    const DD_LOBSTERS = `
@L { font-size: 16px; line-height: 1.4; }
@L #ldd-header { background: var(--ldd-bg); border-bottom: 1px solid var(--ldd-headborder); }
@L .ldd-hwrap { max-width: 62rem; margin: 0 auto; padding: .55rem .6rem; display: flex; align-items: baseline; flex-wrap: wrap; gap: .3rem 1.2rem; }
@L #ldd-logo { font-weight: bold; font-size: 1.45rem; color: var(--ldd-accent); letter-spacing: -.5px; }
@L #ldd-logo:hover { text-decoration: none; }
@L .ldd-nav a { margin-right: 1rem; color: var(--ldd-link); font-size: .95rem; }
@L .ldd-nav a.ldd-cur { color: var(--ldd-fg); font-weight: bold; }
@L .ldd-hright { margin-left: auto; font-size: .85rem; display: flex; gap: .8rem; align-items: baseline; flex-wrap: wrap; }
@L .ldd-hright a { color: var(--ldd-link); }
@L .ldd-hright .ldd-search input { width: 9rem; }
@L #ldd-wrapper { max-width: 62rem; margin: 0 auto; padding: .8rem .6rem 2rem; }
@L ol.ldd-stories { list-style: none; margin: 0; padding: 0; }
@L .ldd-story { display: flex; gap: .55rem; padding: .35rem 0; }
@L .ldd-story.ldd-sticky { background: var(--ldd-alt); }
@L .ldd-voters { width: 2.3rem; flex: none; text-align: center; }
@L .ldd-uparrow { display: block; width: 0; height: 0; margin: .3rem auto 0; border: 7px solid transparent; border-top: 0; border-bottom: 9px solid var(--ldd-rank); }
@L a.ldd-uparrow:hover, @L .ldd-uparrow.ldd-liked { border-bottom-color: var(--ldd-accent); }
@L .ldd-score { font-size: .8rem; color: var(--ldd-meta); }
@L .ldd-details { flex: 1; min-width: 0; }
@L .ldd-link { font-size: 1.1rem; overflow-wrap: anywhere; }
@L a.ldd-tl { color: var(--ldd-title); }
@L .ldd-vis a.ldd-tl, @L a.ldd-tl:visited { color: var(--ldd-visited); }
@L .ldd-tag { display: inline-block; font-size: .7rem; line-height: 1.2; padding: 0 .35em; margin-left: .3rem; background: var(--ldd-tagbg); border: 1px solid var(--ldd-tagborder); color: var(--ldd-tagtext); border-radius: 3px; vertical-align: .1em; }
@L a.ldd-tag { color: var(--ldd-tagtext); }
@L .ldd-tagcat::before { content: ""; display: inline-block; width: .55em; height: .55em; margin-right: .3em; background: var(--ldd-cat, #888); border-radius: 50%; }
@L .ldd-domain { font-size: .8rem; color: var(--ldd-meta) !important; margin-left: .4rem; }
@L .ldd-byline { font-size: .8rem; color: var(--ldd-meta); margin-top: .1rem; }
@L .ldd-byline a { color: var(--ldd-meta); }
@L .ldd-byline a.ldd-user, @L .ldd-byline a.ldd-author { color: var(--ldd-user); }
@L .ldd-pagehead { margin-bottom: .6rem; padding-bottom: .4rem; border-bottom: 1px solid var(--ldd-thread); }
@L .ldd-pagelinks { padding: .6rem 3rem; }
@L .ldd-storytext { margin: .6rem 0 1rem; padding: .7rem 1.1rem; border: 1px solid var(--ldd-opborder); background: var(--ldd-opbg); border-radius: 3px; }
@L .ldd-storyhead .ldd-story { padding-top: 0; }
@L .ldd-commenthead { margin: 1rem 0 .6rem; padding-bottom: .3rem; border-bottom: 1px solid var(--ldd-thread); }
@L .ldd-commenthead .ldd-create { margin-left: 1rem; font-size: .85rem; }
@L .ldd-comment { margin-top: .35rem; }
@L .ldd-cbox { display: flex; gap: .4rem; padding: .3rem .6rem .35rem .2rem; border: 1px solid var(--ldd-thread); background: var(--ldd-opbg); border-radius: 3px; }
@L .ldd-cbox .ldd-voters { width: 1.6rem; }
@L .ldd-cbox .ldd-cooked { font-size: 1rem; padding: .15rem 0; }
@L .ldd-cacts { margin-top: .15rem; }
@L .ldd-kids { margin-left: 1.1rem; padding-left: .6rem; border-left: 2px solid var(--ldd-thread); }
@L .ldd-expand { color: var(--ldd-meta) !important; }
@L .ldd-hidtxt, @L .ldd-inreply { color: var(--ldd-meta); }
@L .ldd-hidtxt { display: none; }
@L .ldd-collapsed .ldd-cbody, @L .ldd-collapsed > .ldd-kids { display: none; }
@L .ldd-collapsed > .ldd-cbox .ldd-hidtxt { display: inline; }
@L .ldd-collapsed > .ldd-cbox { opacity: .75; }
@L .ldd-blurb { margin-left: 2.9rem; }
@L .ldd-cats { max-width: 52rem; }
@media (max-width: 700px) { @L .ldd-hright .ldd-search { display: none; } @L .ldd-kids { margin-left: .5rem; padding-left: .4rem; } }
`;

    const DD_HN = `
@H { font-size: 10pt; line-height: 1.3; }
@H #ldd-hnmain { width: 85%; max-width: 1200px; margin: 8px auto 0; background: var(--ldd-bg); min-height: 90vh; }
@H #ldd-header { background: var(--ldd-head); color: var(--ldd-headtext); padding: 2px; display: flex; align-items: center; flex-wrap: wrap; gap: 2px 6px; font-size: 10pt; }
@H #ldd-logo { display: inline-block; width: 20px; height: 20px; border: 1px solid #fff; margin: 0 4px 0 1px; background: var(--ldd-accent); color: #fff !important; font-weight: bold; text-align: center; line-height: 18px; }
@H #ldd-logo:hover { text-decoration: none; }
@H .ldd-pagetop a, @H .ldd-hright a { color: var(--ldd-headtext); }
@H .ldd-pagetop a.ldd-cur { color: #fff; }
@H .ldd-hnname a { color: var(--ldd-headtext); }
@H .ldd-hnname { margin-right: 6px; }
@H .ldd-pagetop .ldd-create { all: unset; cursor: pointer; color: var(--ldd-headtext); }
@H .ldd-pagetop .ldd-create:hover { text-decoration: underline; }
@H .ldd-hright { margin-left: auto; padding-right: 4px; font-size: 10pt; }
@H #ldd-pagespace { height: 10px; }
@H .ldd-hnbody { padding-bottom: 12px; }
@H .ldd-athing { position: relative; padding: 2px 6px 2px 54px; margin-bottom: 6px; }
@H .ldd-athing.ldd-sticky { background: var(--ldd-alt); }
@H .ldd-rank { position: absolute; left: 0; width: 32px; text-align: right; color: var(--ldd-rank); font-size: 10pt; top: 2px; }
@H .ldd-athing > .ldd-votelinks { position: absolute; left: 36px; top: 5px; }
@H .ldd-votearrow { display: inline-block; width: 0; height: 0; border: 5px solid transparent; border-top: 0; border-bottom: 10px solid var(--ldd-rank); vertical-align: middle; }
@H a.ldd-votearrow:hover, @H .ldd-votearrow.ldd-liked { border-bottom-color: var(--ldd-accent); }
@H .ldd-titleline { font-size: 10pt; overflow-wrap: anywhere; }
@H .ldd-titleline a.ldd-tl { color: var(--ldd-title); }
@H .ldd-vis a.ldd-tl, @H a.ldd-tl:visited { color: var(--ldd-visited); }
@H .ldd-sitebit { font-size: 8pt; color: var(--ldd-meta); }
@H .ldd-tag { font-size: 8pt; color: var(--ldd-meta) !important; margin-left: 4px; }
@H .ldd-subtext { font-size: 8pt; color: var(--ldd-meta); padding-top: 1px; }
@H .ldd-subtext a, @H .ldd-comhead a { color: var(--ldd-meta); }
@H .ldd-subtext a:hover, @H .ldd-comhead a:hover { text-decoration: underline; }
@H .ldd-morerow { padding: 8px 6px 8px 54px; }
@H .ldd-morelink { color: var(--ldd-fg) !important; }
@H .ldd-pagehead { padding: 2px 6px 6px 54px; }
@H .ldd-subnav, @H .ldd-sortbar, @H .ldd-tools { padding-left: 54px; }
@H .ldd-fatitem .ldd-athing { margin-bottom: 4px; }
@H .ldd-toptext { margin: 8px 12px 8px 54px; font-size: 10pt; }
@H .ldd-addcomment { margin: 8px 0 14px 54px; }
@H .ldd-addcomment .ldd-create { font-size: 10pt; padding: 2px 10px; }
@H .ldd-commenthead { padding: 0 0 6px 54px; }
@H .ldd-comments { padding-bottom: 8px; }
@H .ldd-comrow { display: flex; align-items: flex-start; padding: 6px 8px 0 6px; }
@H .ldd-comrow > .ldd-votelinks { width: 22px; flex: none; text-align: center; padding-top: 3px; }
@H .ldd-defaultcell { flex: 1; min-width: 0; }
@H .ldd-comhead { font-size: 8pt; color: var(--ldd-meta); }
@H .ldd-comhead .ldd-hnuser { color: var(--ldd-meta); }
@H .ldd-comhead .ldd-expand { color: var(--ldd-meta) !important; }
@H .ldd-comment .ldd-cooked, @H .ldd-cbody .ldd-cooked { font-size: 10pt; margin-top: 2px; }
@H .ldd-reply { font-size: 8pt; margin: 4px 0 6px; }
@H .ldd-reply a { color: var(--ldd-fg); text-decoration: underline; }
@H .ldd-hidtxt, @H .ldd-inreply { color: var(--ldd-meta); }
@H .ldd-hidtxt { display: none; }
@H .ldd-collapsed .ldd-cbody, @H .ldd-collapsed > .ldd-kids { display: none; }
@H .ldd-collapsed > .ldd-comrow .ldd-hidtxt { display: inline; }
@H .ldd-hnfoot { border-top: 2px solid var(--ldd-accent); padding: 10px 0 14px; text-align: center; font-size: 8pt; }
@H .ldd-hnfoot input { font-size: 10pt; padding: 1px 3px; background: #ffffff; color: #000000; border: 1px solid #828282; border-radius: 0; }
@H.ldd-dark .ldd-hnfoot input { background: #2a2a28; color: #e8e8e8; border-color: #8a8a82; }
@H .ldd-hnfoot .ldd-search { margin-bottom: 8px; }
@H .ldd-catrow { padding-left: 54px; border-bottom: 0; }
@H .ldd-blurb { margin-left: 54px; font-size: 9pt; }
@H .ldd-profile, @H .ldd-stats, @H .ldd-ul, @H .ldd-h2, @H p.ldd-meta { margin-left: 54px; }
@H .ldd-empty, @H .ldd-error { padding-left: 54px; }
@H .ldd-notif { top: 30px; }
@media (max-width: 760px) { @H #ldd-hnmain { width: 100%; margin-top: 0; } @H .ldd-athing { padding-left: 44px; } @H .ldd-rank { width: 24px; } @H .ldd-athing > .ldd-votelinks { left: 28px; } @H .ldd-comrow { padding-right: 4px; } }
`;

    function disguiseCss() {
        const sc = (s) => s.replace(/@R/g, '#ldd-root.ldd-reddit').replace(/@L/g, '#ldd-root.ldd-lobsters').replace(/@H/g, '#ldd-root.ldd-hn');
        return '/* linux-do-themes ' + VERSION + ' rebuilt view */\n' + disguiseVars() + DD_BASE + sc(DD_REDDIT) + sc(DD_LOBSTERS) + sc(DD_HN);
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
        // Discourse is a single-page app: follow its route changes.
        window.addEventListener('popstate', () => { D.pop = true; setTimeout(checkUrl, 0); });
        window.addEventListener('hashchange', checkUrl);
        window.addEventListener('focus', resync);
        document.addEventListener('visibilitychange', resync);
        try { const nav = pageWin.navigation; if (nav && nav.addEventListener) nav.addEventListener('currententrychange', () => setTimeout(checkUrl, 0)); } catch (e) { /* no Navigation API */ }
        D.href = location.pathname + location.search;
        D.navKey = entryKey();
        if (LIVE) D.poll = setInterval(checkUrl, CFG.poll);
    }

    if (globalThis.__LDT_TEST) {
        globalThis.__ldt = { disguise: { D, CFG, SKIN, LOADERS, parseRoute, buildTree, viewKey, jget, makeCtx, renderRoute, repaint, navigate, handleAct, applyDisguise, disguiseCss, checkUrl, toggleView, decorate, likeInfo, gaps, getMe, getSite, NATIVE_SEL, unreadCount }, componentVars, onAccent, SIDE, boot, apply, store, fullCss, paletteCss, discourseVars, BASE, THEMES, CHOICES, MODES, cycleTheme, cycleMode, setTheme, setMode, isEditable, VERSION };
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
