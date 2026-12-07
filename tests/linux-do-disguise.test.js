'use strict';

// The rebuilt (disguised) linux.do views, tested against real Discourse JSON
// (captured from meta.discourse.org, which runs the same API) inside jsdom.
// Nothing here ever reaches the network: fetch is a stub that serves fixtures.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'linux-do-themes', 'linux-do-themes.user.js'), 'utf8');
const FIX = path.join(__dirname, 'fixtures', 'linux-do');
const quiet = new VirtualConsole();
const THEMES = ['reddit', 'lobsters', 'hn'];
const ROW = { reddit: '.ldd-items .ldd-thing', lobsters: '.ldd-items .ldd-story', hn: '.ldd-items .ldd-athing' };
const CMT = { reddit: '.ldd-comment', lobsters: '.ldd-comment', hn: '.ldd-comtr' };

const cache = new Map();
let LAST_417307 = 0;
const J = (name) => { if (!cache.has(name)) cache.set(name, fs.readFileSync(path.join(FIX, 'json', name + '.json'), 'utf8')); return JSON.parse(cache.get(name)); };

function allPosts() {
    LAST_417307 = Math.max(...JSON.parse(fs.readFileSync(path.join(FIX, 'json', 'posts-417307-b.json'), 'utf8')).post_stream.posts.map((p) => p.post_number));
    const m = new Map();
    for (const n of ['topic-77548', 'topic-417307', 'topic-417366', 'topic-417307-at40', 'posts-417307-a', 'posts-417307-b']) {
        for (const p of J(n).post_stream.posts) m.set(p.id, p);
    }
    return m;
}

const reply = (body) => {
    const status = typeof body === 'number' ? body : (body && body.__status) || 200;
    return { ok: status >= 200 && status < 300, status, headers: { get: (k) => (k.toLowerCase() === 'retry-after' && body && body.__retry ? String(body.__retry) : null) }, json: async () => (typeof body === 'number' ? {} : body) };
};

// A stand-in for linux.do's JSON endpoints, served from the captured fixtures.
function makeFetch(calls, over) {
    const posts = allPosts();
    return async (url, init) => {
        calls.push({ url: String(url), method: (init && init.method) || 'GET', init });
        const u = new URL(url, 'https://linux.do');
        const p = u.pathname, full = p + u.search;
        if (over) { const r = over(full, u); if (r !== undefined) { if (r instanceof Promise) return reply(await r); return reply(r); } }
        let m;
        if (/^\/(latest|new|unread|hot|unseen|posted|read)\.json$/.test(p) || p === '/c/support/6.json') {
            const d = J(p === '/c/support/6.json' ? 'category-support' : 'latest');
            if (u.searchParams.get('page') === '1') {
                d.topic_list.topics.forEach((t) => { t.id += 1000000; });
                d.topic_list.topics.push(J('latest').topic_list.topics[0]);     // a duplicate that must be skipped
                delete d.topic_list.more_topics_url;
            }
            return reply(d);
        }
        if (/^\/top(\/\w+)?\.json$/.test(p) || /^\/c\/support\/6\/l\/top\.json$/.test(p)) return reply(J('top-weekly'));
        if (p === '/tag/hosting.json') return reply(J('tag'));
        if (p === '/categories.json') return reply(J('categories'));
        if (p === '/site.json') return reply(J('site'));
        if ((m = p.match(/^\/t\/(\d+)\.json$/))) return reply(J('topic-' + m[1]));
        if ((m = p.match(/^\/t\/417307\/(\d+)\.json$/))) return reply(J('topic-417307-at40'));
        if ((m = p.match(/^\/t\/(\d+)\/posts\.json$/))) {
            const ids = u.searchParams.getAll('post_ids[]').map(Number);
            return reply({ post_stream: { posts: ids.map((i) => posts.get(i)).filter(Boolean) } });
        }
        if (p === '/search.json') {
            const d = J('search');
            if (u.searchParams.get('page') === '2') { d.posts = d.posts.slice(0, 3).map((x, i) => Object.assign({}, x, { id: x.id + 5000 + i })); d.grouped_search_result.more_full_page_results = false; }
            return reply(d);
        }
        if (p === '/u/awesomerobot.json') return reply(J('user'));
        if (p === '/u/awesomerobot/summary.json') return reply(J('user-summary'));
        if (p === '/user_actions.json') return reply(J('user-actions'));
        if ((m = p.match(/^\/posts\/(\d+)\.json$/))) return reply({ id: +m[1], raw: 'raw markdown of post ' + m[1], actions_summary: [{ id: 2, count: 9, acted: true }] });
        if (p === '/notifications.json') return reply({ notifications: [
            { id: 1, notification_type: 2, read: false, topic_id: 417307, slug: 'try-the-experimental-mobile-footer-navigation', post_number: 7, fancy_title: 'Try the experimental mobile footer', created_at: new Date().toISOString(), data: { display_username: 'someone' } },
            { id: 2, notification_type: 5, read: true, topic_id: 77548, slug: 'creating-and-managing-polls', post_number: 1, fancy_title: 'Polls', created_at: new Date().toISOString(), data: { display_username: 'other' } },
        ] });
        return reply(404);
    };
}

async function until(fn, ms) {
    const end = Date.now() + (ms || 4000);
    for (;;) {
        let v;
        try { v = fn(); } catch (e) { v = false; }
        if (v) return v;
        if (Date.now() > end) throw new Error('timed out waiting: ' + fn);
        await new Promise((r) => setTimeout(r, 4));
    }
}

// Open a page the way Tampermonkey would: native fixture HTML + the script.
async function open(url, o) {
    o = o || {};
    let html = fs.readFileSync(path.join(FIX, (o.native || 'latest') + '.html'), 'utf8');
    if (o.html) html = o.html(html);
    const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://linux.do' + url, virtualConsole: quiet });
    const w = dom.window;
    const calls = [];
    const store = Object.assign({ ldt_theme: o.theme || 'reddit', ldt_mode: o.mode || 'light', ldt_chip: true }, o.values || {});
    w.GM_getValue = (k, d) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : d);
    w.GM_setValue = (k, v) => { store[k] = v; };
    w.__menus = [];
    w.GM_registerMenuCommand = (name, fn) => { w.__menus.push({ name, fn, live: true }); return w.__menus.length; };
    w.GM_unregisterMenuCommand = (id) => { w.__menus[id - 1].live = false; };
    w.fetch = o.fetch || makeFetch(calls, o.over);
    if (o.fetch) w.fetch = (u, i) => { calls.push({ url: String(u), method: (i && i.method) || 'GET' }); return o.fetch(u, i); };
    w.__LDT_TEST = true;
    if (o.live) w.__LDT_LIVE = true;
    w.eval(SRC);
    const api = w.__ldt, dd = api.disguise;
    dd.CFG.gap = o.gap || 0;
    dd.CFG.wait = o.wait || 150;
    if (o.guard) dd.CFG.guard = o.guard;
    if (o.beforeBoot) o.beforeBoot(w, dd);
    api.boot();
    const ctx = { dom, w, doc: w.document, store, api, dd, D: dd.D, calls };
    ctx.root = () => w.document.getElementById('ldd-root');
    ctx.ready = () => until(() => dd.D.rendered && dd.D.shownKey === dd.viewKey(dd.parseRoute(w.location)) && !dd.D.loadingKey);
    if (!o.noWait) await ctx.ready();
    ctx.go = async (to) => {
        w.history.pushState({}, '', to);
        dd.checkUrl();
        await ctx.ready();
    };
    ctx.click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    ctx.q = (sel) => ctx.root().querySelector(sel);
    ctx.qa = (sel) => Array.from(ctx.root().querySelectorAll(sel));
    ctx.gets = (re) => calls.filter((c) => re.test(c.url));
    ctx.close = () => w.close();
    return ctx;
}
const withDom = (url, o, fn) => async () => { const c = await open(url, o); try { await fn(c); } finally { c.close(); } };
const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

/* ---------------- routes ---------------- */

test('routes: the rebuilt views and the stock-page fallbacks are decided by URL', () => {
    const { parseRoute } = loadApi();
    const R = (p) => parseRoute(new URL('https://linux.do' + p));
    assert.deepEqual([R('/').kind, R('/').key], ['list', 'latest']);
    for (const k of ['latest', 'new', 'unread', 'top', 'hot']) assert.deepEqual([R('/' + k).kind, R('/' + k).json], ['list', '/' + k + '.json']);
    assert.equal(R('/top/weekly').json, '/top/weekly.json');
    assert.equal(R('/top/weekly').period, 'weekly');
    assert.equal(R('/latest?order=views&ascending=false').json, '/latest.json?order=views&ascending=false');
    const c = R('/c/dev/frontend/12/l/top?period=monthly');
    assert.deepEqual([c.kind, c.cat, c.catPath, c.key, c.period, c.json], ['list', 12, 'dev/frontend', 'top', 'monthly', '/c/dev/frontend/12/l/top.json?period=monthly']);
    assert.deepEqual([R('/c/support/6').cat, R('/c/support/6').key], [6, 'latest']);
    const t = R('/tag/hosting/l/top');
    assert.deepEqual([t.kind, t.tag, t.key, t.json], ['list', 'hosting', 'top', '/tag/hosting/l/top.json']);
    const ti = R('/tag/hosting/1113');
    assert.deepEqual([ti.kind, ti.tag, ti.tagId, ti.key, ti.json, ti.path], ['list', 'hosting', 1113, 'latest', '/tag/hosting/1113.json', '/tag/hosting']);
    const tl = R('/tag/hosting/1113/l/top');
    assert.deepEqual([tl.kind, tl.key, tl.json], ['list', 'top', '/tag/hosting/1113/l/top.json']);
    // A non-ASCII tag has a generated slug; /tag/1461-tag.json is a 404, so the id stays in the request.
    const nz = R('/tag/1461-tag/1461');
    assert.deepEqual([nz.tag, nz.tagId, nz.json], ['1461-tag', 1461, '/tag/1461-tag/1461.json']);
    assert.equal(R('/tag/1461-tag/1461/l/top?period=weekly').json, '/tag/1461-tag/1461/l/top.json?period=weekly');
    const enc = R('/tag/%E7%BA%AF%E6%B0%B4');
    assert.deepEqual([enc.tag, enc.tagId, enc.json], ['纯水', 0, '/tag/%E7%BA%AF%E6%B0%B4.json']);
    assert.equal(R('/tags').kind, 'native');
    assert.equal(R('/categories').kind, 'categories');
    assert.deepEqual([R('/t/some-slug/123').kind, R('/t/some-slug/123').id, R('/t/some-slug/123').post], ['topic', 123, null]);
    assert.deepEqual([R('/t/some-slug/123/45').id, R('/t/some-slug/123/45').post], [123, 45]);
    assert.deepEqual([R('/t/123').id, R('/t/123').post, R('/t/123/9').id, R('/t/123/9').post], [123, null, 123, 9]);
    assert.equal(R('/t/some-slug/123/45/6').kind, 'native');
    assert.deepEqual([R('/search?q=hello+world').kind, R('/search?q=hello+world').q], ['search', 'hello world']);
    assert.deepEqual([R('/u/neo').kind, R('/u/neo').tab, R('/u/neo/summary').tab, R('/u/neo/activity').tab, R('/u/neo/activity/replies').tab], ['user', 'summary', 'summary', 'topics', 'replies']);
    for (const p of ['/admin', '/admin/users', '/my/preferences', '/u/neo/preferences', '/u/neo/messages', '/u/neo/notifications', '/tags', '/g/staff', '/badges', '/review', '/login', '/c/legacy-slug', '/u', '/faq', '/pub/x']) {
        assert.equal(R(p).kind, 'native', p + ' stays on the stock page');
    }
});

