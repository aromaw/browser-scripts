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
    assert.deepEqual([ti.kind, ti.tag, ti.key, ti.json, ti.path], ['list', 'hosting', 'latest', '/tag/hosting.json', '/tag/hosting']);
    const tl = R('/tag/hosting/1113/l/top');
    assert.deepEqual([tl.kind, tl.key, tl.json], ['list', 'top', '/tag/hosting/l/top.json']);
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

test('header: version 0.2.0, unsafeWindow granted, still document-start on linux.do only', () => {
    assert.match(SRC, /@version\s+0\.2\.0/);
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

test('lists: the sort control navigates with Discourse order parameters', async () => {
    const c = await open('/latest');
    const form = c.q('form[data-form="sort"]');
    form.elements.order.value = 'views';
    form.elements.ascending.checked = true;
    form.elements.order.dispatchEvent(new c.w.Event('change', { bubbles: true }));
    await c.ready();
    assert.equal(c.w.location.pathname + c.w.location.search, '/latest?order=views&ascending=true');
    assert.ok(c.gets(/^\/latest\.json\?order=views&ascending=true$/).length === 1);
    assert.equal(c.q('form[data-form="sort"] select').value, 'views');
    c.close();
});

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

test('auto-load: one request when the reader reaches the bottom, never a burst, and it can be turned off', async () => {
    const c = await open('/latest');
    c.root().dispatchEvent(new c.w.Event('scroll'));
    c.root().dispatchEvent(new c.w.Event('scroll'));
    c.root().dispatchEvent(new c.w.Event('scroll'));
    await until(() => c.gets(/page=1/).length >= 1);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(c.gets(/page=1/).length, 1);
    c.close();
    const off = await open('/latest', { values: { ldt_autopage: false } });
    off.root().dispatchEvent(new off.w.Event('scroll'));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(off.gets(/page=1/).length, 0);
    off.close();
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
