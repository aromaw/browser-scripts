const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync(path.join(__dirname, '..', 'nga-code-agent-disguise', 'nga-code-agent-disguise.user.js'), 'utf8');
const listHtml = fs.readFileSync(path.join(__dirname, 'fixtures', 'thread-list.html'), 'utf8');

const boardHtml = `<!doctype html><html><head><title>Board - NGA</title></head><body>
<div id="m_nav"><a class="nav_root" href="/">NGA</a><a class="nav_link" href="/thread.php?fid=-7">Hardware</a></div>
<div id="sub_forums"><a href="/thread.php?fid=570&amp;ff=-7">Deals</a></div>
<div id="m_threads"><table><tr class="topicrow">
<td class="c1"><a class="replies" href="/read.php?tid=1001">63</a></td>
<td class="c2"><a class="topic" href="/read.php?tid=1001">A popular thread</a></td>
<td class="c3"><a class="author" href="/nuke.php?func=ucp&amp;uid=101">Alice</a><span class="postdate" title="26-11-12 01:37">2026-11-12 01:37</span></td>
</tr></table></div>
<div id="m_pbtnbtm"><a href="/thread.php?fid=-7&amp;page=2">下一页</a></div>
</body></html>`;

const threadHtml = `<!doctype html><html><head><title>Weekend - NGA</title></head><body>
<div id="m_nav"><a class="nav_root" href="/">NGA</a><a class="nav_link" href="/thread.php?fid=-7">Hardware</a></div>
<div id="m_posts">
<table class="forumbox postbox"><tr>
<td class="c1"><a href="nuke.php?func=ucp&amp;uid=101" id="postauthor0" class="author">Alice</a></td>
<td class="c2" id="postcontainer0"><a name="l0"></a>
<div class="postInfo"><span id="postdate0">2026-11-29 15:18</span></div>
<div class="postcontent" id="postcontent0">opening thought</div></td></tr></table>
<table class="forumbox postbox"><tr>
<td class="c1"><a href="nuke.php?func=ucp&amp;uid=303" id="postauthor1" class="author">Bob</a></td>
<td class="c2" id="postcontainer1"><a name="l1"></a>
<div class="postInfo"><span id="postdate1">2026-11-29 16:02</span></div>
<div class="postcontent" id="postcontent1"><div class="quote"><a href="nuke.php?func=ucp&amp;uid=101" class="userlink">Alice</a> <span class="xtxt silver">2026-11-29 15:18</span><br>opening thought</div>a reply</div>
</td></tr></table>
</div>
<div id="m_pbtnbtm"><a href="/read.php?tid=9&amp;page=2">下一页(2)</a></div>
</body></html>`;

function load(html, url, values = {}) {
    const dom = new JSDOM(html, { url, pretendToBeVisual: true, runScripts: 'dangerously' });
    const { window } = dom;
    const gm = { cad_autopage: false, ...values };
    window.GM_getValue = (key, fallback) => (Object.prototype.hasOwnProperty.call(gm, key) ? gm[key] : fallback);
    window.GM_setValue = (key, value) => { gm[key] = value; };
    window.GM_addStyle = (css) => {
        const style = window.document.createElement('style');
        style.textContent = css;
        (window.document.head || window.document.documentElement).appendChild(style);
    };
    window.__CAD_TEST = true;
    if (typeof window.TextDecoder !== 'function') window.TextDecoder = TextDecoder;
    if (typeof window.TextEncoder !== 'function') window.TextEncoder = TextEncoder;
    window.fetch = async () => { throw new Error('unexpected fetch'); };
    const script = window.document.createElement('script');
    script.textContent = source;
    window.document.documentElement.appendChild(script);
    if (!window.__cad) throw new Error('script did not export test hooks');
    return { window, gm, cad: window.__cad, document: window.document };
}

function keydown(window, init, target) {
    const event = new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    (target || window.document.body).dispatchEvent(event);
    return event;
}