function loadApi() {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'https://linux.do/' });
    dom.window.__LDT_TEST = true;
    dom.window.eval(SRC);
    const api = dom.window.__ldt;
    api.disguise.window = dom.window;
    return api.disguise;
}

/* ---------------- structure of the takeover ---------------- */

test('header: version 0.2.3, unsafeWindow granted, still document-start on linux.do only', () => {
    assert.match(SRC, /@version\s+0\.2\.3/);
    assert.match(SRC, /@grant\s+unsafeWindow/);
    assert.match(SRC, /@run-at\s+document-start/);
    assert.equal((SRC.match(/@match/g) || []).length, 1);
});

test('the rebuilt stylesheet only touches its own root and the native header that it replaces', async () => {
    const c = await open('/latest', { noWait: true });
    const css = c.dd.disguiseCss().replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = css.split('}').map((r) => r.trim()).filter(Boolean);
    const block = (r) => ({ sel: r.slice(0, r.indexOf('{')).replace(/^@media[^{]*\{/, '').trim(), body: r.slice(r.indexOf('{') + 1) });
    for (const r of rules) {
        if (!r.includes('{')) continue;
        const { sel, body } = block(r.replace(/^@media[^{]*\{\s*/, ''));
        for (const s of sel.split(',').map((x) => x.trim()).filter(Boolean)) {
            assert.ok(/^(#ldd-root|html\.ldd-on|html:not\(\.ldd-on\) #ldd-root)/.test(s), 'scoped to the rebuilt view: ' + s);
            if (/^html\.ldd-on/.test(s)) assert.ok(/^html\.ldd-on (\.d-header-wrap|\.footer-nav-widget|\.footer-nav-ipad|body|#reply-control\.closed)/.test(s), 'only the replaced chrome is touched: ' + s);
        }
        if (/display\s*:\s*none/.test(body) && /\.d-header-wrap|footer-nav/.test(sel)) assert.ok(/^html\.ldd-on/.test(sel));
    }
    // The composer (z-index 400, 1100 open), modals and menus must stay above the cover.
    const z = css.match(/#ldd-root \{[^}]*z-index:\s*(\d+)/);
    assert.ok(z && +z[1] < 400, 'cover sits below the native composer');
    assert.match(css, /html\.ldd-on \.d-header-wrap/);
    assert.doesNotMatch(css.replace(':has(#reply-control.open)', '').replace('html.ldd-on #reply-control.closed { visibility: hidden; }', ''), /#reply-control|\.d-modal|\.modal-container|#main-outlet|\.sidebar-wrapper/, 'no rule hides or reshapes the composer (beyond its idle 2px bar), modals or main outlet');
    c.close();
});

test('opening a list: class on <html>, one fixed cover in <body>, native DOM untouched', async () => {
    const before = await open('/latest', { values: { ldt_on: false }, noWait: true });
    const stock = (d) => { const b = d.body.cloneNode(true); for (const x of b.querySelectorAll('#ldd-root,#ldt-chip')) x.remove(); return b.innerHTML; };
    const base = stock(before.doc);
    before.close();
    const c = await open('/latest');
    assert.ok(c.doc.documentElement.classList.contains('ldd-on'));
    assert.equal(c.doc.querySelectorAll('#ldd-root').length, 1);
    assert.equal(c.root().parentNode, c.doc.body);
    assert.equal(stock(c.doc), base, 'no native node was removed, moved or edited');
    assert.ok(c.root().classList.contains('ldd-reddit') && c.root().classList.contains('ldd-light'));
    c.close();
});

/* ---------------- lists, in all three skins ---------------- */

for (const theme of THEMES) {
    test('latest list renders as ' + theme + ': every topic is a row with its title, category, author and counts', withDom('/latest', { theme }, async (c) => {
        const data = J('latest');
        const rows = c.qa(ROW[theme]);
        assert.equal(rows.length, data.topic_list.topics.length);
        const first = data.topic_list.topics[0], row = rows[0];
        assert.equal(row.dataset.tid, String(first.id));
        const a = row.querySelector('a.ldd-tl');
        assert.equal(a.getAttribute('href'), '/t/' + first.slug + '/' + first.id);
        assert.equal(text(a), first.title.replace(/\s+/g, ' ').trim());
        assert.ok(rows.every((r) => r.querySelector('a.ldd-tl')));
        const site = J('site').categories.find((x) => x.id === first.category_id);
        if (site) assert.ok(text(row).includes(site.name), 'category name, not an id');
        const opId = first.posters[0].user_id;
        const op = data.users.find((u) => u.id === opId);
        assert.ok(row.querySelector('a[href="/u/' + op.username + '"]'), 'author link');
        assert.ok(text(row).includes(String(first.posts_count - 1 === 0 ? '' : first.posts_count - 1)));
        if (theme === 'reddit') assert.equal(text(rows[0].querySelector('.ldd-rank')), '1');
        if (theme === 'hn') assert.equal(text(rows[1].querySelector('.ldd-rank')), '2.');
        assert.equal(c.ctxFetches, undefined);
    }));
}

test('a list is one request (the site data comes from the page): no prefetch storms', async () => {
    const c = await open('/latest', { html: (h) => h.replace('</body>', '<script type="application/json" id="data-preloaded">' + JSON.stringify({ site: JSON.stringify(J('site')) }) + '</script></body>') });
    await new Promise((r) => setTimeout(r, 120));
    assert.deepEqual(c.calls.map((x) => x.url), ['/latest.json']);
    c.close();
});

test('every request is a GET, even after clicking through reply/like/quote on a topic', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307');
    c.doc.body.insertAdjacentHTML('beforeend', '<article id="post_2"><button class="post-action-menu__reply"></button><button class="btn-toggle-reaction-like"></button></article>');
    for (const act of ['reply', 'like', 'quote']) { c.click(c.q('#ldd-p-2 [data-act="' + act + '"]')); await new Promise((r) => setTimeout(r, 60)); }
    await new Promise((r) => setTimeout(r, 1200));
    assert.ok(c.calls.length >= 2);
    assert.ok(c.calls.every((x) => x.method === 'GET'), JSON.stringify(c.calls.map((x) => x.method)));
    assert.ok(c.calls.every((x) => !x.init || !x.init.body));
    c.close();
});

test('the site data is fetched once when the page carries none, and then reused', async () => {
    const c = await open('/latest');
    await c.go('/categories');
    await c.go('/latest');
    assert.equal(c.gets(/\/site\.json/).length, 1);
    c.close();
});

test('lists: filters, sort, top periods, category and tag headers', async () => {
    const c = await open('/c/support/6', { theme: 'lobsters' });
    assert.match(text(c.q('.ldd-pagehead')), /support/i);
    const hrefs = c.qa('.ldd-subnav a').map((a) => a.getAttribute('href'));
    assert.ok(hrefs.includes('/c/support/6') && hrefs.includes('/c/support/6/l/top') && hrefs.includes('/c/support/6/l/new'));
    assert.equal(c.qa(ROW.lobsters).length, J('category-support').topic_list.topics.length);
    assert.ok(c.gets(/^\/c\/support\/6\.json$/).length === 1);
    c.close();

    const t = await open('/tag/hosting');
    assert.match(text(t.q('.ldd-pagehead')), /tag: hosting/);
    assert.equal(t.gets(/^\/tag\/hosting\.json$/).length, 1);
    t.close();

    const top = await open('/top/weekly', { theme: 'hn' });
    assert.ok(top.gets(/^\/top\/weekly\.json$/).length === 1);
    assert.deepEqual(top.qa('.ldd-periods a').map((a) => a.getAttribute('href')).slice(0, 3), ['/top/daily', '/top/weekly', '/top/monthly']);
    assert.equal(top.q('.ldd-periods .ldd-cur').textContent, 'week');
    top.close();
});

test('tags with non-ASCII names: the id form is requested, the real name is shown, links use slug/id', async () => {
    const tagData = () => {
        const d = J('tag');
        const obj = { id: 1461, name: '纯水', slug: '1461-tag' };
        d.topic_list.topics.forEach((t) => { t.tags = [obj]; });
        d.topic_list.tags = [obj];
        return d;
    };
    const over = (full) => (full === '/tag/1461-tag/1461.json' ? tagData() : full === '/tag/1461-tag.json' ? 404 : undefined);
    for (const theme of THEMES) {
        const c = await open('/tag/1461-tag/1461', { theme, over });
        assert.equal(c.gets(/^\/tag\/1461-tag\.json/).length, 0, 'the slug-only URL is never requested');
        assert.equal(c.gets(/^\/tag\/1461-tag\/1461\.json$/).length, 1);
        assert.doesNotMatch(text(c.root()), /Rebuilt view unavailable/);
        assert.match(text(c.q('.ldd-pagehead')), /tag: 纯水/);
        assert.ok(c.qa(ROW[theme]).length > 5);
        assert.ok(c.qa('a[href="/tag/1461-tag/1461"]').length > 5, 'tag links on rows use /tag/<slug>/<id>');
        const links = c.qa('.ldd-subnav a').map((a) => a.getAttribute('href'));
        assert.ok(links.includes('/tag/1461-tag/1461') && links.includes('/tag/1461-tag/1461/l/top'), links.join());
        c.close();
    }
    // arriving by the name only (what a row link to an object-less tag does) also works
    const byName = await open('/tag/%E7%BA%AF%E6%B0%B4', { over: (full) => (full === '/tag/%E7%BA%AF%E6%B0%B4.json' ? tagData() : undefined) });
    assert.match(text(byName.q('.ldd-pagehead')), /tag: 纯水/);
    byName.close();
});

for (const theme of THEMES) {
    test('lists: sorting is plain links in ' + theme + "'s own idiom, using Discourse's order parameters", async () => {
        const c = await open('/latest', { theme });
        assert.equal(c.root().querySelectorAll('select, input[type="checkbox"]').length, 0, 'no form controls in the sort bar');
        const bar = c.q('.ldd-sortbar');
        assert.match(text(bar), theme === 'reddit' ? /sorted by:\s*activity ▾/ : /sort:\s*activity.*created.*views.*replies.*likes/);
        if (theme === 'reddit') assert.ok(bar.querySelector('details.ldd-sortmenu > summary'));
        const views = Array.from(bar.querySelectorAll('a')).find((a) => a.textContent === 'views');
        assert.equal(views.getAttribute('href'), '/latest?order=views');
        c.click(views);
        await c.ready();
        assert.equal(c.w.location.pathname + c.w.location.search, '/latest?order=views');
        assert.equal(c.gets(/^\/latest\.json\?order=views$/).length, 1);
        assert.equal(c.q('.ldd-sortbar .ldd-cur').textContent, 'views');
        const dir = c.q('.ldd-sortdir');
        assert.equal(dir.getAttribute('href'), '/latest?order=views&ascending=true');
        c.click(dir);
        await c.ready();
        assert.equal(c.w.location.search, '?order=views&ascending=true');
        assert.equal(c.q('.ldd-sortdir').textContent, 'ascending');
        c.close();
    });
}

for (const theme of THEMES) {
    test('list "load more" appends the next page in ' + theme + ', skips duplicates and ends cleanly', withDom('/latest', { theme }, async (c) => {
        const n0 = c.qa(ROW[theme]).length;
        const more = c.q('[data-act="more"]');
        assert.ok(more);
        c.click(more);
        await until(() => c.qa(ROW[theme]).length > n0);
        assert.equal(c.qa(ROW[theme]).length, n0 * 2, 'a second page, without the duplicated topic');
        assert.equal(c.gets(/^\/latest\.json\?no_definitions=true&page=1$/).length, 1);
        if (theme === 'reddit') assert.equal(text(c.qa('.ldd-rank')[n0]), String(n0 + 1), 'ranks continue');
        assert.equal(c.q('[data-act="more"]'), null, 'no more button once the server stops offering pages');
    }));
}

// jsdom has no layout: give the cover a window height and a scroll position.
const layout = (w, ch, sh, st) => {
    const r = w.document.getElementById('ldd-root');
    for (const [k, v] of Object.entries({ clientHeight: ch, scrollHeight: sh, scrollTop: st })) Object.defineProperty(r, k, { configurable: true, get: () => v, set: () => {} });
};
test('auto-load: one request when the reader reaches the bottom, never a burst, and it can be turned off', async () => {
    const c = await open('/latest');
    layout(c.w, 800, 5000, 0);
    c.root().dispatchEvent(new c.w.Event('scroll'));
    assert.equal(c.gets(/page=1/).length, 0, 'far from the bottom: nothing');
    layout(c.w, 800, 5000, 4300);
    c.root().dispatchEvent(new c.w.Event('scroll'));
    c.root().dispatchEvent(new c.w.Event('scroll'));
    c.root().dispatchEvent(new c.w.Event('scroll'));
    await until(() => c.gets(/page=1/).length >= 1);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(c.gets(/page=1/).length, 1);
    c.close();
    const off = await open('/latest', { values: { ldt_autopage: false } });
    layout(off.w, 800, 5000, 4300);
    off.root().dispatchEvent(new off.w.Event('scroll'));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(off.gets(/page=1/).length, 0);
    off.close();
});

test('auto-load: a list shorter than the window, or a reader already at the bottom when a load ends, still loads (no scroll event will come)', async () => {
    // ldt_autopage defaults on
    const d = await open('/latest', { noWait: true, beforeBoot: (w) => {
        const proto = w.HTMLElement.prototype;
        Object.defineProperty(proto, 'clientHeight', { configurable: true, get() { return this.id === 'ldd-root' ? 900 : 0; } });
        Object.defineProperty(proto, 'scrollHeight', { configurable: true, get() { return this.id === 'ldd-root' ? 900 : 0; } });
    } });
    assert.equal(d.store.ldt_autopage, undefined, 'default, not set by the test');
    await until(() => d.gets(/page=1/).length >= 1, 3000);
    d.close();
});

test('auto-load is reachable from the chip and the menu, on by default', async () => {
    const c = await open('/latest');
    assert.equal(c.api.store.autopage, true);
    const grp = Array.from(c.doc.querySelectorAll('#ldt-chip .ldt-group')).find((g) => g.dataset.kind === 'auto');
    assert.ok(grp, 'chip has an auto-load group');
    const off = Array.from(grp.querySelectorAll('button')).find((b) => b.dataset.value === 'off');
    off.click();
    assert.equal(c.store.ldt_autopage, false);
    assert.equal(grp.querySelector('[data-value="off"]').getAttribute('aria-checked'), 'true');
    assert.ok(c.w.__menus.some((m) => m.live && /Auto-load more/.test(m.name) && /^ {3}/.test(m.name)), 'menu entry shows it as off');
    Array.from(grp.querySelectorAll('button')).find((b) => b.dataset.value === 'on').click();
    assert.equal(c.store.ldt_autopage, true);
    c.close();
});

test('unread state: resume link, new-post badge and visited styling come from the topic fields', async () => {
    const c = await open('/latest', { over: (full) => { if (full === '/latest.json') { const d = J('latest'); Object.assign(d.topic_list.topics[0], { last_read_post_number: 3, unread_posts: 4, highest_post_number: 7, posts_count: 7 }); return d; } return undefined; } });
    const row = c.qa(ROW.reddit)[0];
    assert.ok(row.classList.contains('ldd-vis'));
    assert.match(row.querySelector('a.ldd-tl').getAttribute('href'), /\/4$/);
    assert.match(text(row.querySelector('.ldd-new')), /4 new/);
    c.close();
});

test('forum text can never become markup: a hostile title or username stays text', async () => {
    const evil = '<img src=x onerror=alert(1)><script>boom()</script>';
    const c = await open('/latest', { over: (full) => { if (full === '/latest.json') { const d = J('latest'); delete d.topic_list.topics[0].fancy_title; d.topic_list.topics[0].title = evil; d.topic_list.topics[0].tags = [evil]; d.users[0].username = evil; return d; } return undefined; } });
    assert.equal(c.root().querySelectorAll('img[src="x"],script').length, 0);
    assert.ok(text(c.qa(ROW.reddit)[0]).includes('<img src=x'));
    c.close();
});

/* ---------------- categories ---------------- */

for (const theme of THEMES) {
    test('categories page in ' + theme + ': names, descriptions, subcategories, counts', withDom('/categories', { theme }, async (c) => {
        const cats = J('categories').category_list.categories;
        const rows = c.qa('.ldd-cats > .ldd-catrow');
        assert.equal(rows.length, cats.length);
        const withSubs = cats.find((x) => (x.subcategory_list || []).length);
        const row = rows[cats.indexOf(withSubs)];
        assert.ok(text(row).includes(withSubs.name));
        assert.equal(row.querySelector('a.ldd-catname').getAttribute('href'), '/c/' + withSubs.slug + '/' + withSubs.id);
        assert.equal(row.querySelectorAll('.ldd-subs a').length, withSubs.subcategory_list.length);
        const sub = withSubs.subcategory_list[0];
        assert.ok(row.querySelector('.ldd-subs a[href="/c/' + withSubs.slug + '/' + sub.slug + '/' + sub.id + '"]'), 'subcategory URL has its parent slug');
        assert.ok(text(row).includes(withSubs.description_text.slice(0, 20)));
    }));
}

/* ---------------- topics ---------------- */

function expectedParents(posts) {
    const nums = new Set(posts.map((p) => p.post_number));
    const out = new Map();
    for (const p of posts) {
        const r = p.reply_to_post_number;
        if (p.post_number !== 1 && r && r !== 1 && r < p.post_number && nums.has(r)) out.set(p.post_number, r);
    }
    return out;
}

for (const theme of THEMES) {
    test('topic page in ' + theme + ': the reply tree follows reply_to_post_number', withDom('/t/creating-and-managing-polls/77548', { theme, native: 'topic' }, async (c) => {
        const t = J('topic-77548'), posts = t.post_stream.posts;
        const exp = expectedParents(posts);
        assert.ok(exp.size >= 5, 'the fixture has real nesting');
        const nodes = c.qa(CMT[theme]);
        assert.equal(nodes.length, posts.length - 1, 'every reply is a comment node, the original post is the submission');
        for (const [child, parent] of exp) {
            const el = c.q('#ldd-p-' + child);
            const par = el.parentElement.closest(CMT[theme]);
            assert.equal(par && par.id, 'ldd-p-' + parent, 'post ' + child + ' sits under post ' + parent);
            assert.ok(el.parentElement.classList.contains('ldd-kids'));
        }
        for (const p of posts.slice(1)) if (!exp.has(p.post_number)) assert.equal(c.q('#ldd-p-' + p.post_number).parentElement.closest(CMT[theme]), null, 'post ' + p.post_number + ' is top level');
        const depth = (el) => { let d = 0; for (let n = el.parentElement.closest(CMT[theme]); n; n = n.parentElement.closest(CMT[theme])) d++; return d; };
        assert.ok(Math.max(...nodes.map(depth)) >= 2, 'more than one level of nesting');
        assert.match(text(c.q('.ldd-submission, .ldd-storyhead, .ldd-fatitem')), /Creating and managing polls/i);
        assert.ok(c.q('.ldd-comments'));
    }));
}

test('topic page: names, avatars, staff and OP tags, like counts and per-post links', async () => {
    const c = await open('/t/creating-and-managing-polls/77548', { theme: 'lobsters', native: 'topic' });
    const posts = J('topic-77548').post_stream.posts;
    const p2 = posts[1];
    const el = c.q('#ldd-p-' + p2.post_number);
    assert.ok(el.querySelector('a.ldd-author[href="/u/' + p2.username + '"]'));
    assert.ok(el.querySelector('img.ldd-avatar'));
    assert.ok(el.querySelector('a.ldd-permalink[href="/t/creating-and-managing-polls/77548/' + p2.post_number + '"]'));
    const staff = posts.find((p) => p.admin || p.moderator);
    if (staff) assert.ok(c.q('#ldd-p-' + staff.post_number + ' .ldd-staff, .ldd-byline .ldd-staff'));
    assert.ok(c.qa('.ldd-op').length >= 1, 'the original poster is marked');
    c.close();
});

test('cooked HTML survives intact: images and lightbox, code, quotes, onebox, details, emoji, polls', async () => {
    const c = await open('/t/creating-and-managing-polls/77548', { native: 'topic' });
    const posts = J('topic-77548').post_stream.posts;
    const count = (html, re) => (html.match(re) || []).length;
    const all = posts.map((p) => p.cooked).join('');
    const sel = (s) => c.qa(s).length;
    assert.equal(sel('.ldd-cooked a.lightbox'), count(all, /class="lightbox"/g));
    assert.ok(sel('.ldd-cooked a.lightbox img') >= 3);
    assert.equal(sel('.ldd-cooked pre code'), count(all, /<pre/g) - 0 || sel('.ldd-cooked pre code'));
    assert.equal(sel('.ldd-cooked pre'), count(all, /<pre/g));
    assert.equal(sel('.ldd-cooked aside.quote'), count(all, /<aside class="quote/g));
    assert.equal(sel('.ldd-cooked aside.onebox'), count(all, /<aside class="onebox/g));
    assert.equal(sel('.ldd-cooked details'), count(all, /<details/g));
    assert.equal(sel('.ldd-cooked img.emoji'), count(all, /class="emoji/g));
    assert.ok(sel('.ldd-cooked .poll') >= 1);
    assert.ok(sel('.ldd-pollnote') >= 1, 'polls say where to vote');
    assert.ok(sel('.ldd-cooked pre .ldd-copy') === sel('.ldd-cooked pre'));
    c.close();
});

test('quotes (417366): quoted text and links are kept and clickable inside the view', async () => {
    const c = await open('/t/what-happened-to-approvals/417366', { native: 'topic' });
    const q = c.q('.ldd-cooked aside.quote');
    assert.ok(q && q.querySelector('blockquote'));
    const link = q.querySelector('.title a[href^="/t/"]');
    if (link) { c.click(link); assert.match(c.w.location.pathname, /^\/t\//); }
    c.close();
});

test('external links open in a new tab safely; modified clicks and uploads are left alone', async () => {
    const c = await open('/t/creating-and-managing-polls/77548', { native: 'topic' });
    const ext = c.qa('.ldd-cooked a[href^="http"]').filter((a) => new URL(a.href).origin !== 'https://linux.do');
    assert.ok(ext.length > 0);
    assert.ok(ext.every((a) => a.target === '_blank' && /noopener/.test(a.rel)));
    const before = c.w.location.href;
    const a = c.qa('a[href^="/u/"]')[0];
    const ev = new c.w.MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    a.dispatchEvent(ev);
    assert.equal(ev.defaultPrevented, false, 'ctrl-click is the browser\'s');
    assert.equal(c.w.location.href, before);
    c.root().insertAdjacentHTML('beforeend', '<a id="up" href="/uploads/default/original/1X/a.pdf">pdf</a>');
    const ev2 = new c.w.MouseEvent('click', { bubbles: true, cancelable: true });
    c.q('#up').dispatchEvent(ev2);
    assert.equal(ev2.defaultPrevented, false);
    c.close();
});

test('internal links move through Discourse\'s own router when it is there, else the history API', async () => {
    const seen = [];
    const c = await open('/latest', { beforeBoot: (w) => { w.require = (n) => (n === 'discourse/lib/url' ? { default: { routeTo: (p) => seen.push(p) } } : undefined); } });
    const a = c.q('a.ldd-tl');
    const href = a.getAttribute('href');
    c.click(a);
    assert.deepEqual(seen, [href]);
    assert.equal(c.w.location.pathname, '/latest', 'the router, not the script, changes the URL');
    c.close();
    const d = await open('/latest');
    d.root().insertAdjacentHTML('beforeend', '<a id="go" href="/t/try-the-experimental-mobile-footer-navigation/417307">go</a>');
    d.click(d.q('#go'));
    await d.ready();
    assert.equal(d.w.location.pathname, '/t/try-the-experimental-mobile-footer-navigation/417307');
    assert.ok(d.q('.ldd-comments'), 'followed the route to the topic');
    d.close();
});

test('spoilers stay hidden until clicked; the lightbox opens, closes with Esc and does not navigate', async () => {
    const c = await open('/t/creating-and-managing-polls/77548', { native: 'topic', over: (full) => { if (full === '/t/77548.json') { const d = J('topic-77548'); d.post_stream.posts[1].cooked += '<div class="spoiler"><p>secret</p></div>'; return d; } return undefined; } });
    const sp = c.q('.ldd-spoiler');
    assert.ok(sp && !sp.classList.contains('ldd-revealed'));
    c.click(sp);
    assert.ok(sp.classList.contains('ldd-revealed'));
    const lb = c.q('.ldd-cooked a.lightbox');
    const before = c.w.location.href;
    c.click(lb.querySelector('img') || lb);
    const o = c.q('.ldd-lightbox');
    assert.ok(o);
    assert.equal(o.querySelector('img').getAttribute('src'), lb.getAttribute('href'));
    assert.equal(c.w.location.href, before);
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(c.q('.ldd-lightbox'), null);
    c.close();
});

test('collapsing a comment hides its replies and the choice survives load-more repaints', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { theme: 'reddit', native: 'topic' });
    const posts = J('topic-417307').post_stream.posts;
    const exp = expectedParents(posts);
    const parent = [...exp.values()][0];
    c.click(c.q('#ldd-p-' + parent + ' [data-act="collapse"]'));
    assert.ok(c.q('#ldd-p-' + parent).classList.contains('ldd-collapsed'));
    c.click(c.q('[data-act="later"]'));
    await until(() => c.q('#ldd-p-30'));
    assert.ok(c.q('#ldd-p-' + parent).classList.contains('ldd-collapsed'));
    c.click(c.q('#ldd-p-' + parent + ' [data-act="collapse"]'));
    assert.ok(!c.q('#ldd-p-' + parent).classList.contains('ldd-collapsed'));
    c.close();
});

for (const theme of THEMES) {
    test('long topic in ' + theme + ': posts load in chunks of 20 by their ids, in order, with the gap tracked', withDom('/t/try-the-experimental-mobile-footer-navigation/417307', { theme, native: 'topic' }, async (c) => {
        const t = J('topic-417307');
        assert.equal(c.qa(CMT[theme]).length, 19);
        assert.match(text(c.q('.ldd-gap-after')), /load 20 more \(41 not loaded\)/);
        c.click(c.q('[data-act="later"]'));
        await until(() => c.q('#ldd-p-40'));
        const req = c.gets(/posts\.json/)[0].url;
        const ids = new URL(req, 'https://linux.do').searchParams.getAll('post_ids[]').map(Number);
        assert.deepEqual(ids, t.post_stream.stream.slice(20, 40));
        assert.equal(c.qa(CMT[theme]).length, 39);
        assert.match(text(c.q('.ldd-gap-after')), /load 20 more \(21 not loaded\)/);
        c.click(c.q('[data-act="later"]'));
        await until(() => /load 1 more \(1 not loaded\)/.test(text(c.q('.ldd-gap-after'))));
        c.click(c.q('[data-act="later"]'));
        await until(() => c.q('#ldd-p-' + LAST_417307));
        assert.equal(c.q('.ldd-gap-after').textContent.trim(), '', 'nothing left to load');
        assert.equal(c.gets(/posts\.json/).length, 3);
    }));
}

test('jump to a post: loads the window around it, fetches the original post, marks the target and offers the gaps', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { native: 'topic' });
    const form = c.q('form[data-form="jump"]');
    form.elements.n.value = '40';
    form.dispatchEvent(new c.w.Event('submit', { bubbles: true, cancelable: true }));
    await c.ready();
    assert.equal(c.w.location.pathname, '/t/try-the-experimental-mobile-footer-navigation/417307/40');
    assert.equal(c.gets(/^\/t\/417307\/40\.json$/).length, 1);
    assert.ok(c.q('#ldd-p-40').classList.contains('ldd-target'));
    assert.ok(c.q('.ldd-submission .ldd-cooked'), 'the original post is shown too');
    assert.match(text(c.q('.ldd-gap-before')), /earlier \(\d+ not loaded\)/);
    const nums = c.qa('.ldd-comment').map((e) => +e.dataset.post);
    assert.equal(Math.min(...nums), J('topic-417307-at40').post_stream.posts[0].post_number, 'window starts where the server says');
    c.click(c.q('[data-act="earlier"]'));
    await until(() => c.q('#ldd-p-15'));
    const ids = new URL(c.gets(/posts\.json/).pop().url, 'https://linux.do').searchParams.getAll('post_ids[]').map(Number);
    assert.deepEqual(ids, J('topic-417307').post_stream.stream.slice(14, 34));
    c.close();
});

test('the URL moving inside a topic already on screen scrolls instead of reloading', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { native: 'topic' });
    const n = c.calls.length;
    await c.go('/t/try-the-experimental-mobile-footer-navigation/417307/7');
    assert.equal(c.calls.length, n);
    assert.ok(c.q('#ldd-p-7').classList.contains('ldd-target'));
    c.close();
});

test('rebuilt views need the original post: a topic opened mid-way fetches post #1 by id, not the whole topic', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307/40', { native: 'topic' });
    const p = c.gets(/posts\.json/);
    assert.equal(p.length, 1);
    assert.deepEqual(new URL(p[0].url, 'https://linux.do').searchParams.getAll('post_ids[]').map(Number), [J('topic-417307').post_stream.stream[0]]);
    c.close();
});

test('posts the server no longer returns (deleted meanwhile) are not requested again', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { native: 'topic', over: (full) => (/posts\.json/.test(full) ? { post_stream: { posts: [] } } : undefined) });
    c.click(c.q('[data-act="later"]'));
    await until(() => c.gets(/posts\.json/).length === 1);
    await until(() => /load 20 more \(21 not loaded\)/.test(text(c.q('.ldd-gap-after'))));
    c.close();
});

/* ---------------- search and users ---------------- */

for (const theme of THEMES) {
    test('search in ' + theme + ': results link to the matching post, blurbs shown, more results on demand', withDom('/search?q=polls', { theme, native: 'search' }, async (c) => {
        const d = J('search');
        const items = c.qa('.ldd-sresults .ldd-sr');
        assert.ok(items.length > 20);
        assert.equal(items.length, d.posts.filter((p) => d.topics.some((t) => t.id === p.topic_id)).length);
        const first = d.posts[0], topic = d.topics.find((t) => t.id === first.topic_id);
        assert.ok(c.q('.ldd-blurb a[href="/t/' + topic.slug + '/' + topic.id + (first.post_number > 1 ? '/' + first.post_number : '') + '"]'));
        assert.ok(text(c.q('.ldd-blurb')).includes(first.blurb.slice(0, 30)));
        assert.equal(c.gets(/^\/search\.json\?q=polls$/).length, 1);
        const n = items.length;
        c.click(c.q('[data-act="more"]'));
        await until(() => c.qa('.ldd-sresults .ldd-sr').length > n);
        assert.equal(c.qa('.ldd-sresults .ldd-sr').length, n + 3);
        assert.equal(c.gets(/q=polls&page=2/).length, 1);
        assert.equal(c.q('[data-act="more"]'), null);
    }));
}

test('search box: submitting navigates to /search?q= (typed text is URL-encoded)', async () => {
    const c = await open('/latest');
    const f = c.q('form[data-form="search"]');
    f.elements.q.value = 'a b&c';
    f.dispatchEvent(new c.w.Event('submit', { bubbles: true, cancelable: true }));
    await c.ready();
    assert.equal(c.w.location.pathname + c.w.location.search, '/search?q=a%20b%26c');
    assert.equal(c.gets(/q=a%20b%26c/).length, 1);
    c.close();
});

test('search that the server refuses (login required) explains itself and offers the stock page', async () => {
    const c = await open('/search?q=x', { native: 'search', over: (full) => (full.startsWith('/search.json') ? 403 : undefined) });
    assert.match(text(c.q('.ldd-error')), /needs a login|HTTP 403/);
    c.click(c.q('.ldd-error [data-act="native"]'));
    assert.equal(c.doc.documentElement.classList.contains('ldd-on'), false);
    c.close();
});

test('user page: header, stats, top topics and replies; activity tabs fetch Discourse\'s user_actions', async () => {
    const c = await open('/u/awesomerobot', { theme: 'hn', native: 'user' });
    const u = J('user').user, s = J('user-summary');
    assert.match(text(c.q('.ldd-profile')), new RegExp(u.username));
    assert.ok(c.q('.ldd-profile img'));
    assert.equal(c.qa('.ldd-stats li').length, 6);
    assert.equal(c.gets(/^\/u\/awesomerobot\.json$/).length + c.gets(/summary\.json/).length, 2);
    const firstTopic = s.topics.find((t) => t.id === s.user_summary.topic_ids[0]);
    assert.ok(c.q('.ldd-ul a[href="/t/' + firstTopic.slug + '/' + firstTopic.id + '"]'));
    assert.deepEqual(c.qa('.ldd-subnav a').map((a) => a.getAttribute('href')), ['/u/awesomerobot/summary', '/u/awesomerobot/activity/topics', '/u/awesomerobot/activity/replies']);
    await c.go('/u/awesomerobot/activity/replies');
    assert.equal(c.gets(/^\/user_actions\.json\?username=awesomerobot&filter=5&offset=0&limit=30$/).length, 1);
    assert.equal(c.qa('.ldd-actions .ldd-act').length, J('user-actions').user_actions.length);
    c.close();
});

/* ---------------- errors ---------------- */

test('errors: 403, 404, 429 and network failures each show a themed explanation with retry and the stock page', async () => {
    for (const [status, re] of [[403, /HTTP 403|login/], [404, /404/], [500, /HTTP 500/], [429, /rate limiting.*(\d+) seconds/]]) {
        const c = await open('/latest', { over: (full) => (full === '/latest.json' ? (status === 429 ? { __status: 429, __retry: 12 } : status) : undefined) });
        const msg = text(c.q('.ldd-error'));
        assert.match(msg, re, status + ': ' + msg);
        assert.ok(c.q('.ldd-error [data-act="retry"]') && c.q('.ldd-error [data-act="native"]'));
        c.close();
    }
    const net = await open('/latest', { fetch: async () => { throw new Error('offline'); } });
    assert.match(text(net.q('.ldd-error')), /offline/);
    net.close();
});

test('after a 429 nothing else is requested until the wait is over, and retry works afterwards', async () => {
    let limited = true;
    const c = await open('/latest', { over: (full) => (full === '/latest.json' && limited ? { __status: 429, __retry: 1 } : undefined) });
    const n = c.calls.length;
    await assert.rejects(() => c.dd.jget('/categories.json'), (e) => e.status === 429);
    assert.equal(c.calls.length, n, 'cooling down: no request was made');
    limited = false;
    c.D.cool = 0;
    c.click(c.q('[data-act="retry"]'));
    await until(() => c.qa(ROW.reddit).length > 0);
    c.close();
});

test('requests are paced and repeated reads come from the cache', async () => {
    const c = await open('/latest', { gap: 60, noWait: true });
    await c.ready();
    const t0 = Date.now();
    await Promise.allSettled([c.dd.jget('/a.json'), c.dd.jget('/b.json'), c.dd.jget('/c.json')]);
    assert.ok(Date.now() - t0 >= 100, 'three requests spread over at least two gaps');
    const n = c.calls.length;
    await c.dd.jget('/categories.json');
    await c.dd.jget('/categories.json');
    assert.equal(c.calls.length, n + 1, 'second read is cached');
    c.close();
});

/* ---------------- native view, theme switching, persistence ---------------- */

test('the stock page comes back instantly and fully: backtick, chip, menu, link, and again to return', async () => {
    const c = await open('/latest');
    const html = () => c.doc.documentElement.classList;
    const n = c.calls.length;
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: '`', code: 'Backquote', bubbles: true, cancelable: true }));
    assert.equal(html().contains('ldd-on'), false);
    assert.equal(c.store.ldt_on, false, 'persisted');
    assert.match(text(c.doc.querySelector('#ldt-chip .ldt-chip-btn')), /stock/);
    assert.ok(c.doc.querySelector('.d-header-wrap'), 'native header exists untouched');
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: '`', code: 'Backquote', bubbles: true, cancelable: true }));
    assert.equal(html().contains('ldd-on'), true);
    assert.equal(c.calls.length, n, 'toggling never refetches');
    c.click(c.q('[data-act="native"]'));
    assert.equal(html().contains('ldd-on'), false);
    const chipBtn = Array.from(c.doc.querySelectorAll('#ldt-chip .ldt-group button')).find((b) => b.dataset.value === 'on');
    chipBtn.click();
    assert.equal(html().contains('ldd-on'), true);
    c.w.__menus.filter((m) => m.live).find((m) => /stock page/.test(m.name)).fn();
    assert.equal(html().contains('ldd-on'), false);
    assert.ok(c.w.__menus.filter((m) => m.live).some((m) => /rebuilt view/.test(m.name)), 'menu relabels');
    c.close();
});

test('backtick is ignored while typing, with modifiers, in IME composition and when the theme is off', async () => {
    const c = await open('/latest');
    const inp = c.q('.ldd-search input');
    inp.focus();
    const key = (target, init) => target.dispatchEvent(new c.w.KeyboardEvent('keydown', Object.assign({ key: '`', code: 'Backquote', bubbles: true, cancelable: true }, init)));
    key(inp);
    assert.ok(c.doc.documentElement.classList.contains('ldd-on'));
    inp.blur();
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }]) { c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', Object.assign({ key: '`', code: 'Backquote', bubbles: true }, init))); assert.ok(c.doc.documentElement.classList.contains('ldd-on'), JSON.stringify(init)); }
    c.api.setTheme('off');
    assert.equal(c.doc.documentElement.classList.contains('ldd-on'), false, 'theme Off removes the rebuilt view too');
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: '`', code: 'Backquote', bubbles: true, cancelable: true }));
    assert.equal(c.store.ldt_on !== false, true, 'toggle does nothing when the theme is off');
    c.close();
});

