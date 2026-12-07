'use strict';
// Live smoke test + screenshots for linux-do-themes on a real Discourse site.
// linux.do sits behind a Cloudflare challenge for headless browsers, so this
// defaults to meta.discourse.org (same software, same DOM). Usage:
//   node tests/linux-do-shots.js [origin] [--no-shots]
// Every interaction is run with the theme Off first; a themed state fails only
// when stock passed and the themed state did not.

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const ORIGIN = (process.argv.slice(2).find((a) => /^https?:/.test(a)) || 'https://meta.discourse.org').replace(/\/$/, '');
const SHOTS = !process.argv.includes('--no-shots');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'linux-do-themes', 'linux-do-themes.user.js'), 'utf8');
const OUT = path.join(__dirname, '..', 'linux-do-themes', 'docs', 'screenshots');
const CHROME = fs.existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : '/usr/bin/google-chrome';
const TOPIC_WITH_IMAGE = process.env.LDT_IMAGE_TOPIC || '/t/creating-and-managing-polls/77548';
const STATES = [['off', 'light'], ['reddit', 'light'], ['reddit', 'dark'], ['lobsters', 'light'], ['lobsters', 'dark'], ['hn', 'light'], ['hn', 'dark']];

function prelude(seed) {
    return `(() => { const s = ${JSON.stringify(seed)};
        window.GM_getValue = (k, d) => (k in s ? s[k] : d); window.GM_setValue = (k, v) => { s[k] = v; };
        window.GM_registerMenuCommand = () => 0; window.GM_unregisterMenuCommand = () => {}; })();`;
}

async function settle(page, ms) {
    await page.waitForLoadState('load').catch(() => {});
    await page.waitForTimeout(ms || 2000);
}

async function visible(page, sel, timeout) {
    try { await page.locator(sel).first().waitFor({ state: 'visible', timeout: timeout || 8000 }); return true; } catch (e) { return false; }
}

// The first regular (non-pinned) topic on /latest: a normal post stream.
async function openRegularTopic(page) {
    await page.goto(ORIGIN + '/latest'); await settle(page);
    await page.locator('.topic-list-item:not(.pinned) a.title').first().click();
    await page.waitForURL(/\/t\//, { timeout: 15000 });
    await settle(page, 2500);
}

const CHECKS = {
    async 'search menu shows results'(page) {
        await page.goto(ORIGIN + '/latest'); await settle(page);
        await page.click('#header-search-input');
        await page.keyboard.type('theme', { delay: 30 });
        return visible(page, '.search-menu .results li, .search-menu .search-result-topic, .search-menu .search-menu-assistant-item', 12000);
    },
    async 'sort by views'(page) {
        await page.goto(ORIGIN + '/latest'); await settle(page);
        await page.click('.topic-list th.views button, .topic-list th.views');
        await page.waitForTimeout(2500);
        return /order=views/.test(page.url()) && (await page.locator('.topic-list-item').count()) > 0;
    },
    async 'top filter'(page) {
        await page.goto(ORIGIN + '/latest'); await settle(page);
        await page.click('#navigation-bar a[href$="/top"]');
        await page.waitForTimeout(2500);
        return /\/top/.test(page.url()) && (await page.locator('.topic-list-item').count()) > 0;
    },
    async 'infinite scroll loads more'(page) {
        await page.goto(ORIGIN + '/latest'); await settle(page);
        const before = await page.locator('.topic-list-item').count();
        for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 4000); await page.waitForTimeout(900); }
        return (await page.locator('.topic-list-item').count()) > before;
    },
    async 'keyboard: ? opens shortcuts, j selects'(page) {
        await page.goto(ORIGIN + '/latest'); await settle(page);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        await page.keyboard.press('Shift+Slash');
        const modal = await visible(page, '.keyboard-shortcuts-modal, .keyboard-shortcuts-help', 6000);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(500);
        await page.keyboard.press('j');
        await page.waitForTimeout(500);
        const selected = (await page.locator('.topic-list-item.selected').count()) > 0;
        return modal && selected;
    },
    async 'sidebar toggles'(page) {
        await page.goto(ORIGIN + '/latest'); await settle(page);
        const has = async () => page.locator('.sidebar-wrapper').isVisible().catch(() => false);
        const a = await has();
        await page.click('.btn-sidebar-toggle');
        await page.waitForTimeout(800);
        const b = await has();
        await page.click('.btn-sidebar-toggle');
        await page.waitForTimeout(800);
        return a !== b && (await has()) === a;
    },
    async 'topic route keeps theme; timeline + user card'(page, state) {
        await openRegularTopic(page);
        const cls = await page.evaluate(() => document.documentElement.className);
        const themed = state[0] === 'off' ? !/ldt-on/.test(cls) : cls.includes('ldt-on') && cls.includes('ldt-' + state[0]);
        const post = await visible(page, '.topic-post .cooked');
        const timeline = await visible(page, '.topic-timeline, .timeline-container', 6000);
        await page.locator('.topic-post .topic-meta-data .names a').first().click();
        const card = await visible(page, '.user-card', 8000);
        return themed && post && timeline && card;
    },
    async 'share: copy post link'(page) {
        await openRegularTopic(page);
        await page.locator('.topic-post .post-action-menu__copy-link').first().click();
        return visible(page, '.post-action-feedback-alert.-success, .post-action-feedback-button.--activated', 5000);
    },
    async 'quote on select'(page) {
        await openRegularTopic(page);
        // Drag across a measured run of real text in the first post.
        const r = await page.evaluate(() => {
            const cooked = document.querySelector('.topic-post .cooked');
            const walker = document.createTreeWalker(cooked, NodeFilter.SHOW_TEXT);
            let n;
            while ((n = walker.nextNode())) {
                if (n.textContent.trim().length < 25 || n.parentElement.closest('a, code, pre, aside')) continue;
                const range = document.createRange();
                const start = n.textContent.search(/\S/);
                range.setStart(n, start);
                range.setEnd(n, start + 20);
                const rect = range.getClientRects()[0];
                if (rect && rect.width > 40) return { x0: rect.left + 1, x1: rect.right - 1, y: rect.top + rect.height / 2 };
            }
            return null;
        });
        if (!r) return false;
        await page.mouse.move(r.x0, r.y);
        await page.mouse.down();
        await page.mouse.move(r.x1, r.y, { steps: 10 });
        await page.mouse.up();
        return visible(page, '.quote-button, .fast-edit-container, .post-text-selection-toolbar', 5000);
    },
    async 'image lightbox'(page) {
        await page.goto(ORIGIN + TOPIC_WITH_IMAGE); await settle(page);
        const img = page.locator('.cooked a.lightbox').first();
        if (!(await img.count())) return false;
        await img.scrollIntoViewIfNeeded();
        await img.click();
        const ok = await visible(page, '.pswp, .mfp-wrap', 8000);
        await page.keyboard.press('Escape');
        return ok;
    },
    async 'switch theme live (Alt+Shift+K)'(page, state) {
        await page.goto(ORIGIN + '/latest'); await settle(page);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        const before = await page.evaluate(() => document.documentElement.className);
        await page.keyboard.press('Alt+Shift+KeyK');
        await page.waitForTimeout(300);
        const after = await page.evaluate(() => document.documentElement.className);
        return state[0] === 'off' ? /ldt-on/.test(after) : before !== after;
    },
};