test('the stylesheet skips off-screen reddit, lobsters and HN rows', () => {
    assert.match(source, /\.cad-rd-row, \.cad-rd-comment, \.cad-lb-story, \.cad-lb-comment, \.cad-hn-row, \.cad-hn-com \{\s*content-visibility:auto/);
    assert.match(source, /const VERSION = '4\.5\.0'/);
});

test('HN is in the cycle, /hn, the status bar and both list and thread', async () => {
    const board = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'lobsters', cad_mode: 'dark', cad_autopage: false });
    board.cad.boot();
    await board.cad.runCmd('hn');
    assert.equal(board.gm.cad_style, 'hn');
    assert.equal(board.gm.cad_mode, 'light');
    const root = board.document.querySelector('#cad__root');
    assert.match(root.className, /cad-hn cad-light/);
    assert.equal(board.document.title, 'Hacker News');
    assert.equal(root.querySelector('.cad-hn-logo').getAttribute('href'), '/');
    assert.equal(root.querySelector('.cad-hn-logo').textContent, 'Y');
    assert.equal(root.querySelector('a.cad-hn-board').getAttribute('href'), '/thread.php?fid=-7');
    assert.equal(root.querySelector('a.cad-hn-board').textContent, 'Hardware');
    const sub = [...root.querySelectorAll('.cad-hn-nav a')].find(a => a.textContent === 'Deals');
    assert.equal(sub.getAttribute('href'), '/thread.php?fid=570&ff=-7');
    assert.match(root.querySelector('.cad-hn-sort').textContent, /sort:/);
    assert.match(root.querySelector('.cad-hn-sort').textContent, /active/);
    const row = root.querySelector('.cad-hn-row');
    assert.equal(row.querySelector('.cad-hn-rank').textContent, '1.');
    assert.equal(row.querySelector('.cad-hn-title').textContent, 'A popular thread');
    assert.match(row.querySelector('.cad-hn-sub').textContent, /63 points/);
    assert.match(row.querySelector('.cad-hn-sub').textContent, /Alice/);
    assert.match(root.querySelector('.cad-statusbar').textContent, /hn/);
    assert.equal(root.querySelector('.cad-side') && board.window.getComputedStyle(root.querySelector('.cad-side')).display, 'none');
    const sheet = board.window.getComputedStyle(root);
    assert.equal(sheet.getPropertyValue('--hn-head').trim(), '#ff6600');
    assert.equal(sheet.getPropertyValue('--hn-sheet').trim(), '#f6f6ef');

    await board.cad.runCmd('dark');
    const dark = board.window.getComputedStyle(board.document.querySelector('#cad__root'));
    assert.equal(dark.getPropertyValue('--hn-title').trim(), '#ececec');
    assert.equal(dark.getPropertyValue('--hn-sheet').trim(), '#1d1d1b');
    assert.equal(dark.getPropertyValue('--bg').trim(), '#121211');

    const thread = load(threadHtml, 'https://bbs.nga.cn/read.php?tid=9&page=1', { cad_on: true, cad_style: 'hn', cad_mode: 'dark', cad_autopage: false });
    thread.cad.boot();
    const doc = thread.document;
    assert.match(doc.querySelector('.cad-hn-fat .cad-hn-title').textContent, /Weekend/);
    assert.match(doc.querySelector('.cad-hn-text').textContent, /opening thought/);
    assert.equal(thread.window.getComputedStyle(doc.querySelector('.cad-hn-text .cad-text')).fontSize, '10pt');
    const reply = doc.querySelector('#cad-floor-1');
    assert.ok(reply);
    assert.equal(reply.closest('.cad-hn-nested'), null);
    assert.equal(reply.querySelector('.cad-qline'), null);
    assert.match(reply.querySelector('.cad-qref').textContent, /quoted #0/);
    assert.match(reply.querySelector('.cad-text').textContent, /a reply/);
    reply.querySelector('.cad-quote').click();
    assert.equal(thread.cad.getPending().phase, 'compose');
    assert.equal(thread.cad.getPending().quote.floor, 1);
    assert.equal(thread.cad.getPending().kind !== 'sent', true);
});

test('claude is unchanged when HN is added', () => {
    const page = load(threadHtml, 'https://bbs.nga.cn/read.php?tid=9&page=1', { cad_on: true, cad_style: 'claude', cad_mode: 'dark', cad_autopage: false });
    page.cad.boot();
    const root = page.document.querySelector('#cad__root');
    assert.match(root.className, /cad-claude cad-dark/);
    assert.ok(root.querySelector('.cad-post'));
    assert.equal(root.querySelector('.cad-hn-row'), null);
    assert.equal(root.querySelector('.cad-rd-row'), null);
    assert.match(root.querySelector('.cad-topbar').textContent, /Weekend/);
});

