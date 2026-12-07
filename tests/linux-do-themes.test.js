'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'linux-do-themes', 'linux-do-themes.user.js');
const SRC = fs.readFileSync(FILE, 'utf8');
const FIX = path.join(__dirname, 'fixtures', 'linux-do');
const FIXTURES = ['latest', 'category', 'categories', 'topic', 'poll', 'search', 'search-menu', 'user', 'extras'];
const RAW = 'https://raw.githubusercontent.com/aromaw/browser-scripts/main/linux-do-themes/linux-do-themes.user.js';
const STATES = [
    ['reddit', 'light'], ['reddit', 'dark'], ['lobsters', 'light'], ['lobsters', 'dark'], ['hn', 'light'], ['hn', 'dark'],
];

// Elements a linux.do user interacts with. None may become hidden or lose its box.
const FUNCTIONAL = [
    '#header-search-input', '.search-menu', '.search-menu .search-icon', '.d-header button', '.d-header a',
    '#toggle-current-user', '.user-menu .user-menu-tab', '.quick-access-panel a', '.notifications-dismiss',
    '.sidebar-wrapper a', '.sidebar-wrapper button', '.btn-sidebar-toggle',
    '#navigation-bar a', '.category-breadcrumb summary', '.topic-list th button', '.topic-list a.title', '.topic-list .posters a',
    '.topic-list td.num a', '.topic-list .discourse-tag', '.topic-list .badge-category__wrapper',
    '.topic-post', '.post-controls button', '.show-replies', '.reply-to-tab', '.embedded-posts', '.load-more-replies button',
    '.discourse-reactions-actions button', '.post-action-menu__bookmark', '.post-action-menu__flag', '.post-action-menu__edit',
    '.quote-button button', '.topic-timeline', '.timeline-scroller', '.timeline-footer-controls button', '#topic-footer-buttons button',
    '.poll', '.poll button', '.cooked pre code', '.cooked a.lightbox', '.cooked .mention', '.cooked img.emoji', '.cooked details summary',
    '.user-card', '.usercard-controls button', '#reply-control', '#reply-control textarea', '#reply-control .d-editor-button-bar button',
    '#reply-control .save-or-cancel button', '#reply-title', '.d-modal button', '.d-modal textarea', '.d-modal input',
    '.keyboard-shortcuts-modal kbd', '.pswp button', '.pswp__img', '.admin-contents a', '.admin-contents button',
    '.login-button', '.sign-up-button', '.show-more .alert a', '.sidebar-section-link.active', '.timeline-handle',
    '.fps-result a', '.search-container input', '.user-main a', '.category-list a', '.edit-topic',
];

const quiet = new VirtualConsole();

function load(fixture, values, opts) {
    const o = opts || {};
    const html = fs.readFileSync(path.join(FIX, fixture + '.html'), 'utf8');
    const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://linux.do/latest', virtualConsole: quiet });
    const w = dom.window;
    const store = Object.assign({ ldt_on: false }, values || {});
    w.GM_getValue = (k, d) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : d);
    w.GM_setValue = (k, v) => { store[k] = v; };
    w.__menus = [];
    w.GM_registerMenuCommand = (name, fn) => { w.__menus.push({ name, fn, live: true }); return w.__menus.length; };
    w.GM_unregisterMenuCommand = (id) => { w.__menus[id - 1].live = false; };
    if (o.dark !== undefined) w.matchMedia = (q) => ({ matches: /dark/.test(q) && o.dark, addEventListener() {}, removeEventListener() {} });
    w.__LDT_TEST = true;
    w.eval(SRC);
    return { dom, w, doc: w.document, store, api: w.__ldt };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

function bodyWithoutChip(doc) {
    const clone = doc.body.cloneNode(true);
    const chip = clone.querySelector('#ldt-chip');
    if (chip) chip.remove();
    return clone.innerHTML;
}

// Rendered state of an element including its ancestors: a hidden parent hides the control too.
function shown(w, el) {
    const out = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const cs = w.getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden') out.push(n.tagName + '.' + n.className + ':' + cs.display + '/' + cs.visibility);
    }
    return out.join(' < ') || 'shown';
}