test('switching theme or mode repaints the same data in the other skin with no new request; Alt+Shift+K/N still work', async () => {
    const c = await open('/latest');
    const n = c.calls.length;
    assert.ok(c.q('.ldd-thing'));
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: 'K', code: 'KeyK', altKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    assert.equal(c.store.ldt_theme, 'lobsters');
    assert.ok(c.q('.ldd-story') && !c.q('.ldd-thing') && c.root().classList.contains('ldd-lobsters'));
    c.api.setTheme('hn');
    assert.ok(c.q('.ldd-athing') && c.root().classList.contains('ldd-hn'));
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: 'N', code: 'KeyN', altKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    assert.equal(c.store.ldt_mode, 'dark');
    assert.ok(c.root().classList.contains('ldd-dark') && !c.root().classList.contains('ldd-light'));
    c.api.setMode('light');
    assert.ok(c.root().classList.contains('ldd-light') && !c.root().classList.contains('ldd-dark'));
    assert.equal(c.calls.length, n);
    assert.equal(c.qa(ROW.hn).length, J('latest').topic_list.topics.length);
    c.close();
});

test('every theme and mode defines the colours the rebuilt view uses', async () => {
    const c = await open('/latest', { noWait: true });
    const css = c.dd.disguiseCss();
    for (const t of THEMES) for (const m of ['light', 'dark']) {
        const m1 = css.match(new RegExp('#ldd-root\\.ldd-' + t + '\\.ldd-' + m + ' \\{([^}]*)\\}'));
        assert.ok(m1, t + ' ' + m);
        for (const v of ['page', 'bg', 'fg', 'link', 'title', 'visited', 'meta', 'rank', 'user', 'head', 'thread', 'accent', 'hl', 'alt', 'code', 'font']) assert.ok(m1[1].includes('--ldd-' + v + ':'), t + ' ' + m + ' ' + v);
    }
    c.close();
});