test('the chip, Alt+Shift+K, Alt+Shift+N and backtick switch without dropping slash commands', async () => {
    const page = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'claude', cad_mode: 'dark', cad_autopage: false });
    page.cad.boot();
    const chip = page.document.querySelector('#cad__chip .cad-chip-btn');
    assert.equal(chip.textContent, 'claude · dark');
    keydown(page.window, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    assert.equal(page.gm.cad_style, 'claude');
    assert.equal(page.gm.cad_mode, 'light');
    keydown(page.window, { key: 'N', code: 'KeyN', altKey: true, shiftKey: true });
    assert.equal(page.gm.cad_mode, 'dark');
    const area = page.document.querySelector('.cad-real');
    const typed = keydown(page.window, { key: 'K', code: 'KeyK', altKey: true, shiftKey: true }, area);
    assert.equal(typed.defaultPrevented, true, 'Alt+Shift+K still cycles while the composer is focused');
    assert.equal(page.gm.cad_style, 'claude');
    assert.equal(page.gm.cad_mode, 'light');
    keydown(page.window, { key: '`', code: 'Backquote' });
    assert.equal(page.gm.cad_on, false);
    assert.equal(page.document.documentElement.classList.contains('cad-on'), false);
    assert.match(page.document.querySelector('#cad__chip .cad-chip-btn').textContent, /stock/);
    await page.cad.runCmd('reddit');
    assert.equal(page.gm.cad_style, 'reddit');
    page.cad.boot();
    assert.match(page.document.querySelector('#cad__root').className, /cad-reddit/);
});

test('a tab re-reads the shared theme when it is focused, and login is not cached as logged out', () => {
    const page = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'reddit', cad_mode: 'light', cad_autopage: false });
    page.cad.boot();
    assert.match(page.document.querySelector('.cad-login, .cad-rd-me').textContent, /login/);
    page.gm.cad_style = 'hn';
    page.gm.cad_mode = 'dark';
    page.window.dispatchEvent(new page.window.Event('focus'));
    const root = page.document.querySelector('#cad__root');
    assert.match(root.className, /cad-hn/);
    assert.match(root.className, /cad-dark/);
    assert.match(page.document.querySelector('#cad__chip .cad-chip-btn').textContent, /^hn · dark/);

    const name = page.document.createElement('span');
    name.id = 'user_name';
    name.textContent = 'Alice';
    page.document.body.appendChild(name);
    page.window.dispatchEvent(new page.window.Event('focus'));
    assert.equal(page.document.querySelector('.cad-hn-me').textContent, 'Alice');
    name.textContent = '登录';
    page.window.dispatchEvent(new page.window.Event('focus'));
    assert.equal(page.document.querySelector('.cad-hn-me'), null);
    assert.match(page.document.querySelector('.cad-login').textContent, /login/);
});

test('pages that are not a board, thread or the index show the stock page', () => {
    const idle = load('<!doctype html><html><body><p>noti</p></body></html>', 'https://bbs.nga.cn/nuke.php?func=noti', { cad_on: true, cad_style: 'claude' });
    idle.cad.boot();
    assert.equal(idle.cad.isRebuiltRoute(), false);
    assert.equal(idle.document.documentElement.classList.contains('cad-on'), false);
    assert.match(idle.document.querySelector('#cad__chip .cad-chip-btn').textContent, /stock page/);
    assert.match(idle.document.querySelector('#cad__root').textContent, /board fid <fid>/);

    const favor = load(listHtml, 'https://bbs.nga.cn/thread.php?favor=1', { cad_on: true });
    assert.equal(favor.cad.isRebuiltRoute(), false);

    const thread = load(threadHtml, 'https://bbs.nga.cn/read.php?tid=9', { cad_on: true, cad_style: 'hn', cad_autopage: false });
    thread.cad.boot();
    assert.equal(thread.document.documentElement.classList.contains('cad-on'), true);
});

