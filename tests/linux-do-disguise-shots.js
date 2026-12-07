'use strict';
// Live smoke test + screenshots for the rebuilt (disguised) view of linux-do-themes.
// linux.do 403s headless browsers, so this runs on meta.discourse.org (same software).
//   node tests/linux-do-disguise-shots.js [origin] [--no-shots]
// Anonymous only: it never logs in and never posts. "Write" checks stop at the stock
// login modal, which proves the view reuses Discourse's own controls.

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const ORIGIN = (process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'https://meta.discourse.org').replace(/\/$/, '');
const SHOTS = !process.argv.includes('--no-shots');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'linux-do-themes', 'linux-do-themes.user.js'), 'utf8');
const OUT = path.join(__dirname, '..', 'linux-do-themes', 'docs', 'screenshots');
const CHROME = fs.existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : '/usr/bin/google-chrome';
const ONLY = process.env.LDD_ONLY ? new RegExp(process.env.LDD_ONLY, 'i') : null;
const STATES = (process.env.LDD_STATE ? [process.env.LDD_STATE.split('-')] : [['reddit', 'light'], ['reddit', 'dark'], ['lobsters', 'light'], ['lobsters', 'dark'], ['hn', 'light'], ['hn', 'dark']]);
const ROWS = '#ldd-root [data-tid]';
const COMMENTS = '#ldd-root .ldd-comment, #ldd-root .ldd-comtr';

function prelude(seed) {
    return `(() => { const s = ${JSON.stringify(seed)};
        window.GM_getValue = (k, d) => (k in s ? s[k] : d); window.GM_setValue = (k, v) => { s[k] = v; };
        window.GM_registerMenuCommand = () => 0; window.GM_unregisterMenuCommand = () => {}; })();`;
}
const count = (page, sel) => page.locator(sel).count();
async function until(page, fn, arg, ms) {
    try { await page.waitForFunction(fn, arg, { timeout: ms || 12000 }); return true; } catch (e) { if (process.env.LDD_DEBUG) console.log('   until:', String(e.message).split('\n')[0]); return false; }
}
const rowsAtLeast = (page, n) => until(page, ([sel, n]) => document.querySelectorAll(sel).length >= n, [ROWS, n]);
const hasRoot = (page) => page.evaluate(() => document.documentElement.classList.contains('ldd-on') && !!document.getElementById('ldd-root'));

async function shoot(page, name) {
    if (!SHOTS) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, 'disguise-' + name + '.png') });
}
async function go(page, p) {
    await page.goto(ORIGIN + p, { waitUntil: 'load' });
    await until(page, () => document.documentElement.classList.contains('ldd-on'), null, 15000);
}
async function topicLinkHref(page) {
    // A topic that has replies, so the comment tree has something to draw.
    return page.evaluate((sel) => {
        for (const r of document.querySelectorAll(sel)) {
            if (r.classList.contains('ldd-sticky') || !/(?:[2-9]|[1-9]\d+)\s+comments/.test(r.textContent)) continue;
            const a = r.querySelector('a[href^="/t/"]');
            if (a && /\/t\/[^/]+\/\d+/.test(a.getAttribute('href'))) return a.getAttribute('href');
        }
        return null;
    }, ROWS);
}