test('persistence: with the view off nothing is built on load; on again at next load', async () => {
    const off = await open('/latest', { values: { ldt_on: false }, noWait: true });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(off.doc.documentElement.classList.contains('ldd-on'), false);
    assert.equal(off.root(), null);
    assert.equal(off.calls.length, 0, 'no data is fetched for a view that is off');
    off.api.disguise.toggleView();
    await off.ready();
    assert.ok(off.q(ROW.reddit));
    off.close();
});

test('routes the view does not rebuild show the stock page (themed); returning to a rebuilt route brings the view back', async () => {
    const c = await open('/admin/users', { noWait: true });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(c.doc.documentElement.classList.contains('ldd-on'), false);
    assert.equal(c.doc.documentElement.classList.contains('ldt-on'), true, 'recolour still applies');
    assert.match(text(c.doc.querySelector('#ldt-chip .ldt-chip-btn')), /stock page/);
    assert.equal(c.calls.length, 0);
    c.w.history.pushState({}, '', '/latest');
    c.dd.checkUrl();
    await c.ready();
    assert.equal(c.doc.documentElement.classList.contains('ldd-on'), true);
    c.w.history.pushState({}, '', '/u/neo/preferences');
    c.dd.checkUrl();
    assert.equal(c.doc.documentElement.classList.contains('ldd-on'), false);
    c.close();
});