test('a failed auto-load pauses, and a manual retry does not wait', async () => {
    const page = load(threadHtml, 'https://bbs.nga.cn/read.php?tid=9&page=1', { cad_on: true, cad_style: 'reddit', cad_autopage: true });
    const fetches = [];
    let status = 500;
    let retryAfter = '';
    page.window.fetch = async (input) => {
        const href = String(input && input.url ? input.url : input);
        if (href.includes('nuke.php')) {
            return { ok: true, status: 200, headers: { get: () => 'application/json' }, arrayBuffer: async () => new TextEncoder().encode('{}').buffer };
        }
        fetches.push(href);
        return {
            ok: false,
            status,
            headers: { get: (name) => (name === 'retry-after' ? retryAfter : 'text/html') },
            arrayBuffer: async () => new TextEncoder().encode('').buffer,
        };
    };
    const realNow = Date.now;
    let now = realNow();
    page.window.Date.now = () => now;
    page.cad.boot();
    await new Promise(r => setTimeout(r, 400));
    assert.equal(fetches.length, 1);
    assert.equal(page.cad.getAutoPage().error, true);
    assert.ok(page.cad.getAutoPage().holdUntil - now >= 14000);
    page.cad.maybeAutoLoad();
    page.cad.maybeAutoLoad();
    assert.equal(fetches.length, 1, 'auto-load does not retry during the pause');
    status = 200;
    page.window.fetch = async (input) => {
        const href = String(input && input.url ? input.url : input);
        fetches.push(href);
        return {
            ok: true,
            status: 200,
            headers: { get: () => 'text/html' },
            arrayBuffer: async () => new TextEncoder().encode(threadHtml.replace('page=1', 'page=2')).buffer,
        };
    };
    [...page.document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Retry').click();
    await new Promise(r => setTimeout(r, 200));
    assert.equal(fetches.length, 2, 'Retry runs at once');

    const limited = load(threadHtml, 'https://bbs.nga.cn/read.php?tid=9&page=1', { cad_on: true, cad_autopage: true });
    const hits = [];
    limited.window.fetch = async (input) => {
        const href = String(input && input.url ? input.url : input);
        if (href.includes('nuke.php')) {
            return { ok: true, status: 200, headers: { get: () => 'application/json' }, arrayBuffer: async () => new TextEncoder().encode('{}').buffer };
        }
        hits.push(href);
        return { ok: false, status: 429, headers: { get: (name) => (name === 'retry-after' ? '30' : '') }, arrayBuffer: async () => new TextEncoder().encode('').buffer };
    };
    let t = realNow();
    limited.window.Date.now = () => t;
    limited.cad.boot();
    await new Promise(r => setTimeout(r, 300));
    assert.equal(hits.length, 1);
    const hold = limited.cad.getAutoPage().holdUntil - t;
    assert.ok(hold >= 29000 && hold <= 31000, '429 waits about 30s, got ' + hold);
    t += 16000;
    limited.cad.maybeAutoLoad();
    assert.equal(hits.length, 1);
    t += 20000;
    limited.cad.maybeAutoLoad();
    await new Promise(r => setTimeout(r, 50));
    assert.equal(hits.length, 2);
});

test('thread sort labels do not navigate to the board', () => {
    const reddit = load(threadHtml, 'https://bbs.nga.cn/read.php?tid=9&page=1', { cad_on: true, cad_style: 'reddit', cad_mode: 'light', cad_autopage: false });
    reddit.cad.boot();
    const bar = reddit.document.querySelector('.cad-rd-sortbar');
    assert.match(bar.textContent, /all 1 comments/);
    assert.match(bar.textContent, /sorted by: best/);
    assert.equal(bar.querySelector('button, a'), null);
    assert.equal([...reddit.document.querySelectorAll('.cad-statusbar button')].some(b => /latest (reply|post)/.test(b.textContent)), false);

    const hn = load(threadHtml, 'https://bbs.nga.cn/read.php?tid=9&page=1', { cad_on: true, cad_style: 'hn', cad_mode: 'light', cad_autopage: false });
    hn.cad.boot();
    assert.equal(hn.document.querySelector('.cad-hn-sort'), null);
    assert.equal(hn.window.location.pathname, '/read.php');
    assert.match(hn.window.location.search, /tid=9/);

    const board = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'hn', cad_mode: 'light', cad_autopage: false });
    board.cad.boot();
    assert.match(board.document.querySelector('.cad-hn-sort').textContent, /sort:/);
    assert.ok([...board.document.querySelectorAll('.cad-statusbar button')].some(b => /latest reply/.test(b.textContent)));
});