const CHECKS = {
    async 'latest renders rows, 20+ rows'(page, st, tag) {
        await go(page, '/latest');
        const ok = (await rowsAtLeast(page, 20)) && (await hasRoot(page));
        await shoot(page, 'list-' + tag);
        return ok;
    },
    async 'load more appends rows'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 20);
        const before = await count(page, ROWS);
        await page.locator('#ldd-root [data-act="more"]').first().click();
        return until(page, ([sel, n]) => document.querySelectorAll(sel).length > n, [ROWS, before]);
    },
    async 'click a topic: URL becomes /t/…, comment tree renders'(page, st, tag) {
        await go(page, '/latest'); await rowsAtLeast(page, 20);
        const href = await topicLinkHref(page);
        if (!href) return false;
        await page.locator(`${ROWS} a[href="${href}"]`).first().click();
        await page.waitForURL(/\/t\//, { timeout: 15000 });
        const ok = await until(page, (sel) => document.querySelectorAll(sel).length >= 2, COMMENTS) && (await hasRoot(page));
        await page.waitForTimeout(800);
        await shoot(page, 'topic-' + tag);
        return ok;
    },
    async 'long topic: later/earlier chunks load'(page) {
        await go(page, '/t/try-the-experimental-mobile-footer-navigation/417307');
        if (!(await until(page, (sel) => document.querySelectorAll(sel).length >= 2, COMMENTS))) return false;
        const before = await count(page, COMMENTS);
        const more = page.locator('#ldd-root [data-act="later"]').first();
        if (await more.count()) { await more.click(); await until(page, ([sel, n]) => document.querySelectorAll(sel).length > n, [COMMENTS, before]); }
        return (await count(page, COMMENTS)) >= before;
    },
    async 'images/code/quotes survive in cooked HTML'(page, st, tag) {
        await go(page, '/t/creating-and-managing-polls/77548');
        await until(page, (sel) => document.querySelectorAll(sel).length >= 2, COMMENTS);
        await page.waitForTimeout(800);
        const r = await page.evaluate(() => ({ img: !!document.querySelector('#ldd-root .ldd-cooked img, #ldd-root .cooked img'), code: !!document.querySelector('#ldd-root pre code, #ldd-root code') }));
        await shoot(page, 'topic-rich-' + tag);
        return r.img && r.code;
    },
    async 'image lightbox opens from the view'(page) {
        await go(page, '/t/creating-and-managing-polls/77548');
        await until(page, (sel) => document.querySelectorAll(sel).length >= 2, COMMENTS);
        const a = page.locator('#ldd-root a.lightbox').first();
        if (!(await a.count())) return false;
        await a.scrollIntoViewIfNeeded(); await a.click();
        const ok = await until(page, () => !!document.querySelector('.pswp, .mfp-wrap, .ldd-lightbox, #ldd-lightbox'), null, 8000);
        await page.keyboard.press('Escape'); await page.waitForTimeout(300);
        return ok;
    },
    async 'categories page + category page'(page, st, tag) {
        await go(page, '/categories');
        const okA = await until(page, () => document.querySelectorAll('#ldd-root a[href^="/c/"]').length >= 3);
        await shoot(page, 'categories-' + tag);
        const href = await page.evaluate(() => { const a = [...document.querySelectorAll('#ldd-root a[href^="/c/"]')].find((x) => /\/c\/[^/]+\/\d+$/.test(x.getAttribute('href'))); return a && a.getAttribute('href'); });
        if (!href) return false;
        await page.locator(`#ldd-root a[href="${href}"]`).first().click();
        await page.waitForURL(/\/c\//, { timeout: 15000 });
        const okB = (await rowsAtLeast(page, 3)) && (await hasRoot(page));
        await shoot(page, 'category-' + tag);
        return okA && okB;
    },
    async 'tag page'(page) {
        await go(page, '/tag/hosting');
        return (await rowsAtLeast(page, 1)) && (await hasRoot(page));
    },
    async 'top?period=weekly'(page) {
        await go(page, '/top?period=weekly');
        return (await rowsAtLeast(page, 5)) && (await hasRoot(page));
    },
    async 'search page'(page, st, tag) {
        await go(page, '/search?q=polls');
        const ok = await until(page, () => document.querySelectorAll('#ldd-root a[href^="/t/"]').length >= 3);
        await shoot(page, 'search-' + tag);
        return ok;
    },
    async 'user summary page'(page, st, tag) {
        await go(page, '/u/sam');
        const ok = await until(page, () => /top topics|summary/i.test((document.getElementById('ldd-root') || {}).textContent || '') && /Saffron/i.test(document.getElementById('ldd-root').textContent), null, 20000);
        await page.waitForTimeout(1200);
        await shoot(page, 'user-' + tag);
        return ok;
    },
    async 'backtick toggles the stock page and back'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 5);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        await page.keyboard.press('Backquote');
        const stock = await until(page, () => !document.documentElement.classList.contains('ldd-on'), null, 4000)
            && await page.locator('.topic-list-item').first().isVisible();
        await page.keyboard.press('Backquote');
        return stock && await until(page, () => document.documentElement.classList.contains('ldd-on'), null, 4000);
    },
    async 'chip label follows the toggles: stock, back, stock, back (no stale label)'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 5);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        const chipHas = (re) => until(page, (src) => new RegExp(src).test(document.querySelector('.ldt-chip-btn').textContent), re.source, 1500);
        let ok = !(await page.evaluate(() => /stock/.test(document.querySelector('.ldt-chip-btn').textContent)));
        for (let i = 0; i < 2; i++) {
            await page.keyboard.press('Backquote');
            ok = ok && await chipHas(/stock/);
            await page.keyboard.press('Backquote');
            ok = ok && await until(page, () => !/stock/.test(document.querySelector('.ldt-chip-btn').textContent) && document.documentElement.classList.contains('ldd-on'), null, 1500);
        }
        // a stock-page route change (Ember) while stock is showing, then back to the view on the new route
        await page.keyboard.press('Backquote');
        await page.evaluate(() => { const a = document.querySelector('a.raw-topic-link, a.title'); a && a.click(); });
        await until(page, () => /\/t\//.test(location.pathname), null, 8000);
        await page.keyboard.press('Backquote');
        ok = ok && await until(page, () => !/stock/.test(document.querySelector('.ldt-chip-btn').textContent) && !!document.querySelector('#ldd-root .ldd-comment, #ldd-root .ldd-comtr, #ldd-root .ldd-submission, #ldd-root .ldd-storytext, #ldd-root .ldd-toptext'), null, 8000);
        return ok;
    },
    async 'sign up in the view opens the stock sign-up (this site has one)'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 5);
        if (!(await page.locator('.sign-up-button').count())) return (await count(page, '#ldd-root [data-act="signup"]')) === 0;
        await page.locator('#ldd-root [data-act="signup"]').first().click();
        return until(page, () => !!document.querySelector('.d-modal, .signup-fullpage, .login-fullpage') || /signup/.test(location.pathname), null, 6000);
    },
    async 'auto-load: off and on again from the chip keeps working'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 20);
        const pick = async (v) => { await page.locator('.ldt-chip-btn').click(); await page.locator('#ldt-chip [data-kind="auto"] [data-value="' + v + '"]').click(); await page.keyboard.press('Escape'); };
        await pick('off'); await pick('on'); await pick('on');
        await page.mouse.move(400, 400);
        for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 2500); await page.waitForTimeout(450); }
        return rowsAtLeast(page, 60);
    },
    async 'native view link inside the view works'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 5);
        await page.locator('#ldd-root [data-act="native"]').first().click();
        const ok = await until(page, () => !document.documentElement.classList.contains('ldd-on'), null, 4000);
        await page.keyboard.press('Backquote');
        return ok;
    },
    async 'deep link /t/slug/id/N shows post N'(page, st, tag) {
        await go(page, '/t/try-the-experimental-mobile-footer-navigation/417307/40');
        const ok = await until(page, () => !!document.getElementById('ldd-p-40'));
        if (ok) { await page.waitForTimeout(1200); await page.evaluate(() => { document.getElementById('ldd-p-40').scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); }); await page.waitForTimeout(600); await shoot(page, 'comments-' + tag); }
        return ok;
    },
    // Anonymous visitors: Discourse's own reply/login controls open a login modal, or on
    // sites with a full-page login route, /login. Either proves the native control ran.
    async 'anonymous: reply goes to the stock login (modal or /login)'(page) {
        await go(page, '/t/creating-and-managing-polls/77548');
        await until(page, (sel) => document.querySelectorAll(sel).length >= 2, COMMENTS);
        const btn = page.locator('#ldd-root [data-act="reply-topic"]').first();
        if (!(await btn.count())) return false;
        await btn.click();
        return until(page, () => /\/login/.test(location.pathname) || !!(document.querySelector('.login-modal, .d-modal__container, .modal-container')), null, 10000);
    },
    async 'anonymous: login link goes to the stock login (modal or /login)'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 3);
        await page.locator('#ldd-root [data-act="login"]').first().click();
        const ok = await until(page, () => /\/login/.test(location.pathname) || !!(document.querySelector('.login-modal, .d-modal__container, .modal-container')), null, 10000);
        if (ok && !/\/login/.test(new URL(page.url()).pathname)) await page.keyboard.press('Escape');
        return ok;
    },
    async 'sorting is text links, no form controls'(page, st, tag) {
        await go(page, '/latest'); await rowsAtLeast(page, 20);
        const controls = await count(page, '#ldd-root select, #ldd-root input[type="checkbox"]');
        await shoot(page, 'sortbar-' + tag);
        const link = page.locator('#ldd-root .ldd-sortbar a[href="/latest?order=views"], #ldd-root .ldd-sortbar a[href$="order=views"]').first();
        // old.reddit keeps the options inside the "sorted by" menu
        const menu = page.locator('#ldd-root .ldd-sortmenu summary');
        if (await menu.count()) await menu.click();
        await link.click();
        await page.waitForURL(/order=views/, { timeout: 10000 });
        return controls === 0 && await rowsAtLeast(page, 20);
    },
    async 'auto-load keeps loading while scrolling down (at least 3 pages)'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 20);
        await page.mouse.move(400, 400);
        for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 2500); await page.waitForTimeout(450); }
        return rowsAtLeast(page, 90);
    },
    async 'load earlier: counter follows, reading position holds'(page) {
        await go(page, '/t/try-the-experimental-mobile-footer-navigation/417307/40');
        await until(page, () => !!document.getElementById('ldd-p-40'));
        await page.waitForTimeout(1200);
        const head = () => page.evaluate(() => (document.querySelector('#ldd-root .ldd-commenthead') || {}).textContent || '');
        const n0 = await count(page, COMMENTS);
        const h0 = await head();
        const topOf = () => page.evaluate(() => { const r = document.getElementById('ldd-root').getBoundingClientRect().top; const e = [...document.querySelectorAll('#ldd-root .ldd-comment, #ldd-root .ldd-comtr')].find((x) => x.getBoundingClientRect().bottom > r + 1); return e ? [e.id, Math.round(e.getBoundingClientRect().top)] : null; });
        const btn = page.locator('#ldd-root [data-act="earlier"]').first();
        await btn.scrollIntoViewIfNeeded();
        const before = await topOf();
        await btn.click();
        await until(page, ([sel, n]) => document.querySelectorAll(sel).length > n, [COMMENTS, n0]);
        await page.waitForTimeout(2500);   // images in the new posts load; the view must hold its place meanwhile
        const n1 = await count(page, COMMENTS);
        const h1 = await head();
        const after = await page.evaluate((id) => { const e = document.getElementById(id); return e ? Math.round(e.getBoundingClientRect().top) : null; }, before[0]);
        return h1 !== h0 && new RegExp('\\b' + n1 + '\\b').test(h1) && Math.abs(after - before[1]) <= 2;
    },
    async 'a topic opened from the list starts at the top (OP header visible), even after the stock page rewrites the URL'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 20);
        await page.evaluate(() => { document.getElementById('ldd-root').scrollTop = 600; });
        const href = await topicLinkHref(page);
        await page.locator(`${ROWS} a[href="${href}"]`).first().click();
        await page.waitForURL(/\/t\//, { timeout: 15000 });
        await until(page, (sel) => document.querySelectorAll(sel).length >= 1, COMMENTS);
        await page.waitForTimeout(3500);
        return (await page.evaluate(() => document.getElementById('ldd-root').scrollTop)) === 0;
    },
    async 'history: every click is one entry; Back returns to the previous view each time'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 20);
        const entries = () => page.evaluate(() => navigation.entries().length);
        const e0 = await entries();
        await page.locator('#ldd-root a[href="/top"]').first().click();
        await until(page, () => /\/top$/.test(location.pathname), null, 8000);
        await page.locator('#ldd-root a[href="/top/weekly"]').first().click();
        await until(page, () => /\/top\/weekly$/.test(location.pathname), null, 8000);
        await rowsAtLeast(page, 5);
        const href = await page.evaluate(() => { const a = [...document.querySelectorAll('#ldd-root .ldd-side a[href^="/c/"], #ldd-root a[href^="/c/"]')].find((x) => /\/c\/[^/]+\/\d+$/.test(x.getAttribute('href'))); return a && a.getAttribute('href'); });
        await page.locator(`#ldd-root a[href="${href}"]`).first().click();
        await until(page, (h) => location.pathname === h, href, 8000);
        await rowsAtLeast(page, 3);
        if ((await entries()) !== e0 + 3) return false;
        const seen = [];
        const want = ['/top/weekly', '/top', '/latest'];
        for (let i = 0; i < 3; i++) {
            await page.goBack();
            await until(page, (w) => location.pathname === w, want[i], 8000);   // a slow network must not read as a skipped entry
            await page.waitForTimeout(500);
            seen.push(await page.evaluate(() => location.pathname));
        }
        return seen.join() === want.join();
    },
    async 'Alt+Shift+K cycles the theme live'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 3);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        const before = await page.evaluate(() => document.documentElement.className);
        await page.keyboard.press('Alt+Shift+KeyK');
        await page.waitForTimeout(400);
        const after = await page.evaluate(() => document.documentElement.className);
        return before !== after;
    },
    async 'SPA: stock header search navigates, view follows'(page) {
        await go(page, '/latest'); await rowsAtLeast(page, 3);
        await page.evaluate(() => { const r = window.require && window.require('discourse/lib/url'); r.default.routeTo('/categories'); });
        return until(page, () => /\/categories/.test(location.pathname) && document.querySelectorAll('#ldd-root a[href^="/c/"]').length >= 3);
    },
};

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
    const results = {};
    let failures = 0;
    for (const st of STATES) {
        const tag = st.join('-');
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', deviceScaleFactor: 1, bypassCSP: true });
        await context.addInitScript({ content: prelude({ ldt_theme: st[0], ldt_mode: st[1], ldt_chip: true, ldt_on: true }) });
        await context.addInitScript({ content: SRC });
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 200)));
        results[tag] = {};
        for (const [name, fn] of Object.entries(CHECKS)) {
            if (ONLY && !ONLY.test(name)) continue;
            let ok = false;
            try { ok = !!(await fn(page, st, tag)); } catch (e) { results[tag][name + ' (error)'] = String(e.message).split('\n')[0].slice(0, 140); }
            results[tag][name] = ok;
            if (!ok) failures += 1;
            process.stdout.write((ok ? '  ok   ' : '  FAIL ') + tag + ' :: ' + name + '\n');
        }
        const mine = errors.filter((e) => /ldt|ldd|linux-do-themes/i.test(e));
        results[tag].scriptErrors = mine;
        if (mine.length) failures += 1;
        await context.close();
    }
    await browser.close();
    console.log(JSON.stringify(results, null, 1).slice(0, 6000));
    console.log(failures ? failures + ' failure(s) on ' + ORIGIN : 'all live checks passed on ' + ORIGIN);
    process.exitCode = failures ? 1 : 0;
})();