test('SPA navigation: URL changes (including back/forward) re-render, and a newer route wins over a slower older one', async () => {
    let release;
    const slow = new Promise((r) => { release = r; });
    const c = await open('/latest', { over: (full) => (full === '/categories.json?include_subcategories=true' ? slow.then(() => J('categories')) : undefined) });
    c.w.history.pushState({}, '', '/categories');
    c.dd.checkUrl();
    await until(() => c.D.loadingKey);
    c.w.history.pushState({}, '', '/top/weekly');
    c.dd.checkUrl();
    await c.ready();
    release();
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(c.q('.ldd-periods'), 'the top list stayed on screen');
    assert.equal(c.q('.ldd-cats'), null);
    c.w.history.pushState({}, '', '/latest');
    c.w.dispatchEvent(new c.w.PopStateEvent('popstate', { state: {} }));
    await until(() => c.D.pop === true || true);
    c.dd.checkUrl();
    await c.ready();
    assert.ok(c.q(ROW.reddit));
    c.close();
});

test('if the rebuilt view never appears the stock page is handed back (the guard), with the chip saying so', async () => {
    const c = await open('/latest', { live: true, guard: 120, noWait: true, fetch: () => new Promise(() => {}) });
    assert.ok(c.doc.documentElement.classList.contains('ldd-on'));
    await until(() => !c.doc.documentElement.classList.contains('ldd-on'), 1500);
    assert.match(text(c.doc.querySelector('#ldt-chip .ldt-chip-btn')), /view failed/);
    c.close();
});

/* ---------------- login-dependent chrome ---------------- */

const LOGGED_IN = (h) => h.replace('class="text-size-normal anon ', 'class="text-size-normal ')
    .replace('</body>', '<script type="application/json" id="data-preloaded">' + JSON.stringify({ site: JSON.stringify(J('site')), currentUser: JSON.stringify({ id: 1, username: 'saku', unread_notifications: 2, unread_high_priority_notifications: 1 }) }) + '</script></body>');

test('anonymous: login and sign-up open the stock modals; no unread filter, no bell', async () => {
    const c = await open('/latest');
    let n = 0;
    c.doc.querySelector('.login-button').addEventListener('click', () => { n++; });
    c.click(c.q('[data-act="login"]'));
    assert.equal(n, 1);
    assert.equal(c.q('[data-act="bell"]'), null);
    assert.equal(c.qa('.ldd-tabmenu a, .ldd-nav a').some((a) => a.getAttribute('href') === '/unread'), false);
    c.close();
});