test('stock-only routes do not capture reader keys', () => {
    const idle = load('<!doctype html><html><body><p>noti</p><input id="find"></body></html>', 'https://bbs.nga.cn/nuke.php?func=noti', { cad_on: true, cad_style: 'reddit', cad_vim: true });
    idle.cad.boot();
    const esc = keydown(idle.window, { key: 'Escape', code: 'Escape' });
    assert.equal(esc.defaultPrevented, false);
    const jay = keydown(idle.window, { key: 'j', code: 'KeyJ' });
    assert.equal(jay.defaultPrevented, false);
    const find = keydown(idle.window, { key: 'f', code: 'KeyF', ctrlKey: true });
    assert.equal(find.defaultPrevented, false);
    assert.equal(idle.document.querySelector('#cad__root').classList.contains('cad-covered'), false);

    const thread = load(threadHtml, 'https://bbs.nga.cn/read.php?tid=9&page=1', { cad_on: true, cad_style: 'reddit', cad_autopage: false });
    thread.cad.boot();
    const cover = keydown(thread.window, { key: 'Escape', code: 'Escape' });
    assert.equal(cover.defaultPrevented, true);
    assert.ok(thread.document.querySelector('#cad__root').classList.contains('cad-covered'));
});

test('the signed-in name comes from the page script, not a post author or the word login', () => {
    const html = `<!doctype html><html><body>
<script>var __CURRENT_UID = 42; var __CURRENT_UNAME = "Sh3r1ock-";</script>
<div id="m_threads"><table><tr class="topicrow">
<td class="c2"><a class="topic" href="/read.php?tid=1">Hello</a></td>
<td class="c3"><a class="userlink author" href="/nuke.php?func=ucp&amp;uid=7">NotMe</a></td>
</tr></table></div>
</body></html>`;
    const page = load(html, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'reddit', cad_autopage: false });
    page.cad.boot();
    assert.equal(page.cad.currentUser(), 'Sh3r1ock-');
    assert.equal(page.document.querySelector('.cad-rd-me').textContent, 'Sh3r1ock-');
    assert.equal(page.document.querySelector('.cad-login'), null);

    const cookieHtml = `<!doctype html><html><body>
<script>commonui.userInfo.setAll({"42":{"uid":42,"username":"Sh3r1ock-"}});</script>
<a class="userlink" href="/nuke.php?func=ucp&amp;uid=7">NotMe</a>
<div id="m_posts"><table class="forumbox postbox"><tr>
<td class="c1"><a href="nuke.php?func=ucp&amp;uid=7" id="postauthor0" class="author">NotMe</a></td>
<td class="c2"><div class="postcontent" id="postcontent0">hi</div></td>
</tr></table></div>
</body></html>`;
    const viaCookie = load(cookieHtml, 'https://bbs.nga.cn/read.php?tid=9', { cad_on: true, cad_style: 'hn', cad_autopage: false });
    viaCookie.document.cookie = 'ngaPassportUid=42';
    viaCookie.cad.boot();
    assert.equal(viaCookie.cad.currentUser(), 'Sh3r1ock-');
    assert.equal(viaCookie.document.querySelector('.cad-hn-me').textContent, 'Sh3r1ock-');
});

test('turning the view back on does not focus the composer, and Alt+Shift+N works there', () => {
    const page = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'reddit', cad_mode: 'light', cad_autopage: false });
    page.cad.boot();
    const input = page.document.querySelector('.cad-real');
    input.blur();
    keydown(page.window, { key: '`', code: 'Backquote' });
    assert.equal(page.cad.store.on, false);
    keydown(page.window, { key: '`', code: 'Backquote' });
    assert.equal(page.cad.store.on, true);
    assert.notEqual(page.document.activeElement, page.document.querySelector('.cad-real'));
    keydown(page.window, { key: '`', code: 'Backquote' });
    assert.equal(page.cad.store.on, false, 'the second backtick still toggles');

    page.cad.store.on = true;
    page.cad.boot();
    const box = page.document.querySelector('.cad-real');
    box.focus();
    assert.equal(page.document.activeElement, box);
    keydown(page.window, { key: 'N', code: 'KeyN', altKey: true, shiftKey: true }, box);
    assert.equal(page.cad.store.mode, 'dark');
    keydown(page.window, { key: '`', code: 'Backquote' }, box);
    assert.equal(page.cad.store.on, true, 'backtick in the composer still does not toggle');
});

test('the index count waits for the board list instead of counting Recent alone', () => {
    const early = load('<!doctype html><html><body><div id="m_forums"></div></body></html>', 'https://bbs.nga.cn/', {
        cad_on: true,
        cad_recent: [{ tid: '9', fid: '-7', title: 'Weekend' }],
    });
    early.cad.boot();
    assert.match(early.document.querySelector('.cad-home-count').textContent, /Loading boards/);
    assert.equal(early.document.querySelector('.cad-home-count').textContent.includes('1 board'), false);
    early.document.querySelector('#m_forums').innerHTML = '<a href="/thread.php?fid=7">网事杂谈</a><a href="/thread.php?fid=8">水</a>';
    early.cad.refresh(true);
    assert.match(early.document.querySelector('.cad-home-count').textContent, /boards/);
    assert.equal(/Loading/.test(early.document.querySelector('.cad-home-count').textContent), false);
});