async function shoot(page, name) {
    if (!SHOTS) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, name + '.png') });
}

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
    const results = {};
    for (const state of STATES) {
        const [theme, mode] = state;
        const tag = theme + '-' + mode;
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] });
        await context.addInitScript({ content: prelude({ ldt_theme: theme, ldt_mode: mode, ldt_chip: true, ldt_on: false }) });
        await context.addInitScript({ content: SRC });
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 160)));
        results[tag] = {};
        if (theme !== 'off') {
            await page.goto(ORIGIN + '/latest'); await settle(page, 3000);
            await shoot(page, 'latest-' + tag);
            await openRegularTopic(page);
            await shoot(page, 'topic-' + tag);
        }
        for (const [name, fn] of Object.entries(CHECKS)) {
            let ok = false;
            try { ok = !!(await fn(page, state)); } catch (e) { ok = false; results[tag][name + ' (error)'] = String(e.message).split('\n')[0].slice(0, 120); }
            results[tag][name] = ok;
            process.stdout.write((ok ? '  ok   ' : '  FAIL ') + tag + ' :: ' + name + '\n');
        }
        results[tag].pageErrors = errors.filter((e) => /ldt|linux-do-themes/i.test(e));
        await context.close();
    }
    await browser.close();
    const stock = results['off-light'];
    let regressions = 0;
    for (const [tag, r] of Object.entries(results)) {
        if (tag === 'off-light') continue;
        for (const name of Object.keys(CHECKS)) if (stock[name] && !r[name]) { regressions += 1; console.log('REGRESSION', tag, name); }
        if (r.pageErrors.length) { regressions += 1; console.log('SCRIPT ERROR', tag, r.pageErrors); }
    }
    console.log(JSON.stringify(results, null, 1));
    console.log(regressions ? regressions + ' regression(s) vs stock' : 'no regressions vs stock on ' + ORIGIN);
    process.exitCode = regressions ? 1 : 0;
})();