test('logged in: user link, bell with the stock header\'s unread count, Unread filter', async () => {
    const c = await open('/latest', { html: LOGGED_IN });
    assert.ok(c.q('a.ldd-me[href="/u/saku"]'));
    assert.match(text(c.q('[data-act="bell"]')), /3/, 'high-priority + normal unread from the page data');
    assert.ok(c.qa('a').some((a) => a.getAttribute('href') === '/unread' && c.root().contains(a)));
    assert.deepEqual(c.calls.map((x) => x.url), ['/latest.json'], 'the page data made the site fetch unnecessary');
    c.close();
    const live = await open('/latest', { html: (h) => LOGGED_IN(h).replace('<body', '<body').replace('</body>', '<div class="d-header"><span class="badge-notification unread-notifications">7</span></div></body>') });
    assert.match(text(live.q('[data-act="bell"]')), /7/, 'the native header badge is the live source');
    live.close();
});

test('notifications load only when the bell is clicked, once, and close on a second click or Esc', async () => {
    const c = await open('/latest', { html: LOGGED_IN });
    assert.equal(c.gets(/notifications/).length, 0);
    c.click(c.q('[data-act="bell"]'));
    await until(() => c.q('.ldd-notif a.ldd-ni'));
    assert.equal(c.gets(/^\/notifications\.json\?recent=true&limit=20&silent=true$/).length, 1);
    const links = c.qa('.ldd-notif a.ldd-ni').map((a) => a.getAttribute('href'));
    assert.ok(links.includes('/t/try-the-experimental-mobile-footer-navigation/417307/7'));
    assert.ok(links.includes('/u/saku/notifications'));
    assert.ok(c.q('.ldd-notif a.ldd-unread'));
    c.click(c.q('[data-act="bell"]'));
    assert.equal(c.q('.ldd-notif').hidden, true);
    c.click(c.q('[data-act="bell"]'));
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(c.q('.ldd-notif').hidden, true);
    c.close();
});

/* ---------------- writing goes through the stock controls ---------------- */

const NATIVE_TOPIC = (h) => h.replace('</body>', '<article id="post_2"><button class="post-action-menu__reply"></button><button class="btn-toggle-reaction-like"></button><button class="show-more-actions"></button></article>'
    + '<article id="post_3"><button class="post-action-menu__reply"></button><button class="post-action-menu__like"></button></article>'
    + '<div id="topic-footer-buttons"><button class="btn create">Reply</button></div>'
    + '<div id="reply-control"><textarea class="d-editor-input"></textarea></div></body>');

function watch(c, sel) {
    const out = { n: 0 };
    for (const el of c.doc.querySelectorAll(sel)) el.addEventListener('click', () => { out.n++; });
    return out;
}

test('reply to the topic and to a post click the stock buttons (no request of their own)', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { html: NATIVE_TOPIC });
    const footer = watch(c, '#topic-footer-buttons .btn.create'), r2 = watch(c, '#post_2 .post-action-menu__reply'), r3 = watch(c, '#post_3 .post-action-menu__reply');
    const n = c.calls.length;
    c.click(c.q('[data-act="reply-topic"]'));
    await until(() => footer.n === 1);
    c.click(c.q('#ldd-p-2 [data-act="reply"]'));
    await until(() => r2.n === 1);
    c.click(c.q('#ldd-p-3 [data-act="reply"]'));
    await until(() => r3.n === 1);
    assert.equal(footer.n, 1);
    assert.equal(c.calls.length, n);
    c.close();
});

test('replying to the original post means replying to the topic', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { html: NATIVE_TOPIC });
    const footer = watch(c, '#topic-footer-buttons .btn.create');
    c.click(c.q('.ldd-submission [data-act="reply-topic"]'));
    await until(() => footer.n === 1);
    c.close();
});

test('like clicks the stock like control once, then re-reads that one post so the count is true', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { html: NATIVE_TOPIC });
    const like = watch(c, '#post_2 .btn-toggle-reaction-like');
    const p2 = J('topic-417307').post_stream.posts[1];
    c.click(c.q('#ldd-p-2 [data-act="like"]'));
    await until(() => like.n === 1);
    await until(() => c.gets(new RegExp('^/posts/' + p2.id + '\\.json$')).length === 1, 3000);
    await until(() => c.q('#ldd-p-2 .ldd-liked'), 3000);
    assert.equal(c.calls.filter((x) => x.method !== 'GET').length, 0);
    c.close();
});

test('quote reads the post\'s raw text and puts a [quote] block in the stock composer', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { html: NATIVE_TOPIC });
    const r3 = watch(c, '#post_3 .post-action-menu__reply');
    const ta = c.doc.querySelector('#reply-control textarea');
    let inputs = 0;
    ta.addEventListener('input', () => { inputs++; });
    const p3 = J('topic-417307').post_stream.posts[2];
    c.click(c.q('#ldd-p-3 [data-act="quote"]'));
    await until(() => ta.value.includes('[/quote]'), 3000);
    assert.equal(r3.n, 1, 'the stock reply control was used to open the composer');
    assert.equal(ta.value, '[quote="' + p3.username + ', post:3, topic:417307"]\nraw markdown of post ' + p3.id + '\n[/quote]\n\n');
    assert.ok(inputs >= 1, 'Discourse is told through a real input event');
    c.close();
});

test('quote prefers the reader\'s text selection inside that post', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { html: NATIVE_TOPIC });
    const ta = c.doc.querySelector('#reply-control textarea');
    const cooked = c.q('#ldd-p-3 .ldd-cooked');
    const range = c.doc.createRange();
    range.selectNodeContents(cooked.firstElementChild || cooked);
    const sel = c.w.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const selected = sel.toString();
    c.click(c.q('#ldd-p-3 [data-act="quote"]'));
    await until(() => ta.value.includes('[/quote]'), 3000);
    assert.ok(ta.value.includes(selected.trim()));
    assert.equal(c.gets(/^\/posts\/\d+\.json$/).length, 0, 'no extra request when the selection is the quote');
    c.close();
});

test('new topic uses the stock button; flag and bookmark open behind "show more" when needed', async () => {
    const c = await open('/latest', { html: (h) => h.replace('</body>', '<button id="create-topic"></button></body>') });
    const created = watch(c, '#create-topic');
    c.click(c.q('[data-act="create"]'));
    await until(() => created.n === 1);
    c.close();
    const t = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { html: NATIVE_TOPIC });
    const art = t.doc.getElementById('post_2');
    art.querySelector('.show-more-actions').addEventListener('click', () => { art.insertAdjacentHTML('beforeend', '<button class="post-action-menu__bookmark"></button>'); art.querySelector('.post-action-menu__bookmark').addEventListener('click', () => { art.dataset.bookmarked = '1'; }); });
    t.click(t.q('#ldd-p-2 [data-act="bookmark"]'));
    await until(() => art.dataset.bookmarked === '1');
    t.close();
});

test('when the stock page lacks a control the view says so and offers the stock page; nothing throws, nothing is sent', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { html: LOGGED_IN });
    const n = c.calls.length;
    c.click(c.q('#ldd-p-4 [data-act="reply"]'));
    await until(() => c.q('.ldd-toast') && /no usable "reply" control/.test(text(c.q('.ldd-toast'))), 3000);
    assert.ok(c.q('.ldd-toast [data-act="native"]'));
    c.click(c.q('[data-act="reply-topic"]'));
    await until(() => /no reply control/.test(text(c.q('.ldd-toast'))), 3000);
    assert.equal(c.calls.length, n);
    c.close();
});

test('a post the stock page has not loaded yet: the stock page is moved there first (through its router), then the control is used', async () => {
    const seen = [];
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { beforeBoot: (w) => { w.require = (n) => (n === 'discourse/lib/url' ? { default: { routeTo: (p) => { seen.push(p); } } } : undefined); } });
    const clicked = { n: 0 };
    c.click(c.q('#ldd-p-5 [data-act="reply"]'));
    await new Promise((r) => setTimeout(r, 40));
    assert.deepEqual(seen, ['/t/try-the-experimental-mobile-footer-navigation/417307/5']);
    c.doc.body.insertAdjacentHTML('beforeend', '<article id="post_5"><button class="post-action-menu__reply"></button></article>');
    c.doc.querySelector('#post_5 .post-action-menu__reply').addEventListener('click', () => { clicked.n++; });
    await until(() => clicked.n === 1, 2000);
    c.close();
});

test('share copies the post link; copy copies a code block; both are click-only', async () => {
    let copied = '';
    const c = await open('/t/creating-and-managing-polls/77548', { beforeBoot: (w) => { Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async (t) => { copied = t; } } }); } });
    const n2 = J('topic-77548').post_stream.posts[1].post_number;
    c.click(c.q('#ldd-p-' + n2 + ' [data-act="share"]'));
    await until(() => copied);
    assert.equal(copied, 'https://linux.do/t/creating-and-managing-polls/77548/' + n2);
    copied = '';
    const btn = c.q('.ldd-cooked pre .ldd-copy');
    c.click(btn);
    await until(() => copied);
    assert.equal(copied, btn.closest('pre').querySelector('code').textContent);
    c.close();
});

test('the "/" key focuses the view\'s search box unless the reader is typing', async () => {
    const c = await open('/latest');
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
    assert.equal(c.doc.activeElement, c.q('.ldd-search input'));
    c.doc.activeElement.value = 'x';
    c.w.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
    assert.equal(c.q('.ldd-search input').value, 'x');
    c.close();
});

/* ---------------- 0.2.3 regressions ---------------- */

for (const theme of THEMES) {
    test('topic head count follows what is loaded after "load earlier" in ' + theme, async () => {
        const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307/40', { native: 'topic', theme });
        const head = () => text(c.q('.ldd-commenthead'));
        const loaded = () => c.qa(CMT[theme]).length;
        const total = c.dd.D.view.topic.posts_count - 1;
        const n0 = loaded();
        assert.ok(n0 < total, 'a partial window to start with');
        assert.ok(new RegExp('\\b' + n0 + '\\b').test(head()), 'before: ' + head() + ' / loaded ' + n0);
        c.click(c.q('[data-act="earlier"]'));
        await until(() => loaded() > n0);
        const n1 = loaded();
        assert.ok(n1 > n0);
        assert.ok(new RegExp('\\b' + n1 + '\\b').test(head()), 'after: "' + head() + '" should say ' + n1);
        assert.ok(!new RegExp('\\b' + n0 + '\\b (of|loaded)|\\(' + n0 + ' loaded').test(head()), 'the old count is gone: ' + head());
        // load everything: the "loaded" note goes away
        for (let i = 0; i < 8 && c.q('[data-act="earlier"],[data-act="later"]'); i++) {
            const b = c.q('[data-act="earlier"]') || c.q('[data-act="later"]');
            const before = loaded();
            c.click(b);
            await until(() => loaded() > before);
        }
        assert.ok(!/loaded/.test(head()), 'fully loaded: ' + head());
        assert.equal(c.qa('.ldd-commenthead').length <= 1, true);
        c.close();
    });
}