test('comment totals match across themes, and a blockquote is a quote block', () => {
    const html = `<!doctype html><html><head><title>T - NGA</title></head><body>
<div id="m_nav"><a href="/thread.php?fid=510570">战士</a></div>
<script>commonui.postArg.setDefault(510570,0,48034199,1,0,"","","","",null,0,49,1700000000,20);</script>
<div id="m_posts">
<table class="forumbox postbox"><tr>
<td class="c1"><a href="nuke.php?func=ucp&amp;uid=1" id="postauthor0" class="author">Ann</a></td>
<td class="c2" id="postcontainer0"><a name="l0"></a><div class="postcontent" id="postcontent0">op</div></td>
</tr></table>
<table class="forumbox postbox"><tr>
<td class="c1"><a href="nuke.php?func=ucp&amp;uid=2" id="postauthor6" class="author">Bea</a></td>
<td class="c2" id="postcontainer6"><a name="l6"></a>
<div class="postcontent" id="postcontent6"><blockquote>the earlier point</blockquote>still here</div>
</td></tr></table>
</div></body></html>`;
    for (const style of ['reddit', 'lobsters', 'hn']) {
        const page = load(html, 'https://bbs.nga.cn/read.php?tid=48034199', { cad_on: true, cad_style: style, cad_mode: 'light', cad_autopage: false });
        page.cad.boot();
        const doc = page.document;
        assert.match(doc.body.textContent, /1 of 49 comments loaded/, style);
        const quote = doc.querySelector('.cad-qline');
        assert.ok(quote, style + ' quote block');
        assert.match(quote.textContent, /the earlier point/);
        const body = doc.querySelector('#cad-floor-6 .cad-text');
        assert.ok(body);
        assert.equal(body.textContent.includes('the earlier point'), false, style + ' leaves the quote out of the body');
        assert.match(body.textContent, /still here/);
    }
    const named = load(html, 'https://bbs.nga.cn/read.php?tid=48034199', { cad_on: true, cad_style: 'reddit', cad_autopage: false });
    named.cad.boot();
    assert.equal(named.document.querySelector('.cad-rd-sub').textContent, '战士');
});