function themedCss(api) {
    return api.fullCss().replace(/#ldt-chip[^{]*\{[^}]*\}/g, '');
}

function rules(cssText) {
    return cssText.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((r) => r.trim()).filter(Boolean).map((r) => {
        const i = r.indexOf('{');
        return { selector: r.slice(0, i).trim(), body: r.slice(i + 1) };
    });
}

function lum(hex) {
    const v = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

test('linux.do script header: own folder, version 0.2.2, update URLs on main, linux.do only', () => {
    assert.match(SRC, /@version\s+0\.2\.2/);
    assert.match(SRC, /const VERSION = '0\.2\.2'/);
    assert.ok(SRC.includes('@updateURL    ' + RAW));
    assert.ok(SRC.includes('@downloadURL  ' + RAW));
    assert.match(SRC, /@match\s+\*:\/\/linux\.do\/\*/);
    assert.equal((SRC.match(/@match/g) || []).length, 1);
    assert.match(SRC, /@run-at\s+document-start/);
    for (const g of ['GM_getValue', 'GM_setValue', 'GM_registerMenuCommand', 'GM_unregisterMenuCommand', 'unsafeWindow', 'GM_addStyle']) assert.match(SRC, new RegExp('@grant\\s+' + g));
});

test('the themed stylesheet never hides, clips or disables anything', () => {
    const { api } = load('extras');
    const css = themedCss(api);
    const banned = [
        /display\s*:\s*none/i, /visibility\s*:\s*(hidden|collapse)/i, /opacity\s*:\s*0(\.0+)?\s*(!|;|$)/im,
        /pointer-events\s*:\s*none/i, /(^|[;{\s])(max-)?(height|width)\s*:\s*0(px)?\s*(!|;|$)/im, /overflow(-x|-y)?\s*:\s*(hidden|clip)/i,
        /clip(-path)?\s*:/i, /content-visibility/i, /font-size\s*:\s*0(px|em|rem)?\s*(!|;|$)/im, /user-select\s*:\s*none/i,
        /\bposition\s*:\s*(fixed|sticky)/i,
    ];
    for (const re of banned) assert.equal(re.test(css), false, 'themed CSS matches ' + re);
});

test('every themed rule is scoped under html.ldt-on, so Off is stock linux.do', () => {
    const { api } = load('extras');
    for (const r of rules(themedCss(api))) {
        for (const sel of r.selector.split(',')) assert.match(sel.trim(), /^html\.ldt-on/, 'unscoped selector: ' + sel);
    }
});

test('palettes keep text readable in every theme and mode', () => {
    const { api } = load('extras');
    for (const [theme, mode] of STATES) {
        const b = api.BASE[theme][mode];
        const tag = theme + '/' + mode;
        assert.ok(contrast(b.primary, b.secondary) >= 7, tag + ' body text');
        assert.ok(contrast(b.title, b.secondary) >= 4.5, tag + ' titles');
        assert.ok(contrast(b.link, b.secondary) >= 4.5, tag + ' links');
        assert.ok(contrast(b.meta, b.secondary) >= 3, tag + ' meta');
        assert.ok(contrast(b.tertiary, b.secondary) >= 3, tag + ' buttons');
        assert.ok(contrast(b.headerText, b.header) >= 4.5, tag + ' header');
        const vars = api.discourseVars(b, mode === 'dark');
        for (const k of ['--primary', '--secondary', '--tertiary', '--primary-low', '--primary-medium', '--d-hover', '--d-selected', '--highlight-medium']) assert.ok(vars[k], tag + ' ' + k);
    }
});

for (const fixture of FIXTURES) {
    test(fixture + ': every theme keeps the DOM and every control visible', async () => {
        const off = load(fixture, { ldt_theme: 'off', ldt_chip: false });
        const baseline = off.doc.body.innerHTML;
        off.api.boot();
        await tick();
        assert.equal(off.doc.body.innerHTML, baseline, 'Off must not touch the DOM');
        const els = FUNCTIONAL.flatMap((s) => [...off.doc.querySelectorAll(s)].slice(0, 3).map((el, i) => [s, i]));
        const stock = new Map(els.map(([s, i]) => {
            const el = off.doc.querySelectorAll(s)[i];
            const cs = off.w.getComputedStyle(el);
            return [s + '#' + i, cs.display + '|' + cs.visibility + '|' + shown(off.w, el)];
        }));

        const on = load(fixture, { ldt_theme: 'reddit', ldt_mode: 'light' });
        const before = on.doc.body.innerHTML;
        const htmlAttrs = [...on.doc.documentElement.attributes].filter((a) => a.name !== 'class').map((a) => a.name + '=' + a.value).join(' ');
        on.api.boot();
        await tick();
        for (const [theme, mode] of STATES) {
            on.api.setTheme(theme);
            on.api.setMode(mode);
            await tick();
            const cl = on.doc.documentElement.classList;
            assert.ok(cl.contains('ldt-on') && cl.contains('ldt-' + theme) && cl.contains('ldt-' + mode), fixture + ' classes for ' + theme + '/' + mode);
            assert.equal(bodyWithoutChip(on.doc), before, fixture + ' DOM changed under ' + theme + '/' + mode);
            for (const [s, i] of els) {
                const el = on.doc.querySelectorAll(s)[i];
                const cs = on.w.getComputedStyle(el);
                assert.equal(cs.display + '|' + cs.visibility + '|' + shown(on.w, el), stock.get(s + '#' + i), fixture + ' ' + s + ' changed under ' + theme + '/' + mode);
            }
        }
        assert.equal([...on.doc.documentElement.attributes].filter((a) => a.name !== 'class').map((a) => a.name + '=' + a.value).join(' '), htmlAttrs);
        assert.ok(els.length > 0, fixture + ' has functional elements');
    });
}

test('Off removes every theme class and the palette, without a reload', async () => {
    const { doc, w, api, store } = load('latest', { ldt_theme: 'hn', ldt_mode: 'light' });
    api.boot();
    await tick();
    const root = doc.documentElement;
    assert.equal(w.getComputedStyle(root).getPropertyValue('--secondary').trim(), '#f6f6ef');
    assert.equal(w.getComputedStyle(root).getPropertyValue('--header_background').trim(), '#ff6600');
    api.setTheme('off');
    await tick();
    assert.equal([...root.classList].some((c) => c.startsWith('ldt-')), false);
    assert.equal(w.getComputedStyle(root).getPropertyValue('--secondary').trim(), '');
    assert.equal(store.ldt_theme, 'off');
    assert.ok(doc.getElementById('ldt-chip'), 'the switcher stays so the theme can be turned back on');
});

test('choices persist and load back on the next page view', async () => {
    const first = load('latest', {});
    first.api.boot();
    await tick();
    assert.ok(first.doc.documentElement.classList.contains('ldt-reddit'), 'reddit is the default');
    first.api.setTheme('lobsters');
    first.api.setMode('dark');
    const second = load('topic', first.store);
    second.api.boot();
    await tick();
    const cl = second.doc.documentElement.classList;
    assert.ok(cl.contains('ldt-lobsters') && cl.contains('ldt-dark') && !cl.contains('ldt-light'));
    const bogus = load('latest', { ldt_theme: 'nope', ldt_mode: 'purple' });
    assert.equal(bogus.api.store.theme, 'reddit');
    assert.equal(bogus.api.store.mode, 'auto');
});

test('auto follows the color scheme linux.do reports, then the OS', async () => {
    const site = load('latest', { ldt_mode: 'auto' }, { dark: false });
    const s = site.doc.createElement('style');
    s.textContent = ':root{--scheme-type: dark}';
    site.doc.head.appendChild(s);
    site.api.boot();
    await tick();
    assert.ok(site.doc.documentElement.classList.contains('ldt-dark'), 'site says dark');
    s.textContent = ':root{--scheme-type: light}';
    site.api.apply();
    assert.ok(site.doc.documentElement.classList.contains('ldt-light'), 'site says light');
    const os = load('latest', { ldt_mode: 'auto' }, { dark: true });
    os.api.boot();
    await tick();
    assert.ok(os.doc.documentElement.classList.contains('ldt-dark'), 'no site scheme: follow OS');
    const forced = load('latest', { ldt_mode: 'light' }, { dark: true });
    forced.api.boot();
    await tick();
    assert.ok(forced.doc.documentElement.classList.contains('ldt-light'));
});

test('classes come back when Discourse rewrites <html class> on a route change', async () => {
    const { doc, api } = load('latest', { ldt_theme: 'hn', ldt_mode: 'light' });
    api.boot();
    await tick();
    doc.documentElement.className = 'desktop-view not-mobile-device';
    await tick();
    await tick();
    const cl = doc.documentElement.classList;
    assert.ok(cl.contains('ldt-on') && cl.contains('ldt-hn') && cl.contains('ldt-light'));
    assert.ok(cl.contains('desktop-view'), 'Discourse classes are left alone');
    doc.getElementById('ldt-style').remove();
    await tick();
    await tick();
    assert.ok(doc.getElementById('ldt-style'), 'stylesheet re-added');
});

function key(w, target, opts) {
    const e = new w.KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, opts));
    target.dispatchEvent(e);
    return e;
}

test('Alt+Shift+K / Alt+Shift+N switch themes but never while typing', async () => {
    const { doc, w, api, store } = load('extras', { ldt_theme: 'reddit', ldt_mode: 'auto' });
    let siteKeys = 0;
    doc.addEventListener('keydown', () => { siteKeys += 1; });
    api.boot();
    await tick();
    let e = key(w, doc.body, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    assert.equal(store.ldt_theme, 'lobsters');
    assert.equal(e.defaultPrevented, true);
    key(w, doc.body, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    key(w, doc.body, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    assert.equal(store.ldt_theme, 'off');
    key(w, doc.body, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    assert.equal(store.ldt_theme, 'reddit');
    key(w, doc.body, { key: 'N', code: 'KeyN', altKey: true, shiftKey: true });
    assert.equal(store.ldt_mode, 'light');

    const textarea = doc.querySelector('#reply-control textarea');
    textarea.focus();
    e = key(w, textarea, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    assert.equal(store.ldt_theme, 'reddit', 'composer typing is untouched');
    assert.equal(e.defaultPrevented, false);
    const input = doc.getElementById('header-search-input') || doc.getElementById('reply-title');
    key(w, input, { key: 'N', code: 'KeyN', altKey: true, shiftKey: true });
    assert.equal(store.ldt_mode, 'light');
    textarea.blur();
    const editable = doc.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    doc.body.appendChild(editable);
    key(w, editable, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    key(w, doc.body, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true, isComposing: true });
    assert.equal(store.ldt_theme, 'reddit', 'rich editor and IME input are untouched');

    const before = siteKeys;
    for (const k of ['j', 'k', '?', '/', 'Escape']) {
        const ev = key(w, doc.body, { key: k });
        assert.equal(ev.defaultPrevented, false, 'Discourse shortcut ' + k + ' passes through');
    }
    e = key(w, doc.body, { key: 'k', code: 'KeyK', shiftKey: false, altKey: true });
    assert.equal(e.defaultPrevented, false);
    e = key(w, doc.body, { key: 'L', code: 'KeyL', shiftKey: true, altKey: true });
    assert.equal(store.ldt_theme, 'reddit', 'Alt+Shift+L is left to Readable Theme');
    assert.equal(e.defaultPrevented, false);
    assert.equal(siteKeys, before + 7, 'Discourse still receives every key');
});

test('Discourse click handlers keep working after theme switches', async () => {
    const { doc, w, api } = load('extras', { ldt_theme: 'reddit' });
    const hits = [];
    for (const sel of ['.post-action-menu__bookmark', '.btn-toggle-reaction-like', '.quote-button .insert-quote', '#reply-control .create', '.poll .cast-votes', 'a.lightbox']) {
        const el = doc.querySelector(sel);
        el.addEventListener('click', (ev) => { ev.preventDefault(); hits.push(sel); });
    }
    api.boot();
    for (const t of ['lobsters', 'hn', 'off', 'reddit']) { api.setTheme(t); await tick(); }
    for (const sel of ['.post-action-menu__bookmark', '.btn-toggle-reaction-like', '.quote-button .insert-quote', '#reply-control .create', '.poll .cast-votes', 'a.lightbox']) {
        doc.querySelector(sel).dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
    }
    assert.equal(hits.length, 6);
});

test('the switcher chip and menu commands pick themes and modes', async () => {
    const { doc, w, api, store } = load('latest', { ldt_theme: 'reddit', ldt_mode: 'auto' });
    api.boot();
    await tick();
    const chip = doc.getElementById('ldt-chip');
    assert.ok(chip && chip.parentElement === doc.body, 'chip appended to body, outside Discourse nodes');
    const btn = chip.querySelector('.ldt-chip-btn');
    const panel = chip.querySelector('.ldt-panel');
    assert.equal(btn.textContent, 'reddit · auto · stock');
    assert.equal(panel.hidden, true);
    btn.click();
    assert.equal(panel.hidden, false);
    chip.querySelector('button[data-value="hn"]').click();
    assert.equal(store.ldt_theme, 'hn');
    chip.querySelector('button[data-value="dark"]').click();
    assert.equal(store.ldt_mode, 'dark');
    assert.equal(btn.textContent, 'HN · dark · stock');
    assert.equal(chip.querySelector('button[data-value="hn"]').getAttribute('aria-checked'), 'true');
    chip.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(panel.hidden, true);
    btn.click();
    doc.querySelector('#navigation-bar a').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    assert.equal(panel.hidden, true, 'outside click closes the panel');

    const live = () => w.__menus.filter((m) => m.live).map((m) => m.name);
    assert.ok(live().includes('✓ Theme: Hacker News'));
    assert.ok(live().includes('✓ Mode: Dark'));
    w.__menus.find((m) => m.live && m.name.includes('Theme: lobste.rs')).fn();
    assert.equal(store.ldt_theme, 'lobsters');
    assert.ok(live().includes('✓ Theme: lobste.rs'));
    assert.equal(live().filter((n) => n.startsWith('✓ Theme')).length, 1);
    w.__menus.find((m) => m.live && m.name.includes('switcher chip')).fn();
    assert.equal(doc.getElementById('ldt-chip'), null, 'chip can be hidden');
    assert.ok(live().includes('Show the switcher chip'));
});

test('uses GM_addStyle when the manager offers it (works under a strict CSP)', async () => {
    const html = fs.readFileSync(path.join(FIX, 'latest.html'), 'utf8');
    const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://linux.do/latest', virtualConsole: quiet });
    const w = dom.window;
    let calls = 0;
    w.GM_addStyle = (css) => { calls += 1; const el = w.document.createElement('style'); el.textContent = css; w.document.head.appendChild(el); return el; };
    w.GM_getValue = (k, d) => (k === 'ldt_theme' ? 'lobsters' : k === 'ldt_on' ? false : d);
    w.GM_setValue = () => {};
    w.__LDT_TEST = true;
    w.eval(SRC);
    w.__ldt.boot();
    w.__ldt.setTheme('hn');
    await tick();
    assert.equal(calls, 2, 'each stylesheet (recolour, rebuilt view) is added once');
    assert.equal(w.document.querySelectorAll('#ldt-style').length, 1);
    assert.equal(w.document.getElementById('ldt-style').parentNode, w.document.head);
});

test('sidebar, primary buttons, new-topics pill and timeline handle are themed in every theme and mode', () => {
    const { api } = load('extras');
    for (const [theme, mode] of STATES) {
        const tag = theme + '/' + mode;
        const b = api.BASE[theme][mode];
        const c = api.componentVars(theme, mode, b);
        assert.equal(c['--d-sidebar-background'], api.SIDE[theme][mode].bg, tag + ' sidebar surface');
        assert.notEqual(c['--d-sidebar-background'], '#ffffff', tag + ' sidebar is not stock white');
        assert.ok(contrast(c['--d-sidebar-link-color'], c['--d-sidebar-background']) >= 4.5, tag + ' sidebar links');
        assert.ok(contrast(c['--d-sidebar-header-color'], c['--d-sidebar-background']) >= 3, tag + ' sidebar headers');
        assert.ok(contrast(c['--d-sidebar-active-color'], c['--d-sidebar-active-background']) >= 4.5, tag + ' sidebar active row');
        assert.ok(contrast(c['--d-sidebar-link-color'], c['--d-sidebar-row-hover-background']) >= 4.5, tag + ' sidebar hover row');
        assert.ok(contrast(c['--d-button-primary-text-color'], c['--d-button-primary-bg-color']) >= 4.5, tag + ' primary button text');
        assert.equal(c['--d-button-primary-bg-color'], b.tertiary);
        assert.equal(c['--topic-timeline-handle-color'], b.tertiary);
        assert.ok(contrast(b.primary, mix2(b.tertiary, b.secondary, 0.12)) >= 4.5, tag + ' pill text on its tint');
    }
    assert.equal(api.onAccent('#336699'), '#ffffff');
    assert.equal(api.onAccent('#ff8533'), '#000000');
});

function mix2(a, b, t) {
    const h = (c) => [0, 2, 4].map((i) => parseInt(c.replace('#', '').slice(i, i + 2), 16));
    const x = h(a), y = h(b);
    return '#' + x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
}

test('the new component rules exist, are scoped, and carry the theme variables on the elements themselves', async () => {
    const { api, w, doc } = load('extras', { ldt_theme: 'hn', ldt_mode: 'light' });
    api.boot();
    await tick();
    const css = themedCss(api);
    for (const sel of ['.sidebar-wrapper', '.sidebar-footer-wrapper', '.sidebar-section-link.active', '.sidebar-section-link:hover', '.btn-primary', '.login-button', '.sign-up-button',
        '.show-more .alert', '.alert.alert-info.clickable', '.timeline-container .topic-timeline .timeline-handle']) {
        assert.ok(css.includes('html.ldt-on ' + sel) || css.includes('html.ldt-on .btn-primary, html.ldt-on .btn.btn-primary, html.ldt-on ' + sel), 'missing rule for ' + sel);
    }
    const side = api.SIDE.hn.light.bg;
    const val = (sel, v) => w.getComputedStyle(doc.querySelector(sel)).getPropertyValue(v).trim();
    assert.equal(val('.sidebar-wrapper', '--d-sidebar-background'), side);
    assert.equal(val('.sidebar-wrapper', '--d-sidebar-link-color'), api.componentVars('hn', 'light', api.BASE.hn.light)['--d-sidebar-link-color']);
    assert.equal(val('.login-button', '--d-button-primary-bg-color'), api.BASE.hn.light.tertiary);
    assert.equal(val('.timeline-handle', '--topic-timeline-handle-color'), api.BASE.hn.light.tertiary);
    api.setTheme('off');
    await tick();
    assert.equal(val('.sidebar-wrapper', '--d-sidebar-background'), '');
    assert.equal(val('.login-button', '--d-button-primary-bg-color'), '');
});

test('the chip label and menu follow a theme change at once, with no lag', async () => {
    const { doc, api, w } = load('latest', { ldt_theme: 'reddit', ldt_mode: 'auto' });
    api.boot();
    await tick();
    const label = () => doc.querySelector('.ldt-chip-btn').textContent;
    const seen = [];
    for (let i = 0; i < 4; i++) {
        api.cycleTheme();
        seen.push(label()); // read synchronously, before any microtask
    }
    assert.deepEqual(seen, ['lobsters · auto · stock', 'HN · auto · stock', 'theme: off', 'reddit · auto · stock']);
    api.cycleMode();
    assert.equal(label(), 'reddit · light · stock');
    const live = w.__menus.filter((m) => m.live).map((m) => m.name);
    assert.ok(live.includes('✓ Theme: old.reddit') && live.includes('✓ Mode: Light'));
});

test('rules on the collapsible sidebar and timeline never add size, so a closed one stays closed', () => {
    const { api } = load('extras');
    for (const r of rules(themedCss(api))) {
        if (!/\.sidebar-(wrapper|container)\b/.test(r.selector)) continue;
        assert.equal(/(^|[;\s])(border(-[a-z]+)*|padding(-[a-z]+)*|margin(-[a-z]+)*|width|min-width|height|min-height|display|transform)\s*:/.test(r.body), false,
            'size-affecting declaration in: ' + r.selector);
    }
});