test('"load earlier" keeps the reader on the same comment (no jump when posts are inserted above)', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307/40', { native: 'topic' });
    const root = c.root();
    let shift = 0;                 // jsdom has no layout: pretend each comment above the anchor is 100px tall
    const el40 = () => c.q('#ldd-p-40');
    Object.defineProperty(root, 'getBoundingClientRect', { value: () => ({ top: 0, bottom: 800 }) });
    for (const e of c.qa('.ldd-comment')) e.getBoundingClientRect = function () { const idx = Array.from(root.querySelectorAll('.ldd-comment')).indexOf(this); return { top: idx * 100 - root.scrollTop, bottom: idx * 100 + 99 - root.scrollTop }; };
    let st = 300;
    Object.defineProperty(root, 'scrollTop', { configurable: true, get: () => st, set: (v) => { st = v; } });
    const proto = c.w.Element.prototype;
    const orig = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function () { if (this.classList && this.classList.contains('ldd-comment')) { const idx = Array.from(root.querySelectorAll('.ldd-comment')).indexOf(this); return { top: idx * 100 - st, bottom: idx * 100 + 99 - st }; } return orig.call(this); };
    const before = Array.from(root.querySelectorAll('.ldd-comment')).indexOf(c.q('.ldd-comment'));
    const first = c.qa('.ldd-comment').find((e) => e.getBoundingClientRect().bottom > 1);
    const id = first.id, topBefore = first.getBoundingClientRect().top;
    c.click(c.q('[data-act="earlier"]'));
    await until(() => !c.q('#' + id) || root.querySelectorAll('.ldd-comment').length > 20);
    await until(() => Array.from(root.querySelectorAll('.ldd-comment')).indexOf(c.q('#' + id)) > before);
    assert.equal(c.q('#' + id).getBoundingClientRect().top, topBefore, 'the comment that was at the top is still at the same place');
    void shift; void el40;
    c.close();
});

test('the stock page rewriting its own URL to the post under it (replaceState while it scrolls) does not move the view; a click does', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { native: 'topic' });
    const nav = { currentEntry: { key: 'k1' } };
    c.w.navigation = nav;
    c.dd.checkUrl();                          // learns the entry
    c.w.history.replaceState({}, '', '/t/try-the-experimental-mobile-footer-navigation/417307/7');
    c.dd.checkUrl();
    assert.equal(c.qa('.ldd-target').length, 0, 'no jump to #7 for a passive URL rewrite');
    // a real navigation (new entry) to a post that is already on screen jumps there
    nav.currentEntry = { key: 'k2' };
    c.w.history.pushState({}, '', '/t/try-the-experimental-mobile-footer-navigation/417307/9');
    c.dd.checkUrl();
    await c.ready();
    assert.ok(c.q('#ldd-p-9').classList.contains('ldd-target'));
    // and our own navigate() counts as asked for, even when the router replaces instead of pushes
    c.w.require = () => ({ default: { routeTo: (u) => c.w.history.replaceState({}, '', u) } });
    c.dd.navigate('/t/try-the-experimental-mobile-footer-navigation/417307/12');
    c.dd.checkUrl();
    await c.ready();
    assert.ok(c.q('#ldd-p-12').classList.contains('ldd-target'));
    c.close();
});

test('opening a topic starts at the top of the view', async () => {
    const c = await open('/latest');
    c.root().scrollTop = 0;
    let st = 450;
    Object.defineProperty(c.root(), 'scrollTop', { configurable: true, get: () => st, set: (v) => { st = v; } });
    c.w.navigation = { currentEntry: { key: 'a' } };
    await c.go('/t/try-the-experimental-mobile-footer-navigation/417307');
    assert.equal(st, 0);
    // the stock page then "scrolls" to post 2 and rewrites the URL: still at the top
    c.w.history.replaceState({}, '', '/t/try-the-experimental-mobile-footer-navigation/417307/2');
    c.dd.checkUrl();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(st, 0);
    assert.equal(c.qa('.ldd-target').length, 0);
    c.close();
});

test("the view's own route handling never writes history entries: one click is one entry, Back is the stock router's", async () => {
    const calls = [];
    const c = await open('/latest', { beforeBoot: (w) => {
        const ps = w.history.pushState.bind(w.history), rs = w.history.replaceState.bind(w.history);
        w.history.pushState = (...a) => { calls.push(['push', a[2]]); return ps(...a); };
        w.history.replaceState = (...a) => { calls.push(['replace', a[2]]); return rs(...a); };
        w.require = () => ({ default: { routeTo: (u) => { calls.push(['routeTo', u]); ps({}, '', u); } } });
    } });
    calls.length = 0;
    c.click(c.q('a[href="/top"]'));
    c.dd.checkUrl();                 // the poll does this every 400 ms in the browser
    await c.ready();
    c.click(c.qa('a[href^="/c/"]')[0]);
    c.dd.checkUrl();
    await c.ready();
    assert.deepEqual(calls.map((x) => x[0]), ['routeTo', 'routeTo'], 'only the router navigates, once per click: ' + JSON.stringify(calls));
    assert.equal(calls.filter((x) => x[0] === 'replace').length, 0);
    // history.back() lands on the previous view without touching history
    calls.length = 0;
    c.w.history.back();
    await new Promise((r) => setTimeout(r, 50));
    c.dd.checkUrl();
    await c.ready();
    assert.equal(calls.length, 0);
    assert.equal(c.w.location.pathname, '/top');
    c.close();
});