test('header links in reddit, lobsters, and HN are plain links and clicks are never preventDefaulted', async () => {
    const cases = [
        {
            style: 'reddit',
            boardSels: ['a.cad-rd-srhome', 'a.cad-rd-logo', 'a.cad-rd-sub', '.cad-rd-srbar a'],
            threadSels: ['a.cad-rd-srhome', 'a.cad-rd-logo', 'a.cad-rd-sub'],
        },
        {
            style: 'lobsters',
            boardSels: ['a.cad-lb-logo', 'a.cad-lb-home', 'a.cad-lb-board', '.cad-lb-subbar a'],
            threadSels: ['a.cad-lb-logo', 'a.cad-lb-home', 'a.cad-lb-board'],
        },
        {
            style: 'hn',
            boardSels: ['a.cad-hn-logo', '.cad-hn-name a', 'a.cad-hn-board', '.cad-hn-nav a'],
            threadSels: ['a.cad-hn-logo', '.cad-hn-name a', 'a.cad-hn-board'],
        },
    ];
    const clickLink = (win, a) => {
        let sawDefaultPrevented = null;
        win.addEventListener('click', (e) => {
            sawDefaultPrevented = e.defaultPrevented;
            // Keep jsdom from logging "Not implemented: navigation" after we have
            // verified the script itself did not call preventDefault().
            e.preventDefault();
        }, { once: true });
        const ev = new win.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
        a.dispatchEvent(ev);
        return { defaultPrevented: sawDefaultPrevented };
    };
    const thread510570 = threadHtml
        .replace('href="/thread.php?fid=-7">Hardware</a>', 'href="/thread.php?fid=510570">战士(无限)</a>');

    for (const { style, boardSels, threadSels } of cases) {
        const board = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: style, cad_mode: 'light', cad_autopage: false });
        board.cad.boot();
        for (const sel of boardSels) {
            const links = [...board.document.querySelectorAll(sel)];
            assert.ok(links.length > 0, style + ' board has ' + sel);
            for (const a of links) {
                assert.ok(a.getAttribute('href'), style + ' board ' + sel + ' has href');
                const ev = clickLink(board.window, a);
                assert.equal(ev.defaultPrevented, false, style + ' board click on ' + sel + ' is not preventDefaulted');
            }
        }

        // Open the chip menu and verify clicking a header link still does not call preventDefault.
        board.document.querySelector('#cad__chip .cad-chip-btn').click();
        assert.equal(board.document.querySelector('#cad__chip .cad-chip-panel').hidden, false);
        const logo = board.document.querySelector(boardSels[0]);
        const withChipOpen = clickLink(board.window, logo);
        assert.equal(withChipOpen.defaultPrevented, false, style + ' click with chip open is not preventDefaulted');
        assert.equal(board.document.querySelector('#cad__chip .cad-chip-panel').hidden, true);

        const thread = load(thread510570, 'https://bbs.nga.cn/read.php?tid=48034199', { cad_on: true, cad_style: style, cad_mode: 'dark', cad_autopage: false });
        thread.cad.boot();
        for (const sel of threadSels) {
            const links = [...thread.document.querySelectorAll(sel)];
            assert.ok(links.length > 0, style + ' thread has ' + sel);
            for (const a of links) {
                const ev = clickLink(thread.window, a);
                assert.equal(ev.defaultPrevented, false, style + ' thread click on ' + sel + ' is not preventDefaulted');
            }
        }
        const boardLink = thread.document.querySelector(threadSels[2]);
        assert.equal(boardLink.getAttribute('href'), '/thread.php?fid=510570');
        assert.equal(boardLink.textContent.trim(), '战士(无限)');
    }

    // An in-flight autopage fetch is aborted when a header link is clicked, while default navigation stays intact.
    let aborted = false;
    const inflight = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'hn', cad_mode: 'light', cad_autopage: true });
    inflight.window.fetch = (input, init) => new Promise((resolve, reject) => {
        if (init && init.signal) {
            init.signal.addEventListener('abort', () => { aborted = true; reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); });
        }
    });
    inflight.cad.boot();
    assert.equal(inflight.cad.getAutoPage().loading, true);
    const ev = clickLink(inflight.window, inflight.document.querySelector('a.cad-hn-logo'));
    assert.equal(ev.defaultPrevented, false);
    assert.equal(aborted, true, 'clicking a header link aborts an in-flight autopage fetch');
    assert.equal(inflight.cad.getAutoPage().loading, false);
});