test('HN dark: meta lines, visited titles and tags are readable (WCAG AA, aiming at AAA) on the page background', () => {
    const { api } = (() => { const w = new JSDOM('<html><body></body></html>', { runScripts: 'outside-only', url: 'https://linux.do/' }).window; w.__LDT_TEST = true; w.GM_getValue = (k, d) => d; w.GM_setValue = () => {}; w.GM_registerMenuCommand = () => 0; w.eval(SRC); return { api: w.__ldt }; })();
    const hex = (c) => { c = c.replace('#', ''); return [0, 2, 4].map((i) => parseInt(c.substr(i, 2), 16) / 255); };
    const lum = (c) => { const v = hex(c).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const d = api.BASE.hn.dark;
    for (const k of ['meta', 'rank', 'user', 'read', 'tagText', 'title', 'primary']) assert.ok(cr(d[k], '#121211') >= 7, k + ' ' + d[k] + ' on the page: ' + cr(d[k], '#121211').toFixed(2));
    for (const k of ['meta', 'read', 'user']) assert.ok(cr(d[k], d.secondary) >= 7, k + ' on the table: ' + cr(d[k], d.secondary).toFixed(2));
    assert.ok(cr(d.read, d.title) < 3, 'visited titles are still distinguishable from unvisited ones');
});

test('Hacker News footer search has a visible input in light and dark', async () => {
    for (const mode of ['light', 'dark']) {
        const c = await open('/latest', { theme: 'hn', mode });
        const input = c.q('.ldd-hnfoot input[name="q"]');
        assert.ok(input);
        const css = c.dd.disguiseCss();
        assert.match(css, /#ldd-root\.ldd-hn \.ldd-hnfoot input \{[^}]*border: 1px solid/);
        assert.match(css, /#ldd-root\.ldd-hn\.ldd-dark \.ldd-hnfoot input \{[^}]*background/);
        c.close();
    }
});

test('idle cost: re-running apply() with nothing changed touches the DOM zero times', async () => {
    const c = await open('/latest');
    let n = 0;
    const mo = new c.w.MutationObserver((m) => { n += m.length; });
    mo.observe(c.doc, { subtree: true, childList: true, attributes: true, characterData: true });
    for (let i = 0; i < 20; i++) c.api.apply();
    await new Promise((r) => setTimeout(r, 30));
    mo.disconnect();
    assert.equal(n, 0, n + ' DOM mutations from 20 idle apply() calls');
    c.close();
});

test('auto-load keeps going while the reader stays at the bottom (no new scroll event is needed between chunks)', async () => {
    const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { native: 'topic' });
    layout(c.w, 800, 5000, 4300);
    const n0 = c.qa('.ldd-comment').length;
    c.root().dispatchEvent(new c.w.Event('scroll'));          // the only event
    await until(() => c.gets(/posts\.json/).length >= 2, 4000);
    assert.ok(c.qa('.ldd-comment').length > n0 + 20, 'two chunks of posts arrived');
    c.close();
});

for (const theme of THEMES) {
    test('"load more" posts at the end of a long topic appends instead of rebuilding the tree in ' + theme, async () => {
        const c = await open('/t/try-the-experimental-mobile-footer-navigation/417307', { native: 'topic', theme });
        const tops = () => c.qa('.ldd-comments > ' + CMT[theme]);
        const before = tops(), n0 = c.qa(CMT[theme]).length;
        c.click(c.q('[data-act="later"]'));
        await until(() => c.qa(CMT[theme]).length > n0);
        const kept = before.filter((e) => e.isConnected).length;
        const joined = 20;                                  // at most one thread per new post (a chunk is 20) is drawn again
        assert.ok(kept >= before.length - joined && kept > 0, kept + ' of ' + before.length + ' top-level comments are the same DOM nodes');
        assert.ok(before.length - kept < before.length, 'not everything was redrawn');
        // the result is the same tree a full rebuild would give: same posts, same order, same depth
        const sig = (els) => els.map((e) => e.id + ':' + ((e.className.match(/ldd-d\d+/) || [''])[0]));
        const V = c.dd.D.view;
        const full = new c.w.DOMParser().parseFromString('<body>' + V.inner(c.dd.makeCtx(V.route)) + '</body>', 'text/html');
        assert.deepEqual(sig(c.qa('.ldd-comments [id^="ldd-p-"]')), sig(Array.from(full.querySelectorAll('.ldd-comments [id^="ldd-p-"]'))));
        assert.equal(c.qa('.ldd-commenthead').length, 1);
        c.close();
    });
}

/* ---------------- 0.2.3 ---------------- */

const tick = (ms) => new Promise((r) => setTimeout(r, ms || 30));

test('cooked HTML is drawn as the server sent it: literal [quote] text stays text, a real quote stays a quote', async () => {
    const lit = '[quote="alice, post:1, topic:77548"]\nnot closed properly, so Discourse printed it';
    const c = await open('/t/creating-and-managing-polls/77548', { native: 'topic', over: (full) => {
        if (/^\/t\/77548\.json/.test(full)) {
            const d = J('topic-77548');
            const ps = d.post_stream.posts;
            ps[1].cooked = '<p>' + lit.replace(/\n/g, '<br>') + '</p>';
            ps[2].cooked = '<aside class="quote no-group" data-username="alice" data-post="1" data-topic="77548"><div class="title">alice:</div><blockquote><p>real quote</p></blockquote></aside><p>reply</p>';
            return d;
        }
        return undefined;
    } });
    const bodies = c.qa('.ldd-cooked');
    assert.ok(bodies.some((b) => b.textContent.includes('[quote="alice, post:1, topic:77548"]') && b.textContent.includes('not closed properly')), 'literal bbcode is not parsed, hidden or rewritten');
    const q = c.q('.ldd-cooked aside.quote blockquote');
    assert.ok(q && /real quote/.test(q.textContent), 'a quote Discourse did render keeps its structure');
    assert.equal(c.qa('.ldd-cooked').some((b) => /\[\/?quote/.test(b.textContent) && b.querySelector('aside.quote')), false);
    c.close();
});

test('sign up mirrors the stock header: shown where the stock page has the button, gone where it does not', async () => {
    const yes = await open('/latest');
    let n = 0;
    yes.doc.querySelector('.sign-up-button').addEventListener('click', () => { n++; });
    assert.ok(yes.q('[data-act="signup"]'));
    yes.click(yes.q('[data-act="signup"]'));
    await tick();
    assert.equal(n, 1, 'opens the stock sign-up');
    yes.close();

    const noBtn = await open('/latest', { beforeBoot: (w) => w.document.querySelector('.sign-up-button').remove() });
    assert.equal(noBtn.q('[data-act="signup"]'), null, 'the stock header has Log In only, so the view has no sign up');
    assert.ok(noBtn.q('[data-act="login"]'));
    noBtn.close();

    const closed = await open('/latest', { beforeBoot: (w) => { const d = w.document; d.querySelector('.d-header').remove(); }, html: (h) => h.replace('</body>', '<script type="application/json" id="data-preloaded">' + JSON.stringify({ siteSettings: JSON.stringify({ allow_new_registrations: false }) }) + '</script></body>') });
    assert.equal(closed.q('[data-act="signup"]'), null, 'registration closed in the site settings');
    closed.close();

    for (const theme of ['lobsters', 'hn']) {
        const t = await open('/latest', { theme, beforeBoot: (w) => w.document.querySelector('.sign-up-button').remove() });
        assert.equal(t.q('[data-act="signup"]'), null, theme);
        assert.doesNotMatch(text(t.q('.ldd-userbar, .ldd-top, #ldd-inside') || t.root()).slice(0, 4000), /\|\s*\|/, theme + ': no dangling separators');
        t.close();
    }
});

test('sign up with no stock header drawn yet: tries the stock button, then removes the link and says so (no dead click)', async () => {
    const c = await open('/latest', { beforeBoot: (w) => { const h = w.document.querySelector('.d-header'); if (h) h.remove(); w.document.querySelector('.sign-up-button') && w.document.querySelector('.sign-up-button').remove(); } });
    const link = c.q('[data-act="signup"]');
    assert.ok(link, 'unknown: stays until the stock page says otherwise');
    c.click(link);
    await until(() => !c.q('[data-act="signup"]'), 4000);
    assert.match(text(c.q('.ldd-toast')), /no sign-up button/);
    c.close();
});

test('auto-load: a failed load pauses it (no retry storm); choosing "Auto-load more" again tries now', async () => {
    let fail = true;
    const c = await open('/latest', { over: (full) => (/page=1/.test(full) && fail ? 500 : undefined) });
    layout(c.w, 800, 5000, 4300);
    c.root().dispatchEvent(new c.w.Event('scroll'));
    await until(() => c.gets(/page=1/).length >= 1);
    await tick(1700);
    c.root().dispatchEvent(new c.w.Event('scroll'));
    await tick(300);
    assert.equal(c.gets(/page=1/).length, 1, 'one failed attempt, then it waits (it used to retry every ~0.7 s)');
    fail = false;
    const grp = Array.from(c.doc.querySelectorAll('#ldt-chip .ldt-group')).find((g) => g.dataset.kind === 'auto');
    grp.querySelector('[data-value="on"]').click();      // already on: still means "try now"
    await until(() => c.gets(/page=1/).length >= 2);
    await until(() => c.qa(ROW.reddit).length > 30 || c.qa(ROW.reddit).length > 0 && c.gets(/page=1/).length >= 2);
    c.close();
});

test('auto-load: switching it off and on again from the chip works every time, also right after a load', async () => {
    const c = await open('/latest');
    const grp = Array.from(c.doc.querySelectorAll('#ldt-chip .ldt-group')).find((g) => g.dataset.kind === 'auto');
    const on = grp.querySelector('[data-value="on"]'), off = grp.querySelector('[data-value="off"]');
    for (let i = 0; i < 4; i++) {
        off.click();
        assert.equal(c.store.ldt_autopage, false);
        assert.equal(off.getAttribute('aria-checked'), 'true');
        assert.equal(on.getAttribute('aria-checked'), 'false');
        on.click();
        assert.equal(c.store.ldt_autopage, true);
        assert.equal(on.getAttribute('aria-checked'), 'true');
    }
    layout(c.w, 800, 5000, 4300);
    off.click(); on.click();                                   // on again at the bottom: loads at once
    await until(() => c.gets(/page=1/).length >= 1);
    c.close();
});

test('chip label follows the real state: other tabs, route changes without a poll, and quick double toggles', async () => {
    const nav = (w) => { const t = new w.EventTarget(); t.currentEntry = { key: 'a' }; w.navigation = t; };
    const c = await open('/latest', { beforeBoot: nav });
    const label = () => text(c.doc.querySelector('#ldt-chip .ldt-chip-btn'));
    assert.doesNotMatch(label(), /stock/);
    // another tab switched to the stock page; this tab is looked at again
    c.store.ldt_on = false;
    c.w.dispatchEvent(new c.w.Event('focus'));
    await tick();
    assert.match(label(), /stock/);
    assert.equal(c.doc.documentElement.classList.contains('ldd-on'), false);
    c.store.ldt_on = true;
    c.w.dispatchEvent(new c.w.Event('focus'));
    await tick();
    assert.doesNotMatch(label(), /stock/);
    assert.equal(c.doc.documentElement.classList.contains('ldd-on'), true);
    // a route the view does not draw, announced by the Navigation API (no 400 ms poll in this test)
    c.w.history.pushState({}, '', '/admin');
    c.w.navigation.currentEntry = { key: 'b' };
    c.w.navigation.dispatchEvent(new c.w.Event('currententrychange'));
    await tick(60);
    assert.match(label(), /stock page/);
    c.w.history.pushState({}, '', '/latest');
    c.w.navigation.currentEntry = { key: 'c' };
    c.w.navigation.dispatchEvent(new c.w.Event('currententrychange'));
    await until(() => !/stock/.test(label()));
    // toggles in quick succession end where the setting ends
    c.dd.toggleView(); c.dd.toggleView(); c.dd.toggleView();
    assert.match(label(), /stock/);
    c.dd.toggleView();
    assert.doesNotMatch(label(), /stock/);
    await tick(450);
    assert.doesNotMatch(label(), /stock/, 'the settle pass does not undo it');
    c.close();
});

test('long lists: rows off screen cost nothing to style or lay out (content-visibility), with a size per theme', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'linux-do-themes', 'linux-do-themes.user.js'), 'utf8');
    assert.match(css, /#ldd-root \.ldd-items > \* \{ content-visibility: auto; contain-intrinsic-size: auto 56px; \}/);
    assert.match(css, /#ldd-root\.ldd-hn \.ldd-items > \* \{ contain-intrinsic-size: auto 36px; \}/);
});

test('long lists: appending rows draws only the new rows and leaves the old nodes alone', async () => {
    for (const theme of THEMES) {
        const c = await open('/latest', { theme });
        const before = c.qa(ROW[theme]);
        const first = before[0];
        const n = before.length;
        await c.dd.D.view.loadMore(c.dd.makeCtx(c.dd.D.view.route));
        const after = c.qa(ROW[theme]);
        assert.ok(after.length > n, theme);
        assert.equal(after[0], first, theme + ': existing rows are the same nodes');
        assert.deepEqual(after.slice(0, n), before, theme);
        c.close();
    }
});

/* ---------------- 0.2.3: login state ---------------- */

const ME_JSON = JSON.stringify({ id: 1, username: 'saku', unread_notifications: 2, unread_high_priority_notifications: 1 });
const addPreloaded = (w) => {
    const s = w.document.createElement('script');
    s.type = 'application/json'; s.id = 'data-preloaded';
    s.textContent = JSON.stringify({ currentUser: ME_JSON });
    w.document.body.appendChild(s);
};

test('login state: the page data arrives after the view was drawn -> the header switches to logged in, in every theme', async () => {
    for (const theme of THEMES) {
        const c = await open('/search?q=Go', { theme, native: 'search' });
        assert.ok(c.q('[data-act="login"]'), theme + ': drawn logged out first (nothing known yet)');
        assert.equal(c.q('[data-act="bell"]'), null);
        addPreloaded(c.w);                                    // Discourse's data is in the page now
        c.dd.checkUrl();                                      // what the 400 ms poll, focus and apply() do
        assert.ok(c.q('a.ldd-me[href="/u/saku"]'), theme + ': logged in after the data arrived');
        assert.ok(c.q('[data-act="bell"]'));
        assert.equal(c.q('[data-act="login"]'), null);
        assert.equal(c.q('[data-act="signup"]'), null);
        // a backtick toggle (stock and back) keeps it
        c.dd.toggleView(); c.dd.toggleView();
        await tick(30);
        assert.ok(c.q('a.ldd-me'), theme + ': still logged in after toggling');
        c.close();
    }
});

test('login state: Discourse\'s own user model counts too, and a late page-data element is not missed because it was empty once', async () => {
    const c = await open('/latest');
    assert.ok(c.q('[data-act="login"]'));
    c.w.require = (m) => (m === 'discourse/models/user' ? { default: { current: () => ({ username: 'saku', unread_notifications: 0 }) } } : null);
    c.w.dispatchEvent(new c.w.Event('focus'));                 // tab looked at again -> apply() -> checkMe()
    await tick(350);                                           // the user model is asked at most every 300 ms
    c.w.dispatchEvent(new c.w.Event('focus'));
    await tick(60);
    assert.ok(c.q('a.ldd-me[href="/u/saku"]'), 'user model, no preloaded data at all');
    c.close();
});

test('login state: logged out stays logged out, and is not redrawn again and again', async () => {
    const c = await open('/latest');
    const link = c.q('[data-act="login"]');
    assert.ok(link);
    for (let i = 0; i < 5; i++) { c.dd.checkUrl(); c.w.dispatchEvent(new c.w.Event('focus')); await tick(20); }
    assert.equal(c.q('[data-act="login"]'), link, 'same node: no repaint');
    assert.equal(c.q('a.ldd-me'), null);
    assert.equal(c.q('[data-act="bell"]'), null);
    assert.ok(c.q('[data-act="signup"]'));
    c.close();
});

test('login state: a known user is kept across routes (no flicker to logged out), and "nobody" is never remembered', async () => {
    const c = await open('/latest', { html: LOGGED_IN });
    assert.ok(c.q('a.ldd-me'));
    await c.go('/top');
    assert.ok(c.q('a.ldd-me'), 'after a route change');
    c.close();
    const d = await open('/latest');
    assert.equal(d.dd.D.me === undefined || d.dd.D.me === null || d.dd.D.me === false, true, 'nothing stored for an anonymous page');
    d.close();
});