test('1:1 web themes hide Claude chrome, scroll headers with the page, and match target site structures', () => {
    // Claude theme keeps its sidebar, status bar, and pinned header outside #cad__body.
    const cl = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'claude', cad_mode: 'dark', cad_autopage: false });
    cl.cad.boot();
    assert.notEqual(cl.window.getComputedStyle(cl.document.querySelector('.cad-side')).display, 'none');
    assert.notEqual(cl.window.getComputedStyle(cl.document.querySelector('.cad-statusbar')).display, 'none');
    assert.equal(cl.document.querySelector('#cad__body .cad-topbar'), null, 'claude keeps its topbar outside #cad__body');

    for (const style of ['reddit', 'lobsters', 'hn']) {
        const b = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: style, cad_mode: 'light', cad_autopage: false });
        b.cad.boot();
        assert.equal(b.window.getComputedStyle(b.document.querySelector('.cad-side')).display, 'none', style + ' hides Claude sidebar');
        const hints = b.document.querySelector('.cad-hints');
        assert.ok(!hints || b.window.getComputedStyle(hints).display === 'none', style + ' hides Claude hints');
        assert.equal(b.window.getComputedStyle(b.document.querySelector('.cad-statusbar')).display, 'none', style + ' hides Claude statusbar');
        assert.notEqual(b.document.activeElement, b.document.querySelector('.cad-real'), style + ' does not focus the Claude prompt on boot');
    }

    // old.reddit: tabs sit flush inside .cad-rd-header, sidebar has search & submit, thread has OP box + reply button + dotted nested comments.
    const rdB = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'reddit', cad_mode: 'light', cad_autopage: false });
    rdB.cad.boot();
    assert.ok(rdB.document.querySelector('#cad__body .cad-rd-header .cad-rd-tabs'), 'reddit tabs live inside .cad-rd-header inside #cad__body');
    assert.ok(rdB.document.querySelector('.cad-rd-side .cad-rd-search input'), 'reddit sidebar has search input');
    assert.ok(rdB.document.querySelector('.cad-rd-side .cad-rd-submit'), 'reddit sidebar has submit button');
    const nestedThreadHtml = threadHtml.replace('</div>\n<div id="m_pbtnbtm">', `<table class="forumbox postbox"><tr>
<td class="c1"><a href="nuke.php?func=ucp&amp;uid=404" id="postauthor2" class="author">Cara</a></td>
<td class="c2" id="postcontainer2"><a name="l2"></a>
<div class="postInfo"><span id="postdate2">2026-11-29 16:15</span></div>
<div class="postcontent" id="postcontent2"><div class="quote"><a href="nuke.php?func=ucp&amp;uid=303" class="userlink">Bob</a> <span class="xtxt silver">2026-11-29 16:02</span><br>a reply</div>nested reply</div>
</td></tr></table>
</div>\n<div id="m_pbtnbtm">`);
    const rdT = load(nestedThreadHtml, 'https://bbs.nga.cn/read.php?tid=9', { cad_on: true, cad_style: 'reddit', cad_mode: 'light', cad_autopage: false });
    rdT.cad.boot();
    assert.ok(rdT.document.querySelector('.cad-rd-self'), 'reddit thread renders bordered OP self box');
    assert.ok(rdT.document.querySelector('.cad-rd-create'), 'reddit thread renders add a comment button');
    assert.ok(rdT.document.querySelector('.cad-rd-nested .cad-rd-odd'), 'reddit nested comment alternates shading');
    assert.ok(rdT.document.querySelector('.cad-rd-linkpost .cad-op-tag'), 'reddit OP has OP badge');

    // lobste.rs: full-width header wrapper with inline search, OP storytext box, Post a comment button, and boxed comments with actions below.
    const lbB = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'lobsters', cad_mode: 'light', cad_autopage: false });
    lbB.cad.boot();
    assert.ok(lbB.document.querySelector('#cad__body .cad-lb-headwrap .cad-lb-search input'), 'lobsters header has inline search');
    const lbT = load(nestedThreadHtml, 'https://bbs.nga.cn/read.php?tid=9', { cad_on: true, cad_style: 'lobsters', cad_mode: 'light', cad_autopage: false });
    lbT.cad.boot();
    assert.ok(lbT.document.querySelector('.cad-lb-storytext'), 'lobsters thread renders bordered OP box');
    assert.ok(lbT.document.querySelector('.cad-lb-create'), 'lobsters thread renders Post a comment button');
    assert.ok(lbT.document.querySelector('.cad-lb-comment .cad-lb-cbox .cad-lb-cacts'), 'lobsters comments are boxed with actions below body');
    assert.ok(lbT.document.querySelector('.cad-lb-nested .cad-lb-comment'), 'lobsters nests child comments');

    // Hacker News: orange bar sits INSIDE the centered .cad-hn-sheet, sub-boards live in .cad-hn-subbar, footer has search form.
    const hnB = load(boardHtml, 'https://bbs.nga.cn/thread.php?fid=-7', { cad_on: true, cad_style: 'hn', cad_mode: 'light', cad_autopage: false });
    hnB.cad.boot();
    assert.ok(hnB.document.querySelector('#cad__body .cad-hn-sheet .cad-hn-bar'), 'HN orange bar sits inside .cad-hn-sheet');
    assert.ok(hnB.document.querySelector('.cad-hn-sheet .cad-hn-subbar'), 'HN sub-boards render in .cad-hn-subbar below header');
    assert.ok(hnB.document.querySelector('.cad-hn-sheet .cad-hn-foot .cad-hn-search input'), 'HN footer has Search form');
    const hnT = load(nestedThreadHtml, 'https://bbs.nga.cn/read.php?tid=9', { cad_on: true, cad_style: 'hn', cad_mode: 'dark', cad_autopage: false });
    hnT.cad.boot();
    assert.ok(hnT.document.querySelector('.cad-hn-addbtn'), 'HN thread renders add comment button');
    assert.ok(hnT.document.querySelector('.cad-hn-com .cad-hn-comrow .cad-hn-vcol .cad-hn-vote'), 'HN comments use flex comrow with left vote column');
    assert.ok(hnT.document.querySelector('.cad-hn-nested .cad-hn-com'), 'HN nests child comments');
});
