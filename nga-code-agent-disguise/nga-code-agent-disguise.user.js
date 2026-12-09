// ==UserScript==
// @name         NGA Code Agent Disguise
// @namespace    https://github.com/aromaw/browser-scripts
// @version      4.5.0
// @description  Disguise NGA forum pages as a Claude, old-reddit, Lobsters, or Hacker News session. Backtick toggles outside text fields, /help lists commands, and reply/quote post through the site's own form after a confirm step.
// @author       aromaw
// @match        *://bbs.nga.cn/*
// @match        *://ngabbs.com/*
// @match        *://bbs.ngacn.cc/*
// @match        *://nga.178.com/*
// @updateURL    https://raw.githubusercontent.com/aromaw/browser-scripts/main/nga-code-agent-disguise/nga-code-agent-disguise.user.js
// @downloadURL  https://raw.githubusercontent.com/aromaw/browser-scripts/main/nga-code-agent-disguise/nga-code-agent-disguise.user.js
// @run-at       document-start
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// ==/UserScript==

(function () {
    'use strict';

    const TEST = typeof globalThis !== 'undefined' && !!globalThis.__CAD_TEST;
    const VERSION = '4.5.0';
    const POST_PREVIEW_LINES = 14;

    /* ================= settings ================= */
    // A saved style that is no longer offered (for example the removed codex
    // theme) reads as claude, so an old setting never selects a missing theme.
    const STYLES = ['claude', 'reddit', 'lobsters', 'hn'];
    const store = {
        get on()       { return GM_getValue('cad_on', true); },
        get style()    { const v = GM_getValue('cad_style', 'claude'); return STYLES.includes(v) ? v : 'claude'; },
        get mode()     { return GM_getValue('cad_mode', 'dark'); },
        get img()      { return GM_getValue('cad_img', false); },
        get opOnly()   { return GM_getValue('cad_op_only', false); },
        get expand()   { return GM_getValue('cad_expand', false); },
        get vim()      { return GM_getValue('cad_vim', false); },
        get autopage() { return GM_getValue('cad_autopage', true); },
        get compact()  { return GM_getValue('cad_compact', false); },
        get toggleKey(){ return GM_getValue('cad_toggle', '`'); },
        set on(v)       { GM_setValue('cad_on', v); },
        set style(v)    { GM_setValue('cad_style', v); },
        set mode(v)     { GM_setValue('cad_mode', v); },
        set img(v)      { GM_setValue('cad_img', v); },
        set opOnly(v)   { GM_setValue('cad_op_only', v); },
        set expand(v)   { GM_setValue('cad_expand', v); },
        set vim(v)      { GM_setValue('cad_vim', v); },
        set autopage(v) { GM_setValue('cad_autopage', v); },
        set compact(v)  { GM_setValue('cad_compact', v); },
        set toggleKey(v){ GM_setValue('cad_toggle', v); },
    };

    const FAKE_DIR = '~/projects/api-server';
    const COVER_DIFF = [
        { kind: 'hunk', text: '@@ src/server.ts @@' },
        { kind: '', oldN: 1, newN: 1, text: "import { service } from './service';" },
        { kind: '', oldN: 2, newN: 2, text: "import { response } from './errors';" },
        { kind: '', oldN: 3, newN: 3, text: '' },
        { kind: 'hunk', text: '@@ handleRequest @@' },
        { kind: '', oldN: 41, newN: 41, text: 'export async function handleRequest(req: Request) {' },
        { kind: '', oldN: 42, newN: 42, text: '  const result = await service.run(req);' },
        { kind: 'del', oldN: 43, newN: '', text: '  return response.ok(result);' },
        { kind: 'add', oldN: '', newN: 43, text: '  if (!result.ok) return response.error(result.error);' },
        { kind: 'add', oldN: '', newN: 44, text: '  return response.ok(result);' },
        { kind: '', oldN: 44, newN: 45, text: '}' },
        { kind: '', oldN: 45, newN: 46, text: '' },
        { kind: 'hunk', text: '@@ supports @@' },
        { kind: '', oldN: 47, newN: 48, text: 'export function supports(method: string) {' },
        { kind: 'del', oldN: 48, newN: '', text: '  return method === "GET";' },
        { kind: 'add', oldN: '', newN: 49, text: '  return method === "GET" || method === "POST";' },
        { kind: '', oldN: 49, newN: 50, text: '}' },
    ];
    const FAVICON = 'data:image/svg+xml,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#0d0d0d"/><text x="50" y="70" font-size="62" text-anchor="middle" fill="#fff" font-family="monospace">›</text></svg>'
    );

    /* ================= styles ================= */
    const css = /* css */ `
    html.cad-on body > *:not(#cad__root):not(#cad__chip) { display:none !important; }
    html.cad-on body { overflow:hidden !important; background:#0d0d0d; }
    html:not(.cad-on) #cad__root { display:none !important; }

    #cad__root { --radius:10px; }
    /* Theme tokens follow the real apps where verified (Claude: canvas
       #FCFCFB/#151515 and clay #c6613f/#d97757 from Open Claude UI's
       reverse-engineering). Values the sources don't give stay close to the
       previous theme instead of being invented. */
    #cad__root.cad-claude.cad-dark {
        --bg:#262624; --bg-input:#30302e; --bg-side:#1f1e1c; --bg-elev:#30302e;
        --text:#faf9f5; --dim:#b0aea5; --faint:#8a877e;
        --accent:#d97757; --accent2:#e08a6d; --border:rgba(250,249,245,.08); --border-strong:rgba(250,249,245,.16); --link:#e7a08a;
        --bullet:#d97757; --green:#8ed898; --band:rgba(217,119,87,.14); --hover:rgba(250,249,245,.05);
        --card-bg:#30302e; --user-bubble:#30302e; --quote-bg:transparent; --side-w:256px;
    }
    #cad__root.cad-claude.cad-light {
        --bg:#faf9f5; --bg-input:#ffffff; --bg-side:#f5f4ed; --bg-elev:#f0eee6;
        --text:#141413; --dim:#5e5d59; --faint:#8e8b82;
        --accent:#c6613f; --accent2:#a34d2e; --border:rgba(20,20,19,.08); --border-strong:rgba(20,20,19,.14); --link:#184f95;
        --bullet:#c6613f; --green:#22743c; --band:rgba(198,97,63,.10); --hover:rgba(20,20,19,.04);
        --card-bg:#f0eee6; --user-bubble:#e8e6dc; --quote-bg:transparent; --side-w:256px;
    }

    #cad__root {
        position:fixed; inset:0; z-index:2147483000;
        display:flex; flex-direction:column;
        background:var(--bg); color:var(--text);
        font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif;
        font-size:15px; line-height:1.68; letter-spacing:-0.005em;
        -webkit-font-smoothing:antialiased; -moz-osx-font-smoothing:grayscale;
    }
    #cad__root, #cad__root * { box-sizing:border-box; }
    #cad__root button { font:inherit; color:inherit; }
    #cad__root a:focus-visible, #cad__root button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    /* The shell is one column inside the fixed root, so the post list scrolls and the prompt stays put. */
    .cad-app { flex:1; min-height:0; display:flex; flex-direction:row; overflow:hidden; position:relative; }
    .cad-main { flex:1; min-width:0; min-height:0; display:flex; flex-direction:column; background:var(--bg); }
    .cad-side { width:var(--side-w,256px); flex-shrink:0; min-width:0; border-right:1px solid var(--border); background:var(--bg-side, var(--bg)); display:flex; flex-direction:column; min-height:0; overflow-x:hidden; overflow-y:auto; padding:12px 10px 14px; user-select:none; }
    .cad-side-top { display:flex; align-items:center; justify-content:space-between; padding:2px 6px 10px; }
    .cad-traffic { display:inline-flex; align-items:center; gap:7px; opacity:.8; }
    .cad-traffic i { width:11px; height:11px; border-radius:50%; display:block; }
    .cad-traffic i:nth-child(1) { background:#ff5f57; }
    .cad-traffic i:nth-child(2) { background:#febc2e; }
    .cad-traffic i:nth-child(3) { background:#28c840; }
    .cad-brand { font-weight:650; font-size:15px; padding:4px 8px 10px; color:var(--text); letter-spacing:-0.015em; display:flex; align-items:center; gap:8px; }
    .cad-brand-badge { font-size:11px; font-weight:600; padding:1px 6px; border-radius:999px; background:var(--band); color:var(--accent2); }
    .cad-newbtn { display:flex; align-items:center; gap:8px; width:100%; border:1px solid var(--border); background:transparent; color:var(--text); border-radius:9px; padding:7px 11px; margin:2px 0 6px; font-size:13px; font-weight:550; cursor:pointer; transition:background .12s, border-color .12s; }
    .cad-newbtn:hover { background:var(--hover); border-color:var(--border-strong); }
    .cad-newbtn .cad-kbd { margin-left:auto; font-size:11px; color:var(--faint); font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
    .cad-side-label { font-size:11px; letter-spacing:.05em; text-transform:uppercase; color:var(--faint); padding:14px 10px 5px; font-weight:650; }
    .cad-side a, .cad-side button.cad-sideitem { display:flex; align-items:center; gap:8px; width:100%; max-width:100%; text-align:left; border:0; background:transparent; color:var(--dim); border-radius:8px; padding:6px 10px; margin:1px 0; text-decoration:none; font-size:13px; transition:background .12s, color .12s; }
    .cad-side a span, .cad-side button.cad-sideitem span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cad-side a:hover, .cad-side button.cad-sideitem:hover { background:var(--hover); color:var(--text); }
    .cad-side .cad-onitem { background:var(--hover); color:var(--text); font-weight:600; }
    .cad-side-ico { width:14px; height:14px; flex-shrink:0; opacity:.72; }
    .cad-side-dot { width:7px; height:7px; border-radius:50%; flex-shrink:0; background:var(--faint); opacity:.65; }
    .cad-onitem .cad-side-dot { background:var(--accent); opacity:1; }
    .cad-side-foot { margin-top:auto; padding-top:10px; border-top:1px solid var(--border); display:flex; align-items:center; gap:9px; padding-left:6px; padding-right:6px; }
    .cad-avatar { width:26px; height:26px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:12px; font-weight:650; background:var(--band); color:var(--accent2); flex-shrink:0; }
    .cad-side-footmeta { min-width:0; flex:1; line-height:1.25; }
    .cad-side-footname { font-size:12.5px; font-weight:600; color:var(--text); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cad-side-footsub { font-size:11px; color:var(--faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cad-pill { border:1px solid var(--border); border-radius:999px; padding:2px 9px; font-size:12px; font-weight:500; color:var(--dim); background:var(--bg-elev); transition:all .12s; cursor:pointer; }
    .cad-pill:hover { border-color:var(--border-strong); color:var(--text); }
    .cad-crumb { font-size:14px; color:var(--text); font-weight:650; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cad-modal { margin:8px 0 12px; }
    .cad-modal-card { border:1px solid var(--border-strong); border-radius:14px; padding:14px 16px; background:var(--bg-input); color:var(--text); box-shadow:0 8px 28px rgba(0,0,0,.22); }
    #cad__root pre, #cad__root .cad-preview { background:transparent !important; color:var(--text) !important; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:13px; }
    #cad__root .cad-body { min-height:0; overflow-x:hidden; overscroll-behavior:contain; }

    .cad-topbar { flex-shrink:0; height:48px; display:flex; align-items:center; gap:8px; padding:0 18px; user-select:none; border-bottom:1px solid transparent; background:var(--bg); }
    .cad-topbar-chat { justify-content:center; }
    .cad-topbar-chat .cad-crumb { font-size:15px; font-weight:600; letter-spacing:-0.015em; text-align:center; }
    .cad-action { border:0; background:none; color:var(--dim); cursor:pointer; padding:3px 7px; border-radius:6px; transition:background .12s, color .12s; }
    .cad-action:hover { color:var(--text); background:var(--hover); }
    .cad-topbar .cad-action { font-size:12px; font-weight:500; display:inline-flex; align-items:center; gap:4px; }
    .cad-topbar-btn { border:1px solid var(--border); background:var(--bg-elev); border-radius:7px; padding:3px 9px !important; }
    .cad-topbar-btn:hover { border-color:var(--border-strong); }

    .cad-welcome {
        border:1px solid var(--border); border-radius:16px; background:var(--bg-elev);
        display:flex; gap:24px; padding:18px 22px; margin:4px 0 20px; align-items:center;
    }
    .cad-welcome .left { min-width:210px; display:flex; flex-direction:column; justify-content:center; gap:5px; }
    .cad-welcome .logo { font-size:17px; font-weight:650; display:flex; align-items:center; gap:9px; letter-spacing:-0.015em; }
    .cad-welcome .right { border-left:1px solid var(--border); padding-left:24px; color:var(--dim); font-size:13.5px; }
    .cad-welcome .sec { color:var(--accent2); font-weight:650; }
    .cad-welcome .dim { color:var(--faint); font-size:12.5px; }

    /* Boards home: centered header, grouped board cards. */
    .cad-home-head { text-align:center; padding:20px 0 4px; }
    .cad-home-title { font-size:26px; line-height:1.25; font-weight:680; letter-spacing:-0.02em; }
    .cad-home-kicker { color:var(--dim); font-size:13.5px; margin-top:6px; }
    .cad-home-search-wrap { max-width:560px; margin:18px auto 8px; }
    .cad-home-search { width:100%; background:var(--bg-input); border:1px solid var(--border-strong); border-radius:14px; padding:11px 16px; font:inherit; font-size:14.5px; color:var(--text); outline:none; transition:border-color .15s, box-shadow .15s; }
    .cad-home-search:focus { border-color:color-mix(in srgb, var(--accent) 60%, var(--border-strong)); box-shadow:0 4px 22px rgba(0,0,0,.16); }
    .cad-home-search::placeholder { color:var(--faint); opacity:.75; }
    .cad-home-count { text-align:center; color:var(--faint); font-size:12.5px; min-height:18px; }
    .cad-home-sect { margin:20px 0 0; }
    .cad-board-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:10px; margin-top:8px; }
    .cad-board-card { position:relative; border:1px solid var(--border); border-radius:12px; background:var(--bg-elev); transition:border-color .12s, background .12s; }
    .cad-board-card:hover { border-color:var(--accent); background:var(--hover); }
    .cad-board-card a { display:block; color:var(--text); text-decoration:none; padding:12px 14px; padding-right:64px; }
    .cad-board-name { display:block; font-size:14px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cad-board-fid { display:block; font-size:12px; color:var(--faint); margin-top:2px; }
    .cad-board-save { position:absolute; top:9px; right:9px; border:1px solid var(--border); background:transparent; color:var(--dim); border-radius:999px; padding:2px 9px; font-size:11.5px; font-weight:550; cursor:pointer; transition:background .12s, color .12s, border-color .12s; }
    .cad-board-save:hover { border-color:var(--border-strong); color:var(--text); background:var(--hover); }
    .cad-board-save:disabled { color:var(--accent2); border-color:transparent; cursor:default; }
    .cad-home-empty { border:1px solid var(--border); border-radius:14px; background:var(--bg-elev); padding:16px 18px; margin-top:22px; font-size:13.5px; color:var(--dim); display:flex; flex-direction:column; gap:6px; }

    .cad-body { flex:1; overflow-y:auto; padding:8px 0 18px; scrollbar-width:thin; scrollbar-color:var(--border) transparent; }
    .cad-measure { max-width:110ch; margin:0 auto; padding:14px 28px 10px; }
    #cad__root ::selection { background:var(--accent); color:var(--bg); }
    .cad-trow { margin:2px -12px; padding:9px 14px; border-radius:10px; font-variant-numeric:tabular-nums; display:grid; grid-template-columns:34px 56px minmax(0,1fr); column-gap:4px; align-items:baseline; transition:background .12s; }
    .cad-trow:hover { background:var(--hover); }
    .cad-trow a.cad-tlink { color:var(--text); text-decoration:none; min-width:0; font-weight:500; }
    .cad-trow:hover a.cad-tlink { color:var(--accent2); }
    .cad-trow .cad-meta { grid-column:3; font-size:12.5px; color:var(--faint); margin-top:2px; }
    .cad-trep { display:inline-block; min-width:44px; text-align:center; padding:1px 7px; margin-right:10px; border-radius:999px; font-size:11.5px; font-weight:600; background:var(--bg-elev); border:1px solid var(--border); color:var(--dim); }
    .cad-sect { color:var(--accent2) !important; font-weight:600; font-size:12.5px; letter-spacing:.02em; text-transform:uppercase; }
    .cad-line { white-space:pre-wrap; word-break:break-word; }
    .cad-meta { color:var(--dim); font-size:13px; }
    .cad-dim { color:var(--dim); }
    .cad-faint { color:var(--faint); }
    .cad-img { display:block; max-width:min(480px, 100%); max-height:320px; border-radius:10px; margin:8px 0; border:1px solid var(--border); }
    .cad-imghide { display:none; }
    .cad-cmd { display:inline-flex; align-items:center; gap:8px; color:var(--dim); font-size:12.5px; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; background:var(--bg-elev); border:1px solid var(--border); border-radius:8px; margin:4px 0 8px; padding:4px 11px; }
    .cad-topicnum { color:var(--faint); display:inline-block; min-width:34px; font-size:12px; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
    .cad-pagelink { color:var(--link) !important; text-decoration:none !important; padding:0 3px; }
    .cad-pagelink:hover { text-decoration:underline !important; }
    .cad-op { background:var(--band); color:var(--accent2); border:1px solid color-mix(in srgb, var(--accent) 35%, transparent); border-radius:999px; padding:0 7px; font-weight:650; font-size:11px; }
    .cad-ps1 { color:var(--accent2); }
    .cad-body::-webkit-scrollbar { width:8px; }
    .cad-body::-webkit-scrollbar-thumb { background:var(--border-strong); border-radius:4px; }
    .cad-title { font-size:22px; line-height:1.35; font-weight:680; margin:6px 0 4px; letter-spacing:-0.02em; }
    .cad-kicker { color:var(--faint); font-size:13px; margin-bottom:14px; }
    /* Claude chat: floor 0 is a right-aligned user bubble. Later floors are
       assistant prose. Floor, time, author and quote stay in the DOM for
       shortcuts, and show only while the turn is hovered or focused. */
    .cad-post { position:relative; margin:0 0 28px; padding:4px 2px 2px; border-radius:0; border:0; background:transparent; transition:background .12s; }
    .cad-claude .cad-post-op { width:fit-content; max-width:min(78%, 40rem); margin:4px 0 28px auto; padding:12px 16px; background:var(--user-bubble); border:0; border-radius:18px; }
    .cad-claude .cad-post:not(.cad-post-op) { padding:18px 2px 4px; margin:0 0 28px; }
    .cad-post .cad-posthead {
        position:absolute; left:0; right:0; top:0; z-index:2;
        display:flex; flex-wrap:wrap; align-items:center; gap:8px;
        margin:0; padding:1px 2px; color:var(--faint); font-size:12px; line-height:1.3; font-weight:450;
        opacity:0; pointer-events:none; transition:opacity .12s ease;
    }
    .cad-claude .cad-post-op .cad-posthead { left:auto; right:0; top:auto; bottom:calc(100% + 4px); width:max-content; }
    .cad-post:hover .cad-posthead, .cad-post:focus-within .cad-posthead { opacity:1; pointer-events:auto; }
    .cad-post.cad-collapsed { cursor:pointer; }
    .cad-post.cad-collapsed:hover { background:var(--hover); }
    .cad-turn-ico { width:20px; height:20px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; font-size:11px; font-weight:650; }
    .cad-turn-ico-bot { background:var(--band); color:var(--accent); }
    .cad-turn-ico-user { background:var(--bg-elev); border:1px solid var(--border-strong); color:var(--text); }
    .cad-posthead .cad-floor, .cad-posthead .cad-author, .cad-posthead .cad-quote { color:var(--faint); font-weight:500; font-size:12px; font-family:inherit; background:transparent; border:0; padding:0 2px; border-radius:0; }
    .cad-author { color:var(--text); font-weight:600; padding:0 2px; }
    .cad-likes { color:var(--accent2); font-size:12px; font-weight:550; }
    .cad-post .cad-text { color:var(--text); font-size:16.5px; line-height:1.75; letter-spacing:-0.011em; }
    .cad-qline { color:var(--dim); white-space:pre-wrap; word-break:break-word; margin:10px 0 12px; padding:2px 0 2px 14px; border:0; border-left:3px solid var(--border-strong); border-radius:0; background:transparent; font-size:15px; line-height:1.65; }
    .cad-expand { display:inline-flex; width:auto; margin-top:10px; padding:4px 12px; border:1px solid var(--border); border-radius:999px; background:var(--bg-elev); font-size:12.5px; color:var(--dim); }
    .cad-expand:hover { border-color:var(--accent); color:var(--accent2); }
    .cad-banner { border:1px solid var(--border); border-radius:14px; background:var(--bg-elev); padding:12px 16px; color:var(--dim); margin-bottom:14px; font-size:13px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; }
    .cad-banner b { color:var(--text); }
    .cad-hints { flex-shrink:0; display:flex; flex-wrap:wrap; gap:5px; align-items:center; width:100%; box-sizing:border-box; padding:4px max(28px, calc((100% - 110ch) / 2)) 4px; background:var(--bg); position:relative; z-index:3; }
    .cad-hint { border:1px solid var(--border); border-radius:999px; padding:1.5px 9px; font-size:11.5px; color:var(--faint); background:transparent; }
    .cad-hint:hover { border-color:var(--border-strong); color:var(--text); background:var(--hover); }
    .cad-inputbar {
        flex-shrink:0; position:relative; cursor:text;
        background:var(--bg);
        display:flex; flex-direction:column; align-items:stretch; color:var(--text);
        width:100%; box-sizing:border-box;
        padding:4px max(28px, calc((100% - 110ch) / 2)) 12px;
    }
    .cad-composer-box {
        background:var(--bg-input); border:1px solid var(--border-strong); border-radius:16px;
        box-shadow:0 4px 22px rgba(0,0,0,.18); transition:border-color .15s, box-shadow .15s;
        display:flex; flex-direction:column; overflow:hidden;
    }
    .cad-claude .cad-composer-box { border-radius:14px; }
    .cad-composer-box:focus-within {
        border-color:color-mix(in srgb, var(--accent) 60%, var(--border-strong));
        box-shadow:0 4px 26px rgba(0,0,0,.24);
    }
    .cad-real {
        width:100%; min-height:46px; max-height:180px; resize:vertical; background:transparent; color:var(--text);
        border:0; outline:none; font:inherit; font-size:14.5px; padding:13px 16px 6px; caret-color:var(--text);
    }
    .cad-composer-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:5px 8px 8px 12px; border-top:1px solid var(--border); }
    .cad-composer-meta { display:flex; align-items:center; gap:8px; min-width:0; font-size:12px; color:var(--faint); }
    .cad-composer-right { display:flex; align-items:center; gap:8px; flex-shrink:0; }
    .cad-model-pill { display:inline-flex; align-items:center; gap:6px; border:0; background:var(--hover); color:var(--dim); border-radius:999px; padding:4px 10px; font-size:12px; font-weight:550; cursor:pointer; transition:background .12s, color .12s; }
    .cad-model-pill:hover { background:var(--band); color:var(--text); }
    .cad-send { display:inline-flex; align-items:center; justify-content:center; background:var(--accent); color:#fff; border:0; border-radius:9px; min-width:30px; height:30px; padding:0 10px; cursor:pointer; font-weight:600; font-size:12.5px; transition:opacity .12s, transform .1s; }
    .cad-send:hover { opacity:0.9; transform:scale(1.03); }
    .cad-send:active { transform:scale(0.97); }
    .cad-real::placeholder { color:var(--faint); opacity:0.75; }
    .cad-statusbar {
        flex-shrink:0; height:26px; display:flex; align-items:center; gap:8px;
        padding:0 16px; color:var(--faint); font-size:11.5px; user-select:none; overflow:hidden; white-space:nowrap;
        background:var(--bg-side, var(--bg)); border-top:1px solid var(--border);
    }
    .cad-statusbar .seg { color:var(--dim); }
    .cad-statusbar .seg.hi { color:var(--accent2); font-weight:550; }
    .cad-statusbar .sep { color:var(--faint); opacity:.55; }
    .cad-statusbar .grow { flex:1; }
    .cad-statusbar .cad-flag { padding:1px 5px; font-size:11.5px; }
    .cad-pagesep { color:var(--faint); opacity:.5; margin:32px 12px 24px; font-size:11px; font-weight:500; letter-spacing:.08em; display:flex; align-items:center; gap:12px; user-select:none; }
    .cad-pagesep::before, .cad-pagesep::after { content:''; flex:1; border-top:1px solid var(--border); opacity:.65; }
    /* Newly appended pages fade in once. Preact preserves the keyed
       separator node across renders, so the entrance does not replay. */
    @keyframes cad-fade-up { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:none; } }
    @keyframes cad-shimmer { 0% { opacity:.5; } 50% { opacity:1; } 100% { opacity:.5; } }
    @media (prefers-reduced-motion: no-preference) {
        .cad-pagesep { animation:cad-fade-up .35s ease-out both; }
        .cad-skel-head, .cad-skel-line { animation:cad-shimmer 1.4s ease-in-out infinite; }
        #cad__root .cad-body { scroll-behavior:smooth; }
    }
    .cad-skel { border:1px solid var(--border); border-radius:14px; padding:14px 16px; margin:10px 0; background:var(--bg-elev); }
    .cad-skel-head { width:180px; max-width:60%; height:12px; border-radius:6px; background:var(--border-strong); margin-bottom:10px; }
    .cad-skel-line { height:11px; border-radius:6px; background:var(--border); margin:7px 0; }
    .cad-skel-short { width:55%; }
    .cad-statusline.cad-end, .cad-statusline.cad-error { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
    .cad-statusline.cad-end { justify-content:space-between; }
    /* Long auto-loaded lists: skip layout for off-screen posts. */
    .cad-post { content-visibility:auto; contain-intrinsic-size:auto 180px; }
    .cad-menu-btn { display:none !important; }
    .cad-topbar-btn:disabled { opacity:.45; cursor:default; }
    .cad-topbar-btn:disabled:hover { background:var(--bg-elev); border-color:var(--border); color:var(--dim); }
    @media (max-width:1100px) {
        /* Icon rail: boards and favorites stay one click away, labels go. */
        .cad-side { width:64px; padding:12px 6px 14px; }
        .cad-side .cad-brand span, .cad-side-label, .cad-side-footmeta,
        .cad-newbtn span + span, .cad-side a span:not(.cad-side-dot), .cad-side button.cad-sideitem span,
        .cad-side div.cad-sideitem { display:none; }
        .cad-side a, .cad-side button.cad-sideitem { justify-content:center; padding:7px 0; }
        .cad-newbtn { justify-content:center; }
        .cad-side-top { justify-content:center; }
        .cad-side-top .cad-action { display:none; }
        .cad-side-foot { justify-content:center; padding-left:0; padding-right:0; }
        .cad-brand { justify-content:center; padding:4px 0 10px; }
    }
    .cad-panel { max-height:min(62vh, 540px); overflow:auto; border:1px solid var(--border-strong); border-radius:14px; background:var(--bg-input); color:var(--text); padding:14px 16px; margin:0 0 14px; box-shadow:0 8px 28px rgba(0,0,0,.2); }
    .cad-panelhead { display:flex; justify-content:space-between; align-items:center; gap:12px; color:var(--accent2); font-weight:600; position:sticky; top:0; background:var(--bg-input); padding-bottom:6px; }
    .cad-compose { width:100%; min-height:7em; margin:8px 0; background:var(--bg-elev); color:inherit; border:1px solid var(--border-strong); border-radius:10px; font:inherit; padding:10px 12px; resize:vertical; }
    .cad-preview { white-space:pre-wrap; word-break:break-word; margin:8px 0; padding:10px 12px; border:1px dashed var(--border-strong); border-radius:8px; }
    /* cad-covered is on #cad__root. The cover is a full-viewport layer above the app chrome. */
    .cad-covered .cad-app, .cad-covered .cad-side, .cad-covered .cad-topbar, .cad-covered .cad-main,
    .cad-covered .cad-body, .cad-covered .cad-inputbar, .cad-covered .cad-statusbar, .cad-covered .cad-panel, .cad-covered .cad-hints { display:none !important; }
    .cad-statusline { margin-top:14px; padding:8px 12px; border:1px solid var(--border); border-radius:10px; background:var(--bg-elev); }
    .cad-statusline.cad-error { border-color:var(--accent); }
    .cad-qhead { color:var(--text); font-weight:600; font-size:13px; margin-bottom:4px; }
    .cad-slash { position:absolute; left: max(28px, calc((100% - 110ch) / 2)); right: max(28px, calc((100% - 110ch) / 2)); bottom: calc(100% + 4px); z-index: 6; background:var(--bg-input); color:var(--text); border:1px solid var(--border-strong); border-radius:14px; box-shadow:0 12px 40px rgba(0,0,0,.35); padding:6px; max-height:min(320px, 50vh); overflow-y:auto; overflow-x:hidden; }
    .cad-slash button, .cad-slash-item { display:flex; align-items:center; justify-content:space-between; width:100%; text-align:left; border:0; background:transparent; color:var(--text); border-radius:8px; padding:8px 12px; font-size:14px; cursor:pointer; }
    .cad-slash button:hover, .cad-slash-item:hover, .cad-slash-item.cad-slash-on, .cad-slash .cad-slash-on { background:var(--band); color:var(--text); }
    .cad-slash-cmd { font-weight:650; }
    .cad-slash-hint { color:var(--dim); font-size:12.5px; margin-left:12px; }
    .cad-cover { position:absolute; inset:0; z-index:40; display:flex; flex-direction:column; overflow:hidden; background:#0e0f11; color:#d7dbe0; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:13px; }
    .cad-cover-bar { flex-shrink:0; height:38px; display:flex; align-items:center; gap:8px; padding:0 12px; background:#16181c; border-bottom:1px solid #2a2e34; color:#9aa3ad; }
    .cad-cover-bar i { width:10px; height:10px; border-radius:50%; display:block; }
    .cad-cover-bar i:nth-child(1){background:#ff5f57;} .cad-cover-bar i:nth-child(2){background:#febc2e;} .cad-cover-bar i:nth-child(3){background:#28c840;}
    .cad-cover-bar-title { flex:1; text-align:center; font-size:12px; color:#c5ccd3; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cad-cover-work { flex:1; min-height:0; display:flex; overflow:hidden; }
    .cad-cover-tree { width:200px; flex-shrink:0; background:#121417; border-right:1px solid #2a2e34; padding:12px 0; overflow:auto; color:#9aa3ad; }
    .cad-cover-tree .cad-cover-dir { padding:4px 14px; color:#7f8790; font-size:11px; letter-spacing:.04em; text-transform:uppercase; }
    .cad-cover-tree .cad-cover-file { padding:4px 18px; color:#c5ccd3; }
    .cad-cover-tree .cad-cover-file.cad-onitem { background:#1c3a4a; color:#dcefff; }
    .cad-cover-editor { flex:1; min-width:0; display:flex; flex-direction:column; background:#0e0f11; }
    .cad-cover-tabs { flex-shrink:0; display:flex; border-bottom:1px solid #2a2e34; background:#14161a; }
    .cad-cover-tab { padding:8px 14px; color:#8b939c; border-right:1px solid #2a2e34; }
    .cad-cover-tab.cad-onitem { color:#e8edf2; background:#0e0f11; }
    .cad-cover-diff { flex:1; overflow:auto; padding:8px 0 8px; }
    .cad-cover-foot { flex-shrink:0; height:28px; display:flex; align-items:center; padding:0 14px; background:#16181c; border-top:1px solid #2a2e34; color:#8b939c; font-size:11.5px; }
    .cad-cover-hunk { color:#8b939c; padding:8px 16px; }
    .cad-dline { display:grid; grid-template-columns:52px 52px 1fr; font-variant-numeric:tabular-nums; line-height:1.7; white-space:pre; }
    .cad-dline span:nth-child(1), .cad-dline span:nth-child(2) { text-align:right; padding:0 8px; color:#66707a; border-right:1px solid #2a2e34; }
    .cad-dline span:nth-child(3) { padding:0 14px; color:#d7dbe0; }
    .cad-dline.cad-del { background:rgba(200,60,60,.14); }
    .cad-dline.cad-del span:nth-child(3) { color:#ffb4b0; }
    .cad-dline.cad-add { background:rgba(46,160,90,.14); }
    .cad-dline.cad-add span:nth-child(3) { color:#b6f0c6; }
    .cad-idlebtn { color:var(--link); }
    @media (max-width:760px) {
        .cad-side { display:none; }
        .cad-side.cad-side-open { display:flex; position:absolute; left:0; top:0; bottom:0; z-index:30; width:var(--side-w,256px); padding:12px 10px 14px; box-shadow:0 0 40px rgba(0,0,0,.4); }
        .cad-side.cad-side-open .cad-brand span, .cad-side.cad-side-open .cad-side-label,
        .cad-side.cad-side-open .cad-side-footmeta, .cad-side.cad-side-open .cad-newbtn span + span,
        .cad-side.cad-side-open a span, .cad-side.cad-side-open button.cad-sideitem span,
        .cad-side.cad-side-open div.cad-sideitem,
        .cad-side.cad-side-open .cad-side-top .cad-action { display:revert; }
        .cad-side.cad-side-open a, .cad-side.cad-side-open button.cad-sideitem { justify-content:flex-start; padding:6px 10px; }
        .cad-side.cad-side-open .cad-newbtn { justify-content:flex-start; }
        .cad-side.cad-side-open .cad-side-top { justify-content:space-between; }
        .cad-side.cad-side-open .cad-side-foot { justify-content:flex-start; padding-left:6px; padding-right:6px; }
        .cad-side.cad-side-open .cad-brand { justify-content:flex-start; padding:4px 8px 10px; }
        .cad-menu-btn { display:inline-flex !important; }
        .cad-welcome .right { display:none; }
        .cad-welcome .left { min-width:0; }
        .cad-body { padding:4px 0 16px; }
        .cad-measure, .cad-hints, .cad-inputbar { padding-left:16px; padding-right:16px; }
        .cad-cmd { margin-left:-12px; margin-right:-12px; padding-left:12px; padding-right:12px; }
        .cad-trow { margin:0 -12px; padding:3px 12px; }
        .cad-inputbar, .cad-panel { padding-left:12px; padding-right:12px; }
        .cad-statusbar { padding:0 12px; }
        .cad-statusbar .cad-secondary { display:none; }
        .cad-home-title { font-size:22px; }
        .cad-img { max-width:100%; }
        .cad-topbar { padding:0 8px; }
    }

    /* Shared chrome overrides for the three 1:1 web-forum skins (old.reddit,
       lobste.rs, Hacker News). Claude stays untouched above; the web skins hide
       the Claude sidebar, hint bar, status bar and idle composer so the whole
       viewport reads as the real site. */
    .cad-reddit .cad-side, .cad-lobsters .cad-side, .cad-hn .cad-side,
    .cad-reddit .cad-hints, .cad-lobsters .cad-hints, .cad-hn .cad-hints,
    .cad-reddit .cad-statusbar, .cad-lobsters .cad-statusbar, .cad-hn .cad-statusbar { display:none !important; }
    .cad-reddit .cad-inputbar:not(:focus-within),
    .cad-lobsters .cad-inputbar:not(:focus-within),
    .cad-hn .cad-inputbar:not(:focus-within) {
        position:fixed; left:-9999px; top:0; width:1px; height:1px; overflow:hidden; padding:0; opacity:0; pointer-events:none;
    }
    .cad-reddit .cad-body, .cad-lobsters .cad-body, .cad-hn .cad-body { padding:0; }
    .cad-reddit .cad-measure, .cad-lobsters .cad-measure, .cad-hn .cad-measure { max-width:none; padding:0; }
    #cad__root.cad-reddit .cad-expand, #cad__root.cad-lobsters .cad-expand, #cad__root.cad-hn .cad-expand,
    #cad__root.cad-reddit .cad-imglink, #cad__root.cad-lobsters .cad-imglink, #cad__root.cad-hn .cad-imglink {
        border:0; background:none; border-radius:0; padding:0; margin:0; font:inherit; color:var(--faint);
    }
    #cad__root.cad-reddit .cad-imglink, #cad__root.cad-lobsters .cad-imglink, #cad__root.cad-hn .cad-imglink { color:var(--link); text-decoration:underline; margin:0 2px; }
    #cad__root.cad-reddit .cad-text .cad-expand, #cad__root.cad-lobsters .cad-text .cad-expand, #cad__root.cad-hn .cad-text .cad-expand {
        display:inline; margin-left:6px; color:var(--link); font-weight:400; text-decoration:underline;
    }
    .cad-reddit .cad-panel, .cad-lobsters .cad-panel, .cad-hn .cad-panel,
    .cad-reddit .cad-modal-card, .cad-lobsters .cad-modal-card, .cad-hn .cad-modal-card {
        border-radius:3px; box-shadow:none; padding:10px 12px; margin:8px 0 12px; background:var(--card-bg); border:1px solid var(--border-strong);
    }
    .cad-hn .cad-panel, .cad-hn .cad-modal-card { border-radius:0; margin:8px 12px 12px 54px; }
    .cad-reddit .cad-compose, .cad-lobsters .cad-compose, .cad-hn .cad-compose {
        border-radius:2px; background:var(--bg-input); border:1px solid var(--border-strong); padding:6px 8px; min-height:5.5em;
    }
    .cad-hn .cad-compose { border-radius:0; }
    .cad-reddit .cad-statusline, .cad-lobsters .cad-statusline, .cad-hn .cad-statusline {
        border-radius:3px; font-size:12px; padding:6px 10px; background:var(--bg-elev);
    }
    .cad-hn .cad-statusline { border-radius:0; margin:8px 12px 8px 54px; }
    .cad-op-tag { display:inline-block; font-size:.75em; font-weight:700; padding:0 .3em; margin-left:3px; border-radius:2px; border:1px solid var(--border-strong); background:var(--bg-elev); color:var(--text); vertical-align:baseline; }
    .cad-reddit .cad-op-tag { font-size:9px; padding:0 3px; border:1px solid var(--border-strong); background:transparent; color:var(--rd-meta); }
    .cad-lobsters .cad-op-tag { font-size:.7rem; padding:0 .35em; border:1px solid var(--lb-tag-border); background:var(--lb-tag-bg); color:var(--lb-tag-fg); border-radius:3px; }
    .cad-hn .cad-op-tag { border:0; background:transparent; padding:0; margin-left:2px; font-size:7.5pt; color:var(--hn-meta); }
    .cad-web-foot { padding:14px 10px; font-size:11px; color:var(--faint); text-align:center; clear:both; }
    .cad-web-foot kbd { font:inherit; padding:0 .3em; border:1px solid var(--border-strong); border-radius:3px; }
    .cad-stock { background:none; border:0; padding:0; margin:0; cursor:pointer; font:inherit; color:inherit; text-decoration:none; }
    .cad-stock:hover { text-decoration:underline; }
    .cad-login { background:none; border:0; padding:0; cursor:pointer; font:inherit; text-decoration:none; color:inherit; }
    .cad-login:hover { text-decoration:underline; }
    .cad-collapsed .cad-cbody, .cad-collapsed .cad-rd-nested, .cad-collapsed .cad-lb-nested, .cad-collapsed .cad-hn-nested { display:none; }

    /* Shared home (boards picker) styling inside the web skins: compact category
       rows matching linux-do-themes' Categories page instead of Claude cards. */
    .cad-reddit .cad-home-head, .cad-lobsters .cad-home-head, .cad-hn .cad-home-head { text-align:left; padding:0 0 6px; }
    .cad-reddit .cad-home-head { border:1px solid var(--rd-tab-border); background:var(--rd-tab-bg); padding:6px 10px; margin-bottom:8px; }
    .cad-reddit .cad-home-title, .cad-lobsters .cad-home-title, .cad-hn .cad-home-title { font-size:1.35em; font-weight:700; letter-spacing:0; }
    .cad-reddit .cad-home-kicker, .cad-lobsters .cad-home-kicker, .cad-hn .cad-home-kicker { font-size:.85em; margin-top:2px; }
    .cad-reddit .cad-home-search-wrap, .cad-lobsters .cad-home-search-wrap, .cad-hn .cad-home-search-wrap { max-width:340px; margin:6px 0; }
    .cad-reddit .cad-home-search, .cad-lobsters .cad-home-search, .cad-hn .cad-home-search {
        border-radius:2px; padding:4px 8px; font-size:12px; box-shadow:none; background:var(--bg-input); border:1px solid var(--border-strong);
    }
    .cad-hn .cad-home-search { border-radius:0; }
    .cad-reddit .cad-home-count, .cad-lobsters .cad-home-count, .cad-hn .cad-home-count { text-align:left; font-size:.85em; margin-bottom:6px; }
    .cad-reddit .cad-home-sect, .cad-lobsters .cad-home-sect, .cad-hn .cad-home-sect { margin:10px 0 0; }
    .cad-reddit .cad-board-grid, .cad-lobsters .cad-board-grid, .cad-hn .cad-board-grid {
        display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:4px 14px; margin-top:4px;
    }
    .cad-reddit .cad-board-card, .cad-lobsters .cad-board-card, .cad-hn .cad-board-card {
        border:0; border-bottom:1px solid var(--border); border-radius:0; background:transparent;
    }
    .cad-reddit .cad-board-card:hover, .cad-lobsters .cad-board-card:hover, .cad-hn .cad-board-card:hover { background:var(--hover); }
    .cad-reddit .cad-board-card a, .cad-lobsters .cad-board-card a, .cad-hn .cad-board-card a { padding:5px 56px 5px 2px; }
    .cad-reddit .cad-board-name { font-size:13px; color:var(--link); }
    .cad-lobsters .cad-board-name { font-size:1rem; color:var(--link); }
    .cad-hn .cad-board-name { font-size:10pt; color:var(--hn-title); }
    .cad-reddit .cad-board-fid, .cad-lobsters .cad-board-fid, .cad-hn .cad-board-fid { font-size:10px; margin-top:0; }
    .cad-reddit .cad-board-save, .cad-lobsters .cad-board-save, .cad-hn .cad-board-save {
        top:5px; right:2px; border-radius:2px; font-size:10px; padding:1px 6px;
    }
    .cad-hn .cad-home-wrap { padding:2px 12px 12px 54px; }

    /* old.reddit. Exact palette and layout from linux-do-themes 0.2.3. */
    #cad__root.cad-reddit { font-family:verdana,arial,helvetica,"DejaVu Sans","Liberation Sans","PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei",sans-serif; font-size:12px; line-height:1.35; letter-spacing:0; }
    #cad__root.cad-reddit.cad-light {
        --bg:#ffffff; --bg-input:#ffffff; --bg-side:#ffffff; --bg-elev:#eff7ff;
        --text:#222222; --dim:#555555; --faint:#888888;
        --accent:#ff4500; --accent2:#336699; --border:#ddddff; --border-strong:#5f99cf; --link:#336699;
        --bullet:#888888; --green:#228822; --band:#eff7ff; --hover:rgba(0,0,0,.03);
        --card-bg:#fafafa; --user-bubble:#fafafa; --quote-bg:transparent; --side-w:0px;
        --rd-head:#cee3f8; --rd-head-fg:#336699; --rd-head-border:#5f99cf;
        --rd-tab-bg:#eff7ff; --rd-tab-border:#5f99cf; --rd-tab-active:#ff4500;
        --rd-title:#0000ff; --rd-visited:#551a8b; --rd-meta:#888888; --rd-rank:#c6c6c6;
        --rd-op-bg:#fafafa; --rd-op-border:#336699; --rd-thread:#ddddff; --rd-alt:rgba(0,0,0,.03);
        color-scheme:light;
    }
    #cad__root.cad-reddit.cad-dark {
        --bg:#1a1a1b; --bg-input:#1a1a1b; --bg-side:#1a1a1b; --bg-elev:#232324;
        --text:#d7dadc; --dim:#a7a7a8; --faint:#818384;
        --accent:#ff4500; --accent2:#4fbcff; --border:#343536; --border-strong:#3d5a80; --link:#4fbcff;
        --bullet:#818384; --green:#46d160; --band:#1e3348; --hover:rgba(255,255,255,.04);
        --card-bg:#23283a; --user-bubble:#23283a; --quote-bg:transparent; --side-w:0px;
        --rd-head:#1e3348; --rd-head-fg:#cee3f8; --rd-head-border:#343536;
        --rd-tab-bg:#232324; --rd-tab-border:#343536; --rd-tab-active:#ff8b60;
        --rd-title:#4fbcff; --rd-visited:#c58af9; --rd-meta:#818384; --rd-rank:#5c5c5e;
        --rd-op-bg:#23283a; --rd-op-border:#3d5a80; --rd-thread:#343536; --rd-alt:rgba(255,255,255,.04);
        color-scheme:dark;
    }
    .cad-rd-page { min-height:100%; background:var(--bg); color:var(--text); }
    .cad-rd-headwrap { flex-shrink:0; }
    .cad-rd-srbar { display:flex; align-items:center; gap:0; padding:2px 8px; font-size:10px; line-height:16px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; border-bottom:1px solid var(--rd-tab-border); background:var(--rd-tab-bg); color:var(--rd-meta); text-transform:uppercase; }
    .cad-rd-srbar a { color:var(--text); text-decoration:none; margin:0; }
    .cad-rd-srbar a:hover { text-decoration:underline; }
    .cad-rd-srbar .cad-rd-srsep { color:var(--rd-meta); margin:0 5px; }
    .cad-reddit .cad-topbar { height:auto; min-height:42px; padding:6px 8px 0; border-bottom:1px solid var(--rd-head-border); background:var(--rd-head); justify-content:flex-start; align-items:flex-end; flex-wrap:wrap; gap:4px 12px; }
    .cad-rd-logo { font-weight:700; font-size:20px; line-height:1; letter-spacing:-0.03em; display:inline-flex; align-items:center; gap:6px; text-decoration:none; color:var(--rd-head-fg); padding:0 2px 6px 0; }
    .cad-rd-logo:hover { text-decoration:none; }
    .cad-rd-snoo { width:18px; height:18px; border-radius:50%; background:#ff4500; display:inline-block; box-shadow:inset -3px -2px 0 rgba(0,0,0,.12); }
    .cad-rd-sub { font-weight:700; font-size:15px; line-height:1; text-decoration:none; color:var(--rd-head-fg); padding-bottom:7px; }
    .cad-rd-sub:hover { text-decoration:underline; }
    .cad-rd-tabs { display:flex; gap:3px; margin:0; padding:0; align-self:flex-end; }
    #cad__root .cad-rd-tab { display:block; padding:2px 8px; font:inherit; font-size:12px; font-weight:700; color:var(--rd-head-fg); background:var(--rd-tab-bg); border:1px solid var(--rd-tab-border); border-bottom:0; border-radius:3px 3px 0 0; margin-bottom:-1px; cursor:pointer; }
    #cad__root .cad-rd-tab-on { background:var(--bg); color:var(--rd-tab-active); border-color:var(--rd-head-border); }
    .cad-rd-hright { margin-left:auto; font-size:10px; padding-bottom:5px; color:var(--rd-head-fg); display:inline-flex; align-items:center; gap:5px; }
    .cad-rd-hright .cad-rd-me { font-weight:700; color:var(--rd-head-fg); }
    #cad__root .cad-rd-hright .cad-login, #cad__root .cad-rd-hright .cad-stock { color:var(--rd-head-fg); font-size:10px; }
    .cad-rd-wrap { display:flex; align-items:flex-start; gap:18px; padding:8px 10px 20px 8px; }
    .cad-rd-main { flex:1; min-width:0; }
    .cad-rd-side { width:300px; flex-shrink:0; padding-top:2px; }
    .cad-rd-search { margin-bottom:10px; }
    .cad-rd-search input { width:100%; font:inherit; font-size:12px; padding:3px 6px; border:1px solid var(--rd-op-border); background:var(--bg); color:var(--text); border-radius:2px; }
    .cad-rd-sidebtns { display:flex; flex-direction:column; gap:6px; margin-bottom:10px; }
    #cad__root .cad-rd-submit { display:block; width:100%; border:1px solid var(--rd-op-border); background:var(--rd-tab-bg); color:var(--link); font:inherit; font-size:13px; font-weight:700; padding:6px 8px; border-radius:3px; cursor:pointer; text-align:center; }
    #cad__root .cad-rd-submit:hover { filter:brightness(.96); }
    .cad-rd-box { border:1px solid var(--rd-tab-border); background:var(--rd-tab-bg); padding:6px 10px; font-size:11px; }
    .cad-rd-boxhead { font-size:11px; font-weight:700; text-transform:uppercase; color:var(--rd-meta); margin:0 0 4px; }
    .cad-rd-box p { margin:0 0 6px; color:var(--dim); }
    .cad-rd-sidelist { list-style:none; margin:0 0 6px; padding:0; }
    .cad-rd-sidelist li { margin:2px 0; }
    .cad-rd-sidelist a, .cad-rd-allboards { color:var(--link); text-decoration:none; font-size:11px; }
    .cad-rd-sidelist a:hover, .cad-rd-allboards:hover { text-decoration:underline; }
    .cad-rd-row { display:flex; align-items:flex-start; padding:3px 0; }
    .cad-rd-rank { width:32px; flex:none; text-align:right; color:var(--rd-rank); font-size:16px; line-height:34px; margin-right:2px; }
    .cad-rd-votes { width:48px; flex:none; display:flex; flex-direction:column; align-items:center; color:var(--rd-rank); line-height:1; }
    #cad__root .cad-rd-arrow { border:0; background:none; padding:0; cursor:default; position:relative; width:15px; height:12px; margin:0 auto; font-size:0; line-height:0; color:transparent; overflow:hidden; }
    .cad-rd-arrow::after { content:""; position:absolute; left:2px; border:5px solid transparent; }
    .cad-rd-votes .cad-rd-arrow:first-child::after { top:2px; border-bottom:6px solid var(--rd-rank); border-top:0; }
    .cad-rd-votes .cad-rd-arrow:last-child::after { top:3px; border-top:6px solid var(--rd-rank); border-bottom:0; }
    .cad-rd-score { color:var(--rd-meta); font-size:10px; font-weight:700; line-height:1.2; margin:1px 0; }
    .cad-rd-entry { min-width:0; flex:1; }
    .cad-rd-title { color:#0000ff; font-size:16px; line-height:1.25; text-decoration:none; overflow-wrap:anywhere; }
    .cad-rd-title:visited { color:#551a8b; }
    .cad-rd-title:hover { text-decoration:underline; }
    .cad-reddit.cad-dark .cad-rd-title { color:#4fbcff; }
    .cad-reddit.cad-dark .cad-rd-title:visited { color:#c58af9; }
    .cad-rd-domain { font-size:10px; color:var(--rd-meta); margin-left:4px; }
    .cad-rd-tag, .cad-rd-tagline { font-size:10px; color:var(--rd-meta); margin:1px 0 0; }
    .cad-rd-links { font-size:10px; font-weight:700; color:var(--rd-meta); margin:2px 0 0; }
    #cad__root .cad-rd-links button, .cad-rd-links a, .cad-rd-links span { border:0; background:none; color:var(--rd-meta); font:inherit; font-size:10px; font-weight:700; padding:0; margin:0 8px 0 0; cursor:pointer; text-decoration:none; }
    #cad__root .cad-rd-tag button, #cad__root .cad-rd-tagline button { border:0; background:none; color:var(--rd-meta); font:inherit; font-size:10px; padding:0; margin:0; cursor:pointer; text-decoration:none; }
    #cad__root .cad-rd-links button:hover, .cad-rd-links a:hover, #cad__root .cad-rd-tag button:hover, #cad__root .cad-rd-tagline button:hover { text-decoration:underline; }
    #cad__root .cad-rd-author, #cad__root .cad-rd-tag .cad-rd-author, #cad__root .cad-rd-tagline .cad-rd-author { color:var(--link); font-weight:700; margin:0; padding:0; }
    .cad-rd-listsort { font-size:11px; color:var(--rd-meta); margin:0 0 6px; padding:0; background:none; border:0; }
    .cad-rd-sortmenu { display:inline-block; position:relative; }
    .cad-rd-sortmenu summary { display:inline; cursor:pointer; color:var(--link); font-weight:700; list-style:none; }
    .cad-rd-sortmenu summary::-webkit-details-marker { display:none; }
    .cad-rd-sortpop { position:absolute; z-index:6; left:0; top:1.5em; min-width:8em; background:var(--bg); border:1px solid var(--rd-op-border); box-shadow:0 2px 5px rgba(0,0,0,.25); }
    #cad__root .cad-rd-sortpop button { display:block; width:100%; text-align:left; border:0; background:transparent; color:var(--link); font:inherit; font-size:11px; padding:3px 10px; cursor:pointer; }
    #cad__root .cad-rd-sortpop button:hover { background:var(--rd-alt); }
    #cad__root .cad-rd-sortpop button.cad-cur { font-weight:700; color:var(--text); }
    .cad-rd-linkpost { display:flex; align-items:flex-start; padding:4px 0 8px; }
    .cad-rd-linkpost .cad-rd-title { font-size:16px; }
    .cad-rd-self { background:var(--rd-op-bg); border:1px solid var(--rd-op-border); padding:6px 12px; margin:6px 0 4px; max-width:62em; font-size:14px; color:var(--text); }
    .cad-rd-threadhead { margin:12px 0 6px; padding:0 0 4px; border:0; border-bottom:1px solid var(--rd-thread); background:transparent; font-size:13px; font-weight:700; color:var(--text); }
    .cad-rd-sortfloat { float:right; font-size:11px; font-weight:400; color:var(--rd-meta); }
    .cad-rd-replybox { margin:8px 0 12px; }
    #cad__root .cad-rd-create { display:inline-block; font:inherit; font-size:12px; font-weight:700; padding:3px 10px; border:1px solid var(--rd-op-border); background:var(--rd-tab-bg); color:var(--link); border-radius:3px; cursor:pointer; }
    #cad__root .cad-rd-create:hover { filter:brightness(.96); }
    .cad-rd-comment { position:relative; padding:4px 0 2px; margin-top:4px; }
    .cad-rd-comment.cad-rd-odd { background:var(--rd-alt); }
    .cad-rd-comment > .cad-rd-votes { position:absolute; left:0; top:6px; width:16px; }
    .cad-rd-centry { margin-left:22px; padding-right:6px; }
    .cad-rd-comment .cad-rd-tagline { font-size:11px; }
    .cad-rd-nested { margin-left:22px; border-left:1px dotted var(--rd-thread); padding-left:2px; }
    .cad-rd-tagline .cad-floor { color:var(--rd-meta); font-weight:400; font-size:10px; background:none; border:0; padding:0 0 0 5px; font-family:inherit; }
    .cad-reddit .cad-qline { border:0; border-left:3px solid var(--rd-op-border); border-radius:0; background:var(--rd-op-bg); margin:4px 0 6px; padding:3px 8px; color:var(--dim); font-size:12px; line-height:1.45; }
    .cad-reddit .cad-qhead { color:var(--rd-meta); font-size:11px; font-weight:400; }
    .cad-reddit .cad-text { font-size:14px; line-height:1.45; letter-spacing:0; max-width:62em; padding:2px 0; }
    .cad-rd-more { display:inline-block; margin:12px 0 4px; font-size:12px; color:var(--rd-meta); border:1px solid var(--rd-tab-border); background:var(--rd-tab-bg); padding:3px 8px; border-radius:3px; }
    #cad__root .cad-rd-next { border:0; background:none; color:var(--link); font:inherit; font-size:12px; font-weight:700; cursor:pointer; padding:0; }
    #cad__root .cad-rd-next:hover { text-decoration:underline; }
    .cad-reddit .cad-pagesep { opacity:.7; margin:10px 0; font-size:10px; }
    .cad-reddit .cad-composer-box { border-radius:3px; box-shadow:none; }
    .cad-reddit .cad-send { border-radius:3px; background:var(--rd-head); color:var(--rd-head-fg); }
    @media (max-width:800px) {
        .cad-rd-wrap { flex-direction:column; }
        .cad-rd-side { width:100%; }
        .cad-rd-rank { width:22px; font-size:13px; }
        .cad-rd-votes { width:38px; }
    }

    /* lobste.rs. Exact palette and layout from linux-do-themes 0.2.3. */
    #cad__root.cad-lobsters { font-family:"helvetica neue",arial,"Liberation Sans","DejaVu Sans","PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei",sans-serif; font-size:16px; line-height:1.4; letter-spacing:0; }
    #cad__root.cad-lobsters.cad-light {
        --bg:#fefefe; --bg-input:#ffffff; --bg-side:#fefefe; --bg-elev:#f5f5f5;
        --text:#333333; --dim:#666666; --faint:#868686;
        --accent:#ac130d; --accent2:#ac130d; --border:#e2e2e2; --border-strong:#cccccc; --link:#1c59d1;
        --bullet:#ac130d; --green:#008000; --band:#fffcd7; --hover:rgba(0,0,0,.03);
        --card-bg:#ffffff; --user-bubble:#f5f5f5; --quote-bg:transparent; --side-w:0px;
        --lb-visited:#5f86d4; --lb-tag-bg:#fffcd7; --lb-tag-border:#d5d458; --lb-tag-fg:#434343; --lb-nav:#1c59d1; --lb-shape:#bbbbbb; --lb-user:#6081bd;
        color-scheme:light;
    }
    #cad__root.cad-lobsters.cad-dark {
        --bg:#0c0c0c; --bg-input:#141414; --bg-side:#0c0c0c; --bg-elev:#141414;
        --text:#dedede; --dim:#c7c7c7; --faint:#a0a0a0;
        --accent:#cf3631; --accent2:#cf3631; --border:#303030; --border-strong:#303030; --link:#8ab1ff;
        --bullet:#cf3631; --green:#2ab42a; --band:#3b320d; --hover:rgba(255,255,255,.04);
        --card-bg:#141414; --user-bubble:#141414; --quote-bg:transparent; --side-w:0px;
        --lb-visited:#4f8aff; --lb-tag-bg:#3b320d; --lb-tag-border:#665501; --lb-tag-fg:#dedede; --lb-nav:#8ab1ff; --lb-shape:#505050; --lb-user:#5070b1;
        color-scheme:dark;
    }
    .cad-lb-page { min-height:100%; background:var(--bg); color:var(--text); }
    .cad-lb-headwrap { flex-shrink:0; width:100%; background:var(--bg); border-bottom:1px solid var(--border); }
    .cad-lobsters .cad-topbar { height:auto; min-height:0; max-width:62rem; margin:0 auto; padding:.55rem .6rem; border-bottom:0; background:transparent; justify-content:flex-start; align-items:baseline; flex-wrap:wrap; gap:.3rem 1rem; font-weight:400; }
    .cad-lb-logo { display:inline-flex; align-items:center; justify-content:center; width:1.15rem; height:1.15rem; background:var(--accent); color:#fff; font:700 .85rem/1 Georgia,"Times New Roman",serif; text-decoration:none; flex-shrink:0; align-self:center; }
    .cad-lb-logo:hover { text-decoration:none; }
    .cad-lb-nav { display:flex; flex-wrap:wrap; align-items:baseline; gap:.25rem 1rem; flex:1; min-width:0; }
    .cad-lb-home { font-weight:700; font-size:1.35rem; color:var(--accent); letter-spacing:-.5px; text-decoration:none; }
    .cad-lb-home:hover { text-decoration:none; }
    #cad__root .cad-lb-board, #cad__root .cad-lb-tab { color:var(--link); text-decoration:none; font:inherit; font-size:.95rem; font-weight:400; background:none; border:0; padding:0; cursor:pointer; }
    #cad__root .cad-lb-board:hover, #cad__root .cad-lb-tab:hover { text-decoration:underline; }
    #cad__root .cad-lb-tab-on { color:var(--text); font-weight:700; }
    .cad-lb-hright { margin-left:auto; font-size:.85rem; display:inline-flex; gap:.7rem; align-items:baseline; flex-wrap:wrap; color:var(--faint); }
    .cad-lb-hright .cad-lb-me { font-weight:700; color:var(--lb-user); }
    #cad__root .cad-lb-hright .cad-login, #cad__root .cad-lb-hright .cad-stock { color:var(--link); font-size:.85rem; }
    .cad-lb-search input { width:9rem; font:inherit; font-size:12px; padding:2px 5px; border:1px solid var(--border-strong); background:var(--bg-input); color:var(--text); border-radius:2px; }
    .cad-lb-shell { max-width:62rem; margin:0 auto; padding:.8rem .6rem 2rem; }
    .cad-lb-subbar { display:flex; flex-wrap:wrap; align-items:center; gap:.2rem .15rem; margin:0 0 .6rem; padding-bottom:.45rem; border-bottom:1px solid var(--border); color:var(--faint); font-size:.8rem; line-height:1.7; }
    .cad-lb-sublabel { margin-right:.35em; }
    a.cad-lb-tag, span.cad-lb-tag { display:inline-block; background:var(--lb-tag-bg); border:1px solid var(--lb-tag-border); border-radius:3px; color:var(--lb-tag-fg); font-size:.7rem; line-height:1.2; font-weight:400; margin-left:.3rem; padding:0 .35em; text-decoration:none; white-space:nowrap; vertical-align:.1em; }
    a.cad-lb-tag:hover { text-decoration:underline; }
    .cad-lb-stories, .cad-lb-comments { list-style:none; margin:0; padding:0; }
    .cad-lb-story { display:flex; gap:.55rem; padding:.35rem 0; overflow-wrap:break-word; }
    .cad-lb-voters { width:2.3rem; flex:none; text-align:center; }
    .cad-lb-up { display:inline-flex; flex-direction:column; align-items:center; color:var(--faint); font-size:.8rem; line-height:1.2; text-decoration:none; }
    .cad-lb-up::before { content:""; display:block; width:0; height:0; margin:.28rem auto .1rem; border:5px solid transparent; border-top:0; border-bottom:7px solid var(--lb-shape); font-size:0; }
    .cad-lb-details { flex:1; min-width:0; }
    .cad-lb-link { display:inline; margin:0; font-size:1.1rem; font-weight:400; line-height:1.35; }
    .cad-lb-title { color:var(--link); text-decoration:none; font-size:1.1rem; font-weight:400; overflow-wrap:anywhere; }
    .cad-lb-title:hover { text-decoration:underline; }
    a.cad-lb-title:visited { color:var(--lb-visited); }
    .cad-lb-domain { color:var(--faint); font-style:normal; margin-left:.4rem; font-size:.8rem; }
    .cad-lb-byline { color:var(--faint); font-size:.8rem; margin-top:.1rem; }
    .cad-lb-byline a, #cad__root .cad-lb-byline button { color:var(--faint); text-decoration:none; background:none; border:0; padding:0; margin:0; font:inherit; cursor:pointer; }
    .cad-lb-byline a:hover, #cad__root .cad-lb-byline button:hover { text-decoration:underline; }
    #cad__root .cad-lb-byline .cad-lb-author { color:var(--lb-user); font-weight:400; }
    .cad-lb-sep { margin:0 .35em; }
    .cad-lb-storyhead { display:flex; gap:.55rem; padding:0 0 .2rem; }
    .cad-lb-storyhead .cad-lb-link, .cad-lb-storyhead .cad-lb-title { font-size:1.15rem; color:var(--link); font-weight:400; }
    .cad-lb-storytext { margin:.6rem 0 1rem; padding:.7rem 1.1rem; border:1px solid var(--border-strong); background:var(--card-bg); border-radius:3px; overflow-wrap:break-word; }
    .cad-lb-heading { margin:1rem 0 .6rem; padding-bottom:.3rem; border-bottom:1px solid var(--border); color:var(--text); font-size:1rem; font-weight:700; display:flex; align-items:baseline; gap:1rem; }
    #cad__root .cad-lb-create { display:inline-block; font:inherit; font-size:.85rem; font-weight:700; padding:3px 10px; border:1px solid var(--border-strong); background:transparent; color:var(--link); border-radius:3px; cursor:pointer; }
    #cad__root .cad-lb-create:hover { background:var(--hover); }
    .cad-lb-comment { display:block; margin-top:.35rem; position:relative; }
    .cad-lb-cbox { display:flex; gap:.4rem; padding:.3rem .6rem .35rem .2rem; border:1px solid var(--border); background:var(--card-bg); border-radius:3px; }
    .cad-lb-cbox .cad-lb-voters { width:1.6rem; }
    .cad-lb-cbox .cad-lb-up::before { margin-top:.2rem; }
    .cad-lb-cbody { flex:1; min-width:0; }
    .cad-lb-cacts { margin-top:.2rem; }
    .cad-lb-nested { margin-left:1.1rem; padding-left:.6rem; border-left:2px solid var(--border); list-style:none; }
    .cad-qref { font-size:.85em; margin:2px 0 4px; color:var(--faint); }
    .cad-lb-byline .cad-floor { color:var(--faint); font-weight:400; font-size:.8rem; background:none; border:0; padding:0; font-family:inherit; }
    .cad-lobsters .cad-text { font-size:16px; line-height:1.45; letter-spacing:0; overflow-wrap:break-word; padding:.15rem 0; }
    .cad-lobsters .cad-qline { border:0; border-left:3px solid var(--border-strong); border-radius:0; background:var(--hover); margin:.35em 0; padding:.25em .8em; color:var(--dim); font-style:normal; font-size:.95rem; line-height:1.45; }
    .cad-lobsters .cad-qhead { color:var(--faint); font-size:.8rem; font-weight:400; }
    .cad-lb-sort { margin:0 0 .5rem; font-size:.85rem; color:var(--faint); }
    #cad__root .cad-lb-sort button { border:0; background:none; padding:0; margin:0 .25rem; font:inherit; color:var(--link); cursor:pointer; }
    #cad__root .cad-lb-sort button:hover { text-decoration:underline; }
    #cad__root .cad-lb-sort button.cad-cur { font-weight:700; color:var(--text); text-decoration:none; }
    .cad-lb-more { display:flex; gap:1rem; padding:.6rem 2.85rem; font-size:.95rem; }
    #cad__root .cad-lb-more button { border:0; background:none; color:var(--link); font:inherit; cursor:pointer; padding:0; }
    #cad__root .cad-lb-more button:hover { text-decoration:underline; }
    .cad-lb-empty { color:var(--faint); padding:.6rem 0; }
    .cad-lobsters .cad-pagesep { opacity:.7; margin:10px 0; font-size:.75rem; }
    .cad-lobsters .cad-composer-box { border-radius:3px; box-shadow:none; }
    .cad-lobsters .cad-send { border-radius:3px; background:var(--accent); color:#fff; }
    @media (max-width:700px) {
        .cad-lb-hright .cad-lb-search { display:none; }
        .cad-lb-voters { width:1.8rem; }
        .cad-lb-nested { margin-left:.5rem; padding-left:.4rem; }
    }

    /* Layout fidelity shared with the linux.do rebuilt views: skipped off-screen rows. */
    .cad-rd-row, .cad-rd-comment, .cad-lb-story, .cad-lb-comment, .cad-hn-row, .cad-hn-com {
        content-visibility:auto; contain-intrinsic-size:auto 52px;
    }

    /* Hacker News. Exact palette and centered 85% beige sheet (with the orange
       bar INSIDE the sheet) from linux-do-themes 0.2.3. */
    #cad__root.cad-hn { font-family:Verdana,Geneva,"DejaVu Sans",Arial,"Liberation Sans","PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei",sans-serif; font-size:10pt; line-height:1.3; letter-spacing:0; }
    #cad__root.cad-hn.cad-light {
        --bg:#ffffff; --bg-input:#ffffff; --bg-side:#ffffff; --bg-elev:#f6f6ef;
        --text:#000000; --dim:#828282; --faint:#828282;
        --accent:#ff6600; --accent2:#cc5200; --border:#e0e0d6; --border-strong:#828282; --link:#000000;
        --bullet:#ff6600; --green:#2a7a2a; --band:#f6f6ef; --hover:#ffffaa;
        --card-bg:#f6f6ef; --user-bubble:#f6f6ef; --quote-bg:transparent; --side-w:0px;
        --hn-title:#000000; --hn-visited:#828282; --hn-meta:#828282; --hn-user:#828282; --hn-head:#ff6600; --hn-sheet:#f6f6ef;
        color-scheme:light;
    }
    #cad__root.cad-hn.cad-dark {
        --bg:#121211; --bg-input:#2a2a28; --bg-side:#121211; --bg-elev:#1d1d1b;
        --text:#dcdcdc; --dim:#b8b8b0; --faint:#b8b8b0;
        --accent:#ff6600; --accent2:#ff8533; --border:#33332f; --border-strong:#8a8a82; --link:#dcdcdc;
        --bullet:#ff6600; --green:#5cc45c; --band:#1d1d1b; --hover:#4d4500;
        --card-bg:#1d1d1b; --user-bubble:#1d1d1b; --quote-bg:transparent; --side-w:0px;
        --hn-title:#ececec; --hn-visited:#a8a8a0; --hn-meta:#b8b8b0; --hn-user:#c4c4bc; --hn-head:#cc5200; --hn-sheet:#1d1d1b;
        color-scheme:dark;
    }
    .cad-hn-page { min-height:100%; background:var(--bg); padding:0 0 16px; }
    .cad-hn-sheet { width:85%; max-width:1200px; margin:8px auto 0; background:var(--hn-sheet); }
    .cad-hn .cad-topbar { height:auto; min-height:0; padding:0; border-bottom:0; background:transparent; }
    .cad-hn-bar { flex-shrink:0; display:flex; align-items:center; flex-wrap:wrap; gap:2px 6px; background:var(--hn-head); color:#000; padding:2px 4px; font-size:10pt; }
    .cad-hn-logo { display:inline-block; width:20px; height:20px; margin:0 4px 0 1px; border:1px solid #fff; background:var(--accent); color:#fff !important; font-weight:700; text-align:center; line-height:18px; text-decoration:none; }
    .cad-hn-logo:hover { text-decoration:none; }
    .cad-hn-name { font-weight:700; margin-right:6px; }
    .cad-hn-name a, .cad-hn-bar .cad-hn-nav a, #cad__root .cad-hn-bar .cad-hn-submit, #cad__root .cad-hn-bar .cad-login, #cad__root .cad-hn-bar .cad-stock, .cad-hn-bar .cad-hn-me { color:#000; text-decoration:none; background:none; border:0; padding:0; font:inherit; cursor:pointer; }
    .cad-hn-bar .cad-hn-nav a:hover, #cad__root .cad-hn-bar .cad-hn-submit:hover, #cad__root .cad-hn-bar .cad-stock:hover, #cad__root .cad-hn-bar .cad-login:hover { text-decoration:underline; }
    .cad-hn-bar .cad-hn-nav { display:inline-flex; flex-wrap:wrap; align-items:center; gap:0; }
    .cad-hn-sep { margin:0 5px; }
    .cad-hn-bar .cad-hn-me { font-weight:400; }
    .cad-hn-right { margin-left:auto; padding-right:4px; font-size:10pt; display:inline-flex; align-items:center; gap:5px; }
    .cad-hn-subbar { padding:4px 8px 2px 54px; font-size:8pt; color:var(--hn-meta); line-height:1.6; }
    .cad-hn-subbar a { color:var(--hn-meta); text-decoration:none; }
    .cad-hn-subbar a:hover { text-decoration:underline; }
    .cad-hn-pagespace { height:10px; }
    .cad-hn-main { padding-bottom:12px; }
    .cad-hn-sort { padding:0 6px 6px 54px; font-size:8pt; color:var(--hn-meta); }
    #cad__root .cad-hn-sort button { border:0; background:none; padding:0; margin:0 .15rem; font:inherit; font-size:8pt; color:var(--link); cursor:pointer; }
    #cad__root .cad-hn-sort button:hover { text-decoration:underline; }
    #cad__root .cad-hn-sort button.cad-cur { font-weight:700; color:var(--text); }
    .cad-hn-row { position:relative; padding:2px 6px 2px 54px; margin-bottom:6px; }
    .cad-hn-rank { position:absolute; left:0; width:32px; text-align:right; color:var(--hn-meta); font-size:10pt; top:2px; }
    .cad-hn-vote { position:absolute; left:36px; top:6px; width:0; height:0; border:4.5px solid transparent; border-top:0; border-bottom:7.5px solid var(--hn-meta); }
    .cad-hn-title { color:var(--hn-title); text-decoration:none; font-size:10pt; overflow-wrap:anywhere; }
    .cad-hn-title:hover { text-decoration:underline; }
    a.cad-hn-title:visited { color:var(--hn-visited); }
    .cad-hn-site, .cad-hn-sub, .cad-hn-comhead { font-size:8pt; color:var(--hn-meta); }
    .cad-hn-sub { padding-top:1px; }
    .cad-hn-sub a, .cad-hn-comhead a, #cad__root .cad-hn-comhead button, #cad__root .cad-hn-sub button { color:var(--hn-meta); background:none; border:0; padding:0; font:inherit; font-size:8pt; cursor:pointer; text-decoration:none; }
    .cad-hn-sub a:hover, #cad__root .cad-hn-comhead button:hover, #cad__root .cad-hn-sub button:hover { text-decoration:underline; }
    .cad-hn-fat .cad-hn-row { margin-bottom:4px; }
    .cad-hn-fat .cad-hn-title { font-size:10pt; }
    .cad-hn-text { margin:8px 12px 8px 54px; font-size:10pt; }
    .cad-hn-addcom { margin:8px 0 14px 54px; }
    #cad__root .cad-hn-addbtn { background:none; border:1px solid var(--border-strong); padding:2px 10px; font:inherit; font-size:10pt; font-weight:700; color:var(--text); cursor:pointer; border-radius:0; }
    #cad__root .cad-hn-addbtn:hover { background:var(--hover); }
    .cad-hn-comrow { display:flex; align-items:flex-start; padding:6px 8px 0 6px; }
    .cad-hn-vcol { width:22px; flex:none; text-align:center; padding-top:3px; }
    .cad-hn-vcol .cad-hn-vote { position:static; display:inline-block; vertical-align:middle; }
    .cad-hn-cell { flex:1; min-width:0; }
    #cad__root .cad-hn-comhead .cad-hn-author, #cad__root .cad-hn-sub .cad-hn-author { color:var(--hn-user); font-weight:400; }
    .cad-hn-comhead .cad-floor { color:var(--hn-meta); font-size:8pt; }
    .cad-hn .cad-hn-text .cad-text, .cad-hn .cad-hn-cbody .cad-text { font-size:10pt; line-height:1.35; }
    .cad-hn-cbody { margin-top:2px; }
    .cad-hn-reply { font-size:8pt; margin:4px 0 6px; }
    #cad__root .cad-hn-reply button { background:none; border:0; padding:0; margin:0; font:inherit; font-size:8pt; color:var(--text); text-decoration:underline; cursor:pointer; }
    .cad-hn-more { padding:8px 6px 8px 54px; }
    #cad__root .cad-hn-more button { background:none; border:0; padding:0; font:inherit; color:var(--text); cursor:pointer; }
    #cad__root .cad-hn-more button:hover { text-decoration:underline; }
    .cad-hn-foot { border-top:2px solid var(--accent); margin:10px 0 0; padding:10px 0 14px; text-align:center; font-size:8pt; color:var(--hn-meta); }
    .cad-hn-search { margin-bottom:8px; font-size:10pt; color:var(--hn-meta); }
    .cad-hn-search input { font:inherit; font-size:10pt; padding:1px 3px; background:var(--bg-input); color:var(--text); border:1px solid var(--border-strong); border-radius:0; }
    .cad-hn .cad-qline { display:block; border:0; border-left:2px solid var(--border-strong); border-radius:0; background:transparent; margin:4px 0; padding:0 0 0 8px; color:var(--hn-meta); font-size:9pt; white-space:pre-wrap; }
    .cad-hn .cad-qhead { color:var(--hn-meta); font-size:8pt; font-weight:400; }
    .cad-hn .cad-composer-box { border-radius:0; box-shadow:none; }
    .cad-hn .cad-send { border-radius:0; background:var(--accent); color:#fff; }
    @media (max-width:760px) {
        .cad-hn-sheet { width:100%; margin-top:0; }
        .cad-hn-row, .cad-hn-sort, .cad-hn-subbar, .cad-hn-text, .cad-hn-addcom, .cad-hn-more, .cad-hn .cad-home-wrap { padding-left:44px; margin-left:0; }
        .cad-hn-rank { width:24px; }
        .cad-hn-vote { left:28px; }
    }

    #cad__chip { position:fixed; right:10px; bottom:10px; z-index:2147483646; font:12px/1.4 system-ui,sans-serif; color:CanvasText; }
    #cad__chip .cad-chip-btn { all:unset; box-sizing:border-box; cursor:pointer; padding:2px 8px; border-radius:10px; background:rgba(127,127,127,.16); color:CanvasText; opacity:.72; border:1px solid rgba(127,127,127,.35); }
    #cad__chip .cad-chip-btn:hover, #cad__chip .cad-chip-btn:focus-visible { opacity:1; }
    #cad__chip .cad-chip-panel { position:absolute; right:0; bottom:28px; min-width:210px; padding:6px; border-radius:6px; background:Canvas; color:CanvasText; border:1px solid rgba(127,127,127,.4); box-shadow:0 4px 16px rgba(0,0,0,.2); }
    #cad__chip .cad-chip-panel[hidden] { display:none; }
    #cad__chip .cad-chip-group + .cad-chip-group { border-top:1px solid rgba(127,127,127,.3); margin-top:4px; padding-top:6px; }
    #cad__chip .cad-chip-panel button { all:unset; box-sizing:border-box; display:block; width:100%; cursor:pointer; padding:3px 8px; border-radius:4px; }
    #cad__chip .cad-chip-panel button:hover, #cad__chip .cad-chip-panel button:focus-visible { background:rgba(127,127,127,.2); }
    #cad__chip .cad-chip-panel button[aria-checked="true"] { font-weight:700; }
    #cad__chip .cad-chip-panel button[aria-checked="true"]::before { content:"\\2713  "; }
    #cad__chip .cad-chip-hint { opacity:.7; padding:4px 8px 0; font-size:11px; }
    `;

    // NGA sends a board or thread through /misc/adpage_insert_*.html?<target>
    // before the real page. The disguise used to cover that interstitial, which
    // hides 「点此跳过广告」 and, because meta refresh is stripped below, also
    // cancels the timed skip. Follow the target when it stays on NGA; otherwise
    // leave the native page alone.
    // Board, thread, and the index picker are rebuilt. Everything else (nuke,
    // post form, favorites list, login, noti) stays on the stock page.
    function isRebuiltRoute(href) {
        try {
            const u = new URL(href || location.href, location.href);
            const p = (u.pathname || '').replace(/\/+$/, '') || '/';
            if (p === '/' || p === '/index.php' || p === '/index') return true;
            if (/\/(?:thread|read)\.php$/i.test(p)) {
                if (u.searchParams.get('favor') === '1') return false;
                return true;
            }
            return false;
        } catch (err) { return false; }
    }

    function disguiseShown() {
        return !!(store.on && isRebuiltRoute() && !isAdPage());
    }

    function isAdPage(href) {
        try {
            const u = new URL(href || location.href, 'https://bbs.nga.cn/');
            return /\/misc\/adpage/i.test(u.pathname);
        } catch (err) {
            return /\/misc\/adpage/i.test(String(href || ''));
        }
    }

    function adSkipTarget(href) {
        const raw = String(href || '');
        let target = '';
        const abs = raw.match(/\/misc\/adpage[^?#]*\?(?:\d+)?(https?:\/\/\S+)/i);
        if (abs) target = abs[1];
        else {
            const rel = raw.match(/\/misc\/adpage[^?#]*\?(?:\d+)?(\/[^\s#]+)/i);
            if (rel) {
                try { target = new URL(rel[1], raw).href; } catch (err) { target = ''; }
            }
        }
        if (!target) return '';
        try { target = decodeURIComponent(target); } catch (err) { /* already plain */ }
        try {
            const u = new URL(target);
            if (!/^https?:$/i.test(u.protocol)) return '';
            if (/\/misc\/adpage/i.test(u.pathname)) return '';
            if (!/(^|\.)(nga\.cn|ngabbs\.com|ngacn\.cc|178\.com)$/i.test(u.hostname)) return '';
            return u.href;
        } catch (err) { return ''; }
    }

    function skipAdInterstitial() {
        if (!isAdPage()) return false;
        const target = adSkipTarget(location.href);
        if (target && target !== location.href) {
            try { location.replace(target); } catch (err) { /* the native skip link stays on the page */ }
        }
        return true;
    }

    const adPage = skipAdInterstitial();

    let startupGuard = null;
    const injectStyle = () => {
        const add = () => {
            if (typeof GM_addStyle === 'function') GM_addStyle(css);
            else {
                const s = document.createElement('style');
                s.textContent = css;
                (document.head || document.documentElement).appendChild(s);
            }
        };
        if (document.head || document.documentElement) add();
        else {
            const obs = new MutationObserver(() => {
                if (document.head || document.documentElement) { obs.disconnect(); add(); }
            });
            obs.observe(document, { childList: true });
        }
    };
    if (!adPage) injectStyle();

    // Hide the forum as soon as <html> exists. Main already waits for documentElement
    // before observing; this keeps that guard and still drops the class if boot never paints an input.
    // Ad interstitials stay visible so the skip control is not covered.
    const armEarlyHide = () => {
        if (adPage || isAdPage() || !store.on || !document.documentElement) return;
        document.documentElement.classList.add('cad-on');
    };
    if (!TEST) {
        if (document.documentElement) armEarlyHide();
        else {
            const obs = new MutationObserver(() => {
                if (document.documentElement) { obs.disconnect(); armEarlyHide(); }
            });
            obs.observe(document, { childList: true });
        }
        if (store.on) {
            startupGuard = setTimeout(() => {
                if (!document.querySelector('#cad__root .cad-real') && document.documentElement)
                    document.documentElement.classList.remove('cad-on');
            }, 4000);
        }
    }

    const stripMetaRefresh = () => {
        const kill = () => document.querySelectorAll('meta[http-equiv="refresh" i]').forEach(m => m.remove());
        kill();
        if (document.readyState !== 'loading') return;
        const start = target => new MutationObserver((_, obs) => {
            kill();
            if (document.head) obs.disconnect();
        }).observe(target, { childList: true, subtree: true });
        if (document.documentElement) start(document.documentElement);
        else {
            const bootObs = new MutationObserver(() => {
                if (document.documentElement) { bootObs.disconnect(); start(document.documentElement); }
            });
            bootObs.observe(document, { childList: true });
        }
    };
    if (!adPage && !isAdPage()) stripMetaRefresh();

    const vendored = (() => {
        const exports = {};
        const module = { exports };
        // Private CommonJS scope: do not publish preact/htm on the page and do not take the page AMD loader.
!function(n,l){"object"==typeof exports&&"undefined"!=typeof module?l(exports):"function"==typeof define&&define.amd?define(["exports"],l):l((n||self).preact={})}(this,function(n){var l,t,u,i,o,e,r,f,c,s,h,a,p=65536,v=1<<17,d={},y=[],w=/acit|ex(?:s|g|n|p|$)|rph|grid|ows|mnc|ntw|ine[ch]|zoo|^ord|itera/i,_=Array.isArray;function g(n,l){for(var t in l)n[t]=l[t];return n}function b(n){n&&n.parentNode&&n.parentNode.removeChild(n)}function m(n,t,u){var i,o,e,r={};for(e in t)"key"==e?i=t[e]:"ref"==e?o=t[e]:r[e]=t[e];if(arguments.length>2&&(r.children=arguments.length>3?l.call(arguments,2):u),"function"==typeof n&&null!=n.defaultProps)for(e in n.defaultProps)void 0===r[e]&&(r[e]=n.defaultProps[e]);return k(n,r,i,o,null)}function k(n,l,i,o,e){var r={type:n,props:l,key:i,ref:o,__k:null,__:null,__b:0,__e:null,__d:void 0,__c:null,constructor:void 0,__v:null==e?++u:e,__i:-1,__u:0};return null==e&&null!=t.vnode&&t.vnode(r),r}function x(n){return n.children}function S(n,l){this.props=n,this.context=l}function C(n,l){if(null==l)return n.__?C(n.__,n.__i+1):null;for(var t;l<n.__k.length;l++)if(null!=(t=n.__k[l])&&null!=t.__e)return t.__e;return"function"==typeof n.type?C(n):null}function M(n){var l,t;if(null!=(n=n.__)&&null!=n.__c){for(n.__e=n.__c.base=null,l=0;l<n.__k.length;l++)if(null!=(t=n.__k[l])&&null!=t.__e){n.__e=n.__c.base=t.__e;break}return M(n)}}function P(n){(!n.__d&&(n.__d=!0)&&o.push(n)&&!T.__r++||e!==t.debounceRendering)&&((e=t.debounceRendering)||r)(T)}function T(){var n,l,u,i,e,r,c,s;for(o.sort(f);n=o.shift();)n.__d&&(l=o.length,i=void 0,r=(e=(u=n).__v).__e,c=[],s=[],u.__P&&((i=g({},e)).__v=e.__v+1,t.vnode&&t.vnode(i),O(u.__P,i,e,u.__n,u.__P.namespaceURI,32&e.__u?[r]:null,c,null==r?C(e):r,!!(32&e.__u),s),i.__v=e.__v,i.__.__k[i.__i]=i,z(c,i,s),i.__e!=r&&M(i)),o.length>l&&o.sort(f));T.__r=0}function $(n,l,t,u,i,o,e,r,f,c,s){var h,a,v,w,_,g=u&&u.__k||y,b=l.length;for(t.__d=f,I(t,l,g),f=t.__d,h=0;h<b;h++)null!=(v=t.__k[h])&&(a=-1===v.__i?d:g[v.__i]||d,v.__i=h,O(n,v,a,i,o,e,r,f,c,s),w=v.__e,v.ref&&a.ref!=v.ref&&(a.ref&&V(a.ref,null,v),s.push(v.ref,v.__c||w,v)),null==_&&null!=w&&(_=w),v.__u&p||a.__k===v.__k?f=H(v,f,n):"function"==typeof v.type&&void 0!==v.__d?f=v.__d:w&&(f=w.nextSibling),v.__d=void 0,v.__u&=-196609);t.__d=f,t.__e=_}function I(n,l,t){var u,i,o,e,r,f=l.length,c=t.length,s=c,h=0;for(n.__k=[],u=0;u<f;u++)null!=(i=l[u])&&"boolean"!=typeof i&&"function"!=typeof i?(e=u+h,(i=n.__k[u]="string"==typeof i||"number"==typeof i||"bigint"==typeof i||i.constructor==String?k(null,i,null,null,null):_(i)?k(x,{children:i},null,null,null):void 0===i.constructor&&i.__b>0?k(i.type,i.props,i.key,i.ref?i.ref:null,i.__v):i).__=n,i.__b=n.__b+1,o=null,-1!==(r=i.__i=L(i,t,e,s))&&(s--,(o=t[r])&&(o.__u|=v)),null==o||null===o.__v?(-1==r&&h--,"function"!=typeof i.type&&(i.__u|=p)):r!==e&&(r==e-1?h--:r==e+1?h++:(r>e?h--:h++,i.__u|=p))):i=n.__k[u]=null;if(s)for(u=0;u<c;u++)null!=(o=t[u])&&0==(o.__u&v)&&(o.__e==n.__d&&(n.__d=C(o)),q(o,o))}function H(n,l,t){var u,i;if("function"==typeof n.type){for(u=n.__k,i=0;u&&i<u.length;i++)u[i]&&(u[i].__=n,l=H(u[i],l,t));return l}n.__e!=l&&(l&&n.type&&!t.contains(l)&&(l=C(n)),t.insertBefore(n.__e,l||null),l=n.__e);do{l=l&&l.nextSibling}while(null!=l&&8===l.nodeType);return l}function L(n,l,t,u){var i=n.key,o=n.type,e=t-1,r=t+1,f=l[t];if(null===f||f&&i==f.key&&o===f.type&&0==(f.__u&v))return t;if(u>(null!=f&&0==(f.__u&v)?1:0))for(;e>=0||r<l.length;){if(e>=0){if((f=l[e])&&0==(f.__u&v)&&i==f.key&&o===f.type)return e;e--}if(r<l.length){if((f=l[r])&&0==(f.__u&v)&&i==f.key&&o===f.type)return r;r++}}return-1}function j(n,l,t){"-"===l[0]?n.setProperty(l,null==t?"":t):n[l]=null==t?"":"number"!=typeof t||w.test(l)?t:t+"px"}function A(n,l,t,u,i){var o;n:if("style"===l)if("string"==typeof t)n.style.cssText=t;else{if("string"==typeof u&&(n.style.cssText=u=""),u)for(l in u)t&&l in t||j(n.style,l,"");if(t)for(l in t)u&&t[l]===u[l]||j(n.style,l,t[l])}else if("o"===l[0]&&"n"===l[1])o=l!==(l=l.replace(/(PointerCapture)$|Capture$/i,"$1")),l=l.toLowerCase()in n||"onFocusOut"===l||"onFocusIn"===l?l.toLowerCase().slice(2):l.slice(2),n.l||(n.l={}),n.l[l+o]=t,t?u?t.t=u.t:(t.t=c,n.addEventListener(l,o?h:s,o)):n.removeEventListener(l,o?h:s,o);else{if("http://www.w3.org/2000/svg"==i)l=l.replace(/xlink(H|:h)/,"h").replace(/sName$/,"s");else if("width"!=l&&"height"!=l&&"href"!=l&&"list"!=l&&"form"!=l&&"tabIndex"!=l&&"download"!=l&&"rowSpan"!=l&&"colSpan"!=l&&"role"!=l&&"popover"!=l&&l in n)try{n[l]=null==t?"":t;break n}catch(n){}"function"==typeof t||(null==t||!1===t&&"-"!==l[4]?n.removeAttribute(l):n.setAttribute(l,"popover"==l&&1==t?"":t))}}function F(n){return function(l){if(this.l){var u=this.l[l.type+n];if(null==l.u)l.u=c++;else if(l.u<u.t)return;return u(t.event?t.event(l):l)}}}function O(n,l,u,i,o,e,r,f,c,s){var h,a,p,v,d,y,w,b,m,k,C,M,P,T,I,H,L=l.type;if(void 0!==l.constructor)return null;128&u.__u&&(c=!!(32&u.__u),e=[f=l.__e=u.__e]),(h=t.__b)&&h(l);n:if("function"==typeof L)try{if(b=l.props,m="prototype"in L&&L.prototype.render,k=(h=L.contextType)&&i[h.__c],C=h?k?k.props.value:h.__:i,u.__c?w=(a=l.__c=u.__c).__=a.__E:(m?l.__c=a=new L(b,C):(l.__c=a=new S(b,C),a.constructor=L,a.render=B),k&&k.sub(a),a.props=b,a.state||(a.state={}),a.context=C,a.__n=i,p=a.__d=!0,a.__h=[],a._sb=[]),m&&null==a.__s&&(a.__s=a.state),m&&null!=L.getDerivedStateFromProps&&(a.__s==a.state&&(a.__s=g({},a.__s)),g(a.__s,L.getDerivedStateFromProps(b,a.__s))),v=a.props,d=a.state,a.__v=l,p)m&&null==L.getDerivedStateFromProps&&null!=a.componentWillMount&&a.componentWillMount(),m&&null!=a.componentDidMount&&a.__h.push(a.componentDidMount);else{if(m&&null==L.getDerivedStateFromProps&&b!==v&&null!=a.componentWillReceiveProps&&a.componentWillReceiveProps(b,C),!a.__e&&(null!=a.shouldComponentUpdate&&!1===a.shouldComponentUpdate(b,a.__s,C)||l.__v===u.__v)){for(l.__v!==u.__v&&(a.props=b,a.state=a.__s,a.__d=!1),l.__e=u.__e,l.__k=u.__k,l.__k.some(function(n){n&&(n.__=l)}),M=0;M<a._sb.length;M++)a.__h.push(a._sb[M]);a._sb=[],a.__h.length&&r.push(a);break n}null!=a.componentWillUpdate&&a.componentWillUpdate(b,a.__s,C),m&&null!=a.componentDidUpdate&&a.__h.push(function(){a.componentDidUpdate(v,d,y)})}if(a.context=C,a.props=b,a.__P=n,a.__e=!1,P=t.__r,T=0,m){for(a.state=a.__s,a.__d=!1,P&&P(l),h=a.render(a.props,a.state,a.context),I=0;I<a._sb.length;I++)a.__h.push(a._sb[I]);a._sb=[]}else do{a.__d=!1,P&&P(l),h=a.render(a.props,a.state,a.context),a.state=a.__s}while(a.__d&&++T<25);a.state=a.__s,null!=a.getChildContext&&(i=g(g({},i),a.getChildContext())),m&&!p&&null!=a.getSnapshotBeforeUpdate&&(y=a.getSnapshotBeforeUpdate(v,d)),$(n,_(H=null!=h&&h.type===x&&null==h.key?h.props.children:h)?H:[H],l,u,i,o,e,r,f,c,s),a.base=l.__e,l.__u&=-161,a.__h.length&&r.push(a),w&&(a.__E=a.__=null)}catch(n){if(l.__v=null,c||null!=e){for(l.__u|=c?160:128;f&&8===f.nodeType&&f.nextSibling;)f=f.nextSibling;e[e.indexOf(f)]=null,l.__e=f}else l.__e=u.__e,l.__k=u.__k;t.__e(n,l,u)}else null==e&&l.__v===u.__v?(l.__k=u.__k,l.__e=u.__e):l.__e=N(u.__e,l,u,i,o,e,r,c,s);(h=t.diffed)&&h(l)}function z(n,l,u){l.__d=void 0;for(var i=0;i<u.length;i++)V(u[i],u[++i],u[++i]);t.__c&&t.__c(l,n),n.some(function(l){try{n=l.__h,l.__h=[],n.some(function(n){n.call(l)})}catch(n){t.__e(n,l.__v)}})}function N(n,u,i,o,e,r,f,c,s){var h,a,p,v,y,w,g,m=i.props,k=u.props,x=u.type;if("svg"===x?e="http://www.w3.org/2000/svg":"math"===x?e="http://www.w3.org/1998/Math/MathML":e||(e="http://www.w3.org/1999/xhtml"),null!=r)for(h=0;h<r.length;h++)if((y=r[h])&&"setAttribute"in y==!!x&&(x?y.localName===x:3===y.nodeType)){n=y,r[h]=null;break}if(null==n){if(null===x)return document.createTextNode(k);n=document.createElementNS(e,x,k.is&&k),c&&(t.__m&&t.__m(u,r),c=!1),r=null}if(null===x)m===k||c&&n.data===k||(n.data=k);else{if(r=r&&l.call(n.childNodes),m=i.props||d,!c&&null!=r)for(m={},h=0;h<n.attributes.length;h++)m[(y=n.attributes[h]).name]=y.value;for(h in m)if(y=m[h],"children"==h);else if("dangerouslySetInnerHTML"==h)p=y;else if(!(h in k)){if("value"==h&&"defaultValue"in k||"checked"==h&&"defaultChecked"in k)continue;A(n,h,null,y,e)}for(h in k)y=k[h],"children"==h?v=y:"dangerouslySetInnerHTML"==h?a=y:"value"==h?w=y:"checked"==h?g=y:c&&"function"!=typeof y||m[h]===y||A(n,h,y,m[h],e);if(a)c||p&&(a.__html===p.__html||a.__html===n.innerHTML)||(n.innerHTML=a.__html),u.__k=[];else if(p&&(n.innerHTML=""),$(n,_(v)?v:[v],u,i,o,"foreignObject"===x?"http://www.w3.org/1999/xhtml":e,r,f,r?r[0]:i.__k&&C(i,0),c,s),null!=r)for(h=r.length;h--;)b(r[h]);c||(h="value","progress"===x&&null==w?n.removeAttribute("value"):void 0!==w&&(w!==n[h]||"progress"===x&&!w||"option"===x&&w!==m[h])&&A(n,h,w,m[h],e),h="checked",void 0!==g&&g!==n[h]&&A(n,h,g,m[h],e))}return n}function V(n,l,u){try{if("function"==typeof n){var i="function"==typeof n.__u;i&&n.__u(),i&&null==l||(n.__u=n(l))}else n.current=l}catch(n){t.__e(n,u)}}function q(n,l,u){var i,o;if(t.unmount&&t.unmount(n),(i=n.ref)&&(i.current&&i.current!==n.__e||V(i,null,l)),null!=(i=n.__c)){if(i.componentWillUnmount)try{i.componentWillUnmount()}catch(n){t.__e(n,l)}i.base=i.__P=null}if(i=n.__k)for(o=0;o<i.length;o++)i[o]&&q(i[o],l,u||"function"!=typeof n.type);u||b(n.__e),n.__c=n.__=n.__e=n.__d=void 0}function B(n,l,t){return this.constructor(n,t)}function D(n,u,i){var o,e,r,f;t.__&&t.__(n,u),e=(o="function"==typeof i)?null:i&&i.__k||u.__k,r=[],f=[],O(u,n=(!o&&i||u).__k=m(x,null,[n]),e||d,d,u.namespaceURI,!o&&i?[i]:e?null:u.firstChild?l.call(u.childNodes):null,r,!o&&i?i:e?e.__e:u.firstChild,o,f),z(r,n,f)}l=y.slice,t={__e:function(n,l,t,u){for(var i,o,e;l=l.__;)if((i=l.__c)&&!i.__)try{if((o=i.constructor)&&null!=o.getDerivedStateFromError&&(i.setState(o.getDerivedStateFromError(n)),e=i.__d),null!=i.componentDidCatch&&(i.componentDidCatch(n,u||{}),e=i.__d),e)return i.__E=i}catch(l){n=l}throw n}},u=0,i=function(n){return null!=n&&null==n.constructor},S.prototype.setState=function(n,l){var t;t=null!=this.__s&&this.__s!==this.state?this.__s:this.__s=g({},this.state),"function"==typeof n&&(n=n(g({},t),this.props)),n&&g(t,n),null!=n&&this.__v&&(l&&this._sb.push(l),P(this))},S.prototype.forceUpdate=function(n){this.__v&&(this.__e=!0,n&&this.__h.push(n),P(this))},S.prototype.render=x,o=[],r="function"==typeof Promise?Promise.prototype.then.bind(Promise.resolve()):setTimeout,f=function(n,l){return n.__v.__b-l.__v.__b},T.__r=0,c=0,s=F(!1),h=F(!0),a=0,n.Component=S,n.Fragment=x,n.cloneElement=function(n,t,u){var i,o,e,r,f=g({},n.props);for(e in n.type&&n.type.defaultProps&&(r=n.type.defaultProps),t)"key"==e?i=t[e]:"ref"==e?o=t[e]:f[e]=void 0===t[e]&&void 0!==r?r[e]:t[e];return arguments.length>2&&(f.children=arguments.length>3?l.call(arguments,2):u),k(n.type,f,i||n.key,o||n.ref,null)},n.createContext=function(n,l){var t={__c:l="__cC"+a++,__:n,Consumer:function(n,l){return n.children(l)},Provider:function(n){var t,u;return this.getChildContext||(t=new Set,(u={})[l]=this,this.getChildContext=function(){return u},this.componentWillUnmount=function(){t=null},this.shouldComponentUpdate=function(n){this.props.value!==n.value&&t.forEach(function(n){n.__e=!0,P(n)})},this.sub=function(n){t.add(n);var l=n.componentWillUnmount;n.componentWillUnmount=function(){t&&t.delete(n),l&&l.call(n)}}),n.children}};return t.Provider.__=t.Consumer.contextType=t},n.createElement=m,n.createRef=function(){return{current:null}},n.h=m,n.hydrate=function n(l,t){D(l,t,n)},n.isValidElement=i,n.options=t,n.render=D,n.toChildArray=function n(l,t){return t=t||[],null==l||"boolean"==typeof l||(_(l)?l.some(function(l){n(l,t)}):t.push(l)),t}});
        const preact = module.exports;
        //# sourceMappingURL=preact.umd.js.map
        !function(n,e){"object"==typeof exports&&"undefined"!=typeof module?module.exports=e():"function"==typeof define&&define.amd?define(e):(n||self).htm=e()}(this,function(){var n=function(e,t,u,s){var r;t[0]=0;for(var p=1;p<t.length;p++){var h=t[p++],o=t[p]?(t[0]|=h?1:2,u[t[p++]]):t[++p];3===h?s[0]=o:4===h?s[1]=Object.assign(s[1]||{},o):5===h?(s[1]=s[1]||{})[t[++p]]=o:6===h?s[1][t[++p]]+=o+"":h?(r=e.apply(o,n(e,o,u,["",null])),s.push(r),o[0]?t[0]|=2:(t[p-2]=0,t[p]=r)):s.push(o)}return s},e=new Map;return function(t){var u=e.get(this);return u||(u=new Map,e.set(this,u)),(u=n(this,u.get(t)||(u.set(t,u=function(n){for(var e,t,u=1,s="",r="",p=[0],h=function(n){1===u&&(n||(s=s.replace(/^\s*\n\s*|\s*\n\s*$/g,"")))?p.push(0,n,s):3===u&&(n||s)?(p.push(3,n,s),u=2):2===u&&"..."===s&&n?p.push(4,n,0):2===u&&s&&!n?p.push(5,0,!0,s):u>=5&&((s||!n&&5===u)&&(p.push(u,0,s,t),u=6),n&&(p.push(u,n,0,t),u=6)),s=""},o=0;o<n.length;o++){o&&(1===u&&h(),h(o));for(var f=0;f<n[o].length;f++)e=n[o][f],1===u?"<"===e?(h(),p=[p],u=3):s+=e:4===u?"--"===s&&">"===e?(u=1,s=""):s=e+s[0]:r?e===r?r="":s+=e:'"'===e||"'"===e?r=e:">"===e?(h(),u=1):u&&("="===e?(u=5,t=s,s=""):"/"===e&&(u<5||">"===n[o][f+1])?(h(),3===u&&(p=p[0]),u=p,(p=p[0]).push(2,0,u),u=0):" "===e||"\t"===e||"\n"===e||"\r"===e?(h(),u=2):s+=e),3===u&&"!--"===s&&(u=4,p=p[0])}return h(),p}(t)),u),arguments,[])).length>1?u:u[0]}});

        return { preact, htm: module.exports };
    })();

    /* ================= runtime ================= */
    let root, bodyEl;
    let inputEl = null;
    let lastSig = '';
    let lastData = null;
    let dataHref = '';
    let typed = '';
    let focused = false;
    let covered = false;
    let coverFocus = false;
    let sideOpen = false;
    let homeForced = false;
    let homeQuery = '';
    let homeWaitSince = 0;
    let homeFocused = false;
    let gTs = 0;
    let autoPageLoading = false;
    let autoPageError = false;
    let autoHoldUntil = 0;
    let autoHoldTimer = null;
    let viewerSeen;
    let synced = null;
    const collapsedFloors = new Set();
    let nextPageUrl = null;
    let nextPageGuessed = false; // true when nextPageUrl was synthesised as page+1, not read from a pager link
    let loadedPages = new Set();
    let inflightPages = new Set();
    let opUidSticky = '';
    let opUidTid = '';
    let opNextNo = null;
    let opEnd = false;
    let locRenderTimer = null;
    let pageRequest = null;
    let sourceDirty = false;
    let sourceTimer = null;
    let pendingCount = '';
    let panel = null;
    let pendingReply = null;
    let composeText = '';
    let imeGuardUntil = 0;
    const expandedPosts = new Set();
    const revealedImages = new Set();
    const cmdHistory = [];
    let histIdx = -1;
    let slashIndex = 0;
    let suppressToggleChar = false;
    let openedAt = 0;
    const locMap = {};
    let boards = GM_getValue('cad_boards', []);
    let savedThreads = GM_getValue('cad_threads', []);
    const locCache = GM_getValue('cad_loc_cache', {});
    const nameCache = GM_getValue('cad_name_cache', {});
    const nameSources = Object.create(null);
    const FAVOR_CACHE_VER = 2;
    function titleLooksGarbled(t) {
        const s = String(t || '');
        if (!s) return false;
        // UTF-8 decode of GBK Chinese leaves U+FFFD, and 录 (GBK C2 BC) becomes U+00BC (¼).
        if (/\uFFFD/.test(s)) return true;
        if (/\u00BC/.test(s) && !/[\u4e00-\u9fff]/.test(s)) return true;
        return false;
    }
    function favorTopicsOk(topics) {
        return Array.isArray(topics) && !topics.some(t => t && titleLooksGarbled(t.title));
    }
    function readFavorCache() {
        const raw = GM_getValue('cad_fav_cache', null);
        if (!raw || typeof raw !== 'object') return { at: 0, topics: [], v: FAVOR_CACHE_VER };
        const topics = Array.isArray(raw.topics) ? raw.topics : [];
        if (!favorTopicsOk(topics)) return { at: 0, topics: [], v: FAVOR_CACHE_VER };
        return { at: raw.at || 0, topics, v: raw.v || FAVOR_CACHE_VER };
    }
    let favorCache = readFavorCache();
    let favorPending = false;
    let realTitle = '';
    let origIcon = null;
    let lastHref = '';

    /* ================= text and keys ================= */
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const line = (s, cls) => `<div class="cad-line${cls ? ' ' + cls : ''}">${s}</div>`;
    const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

    function noteCompositionEnd() { imeGuardUntil = Date.now() + 120; }

    // IME composition reports keyCode 229 / isComposing. A following Enter can also
    // arrive just after compositionend and would otherwise run the command or toggle.
    function isImeArtifact(e) {
        if (!e) return false;
        if (e.isComposing || e.keyCode === 229) return true;
        if (Date.now() >= imeGuardUntil) return false;
        return e.key === 'Enter' || e.key === '`' || e.code === 'Backquote';
    }

    function parseToggleSpec(spec) {
        const mods = { ctrl: false, alt: false, shift: false, meta: false };
        let key = '';
        String(spec || '').toLowerCase().split('+').map(s => s.trim()).filter(Boolean).forEach(part => {
            if (part === 'ctrl' || part === 'control') mods.ctrl = true;
            else if (part === 'alt' || part === 'option') mods.alt = true;
            else if (part === 'shift') mods.shift = true;
            else if (part === 'meta' || part === 'cmd' || part === 'command') mods.meta = true;
            else key = part;
        });
        return { mods, key };
    }

    function isToggleEvent(e) {
        if (!e || isImeArtifact(e)) return false;
        const spec = parseToggleSpec(store.toggleKey || '`');
        if (!spec.key) return false;
        if (!!e.ctrlKey !== spec.mods.ctrl) return false;
        if (!!e.altKey !== spec.mods.alt) return false;
        if (!!e.metaKey !== spec.mods.meta) return false;
        if (spec.mods.shift && !e.shiftKey) return false;
        if (spec.key === '`' || spec.key === 'backquote') {
            if (e.shiftKey) return false;
            if (e.key === '`') return true;
            // Layouts that have not produced a character yet. Never the IME "Process" key.
            return e.code === 'Backquote' && (e.key === 'Unidentified' || e.key === 'Dead');
        }
        return String(e.key || '').toLowerCase() === spec.key;
    }

    function isEditableTarget(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.isContentEditable) return true;
        const attr = el.getAttribute && el.getAttribute('contenteditable');
        if (attr != null && /^(true|plaintext-only)?$/i.test(attr)) return true;
        const tag = el.tagName;
        if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
        if (tag === 'INPUT') {
            const type = (el.type || 'text').toLowerCase();
            return !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'image', 'range', 'color'].includes(type);
        }
        return !!(el.closest && el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]'));
    }

    function normalizeCommand(raw) {
        let cmd = String(raw || '').trim().replace(/^:\s*/, '');
        cmd = cmd.replace(/^\/+/, '');
        return cmd.trim();
    }

    /* ================= page identity ================= */
    function fidFromHref(href) {
        const m = String(href || '').match(/[?&]fid=(-?\d+)/i);
        return m ? m[1] : '';
    }

    function pageFid(doc) {
        doc = doc || document;
        // The index page has no current board: the last-link fallback below
        // would otherwise promote a nav link into the sidebar as "current".
        if (doc === document && isIndexPage()) return '';
        // A DOMParser document inherits the live page URL as baseURI, so only the live
        // document may take its fid from the address bar. Other documents use their own fields.
        if (doc === document) {
            const fromUrl = fidFromHref(location.href);
            if (fromUrl) return fromUrl;
        }
        const hidden = doc.querySelector('input[name="fid"]');
        if (hidden && /^-?\d+$/.test(hidden.value || '')) return hidden.value;
        const nav = [...doc.querySelectorAll('#m_nav a[href*="fid="], a.nav_link[href*="fid="], .nav_link[href*="fid="], #breadcrumbs a[href*="fid="], .crumbs a[href*="fid="]')];
        for (let i = nav.length - 1; i >= 0; i--) {
            const fid = fidFromHref(nav[i].getAttribute('href'));
            if (fid) return fid;
        }
        const any = [...doc.querySelectorAll('a[href*="fid="]')];
        for (let i = any.length - 1; i >= 0; i--) {
            const fid = fidFromHref(any[i].getAttribute('href'));
            if (fid) return fid;
        }
        return '';
    }

    function tidyName(s) {
        let t = String(s || '').replace(/\u00a0/g, ' ').replace(/[\u200b\u200c\u200d]/g, '').replace(/\s+/g, ' ').trim();
        // NGA sometimes letter-spaces a board name with regular spaces or nbsp ("网 事 杂 谈").
        if (/^([\u4e00-\u9fff]\s+)+[\u4e00-\u9fff]$/.test(t)) t = t.replace(/\s+/g, '');
        return t;
    }

    function pageBoardName(doc) {
        doc = doc || document;
        const fid = pageFid(doc);
        if (!fid) return '';
        const bad = /^(后页|前页|发表新帖|精华区|下一页|上一页|首页|尾页|[\d\s.]+)$/;
        const links = [...doc.querySelectorAll('#m_nav a[href*="fid="], .nav_link[href*="fid="], #breadcrumbs a[href*="fid="], .crumbs a[href*="fid="], a[href*="fid="]')];
        const named = links.filter(a => {
            if (fidFromHref(a.getAttribute('href')) !== fid) return false;
            const n = tidyName(a.textContent);
            return n && !bad.test(n) && !/recommend=|order_by=|page=/.test(a.getAttribute('href') || '');
        });
        const hit = named.find(a => a.closest && a.closest('#m_nav, .nav, #breadcrumbs, .crumbs')) || named[named.length - 1] || named[0];
        if (hit) return tidyName(hit.textContent);
        const fromData = forumDataNames(doc).find(b => String(b.fid) === String(fid));
        if (fromData) {
            const label = cleanBoardLabel(fromData.name);
            if (label) return label;
        }
        // A board listing's document.title is "板名 NGA玩家社区". A thread
        // page's title is the post title, so it is not used here.
        if (doc.querySelector('#m_threads')) {
            const fromTitle = cleanTitle((doc.querySelector('title') && doc.querySelector('title').textContent) || (doc === document ? document.title : ''));
            if (fromTitle && !isFidLabel(fromTitle, fid) && !/^(board|NGA)$/i.test(fromTitle)) return fromTitle;
        }
        return knownBoardName(fid);
    }

    function pageHomeHref(doc) {
        doc = doc || document;
        const pick = sel => {
            const a = doc.querySelector(sel);
            if (!a) return '';
            const href = a.getAttribute('href') || '';
            if (!href || /^javascript:/i.test(href)) return '';
            return href;
        };
        const direct = pick('#m_nav a.nav_root[href]') || pick('#m_nav a[href="/"]') || pick('#m_nav a[href="/index.php"]') || pick('#m_nav a[href="index.php"]') || pick('.nav a.nav_root[href]');
        if (direct) return direct;
        for (const a of doc.querySelectorAll('#m_nav a[href], .nav a[href]')) {
            const href = a.getAttribute('href') || '';
            if (!href || /^javascript:/i.test(href) || /[?&](?:fid|tid|stid)=/.test(href)) continue;
            const name = tidyName(a.textContent);
            if (href === '/' || href === '/index' || /(?:^|\/)index\.php$/.test(href) || /^(NGA|首页)$/i.test(name)) return href;
        }
        return '/';
    }

    function cleanBoardHref(href) {
        const h = String(href || '');
        if (!h || /^javascript:/i.test(h) || /post\.php/i.test(h)) return '';
        if (/recommend=|order_by=|page=|favor=|key=|authorid=|content=/.test(h) && !/[?&]ff=/.test(h)) return '';
        if (/[?&]stid=(?:&|$)/i.test(h) && !/[?&]fid=/.test(h)) return '';
        return h;
    }

    function boardLinkKey(href) {
        const h = String(href || '');
        const stid = (h.match(/[?&]stid=(\d+)/i) || [])[1] || '';
        const fid = fidFromHref(h);
        if (stid) return 'stid:' + stid;
        if (fid) return 'fid:' + fid;
        return '';
    }

    function pageBoardHref(doc) {
        doc = doc || document;
        const fid = pageFid(doc);
        const links = [...doc.querySelectorAll('#m_nav a[href*="fid="], #m_nav a[href*="stid="], a.nav_link[href*="fid="], a.nav_link[href*="stid="], #breadcrumbs a[href*="fid="], .crumbs a[href*="fid="]')];
        if (fid) {
            const hit = links.find(a => fidFromHref(a.getAttribute('href')) === fid && cleanBoardHref(a.getAttribute('href')));
            if (hit) return hit.getAttribute('href');
        }
        for (let i = links.length - 1; i >= 0; i--) {
            const href = cleanBoardHref(links[i].getAttribute('href'));
            if (href && /thread\.php/i.test(href)) return href;
        }
        if (fid) return '/thread.php?fid=' + encodeURIComponent(fid);
        return '';
    }

    function pageSubBoards(doc) {
        doc = doc || document;
        const roots = [...doc.querySelectorAll('#sub_forums_c, #more_sub_forums_c, [id="sub_forums"], [id="sub_forums_c"], [id="more_sub_forums_c"], .subforum')];
        const out = [];
        const seen = new Set();
        const curKey = boardLinkKey(pageBoardHref(doc)) || (pageFid(doc) ? 'fid:' + pageFid(doc) : '');
        roots.forEach(root => {
            [...root.querySelectorAll('a[href*="fid="], a[href*="stid="]')].forEach(a => {
                const href = cleanBoardHref(a.getAttribute('href'));
                if (!href || !/thread\.php/i.test(href)) return;
                const stid = (href.match(/[?&]stid=(\d+)/i) || [])[1] || '';
                const fid = fidFromHref(href);
                if (!stid && !fid) return;
                const key = stid ? 'stid:' + stid : 'fid:' + fid;
                if (seen.has(key) || (curKey && key === curKey)) return;
                const name = tidyName(a.textContent);
                if (!name || JUNK_BOARD_NAME.test(name) || /^\d+$/.test(name) || /^https?:/i.test(name)) return;
                seen.add(key);
                out.push({ href, name, fid, stid });
            });
        });
        return out;
    }

    function curTid() {
        return (location.href.match(/tid=(\d+)/) || [])[1] || '';
    }

    function curPageNo() {
        try { return Math.max(1, parseInt(new URL(location.href).searchParams.get('page') || '1', 10) || 1); }
        catch (err) { return 1; }
    }

    function cwdFor(data) {
        if (store.compact) return FAKE_DIR;
        if (data && data.kind === 'posts') return '~/threads/' + (curTid() || 'latest');
        if (data && data.kind === 'topics') return '~/boards/' + String(data.board || 'board').replace(/\s+/g, '-');
        if (data && data.kind === 'home') return '~/boards';
        return '~';
    }

    function pageLabel() {
        const cur = curPageNo();
        const pager = (lastData && lastData.pager) || [];
        const nums = pager.map(p => parseInt(p.t, 10)).filter(n => Number.isFinite(n) && n > 0);
        const max = nums.length ? Math.max.apply(null, nums) : 0;
        const list = (lastData && (lastData.posts || lastData.topics)) || [];
        const extra = list.filter(x => x.sep).length;
        return 'page ' + cur + (max >= cur ? ' of ' + max : '') + (extra ? ' +' + extra : '');
    }

    function isLoginLabel(name) {
        return /^(\u767b\u5f55|\u767b\u5165|\u6ce8\u518c|login|sign\s*in|sign\s*up)$/i.test(tidyName(name));
    }

    function cookieValue(name) {
        const m = String((document && document.cookie) || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
        if (!m) return '';
        try { return decodeURIComponent(m[1]); } catch (err) { return m[1]; }
    }

    function jsString(raw) {
        const s = String(raw || '').trim();
        if (s.length < 2) return '';
        const q = s[0];
        if ((q !== '"' && q !== "'") || s[s.length - 1] !== q) return tidyName(s);
        try { return tidyName(JSON.parse(q === "'" ? '"' + s.slice(1, -1).replace(/"/g, '\\"') + '"' : s)); }
        catch (err) { return tidyName(s.slice(1, -1)); }
    }

    function usableUserName(name) {
        const n = tidyName(name);
        if (!n || isLoginLabel(n) || isUidLabel(n)) return '';
        return n;
    }

    // Who is logged in. A thread is full of other people's profile links, so a
    // bare userlink is never the viewer. The name is read again every time:
    // an empty answer is not remembered, because the header and the inline
    // script often arrive after the first paint.
    function currentUid() {
        for (const src of scriptTexts(document)) {
            const m = src.match(/__CURRENT_UID\s*[:=]\s*['"]?(\d+)/);
            if (m && m[1] !== '0') return m[1];
        }
        const cookie = cookieValue('ngaPassportUid');
        if (/^\d+$/.test(cookie) && cookie !== '0') return cookie;
        return '';
    }

    function currentNameFromScripts(uid) {
        const named = [
            /__CURRENT_UNAME\s*[:=]\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/,
            /__CURRENT_USERNAME\s*[:=]\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/,
            /__CURRENT_USER(?:NAME)?\s*[:=]\s*\{[^}]{0,500}?["']username["']\s*:\s*("(?:\\.|[^"\\])*")/,
        ];
        for (const src of scriptTexts(document)) {
            for (const re of named) {
                const m = src.match(re);
                const n = m && usableUserName(jsString(m[1]));
                if (n) return n;
            }
        }
        if (!uid) return '';
        const map = parseUserInfoMap(document);
        return usableUserName(map[uid]) || '';
    }

    function currentNameFromDom(uid) {
        const sels = [
            '#user_name', '#nickname', '.nav_uname', '.uname',
            '#ngainfobar a[href*="func=ucp"]', '#header a[href*="func=ucp"]',
            '#toptop a[href*="uid="]', '#mainmenu a[href*="uid="]',
            '#userinfo a[href*="uid="]', 'a.nav_user', '[data-username]',
        ];
        for (const sel of sels) {
            const el = document.querySelector(sel);
            if (!el) continue;
            const attr = el.getAttribute && el.getAttribute('data-username');
            const n = usableUserName(attr || text(el));
            if (n) return n;
        }
        if (!uid) return '';
        const links = document.querySelectorAll('a[href*="uid=' + uid + '"]');
        for (const a of links) {
            if (a.closest && a.closest('#m_posts, #m_threads, .postbox, .forumbox.postbox, #cad__root')) continue;
            const n = usableUserName(a.textContent);
            if (n) return n;
        }
        return '';
    }

    function currentUser() {
        const uid = currentUid();
        return currentNameFromDom(uid) || currentNameFromScripts(uid) || '';
    }

    /* ================= extract ================= */
    function isEmote(img) {
        return /smile|emoji/i.test((img.getAttribute('src') || '') + ' ' + (img.className || ''));
    }

    function absImg(u) {
        let raw = String(u || '').trim();
        if (!raw) return '';
        if (/^(?:about:blank|data:image\/gif)|loading|spacer|placeholder/i.test(raw) && !/\.(jpe?g|png|gif|webp|bmp)/i.test(raw)) return '';
        if (/^(?:about:blank)$/i.test(raw)) return '';
        raw = raw.replace(/^\.\//, '');
        if (/^https?:\/\//i.test(raw)) return raw;
        if (raw.startsWith('//')) return (location.protocol || 'https:') + raw;
        if (/^(?:mon_|attachments\/|\d{4}\/)/i.test(raw) || (/\.(jpe?g|png|gif|webp|bmp)(\?|$)/i.test(raw) && !raw.startsWith('/') && raw.indexOf('://') < 0)) {
            return 'https://img.nga.cn/attachments/' + raw.replace(/^\/+/, '');
        }
        try { return new URL(raw, (location.href || 'https://bbs.nga.cn/')).href; } catch (err) { return raw; }
    }

    function imgSrc(img) {
        if (!img || !img.getAttribute) return { main: '', alt: '' };
        const attrs = ['data-srclazy', 'data-srcorg', 'data-apporg', 'data-original', 'data-src', 'data-lazy-src', 'data-src-lazy', 'src'];
        let main = '';
        for (const a of attrs) {
            const v = absImg(img.getAttribute(a));
            if (v && !/about:blank/i.test(v)) { main = v; break; }
        }
        const link = img.closest && img.closest('a');
        const href = link && (link.getAttribute('href') || link.href) || '';
        const alt = /\.(jpe?g|png|gif|webp|bmp)/i.test(href) ? absImg(href) : '';
        return { main: main || alt, alt: alt && alt !== main ? alt : '' };
    }

    function stripQuoteHeader(s) {
        let t = String(s || '').split(String.fromCharCode(0x200b)).join('').replace(/^\s+/, '');
        t = t.replace(/^(?:Reply\s+to\s*)?(?:\+?\s*R\s+)?by\s*(?:\[[^\]]*\]|\S+)?\s*(?:\([^)]*\))?\s*/i, '');
        t = t.replace(/^(?:Reply\s+to\s+)?(?:\+R\s+by|Reply(?:\s+to)?(?:\s+\+R\s+by)?|Post\s+by)[^\n]*/gim, '');
        t = t.replace(/\bundefined\b/gi, '');
        t = t.replace(/^\(\s*\)\s*/, '');
        t = t.replace(/^(?:\[[^\]]*\]\s*)?\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?\s*/, '');
        return t;
    }

    function cleanText(s) {
        // NGA stores ordinary spaces as the literal characters "&#160;" inside
        // BBCode (double-encoded &amp;#160;). ubbcode turns those into spaces
        // when it runs; a DOMParser fetch never runs it.
        const lines = String(s || '')
            .replace(/&amp;#160;|&#160;|&amp;nbsp;|&nbsp;/gi, ' ')
            .replace(/\u00a0/g, ' ')
            .split(String.fromCharCode(0x200b)).join('').split('\n').map(l => l.trimEnd());
        const invis = /^\s*$/;
        while (lines.length && invis.test(lines[0])) lines.shift();
        while (lines.length && invis.test(lines[lines.length - 1])) lines.pop();
        if (lines.length) lines[0] = lines[0].replace(/^[ \t\u3000]+/, '');
        return lines.join('\n').replace(/\n{3,}/g, '\n\n');
    }

    // innerText drops <br> on display:none pages and on DOMParser documents.
    // Walk the tree so breaks and block boundaries stay, and indentation in <pre> stays.
    const BLOCK_RE = /^(P|DIV|LI|TR|TABLE|BLOCKQUOTE|H[1-6]|UL|OL|PRE|SECTION|ARTICLE|HR)$/;
    function plainText(node) {
        const walk = n => {
            if (!n) return '';
            if (n.nodeType === 3) return n.nodeValue || '';
            if (n.nodeType !== 1) return '';
            const tag = n.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE') return '';
            if (tag === 'BR') return '\n';
            const inner = [...n.childNodes].map(walk).join('');
            return BLOCK_RE.test(tag) ? '\n' + inner + '\n' : inner;
        };
        return walk(node);
    }

    function contentText(node) {
        if (!node) return { text: '', imgs: [] };
        const clone = node.cloneNode(true);
        quoteElements(clone).forEach(q => q.remove());
        stripInlineReplyChrome(clone);
        const imgs = [];
        clone.querySelectorAll('img').forEach(i => {
            if (isEmote(i)) {
                const alt = i.getAttribute('alt');
                i.replaceWith(alt ? '[' + alt + ']' : '');
                return;
            }
            const o = imgSrc(i);
            if (!o.main) { i.remove(); return; }
            imgs.push(o);
            i.replaceWith('%%IMG' + (imgs.length - 1) + '%%');
        });
        clone.querySelectorAll('script,style,button,.recommendvalue,.ogoodbtn,.postBtnPos,.postinfo,.single_ttip2,.postbtnsc,.right_').forEach(i => i.remove());
        let raw = plainText(clone);
        raw = raw.replace(/\[img\]\s*([^\[\]]+?)\s*\[\/img\]/gi, (_, u) => {
            const url = absImg(String(u).trim());
            if (!url) return '';
            if (imgs.some(o => o.main === url)) {
                return '%%IMG' + imgs.findIndex(o => o.main === url) + '%%';
            }
            imgs.push({ main: url, alt: '' });
            return '%%IMG' + (imgs.length - 1) + '%%';
        });
        return { text: cleanText(stripQuoteHeader(raw)), imgs };
    }

    // A fetched read.php still has the server BBCode in .postcontent. NGA's own
    // ubbcode.bbsCode turns that into .quote / userlink / br on the live page,
    // after document scripts run. DOMParser does not run those scripts, so the
    // autopage path has to do the same conversion before the HTML extractor.
    function looksLikeRawUbb(node) {
        if (!node || !node.querySelectorAll) return false;
        const kids = [...node.querySelectorAll('*')];
        if (kids.some(el => el.tagName !== 'BR')) return false;
        const t = node.textContent || '';
        return /\[\/?(?:quote|b|i|u|url|img|code|collapse|list)\]/i.test(t)
            || /\[(?:pid|uid|tid|img|url|s)(?:=|:)[^\]]{0,80}\]/i.test(t)
            || t.indexOf('&#160;') >= 0;
    }

    function ubbSource(node) {
        let s = node.innerHTML || node.textContent || '';
        s = s.replace(/<br\s*\/?>/gi, '\n');
        s = s.replace(/<[^>]+>/g, '');
        s = s.replace(/&amp;#160;|&#160;|&amp;nbsp;|&nbsp;/gi, ' ').replace(/\u00a0/g, ' ');
        s = s.replace(/&amp;#(\d{2,8});|&#(\d{2,8});/g, (all, a, b) => {
            const c = parseInt(a || b, 10);
            if ((c > 127 && c < 19968) || (c > 40869 && c < 65536)) return String.fromCharCode(c);
            if (c > 65535 && c < 1114112) return String.fromCodePoint(c);
            return all;
        });
        s = s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
        return s;
    }

    function ubbAttr(s) {
        return esc(s).replace(/"/g, '&quot;');
    }

    function ubbReplyChrome(pidSpec, uid, name, time) {
        const pid = String(pidSpec || '').split(',')[0].replace(/\D/g, '');
        const href = '/read.php?pid=' + pid;
        const when = String(time || '').trim();
        return '<a class="block_txt block_txt_c2" title="打开链接" href="' + href + '">+</a>'
            + '<a class="block_txt block_txt_c0" title="快速浏览这个帖子" href="' + href + '">R</a> by '
            + '<a href="nuke.php?func=ucp&amp;uid=' + String(uid).replace(/\D/g, '') + '" class="userlink">' + esc(name) + '</a>'
            + (when ? ' <span class="xtxt silver">' + esc(when) + '</span>' : '')
            + '<br><br>';
    }

    function renderRawUbb(src) {
        let s = String(src || '');
        const slots = [];
        const slot = html => {
            slots.push(html);
            return '\u0000' + (slots.length - 1) + '\u0000';
        };
        const timeTail = '(?:\\[([^\\]]+)\\]|\\(([^)]+)\\))';
        let guard = 0;
        const quoteRe = /\[quote\]((?:(?!\[quote\])[\s\S])*?)\[\/quote\]/i;
        while (quoteRe.test(s) && guard++ < 8) {
            s = s.replace(quoteRe, (_, inner) => {
                const headerRe = new RegExp('^\\s*\\[(?:pid|tid)=([\\d,]+)\\](?:Reply|Topic)\\[\\/(?:pid|tid)\\]\\s*(?:\\[b\\])?\\s*Post by\\s*\\[uid=(\\d+)\\]([\\s\\S]*?)\\[\\/uid\\]\\s*' + timeTail + '\\s*:?\\s*(?:\\[\\/b\\])?\\s*', 'i');
                const header = inner.match(headerRe);
                let body = inner;
                let chrome = '';
                if (header) {
                    chrome = ubbReplyChrome(header[1], header[2], header[3], header[4] || header[5]);
                    body = inner.slice(header[0].length);
                }
                const innerHtml = renderRawUbb(body);
                return slot('<div class="quote">' + chrome + innerHtml + '</div>');
            });
        }
        const replyRe = new RegExp('\\[b\\]\\s*Reply to\\s*\\[(?:pid|tid)=([\\d,]+)\\](?:Reply|Topic)\\[\\/(?:pid|tid)\\]\\s*Post by\\s*\\[uid=(\\d+)\\]([\\s\\S]*?)\\[\\/uid\\]\\s*' + timeTail + '\\s*:?\\s*\\[\\/b\\]', 'gi');
        s = s.replace(replyRe, (_, pidSpec, uid, name, brack, paren) => slot('Reply to ' + ubbReplyChrome(pidSpec, uid, name, brack || paren)));
        s = s.replace(/\[uid=(\d+)\]([\s\S]*?)\[\/uid\]/gi, (_, uid, name) => slot('<a href="nuke.php?func=ucp&amp;uid=' + uid + '" class="userlink">' + esc(name) + '</a>'));
        s = s.replace(/\[(?:pid|tid)=([\d,]+)\]([\s\S]*?)\[\/(?:pid|tid)\]/gi, (_, spec) => {
            const pid = String(spec).split(',')[0].replace(/\D/g, '');
            return slot('<a class="block_txt" href="/read.php?pid=' + pid + '">+</a><a class="block_txt" href="/read.php?pid=' + pid + '">R</a>');
        });
        s = s.replace(/\[img\]\s*([^[\]]+?)\s*\[\/img\]/gi, (_, u) => slot('<img src="' + ubbAttr(String(u).trim()) + '" alt="">'));
        s = s.replace(/\[url=([^[\]]+)\]([\s\S]*?)\[\/url\]/gi, (_, href, text) => {
            const label = String(text || '').trim();
            const link = String(href || '').trim();
            return slot(esc(label) + (label && label !== link ? ' ' + esc(link) : ''));
        });
        s = s.replace(/\[url\]([\s\S]*?)\[\/url\]/gi, (_, href) => slot(esc(href)));
        s = s.replace(/\[code\]([\s\S]*?)\[\/code\]/gi, (_, code) => slot('<pre>' + esc(code) + '</pre>'));
        s = s.replace(/\[s:[^\]:]{0,12}:([^\]]+)\]/gi, '[$1]');
        s = s.replace(/\[s:(\d+)\]/gi, '[$1]');
        const unwrap = (re) => {
            let n = 0;
            let prev = '';
            while (s !== prev && n++ < 6) {
                prev = s;
                s = s.replace(re, '$1');
            }
        };
        unwrap(/\[(?:b|i|u|del|h|strike|sub|sup)\]([\s\S]*?)\[\/(?:b|i|u|del|h|strike|sub|sup)\]/gi);
        unwrap(/\[(?:color|size|font|align|collapse|list)(?:=[^\]]*)?\]([\s\S]*?)\[\/(?:color|size|font|align|collapse|list)\]/gi);
        s = s.replace(/\[\*\]/g, '\n');
        s = esc(s).replace(/\n/g, '<br>');
        return s.replace(/\u0000(\d+)\u0000/g, (_, i) => slots[+i] || '');
    }

    function materializeUbb(node) {
        if (!looksLikeRawUbb(node)) return node;
        const clone = node.cloneNode(true);
        clone.innerHTML = renderRawUbb(ubbSource(node));
        return clone;
    }

    // postcontentandsubjectN wraps the subject and the body. The body is the
    // .postcontent node; the wrapper's id also starts with "postcontent".
    function postContentNode(b) {
        if (!b || !b.querySelector) return null;
        return b.querySelector('.postcontent')
            || b.querySelector('[id^="postcontent"]:not([id^="postcontentand"])')
            || b.querySelector('[id^="postcontent"]');
    }

    function cleanTitle(t) {
        let s = tidyName(t);
        const filtered = s.match(/\u5728\s*(.*?)\s*\u4e2d\u7684\u56de\u590d/);
        if (filtered && filtered[1]) s = filtered[1];
        return s.replace(/[\s\-_]*(\u004eGA\u73a9\u5bb6\u793e\u533a|\u827e\u6cfd\u62c9\u65af\u56fd\u5bb6\u5730\u7406\u8bba\u575b|NGA)\s*$/i, '').replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();
    }

    function isUidLabel(s) {
        return /^(UID\s*[:：]?\s*)?\d+$/i.test(String(s || '').trim());
    }

    function cleanAuthorName(s) {
        return tidyName(String(s || '')
            .replace(/\u697c\u4e3b/g, '')
            .replace(/^\[+|\]+$/g, '')
            .replace(/^['"`]+|['"`]+$/g, ''));
    }

    function isJunkTopicTitle(t) {
        return /\u5e16\u5b50\u53d1\u5e03\u6216\u56de\u590d\u65f6\u95f4\u8d85\u8fc7\u9650\u5236/.test(String(t || ''));
    }

    function unquoteJsArg(s) {
        s = String(s || '').trim();
        if (!s || s === 'null' || s === 'undefined') return '';
        const dol = s.match(/^\$\(\s*(['"])(.*?)\1\s*\)$/);
        if (dol) return dol[2];
        if ((s.charAt(0) === "'" && s.charAt(s.length - 1) === "'") || (s.charAt(0) === '"' && s.charAt(s.length - 1) === '"')) {
            return s.slice(1, -1);
        }
        return s;
    }

    function splitJsArgs(src) {
        const parts = [];
        let cur = '';
        let depth = 0;
        let inStr = false;
        let quote = '';
        let esc = false;
        for (let i = 0; i < src.length; i++) {
            const c = src[i];
            if (inStr) {
                cur += c;
                if (esc) esc = false;
                else if (c === '\\') esc = true;
                else if (c === quote) inStr = false;
            } else if (c === '"' || c === "'") {
                inStr = true;
                quote = c;
                cur += c;
            } else if (c === '(' || c === '[' || c === '{') {
                depth++;
                cur += c;
            } else if (c === ')' || c === ']' || c === '}') {
                depth--;
                cur += c;
            } else if (c === ',' && depth === 0) {
                parts.push(cur.trim());
                cur = '';
            } else cur += c;
        }
        if (cur.trim()) parts.push(cur.trim());
        return parts.map(unquoteJsArg);
    }

    function formatUnix(ts) {
        const n = parseInt(ts, 10);
        if (!Number.isFinite(n) || n < 1e9) return '';
        const d = new Date(n * 1000);
        if (isNaN(d.getTime())) return '';
        const p = x => String(x).padStart(2, '0');
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    function scriptTexts(doc) {
        return [...(doc || document).querySelectorAll('script')].map(s => s.textContent || '').filter(Boolean);
    }

    function parseTopicArgs(doc) {
        doc = doc || document;
        const out = [];
        const re = /commonui\.topicArg\.add\s*\(/g;
        for (const src of scriptTexts(doc)) {
            let m;
            while ((m = re.exec(src))) {
                let depth = 1;
                let inStr = false;
                let quote = '';
                let esc = false;
                const start = m.end ? m.end() : (m.index + m[0].length);
                // m.end is not standard; use index + length
                const from = m.index + m[0].length;
                let end = from;
                for (let i = from; i < src.length; i++) {
                    const c = src[i];
                    if (inStr) {
                        if (esc) esc = false;
                        else if (c === '\\') esc = true;
                        else if (c === quote) inStr = false;
                    } else if (c === '"' || c === "'") {
                        inStr = true;
                        quote = c;
                    } else if (c === '(') depth++;
                    else if (c === ')') {
                        depth--;
                        if (depth === 0) { end = i; break; }
                    }
                }
                const args = splitJsArgs(src.slice(from, end));
                if (args.length < 15) continue;
                const idReplies = args[0];
                const idTopic = args[1];
                const idAuthor = args[2];
                const idPostTime = args[3];
                const idReplier = args[4];
                const idReplyTime = args[5];
                out.push({
                    idReplies, idTopic, idAuthor, idPostTime, idReplier, idReplyTime,
                    fid: args[7],
                    tid: String(args[8] || '').replace(/\D+/g, ''),
                    pid: args[9],
                    postdate: formatUnix(args[12]),
                    lastpost: formatUnix(args[13]),
                    replies: String(parseInt(args[14], 10) || 0),
                    postTs: args[12],
                    lastTs: args[13],
                });
            }
        }
        return out;
    }

    function extractJsCallArgs(src, fn) {
        const out = [];
        const needle = fn;
        let idx = 0;
        while ((idx = src.indexOf(needle, idx)) >= 0) {
            const rest = src.slice(idx + needle.length);
            const wm = rest.match(/^\s*\(/);
            // Only real calls: "(" must follow the name, not ".forEach(" in this script.
            if (!wm) { idx += needle.length; continue; }
            const open = idx + needle.length + wm[0].length - 1;
            let depth = 1, inStr = false, quote = '', esc = false, end = open + 1;
            for (let i = open + 1; i < src.length; i++) {
                const c = src[i];
                if (inStr) {
                    if (esc) esc = false;
                    else if (c === '\\') esc = true;
                    else if (c === quote) inStr = false;
                } else if (c === '"' || c === "'") { inStr = true; quote = c; }
                else if (c === '(' || c === '[' || c === '{') depth++;
                else if (c === ')' || c === ']' || c === '}') {
                    depth--;
                    if (depth === 0) { end = i; break; }
                }
            }
            out.push(splitJsArgs(src.slice(open + 1, end)));
            idx = end + 1;
        }
        return out;
    }

    function parsePostArgs(doc) {
        doc = doc || document;
        const byFloor = Object.create(null);
        const byNode = Object.create(null);
        let topicAuthor = '';
        let topicTid = '';
        let topicReplies = '';
        for (const src of scriptTexts(doc)) {
            extractJsCallArgs(src, 'commonui.postArg.setDefault').forEach(args => {
                // fid, stid, tid, tAid, ... tReplies at [11] or nearby
                if (args.length < 4) return;
                const tid = String(args[2] || '').replace(/\D+/g, '');
                const aid = String(args[3] || '').replace(/\D+/g, '');
                if (tid) topicTid = tid;
                if (aid) topicAuthor = aid;
                if (args.length > 11 && args[11] != null) {
                    const n = parseInt(String(args[11]).replace(/[\D-]+/g, ''), 10);
                    if (Number.isFinite(n) && n >= 0) topicReplies = String(n);
                }
            });
            extractJsCallArgs(src, 'commonui.postArg.proc').forEach(args => {
                // 0 i, 1-7 nodes, 8 fid, 9 tid, 10 pid, 11 type, 12 tAid, 13 pAid, 14 postTime, 15 recommend
                const floor = parseInt(String(args[0] || '').trim(), 10);
                if (!Number.isFinite(floor) || floor < 0 || floor > 999999 || args.length < 11) return;
                const pid = String(args[10] == null ? '' : args[10]).replace(/\D+/g, '');
                const uid = String(args[13] == null ? '' : args[13]).replace(/\D+/g, '');
                const postTs = args[14];
                const info = {
                    floor,
                    pid: pid === '' ? '' : pid,
                    uid,
                    postTime: formatUnix(postTs),
                    postTs,
                    recommend: args[15] || '',
                    type: args[11] || '',
                };
                byFloor[floor] = info;
                // proc(i, $('postcontainerN'), ...). On a normal page N is the
                // thread floor. A fetched page sometimes numbers the nodes from
                // 1 while `i` stays the real floor; key both ways.
                for (let n = 1; n <= 7; n++) {
                    const id = String(args[n] || '').trim();
                    if (id && /^[A-Za-z][\w:-]*$/.test(id)) byNode[id] = info;
                }
            });
        }
        return { byFloor, byNode, topicAuthor, topicTid, topicReplies };
    }

    function postArgForBox(b, postArgs) {
        const byNode = postArgs && postArgs.byNode;
        if (!byNode || !b || !b.querySelectorAll) return null;
        if (b.id && byNode[b.id]) return byNode[b.id];
        const nodes = b.querySelectorAll('[id^="postcontainer"], [id^="postcontent"], [id^="postauthor"], [id^="post1strow"], [id^="posterinfo"], [id^="postInfo"], [id^="postBtnPos"], [id^="postsubject"], [id^="postsign"], [id^="postdate"]');
        for (const el of nodes) {
            if (el.id && byNode[el.id]) return byNode[el.id];
        }
        return null;
    }

    function decodeUuname(raw) {
        const h = String(raw || '').trim();
        if (!h || /[^0-9a-fA-F]/.test(h) || h.length < 2 || (h.length % 2)) return '';
        try {
            let out = '';
            for (let i = 0; i < h.length; i += 2) out += '%' + h.slice(i, i + 2);
            const name = decodeURIComponent(out);
            return cleanAuthorName(name);
        } catch (err) { return ''; }
    }

    function parseAttachLoads(doc) {
        doc = doc || document;
        const byFloor = Object.create(null);
        for (const src of scriptTexts(doc)) {
            extractJsCallArgs(src, 'ubbcode.attach.load').forEach(args => {
                // postattachN, postcontentN, [ {url, type, ...}, ... ], pid, tid, uid, time, floor
                const floorRaw = String(args[7] != null ? args[7] : args[0] || '');
                const floorM = floorRaw.match(/(\d+)\s*$/);
                const contentId = String(args[1] || '');
                const floor = (contentId.match(/postcontent(\d+)/) || floorM || [])[1];
                if (floor == null) return;
                const list = [];
                const blob = args[2] || '';
                const re = /url\s*:\s*'([^']+)'|url\s*:\s*"([^"]+)"/g;
                let m;
                const rawList = String(blob);
                while ((m = re.exec(rawList))) {
                    const url = absImg(m[1] || m[2]);
                    if (url) list.push({ main: url, alt: '' });
                }
                if (list.length) byFloor[String(floor)] = list;
            });
        }
        return byFloor;
    }

    function ingestLiveUserInfo() {
        try {
            const users = (typeof commonui !== 'undefined' && commonui.userInfo && commonui.userInfo.users) || null;
            if (!users) return;
            Object.keys(users).forEach(k => {
                const u = users[k];
                if (!u) return;
                const decoded = decodeUuname(u.uuname);
                const name = (decoded && !isUidLabel(decoded) ? decoded : '') || (u.username || u.nickname || u.name);
                const uid = u.uid || k;
                rememberName(uid, name, 'page-userinfo');
            });
        } catch (err) { /* live object may be missing in tests */ }
    }

    function ingestHydratedAuthors(doc) {
        doc = doc || document;
        let added = false;
        doc.querySelectorAll('a[id^="postauthor"], a.author, a.userlink, td.c1 a[href*="uid="], td.c3 a[href*="uid="], td.c4 a[href*="uid="], .quote a[href*="uid="], a[name="uid"]').forEach(a => {
            const href = a.getAttribute('href') || '';
            const uid = (href.match(/uid=(\d+)/) || [])[1] || '';
            const name = cleanAuthorName(a.textContent);
            if (rememberName(uid, name, 'page-dom')) added = true;
        });
        return added;
    }

    function sanitizeJsonText(raw) {
        // NGA inline JSON sometimes has raw newlines or tabs inside string values
        // (signatures, honor), which JSON.parse rejects.
        const s = String(raw || '');
        let out = '';
        let inStr = false;
        let esc = false;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            const code = c.charCodeAt(0);
            if (inStr) {
                if (esc) { out += c; esc = false; continue; }
                if (c === '\\') { out += c; esc = true; continue; }
                if (c === '"') { out += c; inStr = false; continue; }
                if (c === '\n') { out += '\\n'; continue; }
                if (c === '\r') { out += '\\r'; continue; }
                if (c === '\t') { out += '\\t'; continue; }
                if (code < 32) { out += '\\u' + code.toString(16).padStart(4, '0'); continue; }
                out += c;
            } else {
                if (c === '"') inStr = true;
                out += c;
            }
        }
        return out;
    }

    function parseUserInfoMap(doc) {
        doc = doc || document;
        const map = Object.create(null);
        const take = (uid, name, source) => {
            const id = String(uid || '').replace(/\D+/g, '');
            const n = cleanAuthorName(name);
            if (!id || !n || isUidLabel(n)) return;
            map[id] = n;
            rememberName(id, n, source || 'page-userinfo');
        };
        const tryJson = raw => {
            try {
                return JSON.parse(sanitizeJsonText(raw));
            } catch (err) { return null; }
        };
        const extractBalanced = (src, from) => {
            const i = src.indexOf('{', from);
            if (i < 0) return '';
            let depth = 0, inStr = false, esc = false;
            for (let j = i; j < src.length; j++) {
                const c = src[j];
                if (inStr) {
                    if (esc) esc = false;
                    else if (c === '\\') esc = true;
                    else if (c === '"') inStr = false;
                } else if (c === '"') inStr = true;
                else if (c === '{') depth++;
                else if (c === '}') {
                    depth--;
                    if (depth === 0) return src.slice(i, j + 1);
                }
            }
            return '';
        };
        for (const src of scriptTexts(doc)) {
            let idx = 0;
            while ((idx = src.indexOf('commonui.userInfo.setAll', idx)) >= 0) {
                const raw = extractBalanced(src, idx);
                idx += 24;
                const data = raw && tryJson(raw);
                if (!data || typeof data !== 'object') continue;
                Object.keys(data).forEach(k => {
                    const u = data[k];
                    if (u && typeof u === 'object') {
                        const decoded = decodeUuname(u.uuname);
                        take(u.uid || k, decoded || u.username || u.nickname || u.name, 'page-userinfo');
                    }
                });
            }
            const ucp = src.match(/__UCPUSER\s*=\s*(\{[\s\S]*?\})\s*;/);
            if (ucp) {
                const data = tryJson(ucp[1]);
                if (data) take(data.uid, data.username || data.nickname || data.name || decodeUuname(data.uuname), 'page-userinfo');
            }
        }
        (doc || document).querySelectorAll('a[href*="uid="], a.userlink, a.author, [id^="postauthor"]').forEach(a => {
            const href = a.getAttribute('href') || '';
            const uid = (href.match(/uid=(\d+)/) || [])[1] || '';
            take(uid, a.textContent, 'page-dom');
        });
        return map;
    }

    let userNameMap = Object.create(null);

    function resolveAuthorName(raw, uid) {
        const fromMap = uid && userNameMap[String(uid)];
        if (fromMap && !isUidLabel(fromMap)) return fromMap;
        const name = cleanAuthorName(raw);
        if (name && !isUidLabel(name)) return name;
        if (fromMap) return fromMap;
        if (name) return name;
        return uid || 'user';
    }

    // Stable stand-in when nuke.php never returns a name. The stored name
    // stays a uid label so a later real name can still replace it.
    function pseudonym(uid) {
        const s = String(uid || '').trim();
        if (!s) return 'user';
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return 'user·' + (h >>> 0).toString(16).padStart(8, '0').slice(-4);
    }

    function displayName(name, uid) {
        const n = cleanAuthorName(name);
        if (n && n !== 'user' && !isUidLabel(n)) return n;
        if (uid) return pseudonym(uid);
        return 'user';
    }

    function shownAuthor(name, uid) {
        const id = uid || (isUidLabel(name) ? String(name).replace(/\D+/g, '') : '');
        return displayName(name, id);
    }

    // A Latin board name is r/slug, the way old.reddit writes a subreddit.
    // Anything else (Chinese names, names that would collapse to nothing) is
    // shown as itself. The fid is only the fallback when no name is known.
    function subredditName(board, fid) {
        const raw = tidyName(board || '');
        const ascii = raw.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 21);
        if (ascii.length >= 3 && !/[\u4e00-\u9fff]/.test(raw)) return 'r/' + ascii;
        if (raw && !isFidLabel(raw, fid)) return raw;
        const known = knownBoardName(fid);
        if (known) return known;
        const id = String(fid || '').trim();
        return id ? ('r/' + id) : 'nga';
    }

    // Prefer a YYYY-MM-DD value (from topicArg unix times). Live board cells
    // often show "今天 01:37" / "50分钟前" with title="26-11-12 01:37".
    function parseForumDate(raw, title, argDate) {
        if (argDate && /^\d{4}-\d{2}-\d{2}/.test(argDate)) return argDate;
        const tryParse = s => {
            const t = String(s || '').trim();
            let m = t.match(/(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?/);
            if (m) return m[0].replace(/\s+/, ' ');
            m = t.match(/(?:^|[^\d])(\d{2})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?/);
            if (m) return '20' + m[1] + '-' + m[2] + '-' + m[3] + (m[4] ? ' ' + m[4] + ':' + m[5] : '');
            return '';
        };
        return tryParse(title) || tryParse(raw) || argDate || '';
    }

    function agoLabel(dateStr) {
        const m = String(dateStr || '').match(/(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?/);
        if (!m) return 'some time ago';
        const then = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
        const diff = Date.now() - then.getTime();
        if (!Number.isFinite(diff) || diff < 0) return 'just now';
        const mins = Math.round(diff / 60000);
        if (mins < 1) return 'just now';
        if (mins < 60) return mins + (mins === 1 ? ' minute ago' : ' minutes ago');
        const hrs = Math.round(mins / 60);
        if (hrs < 48) return hrs + (hrs === 1 ? ' hour ago' : ' hours ago');
        const days = Math.round(hrs / 24);
        if (days < 45) return days + (days === 1 ? ' day ago' : ' days ago');
        const months = Math.round(days / 30);
        if (months < 18) return months + (months === 1 ? ' month ago' : ' months ago');
        const years = Math.max(1, Math.round(days / 365));
        return years + (years === 1 ? ' year ago' : ' years ago');
    }

    function extractTopics(doc, baseUrl) {
        doc = doc || document;
        baseUrl = baseUrl || location.href;
        const abs = u => { try { return new URL(u, baseUrl).href; } catch (err) { return u || '#'; } };
        const rows = [...doc.querySelectorAll('.topicrow')];
        if (!rows.length) return null;
        userNameMap = Object.assign(Object.create(null), parseUserInfoMap(doc), userNameMap);
        const topicArgs = parseTopicArgs(doc);
        const argByTopicId = Object.create(null);
        const argByRepliesId = Object.create(null);
        const argByTid = Object.create(null);
        topicArgs.forEach(a => {
            if (a.idTopic) argByTopicId[a.idTopic] = a;
            if (a.idReplies) argByRepliesId[a.idReplies] = a;
            if (a.tid) argByTid[a.tid] = a;
        });
        const board = cleanTitle(
            tidyName((doc.querySelector('#m_nav .nav_link:last-child, #m_nav a.nav_link:last-of-type') || {}).textContent || '')
            || pageBoardName(doc)
            || tidyName(text(doc.querySelector('.nav_link:last-child')))
            || realTitle || document.title
        ) || 'board';
        const topics = rows.map(r => {
            const titleEl = r.querySelector('.c2 .topic, .c2 .topic_title, a[id^="t_tt"]');
            let a = titleEl ? (titleEl.closest('a') || titleEl.querySelector('a') || (titleEl.tagName === 'A' ? titleEl : null)) : null;
            if (!a) {
                a = [...r.querySelectorAll('.c2 a[href*="read.php"], .c2 a[href*="tid="]')]
                    .sort((x, y) => y.textContent.trim().length - x.textContent.trim().length)[0];
            }
            const title = tidyName(text(titleEl) || text(a));
            const hrefRaw = (a && a.getAttribute('href')) || (titleEl && titleEl.getAttribute('href')) || '';
            const href = abs(hrefRaw);
            const tid = ((href || '').match(/tid=(\d+)/) || [])[1] || '';
            const titleId = (a && a.id) || (titleEl && titleEl.id) || '';
            const repliesEl = r.querySelector('.c1 .replies, a[id^="t_rc"], .c1 a');
            const repliesId = (repliesEl && repliesEl.id) || '';
            const arg = (titleId && argByTopicId[titleId]) || (repliesId && argByRepliesId[repliesId]) || (tid && argByTid[tid]) || null;
            const domReplies = text(r.querySelector('.c1')).replace(/\D+/g, '');
            const replies = (arg && arg.replies) || (domReplies && domReplies !== '0' ? domReplies : '') || domReplies || '0';
            const authorEl = r.querySelector('.c3 .author, .c3 a[id^="t_ta"], .c3 a[href*="uid="]');
            const authorUid = authorEl ? (((authorEl.getAttribute('href') || '').match(/uid=(\d+)/) || [])[1] || '') : '';
            let author = tidyName(text(authorEl));
            if (!author || isUidLabel(author)) author = resolveAuthorName(author, authorUid);
            const dateEl = r.querySelector('.c3 .postdate, [id^="t_pt"]');
            const replyEl = r.querySelector('.c4 .replydate, [id^="t_rt"]');
            const postDate = parseForumDate(text(dateEl), dateEl && dateEl.getAttribute('title'), arg && arg.postdate);
            const replyDate = parseForumDate(text(replyEl), replyEl && replyEl.getAttribute('title'), arg && arg.lastpost);
            const replyer = tidyName(text(r.querySelector('.c4 .replyer, [id^="t_tr"]')));
            return {
                title: title || (tid ? 'tid ' + tid : ''),
                href,
                tid,
                replies: String(replies || '0'),
                author: author || '',
                postDate,
                replyDate,
                replyer,
            };
        }).filter(t => {
            if (isJunkTopicTitle(t.title)) return false;
            if (t.title) return Boolean(t.tid || t.href);
            return Boolean(t.tid);
        });
        ingestHydratedAuthors(doc);
        return { kind: 'topics', board, topics };
    }

    function postUid(b) {
        const named = b.querySelector('a[name="uid"]');
        if (named) {
            const n = text(named).replace(/\D+/g, '');
            if (n) return n;
        }
        const uidLink = b.querySelector('a[href*="uid="]');
        return (((uidLink && uidLink.getAttribute('href')) || '').match(/uid=(\d+)/) || [])[1] || '';
    }

    function pickPid(candidates) {
        const all = [];
        for (const raw of candidates) {
            const m = String(raw || '').match(/pid\s*[=:]?\s*(\d+)/i) || String(raw || '').match(/pid(\d+)/i);
            if (m) all.push(m[1]);
        }
        const nonzero = all.filter(p => p !== '0');
        // Prefer a real reply pid. The original post of a thread is genuinely pid 0.
        return (nonzero[0] || all[0] || '');
    }

    function pidFromNode(node) {
        if (!node || !node.querySelectorAll) return '';
        const idCands = [...node.querySelectorAll('[id*="pid" i], [name*="pid" i], a[id^="pid"]')]
            .map(el => el.id || el.getAttribute('name') || '');
        const fromId = pickPid(idCands);
        if (fromId && fromId !== '0') return fromId;
        const hrefs = [...node.querySelectorAll('a[href*="pid="], a[href*="topid="]')].map(a => a.getAttribute('href') || '');
        const fromHref = pickPid(hrefs);
        if (fromHref && fromHref !== '0') return fromHref;
        const oc = [...node.querySelectorAll('[onclick]')].map(el => el.getAttribute('onclick') || '');
        const fromClick = pickPid(oc);
        if (fromClick && fromClick !== '0') return fromClick;
        return fromId || fromHref || fromClick || '';
    }

    function postPid(b) {
        return pidFromNode(b)
            || pidFromNode(b.previousElementSibling)
            || pidFromNode(b.nextElementSibling)
            || pidFromNode(b.parentElement)
            || '';
    }

    function postFloor(b, i, infoText) {
        const floorM = String(infoText || '').match(/#\s*(\d+)/);
        if (floorM) return parseInt(floorM[1], 10);
        const nodes = [...b.querySelectorAll('[id^="l"], [name^="l"]')];
        if (b.parentElement) nodes.push(...b.parentElement.querySelectorAll(':scope > [id^="l"], :scope > [name^="l"], :scope > a[name^="l"]'));
        for (const n of nodes) {
            const m = String(n.id || n.getAttribute('name') || '').match(/^l(\d+)$/i);
            if (m) return parseInt(m[1], 10);
        }
        const ids = [b.id, ...[...b.querySelectorAll('[id^="postcontainer"], [id^="postauthor"], [id^="post1strow"], [id^="postcontent"]')].map(el => el.id)].join(' ');
        const idFloor = ids.match(/post(?:container|author|1strow|content)(\d+)/i);
        if (idFloor) return parseInt(idFloor[1], 10);
        return i;
    }

    function quoteTimeFrom(node) {
        if (!node) return '';
        const el = node.querySelector('span.xtxt, span.silver, .xtxt.silver, span[class*="xtxt"]');
        if (!el) return '';
        return tidyName(el.textContent).replace(/\bundefined\b/gi, '').replace(/^[()]+|[()]+$/g, '').trim();
    }

    function stripInlineReplyChrome(root) {
        if (!root) return;
        const nodes = [...root.childNodes];
        for (const n of nodes) {
            if (n.nodeType === 3 && /^\s*Reply\s+to\s*/i.test(n.nodeValue || '')) {
                n.nodeValue = (n.nodeValue || '').replace(/^\s*Reply\s+to\s*/i, '');
            }
        }
        root.querySelectorAll('a.block_txt, a[onclick*="fastViewPost"], a[title*="\u6253\u5f00\u94fe\u63a5"], a[title*="\u5feb\u901f\u6d4f\u89c8"]').forEach(a => {
            if (!a.closest('.quote')) a.remove();
        });
        // The Reply-to header is "Reply to + R by [name] (time)" and is not wrapped in .quote.
        // After dropping the +/R chrome, strip the leftover by-line so it does not land in the body.
        const kids = [...root.childNodes];
        for (const n of kids) {
            if (n.nodeType === 3) {
                const v = n.nodeValue || '';
                if (/^\s*(by\s*)?\[?\s*\]?\s*$/i.test(v)) { n.remove(); continue; }
                if (/\S/.test(v)) break;
                n.remove();
                continue;
            }
            if (n.nodeType !== 1) { n.remove(); continue; }
            const tag = (n.tagName || '').toLowerCase();
            const cls = String(n.className || '');
            const isUser = tag === 'a' && (n.classList.contains('userlink') || (n.getAttribute('href') || '').includes('uid='));
            const isTime = tag === 'span' && /xtxt|silver/.test(cls);
            if (isUser || isTime || tag === 'br') { n.remove(); continue; }
            break;
        }
    }

    function extractInlineReplyQuote(content) {
        if (!content) return null;
        if (content.querySelector('.quote')) return null;
        const uidLink = content.querySelector('a[href*="uid="], a.userlink');
        const firstText = [...content.childNodes].find(n => n.nodeType === 3 && /\S/.test(n.nodeValue || ''));
        const lead = firstText ? firstText.nodeValue : '';
        if (!/Reply\s+to/i.test(lead) && !/Reply\s+to/i.test(content.textContent.slice(0, 80))) return null;
        if (!uidLink) return null;
        const uid = ((uidLink.getAttribute('href') || '').match(/uid=(\d+)/) || [])[1] || '';
        const author = resolveAuthorName(uidLink.textContent, uid);
        const time = quoteTimeFrom(content);
        return { depth: 0, text: '', author, time, uid, pid: pidFromNode(content) };
    }

    function isQuoteEl(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.tagName === 'BLOCKQUOTE') return true;
        const cls = typeof el.className === 'string' ? el.className : '';
        return /(?:^|\s)(quote\d*|ubb_quote|ubbcode_quote|ap_quote|block_quote|post_quote|nga_quote|quote_content|quote_body)(?:\s|$)/i.test(cls);
    }

    function quoteElements(root) {
        if (!root || !root.querySelectorAll) return [];
        return [...root.querySelectorAll('blockquote, [class*="quote"]')].filter(isQuoteEl);
    }

    function parseQuoteNode(q) {
        let depth = 0;
        let n = q.parentElement;
        while (n) {
            if (isQuoteEl(n)) depth++;
            n = n.parentElement;
        }
        const clone = q.cloneNode(true);
        quoteElements(clone).forEach(x => x.remove());
        const uidLink = clone.querySelector('a[href*="uid="], a.userlink');
        const uid = uidLink ? (((uidLink.getAttribute('href') || '').match(/uid=(\d+)/) || [])[1] || '') : '';
        let author = uidLink ? resolveAuthorName(uidLink.textContent, uid) : '';
        let time = quoteTimeFrom(clone);
        const pid = pidFromNode(clone);
        clone.querySelectorAll('a.block_txt, a[onclick*="fastViewPost"], a[title*="\u6253\u5f00\u94fe\u63a5"], a[title*="\u5feb\u901f\u6d4f\u89c8"]').forEach(a => a.remove());
        if (uidLink) uidLink.remove();
        const timeEl = clone.querySelector('span.xtxt, span.silver, .xtxt.silver, span[class*="xtxt"]');
        if (timeEl) timeEl.remove();
        let raw = cleanText(plainText(clone));
        let name = author;
        const header = raw.match(/^(?:Reply\s+to\s+)?(?:\+R\s+by|Post\s+by|Reply)\s+(?:\[([^\]]+)\]|([^\s(]+))\s*(?:\(([^)]*)\))?\s*/i);
        if (header) {
            if (!name || isUidLabel(name)) name = cleanAuthorName(header[1] || header[2] || '');
            if (!time) time = (header[3] || '').replace(/undefined/ig, '').trim();
            raw = raw.slice(header[0].length);
        }
        raw = raw
            .replace(/^(?:Reply\s+to\s*)?['"\s]*by\s*['"\s]*/i, '')
            .replace(/^\+R\s+by\s+/i, '')
            .replace(/^['"`\s]+/, '')
            .replace(/\bundefined\b/gi, '');
        return { depth, text: cleanText(raw), author: name, time, uid, pid };
    }

    function parsePost(b, i, opUid, postArgs, attachByFloor) {
        const content = materializeUbb(postContentNode(b));
        const infoText = text(b.querySelector('[class*="postinfo" i], [id^="postInfo"], [id^="postdate"]')) || text(b.querySelector('.postBtnPos'));
        const dateEl = b.querySelector('[id^="postdate"], .postdatec, .postinfot');
        const dateM = (dateEl ? text(dateEl) : infoText).match(/\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2})?/);
        const linked = postArgForBox(b, postArgs);
        let floor = postFloor(b, i, infoText);
        // postArg.proc's first argument is the floor NGA prints as #N after its
        // own script runs. On a normal page it matches the DOM. When it does
        // not, the call is the one NGA itself trusts.
        if (linked && Number.isFinite(linked.floor)) floor = linked.floor;
        const arg = linked || (postArgs && postArgs.byFloor && postArgs.byFloor[floor]) || null;
        let uid = postUid(b) || (arg && arg.uid) || '';
        let pid = postPid(b);
        // postArg.proc is authoritative and survives NGA's later DOM rewrites.
        if (arg && arg.pid !== undefined && arg.pid !== '') {
            if (arg.pid !== '0' || floor === 0 || !pid || pid === '0') pid = String(arg.pid);
        }
        if (pid === '0' && floor !== 0) {
            const again = postPid(b);
            if (again && again !== '0') pid = again;
        }
        const rawName = text(b.querySelector('.posterinfo .author, .posterInfoLine .author, a.author, [id^="postauthor"]')) || '';
        let name = resolveAuthorName(rawName, uid);
        let authorFiltered = false;
        try { authorFiltered = new URL(location.href).searchParams.has('authorid'); } catch (err) { authorFiltered = false; }
        const isOP = /\u697c\u4e3b/.test(rawName) || (!authorFiltered && opUid && uid && uid === opUid);
        const likeEl = b.querySelector('.recommendvalue');
        const likes = likeEl ? recommendScore(text(likeEl)) : '';
        const quotes = content
            ? quoteElements(content).map(parseQuoteNode).filter(q => q.text || q.author)
            : [];
        const inline = extractInlineReplyQuote(content);
        if (inline && !quotes.length) quotes.push(inline);
        if (postArgs && postArgs.byFloor) {
            quotes.forEach(q => {
                if (q.time) return;
                const hit = Object.values(postArgs.byFloor).find(a => (q.pid && String(a.pid) === String(q.pid) && a.pid !== '0') || (q.uid && a.uid && String(a.uid) === String(q.uid)));
                if (hit && hit.postTime) q.time = hit.postTime;
            });
        }
        const date = (dateM && dateM[0]) || (arg && arg.postTime) || '';
        const head = [
            '#' + floor,
            name + (uid && uid !== name ? '(' + uid + ')' : ''),
            date,
            likes !== '' ? formatScore(likes) : '',
        ].filter(Boolean).join(' · ');
        const body = contentText(content);
        const imgs = (body.imgs || []).slice();
        const seen = new Set(imgs.map(o => o.main));
        const extras = (attachByFloor && (attachByFloor[String(floor)] || attachByFloor[floor])) || [];
        extras.forEach(o => { if (o.main && !seen.has(o.main)) { seen.add(o.main); imgs.push(o); } });
        const id = 'floor:' + floor + ':' + uid + ':' + (pid || i);
        return { id, floor, pid, head, uid, name, isOP, date, likes, text: body.text, imgs, quotes };
    }

    // A cold load can race NGA's own row placeholder (or a second fetch of the
    // same page) into the list: floor number present, author still the fallback
    // "user", date and body empty. That row is not a post.
    function isCommitablePost(p) {
        if (!p || p.sep) return false;
        const body = String(p.text || '').trim();
        const hasBody = body.length > 0 || (p.imgs && p.imgs.length > 0);
        if (!hasBody) return false;
        const name = String(p.name || '').trim();
        if (p.uid) return true;
        return !!(name && name !== 'user' && !isUidLabel(name));
    }

    function normQuoteTime(t) {
        const s = String(t || '').replace(/\s+/g, ' ').trim();
        const m = s.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/);
        return m ? m[1] : s;
    }

    function sameAuthor(post, q) {
        if (q.uid && post.uid && String(q.uid) === String(post.uid)) return true;
        const a = tidyName(q.author);
        const n = tidyName(post.name);
        return !!(a && n && a === n);
    }

    function quoteTextHits(quoteText, postText) {
        const q = tidyName(quoteText);
        const p = tidyName(postText);
        if (!q || !p) return false;
        if (p.includes(q) || q.includes(p)) return true;
        const stem = q.slice(0, Math.min(40, q.length));
        return stem.length >= 12 && p.includes(stem);
    }

    function quoteLooksFull(quoteText, postText) {
        const q = tidyName(quoteText);
        const p = tidyName(postText);
        if (!q || !p) return false;
        if (q === p) return true;
        if (p.startsWith(q) && q.length >= Math.max(20, p.length * 0.6)) return true;
        if (q.startsWith(p) && p.length >= 8) return true;
        return false;
    }

    function primaryQuote(post) {
        const qs = (post && post.quotes) || [];
        const top = qs.filter(q => !q.depth);
        return top[0] || qs[0] || null;
    }

    // Resolve the post a quote points at. pid first, then author+time, then
    // author+text. Never fall back to "the previous comment". Ambiguous or
    // missing targets return null so the reply stays top-level.
    function resolveQuoteParent(post, earlier) {
        const q = primaryQuote(post);
        if (!q) return null;
        const cands = (earlier || []).filter(p => p && !p.sep);
        const uniq = hits => hits.length === 1 ? hits[0] : null;
        if (q.pid && String(q.pid) !== '0') {
            const hit = uniq(cands.filter(p => p.pid && String(p.pid) !== '0' && String(p.pid) === String(q.pid)));
            if (hit) return hit;
        }
        const time = normQuoteTime(q.time);
        if ((q.author || q.uid) && time) {
            const byTime = cands.filter(p => sameAuthor(p, q) && normQuoteTime(p.date) === time);
            if (byTime.length === 1) return byTime[0];
            if (byTime.length > 1 && q.text) {
                const hit = uniq(byTime.filter(p => quoteTextHits(q.text, p.text)));
                if (hit) return hit;
            }
            if (byTime.length !== 1) { /* do not guess */ }
            else return byTime[0];
        }
        if ((q.author || q.uid) && q.text) {
            const hit = uniq(cands.filter(p => sameAuthor(p, q) && quoteTextHits(q.text, p.text)));
            if (hit) return hit;
        }
        return null;
    }

    function collapseQuoteAgainst(post, parent) {
        if (!parent) return false;
        const top = ((post && post.quotes) || []).filter(q => !q.depth);
        if (top.length !== 1) return false;
        const q = top[0];
        if (!q.text) return true;
        return quoteLooksFull(q.text, parent.text);
    }

    function commentForest(posts, earlierSeed) {
        const earlier = (earlierSeed || []).slice();
        const nodes = [];
        (posts || []).forEach(p => {
            if (p && p.sep) { nodes.push({ sep: p, children: [] }); return; }
            if (!p) return;
            const parent = resolveQuoteParent(p, earlier);
            nodes.push({ post: p, parent, children: [], hideQuote: !!(parent && collapseQuoteAgainst(p, parent)) });
            earlier.push(p);
        });
        const byId = new Map();
        nodes.forEach(n => { if (n.post) byId.set(n.post.id, n); });
        const roots = [];
        nodes.forEach(n => {
            if (n.sep) { roots.push(n); return; }
            const host = n.parent ? byId.get(n.parent.id) : null;
            if (host) host.children.push(n);
            else roots.push(n);
        });
        return roots;
    }

    function findHotBoxes(doc) {
        const heads = [...(doc || document).querySelectorAll('div,span,td,b')].filter(el => {
            const t = el.textContent.trim();
            return t.startsWith('\u70ed\u70b9\u56de\u590d') && t.length < 12;
        });
        for (const head of heads) {
            let node = head.parentElement;
            for (let i = 0; i < 6 && node; i++, node = node.parentElement) {
                const found = [...node.querySelectorAll('.forumbox.postbox, .postbox, [id^="postcontainer"]')];
                if (found.length && found.length <= 10) return found;
            }
        }
        return [];
    }

    function uniqueBoxes(list) {
        const seen = new Set();
        const out = [];
        for (const el of list) {
            if (!el || seen.has(el)) continue;
            if (list.some(other => other && other !== el && other.contains(el))) continue;
            seen.add(el);
            out.push(el);
        }
        return out;
    }

    function postBoxes(doc) {
        const tables = uniqueBoxes([...doc.querySelectorAll('.forumbox.postbox, table.postbox')]);
        if (tables.length) return tables;
        const containers = uniqueBoxes([...doc.querySelectorAll('[id^="postcontainer"]')]);
        if (containers.length) return containers;
        const seen = new Set();
        const boxes = [];
        doc.querySelectorAll('.postcontent, [id^="postcontent"]').forEach(el => {
            const box = el.closest('table, .forumbox, [id^="post"]') || el.parentElement;
            if (box && !seen.has(box)) { seen.add(box); boxes.push(box); }
        });
        return uniqueBoxes(boxes);
    }

    function extractPosts(doc, opUidOverride) {
        doc = doc || document;
        userNameMap = Object.assign(Object.create(null), parseUserInfoMap(doc), userNameMap);
        Object.keys(nameCache).forEach(k => { if (nameCache[k] && !isUidLabel(nameCache[k])) userNameMap[k] = nameCache[k]; });
        ingestLiveUserInfo();
        ingestHydratedAuthors(doc);
        const postArgs = parsePostArgs(doc);
        const attachByFloor = parseAttachLoads(doc);
        const allBoxes = postBoxes(doc);
        if (!allBoxes.length) return null;
        const elTitle = text(doc.querySelector('#toppedtopic .topic, .catetitle, h1 .topic, #postsubject0, [id^="postsubject"]'));
        const title = cleanTitle(elTitle || realTitle || document.title);
        const hotBoxes = findHotBoxes(doc);
        const boxes = allBoxes.filter(b => !hotBoxes.some(hb => hb === b || hb.contains(b)));
        if (!boxes.length) return null;
        const markedOP = boxes.find(b => /\u697c\u4e3b/.test(text(b.querySelector('.posterinfo .author, .posterInfoLine .author, [id^="postauthor"]'))));
        let authorFiltered = false;
        try { authorFiltered = new URL(location.href).searchParams.has('authorid'); } catch (err) { authorFiltered = false; }
        const opUid = opUidOverride !== undefined ? opUidOverride
            : (authorFiltered ? '' : ((opUidTid === curTid() && opUidSticky) || (postArgs && postArgs.topicAuthor) || (markedOP ? postUid(markedOP) : curPageNo() <= 1 ? postUid(boxes[0]) : '')));
        if (opUid && !opUidSticky && opUidTid === curTid()) opUidSticky = opUid;
        if (opUid && curTid() && !opUidTid) { opUidTid = curTid(); opUidSticky = opUidSticky || opUid; }
        const posts = boxes.map((b, i) => parsePost(b, i, opUid, postArgs, attachByFloor)).filter(isCommitablePost);
        if (opUidOverride === undefined && posts.length && title && posts[0].text.startsWith(title)) {
            posts[0].text = cleanText(posts[0].text.slice(title.length));
        }
        const hot = doc === document
            ? hotBoxes.slice(0, 5).map((b, i) => parsePost(b, i, opUid, postArgs, attachByFloor)).filter(p => p.text || p.imgs.length)
            : [];
        return { kind: 'posts', title, posts, hot, replies: (postArgs && postArgs.topicReplies) || '' };
    }

    function extractPager(doc, baseUrl) {
        doc = doc || document;
        baseUrl = baseUrl || location.href;
        const isRead = location.pathname.includes('read');
        const pathKey = isRead ? 'read.php' : 'thread.php';
        const cur = new URLSearchParams(location.search).get('tid');
        const links = [...doc.querySelectorAll('#m_pbtnbtm a[href], #pagebbtm a[href], #m_pbtntop a[href], #pagebbtop a[href], #m_threads > .uitxt1 a[href]')];
        const seen = new Set();
        const out = [];
        for (const a of links) {
            // Live NGA writes "下一页(3)" / "上一页(1)", and pageBtn later uses ">"
            // with title "加载下一页" plus nbsp-padded numbers. Exact "下一页" is rare.
            const t = pagerToken(a);
            if (!t) continue;
            let u;
            try { u = new URL(a.getAttribute('href') || '', baseUrl); } catch (err) { continue; }
            if (!u.pathname.includes(pathKey)) continue;
            if (isRead && cur && u.searchParams.get('tid') !== cur) continue;
            const key = (u.searchParams.get('page') || '') + '|' + t;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ t, href: u.href });
        }
        return out;
    }

    // Normalized pager label, or '' when the anchor is not a page control.
    function pagerToken(el) {
        const title = String((el && el.getAttribute && el.getAttribute('title')) || '');
        const raw = String((el && el.textContent) || '')
            .replace(/\u00a0/g, '')
            .replace(/[\u0323\u0324\u200b]/g, '')
            .trim();
        const labeled = raw.match(/^(首页|尾页|上一页|下一页|上页|下页|前页)(?:\s*[（(]\d+[)）])?$/);
        if (labeled) return labeled[1] === '前页' ? '上一页' : labeled[1];
        if (/^\d{1,4}$/.test(raw)) return raw;
        if (/^>{1,2}$/.test(raw) || /下一页|加载下一页/.test(title)) return '>';
        if (/^<{1,2}$/.test(raw) || /上一页|加载上一页/.test(title)) return '<';
        return '';
    }

    // __PAGE = {0: base, 1: last page, 2: current page, 3: posts per page}
    function pageMeta(doc) {
        try {
            for (const src of scriptTexts(doc || document)) {
                const m = src.match(/__PAGE\s*=\s*\{0\s*:\s*'([^']*)'\s*,\s*1\s*:\s*(-?\d+)\s*,\s*2\s*:\s*(-?\d+)\s*,\s*3\s*:\s*(\d+)/);
                if (!m) continue;
                const max = parseInt(m[2], 10);
                const cur = parseInt(m[3], 10);
                const per = parseInt(m[4], 10);
                return {
                    base: m[1],
                    max: Number.isFinite(max) ? max : 0,
                    cur: Number.isFinite(cur) ? cur : 0,
                    per: per >= 5 && per <= 100 ? per : 20,
                };
            }
        } catch (err) { /* no script */ }
        return null;
    }

    const JUNK_BOARD_NAME = /^(后页|前页|发表新帖|精华区|下一页|上一页|首页|尾页|后页|\[\s*\]|\d+)$/;

    function discoverPageBoards(doc) {
        doc = doc || document;
        const out = [];
        const seen = new Set();
        const add = (fid, name) => {
            const id = String(fid || '').trim();
            if (!id || !/^-?\d+$/.test(id) || seen.has(id)) return;
            const label = tidyName(name).replace(/^\[|\]$/g, '').trim();
            if (label && (JUNK_BOARD_NAME.test(label) || /^\d+$/.test(label) || /^https?:/i.test(label) || /更多内容|BUG\s*反馈|建议及/.test(label))) return;
            seen.add(id);
            out.push({ fid: id, name: label || ('fid ' + id) });
        };
        add(pageFid(doc), pageBoardName(doc));
        (boards || []).forEach(b => add(b.fid, b.name));
        const pick = sel => [...doc.querySelectorAll(sel)];
        const subRoot = doc.getElementById('sub_forums') || doc.getElementById('sub_forums_c') || doc.querySelector('.subforum');
        const candidates = [
            ...pick('#m_nav a[href*="fid="]'),
            ...pick('.nav_link[href*="fid="]'),
            ...(subRoot ? [...subRoot.querySelectorAll('a[href*="fid="]')] : []),
            ...pick('#favorite_forums a[href*="fid="], #favor_forums a[href*="fid="], #userinfo a[href*="fid="], #ucp a[href*="thread.php"][href*="fid="]'),
        ];
        candidates.forEach(a => {
            const href = a.getAttribute('href') || '';
            if (/recommend=|order_by=|page=|favor=|key=|authorid=|content=/.test(href) && !/ff=/.test(href)) return;
            add(fidFromHref(href), a.textContent);
        });
        return out;
    }

    // Board names seen on real pages, keyed by fid. Recent entries only
    // carry a fid, so this is where the home picker gets their names.
    const BOARD_NAME_CAP = 400;
    const isFidLabel = (name, fid) => !name || /^fid\s*-?\d+$/i.test(String(name).trim()) || String(name).trim() === String(fid);
    function boardNameMap() {
        const m = GM_getValue('cad_board_names', {});
        return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
    }
    function cleanBoardLabel(name) {
        const label = tidyName(name).replace(/^\[|\]$/g, '').trim();
        if (!label || JUNK_BOARD_NAME.test(label) || /^\d+$/.test(label) || /^https?:/i.test(label) || /^fid\s*-?\d+$/i.test(label)) return '';
        return label;
    }
    function forumDataNames(doc) {
        // NGA's own forum map: each entry is fid -> [fid, name, ...].
        // Only real assignments are read, not a mention of the variable.
        const out = [];
        for (const src of scriptTexts(doc || document)) {
            const at = src.search(/__ALL_FORUM_DATA\s*=/);
            if (at < 0) continue;
            const re = /'(-?\d+)'\s*:\s*\[\s*'?(-?\d+)'?\s*,\s*'((?:[^'\\]|\\.)*)'/g;
            re.lastIndex = at;
            let m;
            while ((m = re.exec(src))) if (m[1] === m[2]) out.push({ fid: m[1], name: m[3] });
        }
        return out;
    }
    function learnBoardNames(list) {
        const map = boardNameMap();
        let changed = false;
        (list || []).forEach(b => {
            const fid = String(b && b.fid || '').trim();
            const name = cleanBoardLabel(b && b.name);
            if (!/^-?\d+$/.test(fid) || !name || map[fid] === name) return;
            if (!(fid in map) && Object.keys(map).length >= BOARD_NAME_CAP) return;
            map[fid] = name;
            changed = true;
        });
        if (!changed) return;
        GM_setValue('cad_board_names', map);
        // Backfill saved boards that were stored as "fid N".
        let fixed = false;
        (boards || []).forEach(b => {
            if (isFidLabel(b.name, b.fid) && map[String(b.fid)]) { b.name = map[String(b.fid)]; fixed = true; }
        });
        if (fixed) GM_setValue('cad_boards', boards);
    }
    function knownBoardName(fid) {
        const n = boardNameMap()[String(fid)];
        return n && !isFidLabel(n, fid) ? n : '';
    }
    function learnPageBoardNames(doc, data) {
        doc = doc || document;
        const list = [];
        forumDataNames(doc).forEach(b => list.push(b));
        if (data && data.kind === 'home') {
            (data.groups || []).forEach(g => (g.boards || []).forEach(b => list.push(b)));
            (data.favorites || []).forEach(b => list.push(b));
        }
        const fid = pageFid(doc);
        const name = pageBoardName(doc);
        if (fid && name) list.push({ fid, name });
        learnBoardNames(list);
    }

    function rememberRecent(entry) {
        const tid = String(entry && entry.tid || '');
        if (!tid) return;
        let recent = GM_getValue('cad_recent', []);
        if (!Array.isArray(recent)) recent = [];
        recent = recent.filter(t => String(t.tid) !== tid);
        recent.unshift({ tid, fid: String(entry.fid || ''), title: entry.title || ('tid ' + tid) });
        if (recent.length > 20) recent.length = 20;
        GM_setValue('cad_recent', recent);
    }

    function threadEntry(t) {
        const tid = String(t && t.tid || ((t && t.href) || '').match(/tid=(\d+)/) && ((t.href || '').match(/tid=(\d+)/) || [])[1] || '');
        if (!tid) return null;
        const title = tidyName(t.title) || ('tid ' + tid);
        if (isJunkTopicTitle(title)) return null;
        const href = t.href || ('/read.php?tid=' + encodeURIComponent(tid));
        return { tid, title, href, fid: t.fid || '' };
    }

    function uniqueThreads(lists) {
        const out = [], seen = new Set();
        lists.forEach(list => (list || []).forEach(t => {
            const e = threadEntry(t);
            if (!e || seen.has(e.tid)) return;
            seen.add(e.tid);
            out.push(e);
        }));
        return out;
    }

    function sidebarFavorites() {
        const fromPage = (document.querySelector('#m_threads') && /favor=/.test(location.search || location.href))
            ? ((extractTopics() || {}).topics || [])
            : [];
        const cached = (favorCache && favorTopicsOk(favorCache.topics)) ? favorCache.topics : [];
        return uniqueThreads([savedThreads, fromPage, cached]);
    }

    function sidebarRecent() {
        const recent = GM_getValue('cad_recent', []);
        const current = (lastData && lastData.kind === 'posts' && curTid())
            ? [{ tid: curTid(), title: lastData.title, fid: pageFid() }]
            : [];
        const favIds = new Set(sidebarFavorites().map(t => t.tid));
        return uniqueThreads([recent, current]).filter(t => !favIds.has(t.tid));
    }

    function applyFavorDoc(doc, url) {
        const data = extractTopics(doc, url);
        const topics = ((data && data.topics) || []).map(t => ({ tid: t.tid, title: t.title, href: t.href, fid: t.fid || '' }));
        if (!favorTopicsOk(topics)) {
            // Decoded body still looks garbled: keep the previous good cache, or stay empty.
            return topics;
        }
        favorCache = { at: Date.now(), topics, v: FAVOR_CACHE_VER };
        try { GM_setValue('cad_fav_cache', favorCache); } catch (err) { /* ignore */ }
        return topics;
    }

    function ensureFavs() {
        if (TEST) return;
        favorCache = readFavorCache();
        const fresh = favorCache && favorCache.at && (Date.now() - favorCache.at < 5 * 60 * 1000) && favorTopicsOk(favorCache.topics);
        if (fresh || favorPending) return;
        favorPending = true;
        const host = location.host || 'bbs.nga.cn';
        const favUrl = (location.protocol || 'https:') + '//' + host + '/thread.php?favor=1';
        fetch(favUrl, { credentials: 'include', method: 'GET' })
            .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return decodeRes(r); })
            .then(txt => {
                const doc = new DOMParser().parseFromString(txt, 'text/html');
                applyFavorDoc(doc, (location.origin || ('https://' + host)) + '/thread.php?favor=1');
                if (store.on && !covered) renderApp();
            })
            .catch(() => {})
            .finally(() => { favorPending = false; });
    }

    function isIndexPage(doc) {
        // The NGA front page: path / or /index.php, with no thread/board list.
        // A parsed doc inherits the live page URL as baseURI, so only the
        // live document may decide from the address bar.
        if (doc && doc !== document) return false;
        const p = (location.pathname || '').replace(/\/+$/, '') || '/';
        return p === '/' || p === '/index.php' || p === '/index';
    }

    function extractHome(doc) {
        doc = doc || document;
        const groups = [];
        const byName = new Map();
        const seen = new Set();
        const inChrome = el => el && el.closest && el.closest('#cad__root, #m_nav, #userinfo, #ucp, header, footer, .nav, #breadcrumbs, .crumbs, #favorite_forums, #favor_forums');
        const headings = [...doc.querySelectorAll('h1, h2, h3, h4')].filter(h => !inChrome(h) && tidyName(h.textContent));
        const groupFor = a => {
            // Last heading that precedes this link in document order. A
            // heading that wraps the link itself does not count as its group.
            let name = '';
            for (const h of headings) {
                if (h.contains(a)) continue;
                if (h.compareDocumentPosition(a) & 4 /* Node.DOCUMENT_POSITION_FOLLOWING */) name = tidyName(h.textContent);
                else break;
            }
            return name;
        };
        const add = (fid, name, group) => {
            const id = String(fid || '').trim();
            if (!id || !/^-?\d+$/.test(id) || seen.has(id)) return;
            const label = tidyName(name).replace(/^\[|\]$/g, '').trim();
            if (!label || JUNK_BOARD_NAME.test(label) || /^\d+$/.test(label) || /^https?:/i.test(label)) return;
            seen.add(id);
            const key = group || '';
            if (!byName.has(key)) { byName.set(key, { name: group, boards: [] }); groups.push(byName.get(key)); }
            byName.get(key).boards.push({ fid: id, name: label });
        };
        [...doc.querySelectorAll('a[href*="fid="]')].forEach(a => {
            if (inChrome(a)) return;
            const href = a.getAttribute('href') || '';
            if (/recommend=|order_by=|page=|favor=|key=|authorid=|content=/.test(href) && !/ff=/.test(href)) return;
            add(fidFromHref(href), a.textContent, groupFor(a));
        });
        // Boards the viewer favorited on NGA itself, from the page's own
        // favorites block. Kept separate from groups (and from Saved, which
        // is the script's local list) so the picker shows them as one module.
        const favorites = [];
        const favSeen = new Set();
        [...doc.querySelectorAll('#favorite_forums a[href*="fid="], #favor_forums a[href*="fid="]')].forEach(a => {
            const href = a.getAttribute('href') || '';
            if (/recommend=|order_by=|page=|favor=|key=|authorid=|content=/.test(href) && !/ff=/.test(href)) return;
            const id = String(fidFromHref(href) || '').trim();
            if (!id || !/^-?\d+$/.test(id) || favSeen.has(id)) return;
            const label = tidyName(a.textContent).replace(/^\[|\]$/g, '').trim();
            if (!label || JUNK_BOARD_NAME.test(label) || /^\d+$/.test(label) || /^https?:/i.test(label)) return;
            favSeen.add(id);
            favorites.push({ fid: id, name: label });
        });
        return { kind: 'home', board: 'Boards', groups: groups.filter(g => g.boards.length), favorites };
    }

    function indexCatalogueSize(data) {
        const groups = ((data && data.groups) || []).reduce((a, g) => a + ((g.boards && g.boards.length) || 0), 0);
        return groups + (((data && data.favorites) || []).length);
    }

    // The NGA index fills its board list after the first paint. Until that
    // list (or __ALL_FORUM_DATA) is here, a count of only Recent/Saved is wrong.
    function indexStillLoading(data) {
        if (!isIndexPage()) { homeWaitSince = 0; return false; }
        if (indexCatalogueSize(data) > 0 || forumDataNames(document).length > 0) {
            homeWaitSince = 0;
            return false;
        }
        const mount = document.querySelector('#m_forums, #m_left, #mc, #index_forums');
        const mountEmpty = !!(mount && !mount.querySelector('a[href*="fid="]'));
        const hasLocal = ((sidebarRecent && sidebarRecent()) || []).length > 0 || (boards || []).length > 0;
        // No catalogue mount and nothing saved locally: this index really is empty.
        if (!mountEmpty && !hasLocal) return false;
        if (!homeWaitSince) homeWaitSince = Date.now();
        if (Date.now() - homeWaitSince > 12000) return false;
        return true;
    }

    function extract() {
        let data;
        if (document.querySelector('#m_posts')) data = extractPosts();
        else if (document.querySelector('#m_threads')) data = extractTopics();
        else if (isIndexPage()) data = extractHome();
        else data = { kind: 'idle' };
        if (data) data.pager = extractPager();
        if (data && data.kind !== 'idle') {
            try { learnPageBoardNames(document, data); } catch (err) { /* names are best effort */ }
        }
        if (data && data.kind === 'posts' && curTid()) {
            rememberRecent({ tid: curTid(), fid: pageFid(), title: data.title });
        }
        return data;
    }

    /* ================= locations ================= */
    function walkUcpName(obj, depth) {
        if (!obj || depth > 6) return '';
        if (typeof obj === 'string') {
            const decoded = decodeUuname(obj);
            const n = cleanAuthorName(decoded || obj);
            return n && !isUidLabel(n) ? n : '';
        }
        if (typeof obj !== 'object') return '';
        const direct = obj.uuname || obj.uuName || obj.username || obj.nickname || obj.name || obj.uname;
        const fromDirect = walkUcpName(direct, depth + 1);
        if (fromDirect) return fromDirect;
        if (Array.isArray(obj)) {
            for (const item of obj) {
                const n = walkUcpName(item, depth + 1);
                if (n) return n;
            }
        }
        const row = obj[0] || obj['0'];
        if (row && row !== obj) {
            const n = walkUcpName(row, depth + 1);
            if (n) return n;
        }
        if (obj.data && obj.data !== obj) {
            const n = walkUcpName(obj.data, depth + 1);
            if (n) return n;
        }
        return '';
    }

    function nameFromUcpData(res) {
        if (!res) return '';
        const data = res.data !== undefined ? res.data : res;
        return walkUcpName(data, 0);
    }

    function rememberName(uid, name, source) {
        const id = String(uid || '');
        const n = cleanAuthorName(name);
        if (!id || !n || isUidLabel(n)) return false;
        const prev = nameSources[id];
        const rank = { 'page-userinfo': 3, 'page-dom': 3, 'cache': 2, 'ucp': 1 };
        const incoming = rank[source] || 0;
        const existing = rank[prev] || 0;
        // Do not replace a real page name with a weaker source.
        if (userNameMap[id] && !isUidLabel(userNameMap[id]) && incoming < existing) return false;
        userNameMap[id] = n;
        nameCache[id] = n;
        if (source && (incoming > existing || !nameSources[id])) nameSources[id] = source;
        const keys = Object.keys(nameCache);
        if (keys.length > 800) {
            keys.slice(0, 400).forEach(k => { delete nameCache[k]; delete nameSources[k]; });
        }
        try { GM_setValue('cad_name_cache', nameCache); } catch (err) { /* ignore */ }
        return true;
    }

    function locFromUcpData(res) {
        if (!res) return '';
        const data = res.data !== undefined ? res.data : res;
        const row = Array.isArray(data) ? data[0] : (data && (data[0] || data['0'] || data));
        return (row && (row.ipLoc || row.iploc || row.ip_loc)) || (data && data.ipLoc) || '';
    }

    function ucpUrls(uid) {
        const host = (typeof location !== 'undefined' && location.host) ? location.host : 'bbs.nga.cn';
        const proto = (typeof location !== 'undefined' && location.protocol === 'http:') ? 'http:' : 'https:';
        const base = proto + '//' + host + '/nuke.php';
        const id = encodeURIComponent(String(uid || ''));
        // Official NGA call is __lib=ucp&__act=get&lite=js&uid=. __output=11 is JSON;
        // __output=8 is the same payload, often prefixed with window.script_muti_get_var_store=.
        return [
            base + '?__lib=ucp&__act=get&lite=js&uid=' + id + '&__output=11',
            base + '?__lib=ucp&__act=get&uid=' + id + '&__output=8',
            base + '?__lib=ucp&__act=get&lite=js&uid=' + id,
        ];
    }

    let lastNameProbe = null;
    const ucpInflight = Object.create(null);
    const ucpQueue = [];
    let ucpBusy = false;
    let ucpGaveUp = false;
    const UCP_GAP = TEST ? 0 : 300;

    function rememberLoc(id, loc) {
        if (!id || !loc) return;
        const keys = Object.keys(locCache);
        if (keys.length > 800) keys.slice(0, 400).forEach(k => delete locCache[k]);
        locCache[id] = loc;
        GM_setValue('cad_loc_cache', locCache);
    }

    function probeUcpUrl(uid, url) {
        const report = { uid: String(uid || ''), url: url, status: 0, contentType: '', bodyHead: '', parseError: '', name: '', loc: '' };
        return fetch(url, { credentials: 'include', method: 'GET' })
            .then(r => {
                report.status = r.status;
                report.contentType = (r.headers && r.headers.get && r.headers.get('content-type')) || '';
                if (r.status === 503) ucpGaveUp = true;
                return decodeRes(r);
            })
            .then(text => {
                report.bodyHead = String(text || '').slice(0, 300);
                const parsed = parseNukeJson(text);
                if (!parsed.ok) {
                    report.parseError = parsed.error || 'parse failed';
                    lastNameProbe = report;
                    return { report, data: null };
                }
                report.name = nameFromUcpData(parsed.data);
                report.loc = locFromUcpData(parsed.data);
                lastNameProbe = report;
                return { report, data: parsed.data };
            })
            .catch(err => {
                report.parseError = (err && err.message) ? err.message : String(err);
                lastNameProbe = report;
                return { report, data: null };
            });
    }

    function actuallyFetchUcp(uid) {
        const id = String(uid || '');
        if (ucpGaveUp) return Promise.resolve(lastNameProbe ? { report: lastNameProbe, blocked: true } : null);
        const urls = ucpUrls(id);
        let i = 0;
        const step = () => {
            if (ucpGaveUp) return Promise.resolve({ report: lastNameProbe, blocked: true });
            if (i >= urls.length) return Promise.resolve(null);
            const url = urls[i++];
            return probeUcpUrl(id, url).then(out => {
                const status = out && out.report && out.report.status;
                // The live ucp API returns 503 / text/html with an empty body.
                // Stop every further ucp call in this page session after the first 503.
                if (status === 503) {
                    ucpGaveUp = true;
                    return { loc: '', name: '', report: out.report, blocked: true };
                }
                if (out && out.data) {
                    const loc = (out.report && out.report.loc) || locFromUcpData(out.data);
                    const name = (out.report && out.report.name) || nameFromUcpData(out.data);
                    if (loc) rememberLoc(id, loc);
                    if (name) rememberName(id, name, 'ucp');
                    return { loc, name, report: out.report };
                }
                // Parsed failure or HTTP failure: try the next official-style URL.
                return step();
            });
        };
        return step();
    }

    function fetchUcp(uid) {
        const id = String(uid || '');
        if (!id || !/^\d+$/.test(id)) return Promise.resolve(null);
        if (ucpGaveUp) return Promise.resolve(null);
        if (ucpInflight[id]) return ucpInflight[id];
        const req = new Promise(resolve => {
            ucpQueue.push({ id, resolve });
            pumpUcp();
        }).finally(() => { delete ucpInflight[id]; });
        ucpInflight[id] = req;
        return req;
    }

    function pumpUcp() {
        if (ucpGaveUp && ucpQueue.length) {
            while (ucpQueue.length) {
                const item = ucpQueue.shift();
                try { item.resolve(null); } catch (err) { /* ignore */ }
            }
            ucpBusy = false;
            return;
        }
        if (ucpBusy || !ucpQueue.length) return;
        ucpBusy = true;
        const { id, resolve } = ucpQueue.shift();
        actuallyFetchUcp(id)
            .then(r => resolve(r || null))
            .catch(() => resolve(null))
            .finally(() => {
                const done = () => { ucpBusy = false; pumpUcp(); };
                if (UCP_GAP) setTimeout(done, UCP_GAP);
                else done();
            });
    }

    function applyCachedNames(posts) {
        (posts || []).forEach(p => {
            if (!p || !p.uid) return;
            if (nameCache[p.uid] && !isUidLabel(nameCache[p.uid])) {
                userNameMap[p.uid] = nameCache[p.uid];
                if (!nameSources[p.uid]) nameSources[p.uid] = 'cache';
            }
            if (p.name && !isUidLabel(p.name)) {
                if (!nameSources[p.uid]) nameSources[p.uid] = 'page-dom';
                return;
            }
            const n = userNameMap[p.uid] || nameCache[p.uid];
            if (n && !isUidLabel(n)) p.name = n;
        });
    }

    function ensureLocs() {
        if (!lastData || lastData.kind !== 'posts') return;
        applyCachedNames(lastData.posts);
        applyCachedNames(lastData.hot);
        const uids = [...new Set([...(lastData.posts || []), ...(lastData.hot || [])].map(p => p.uid).filter(Boolean))];
        uids.filter(u => /^\d+$/.test(u)).forEach(uid => {
            const needLoc = !(uid in locMap);
            const needName = !userNameMap[uid] && !nameCache[uid] && (lastData.posts || []).some(p => p.uid === uid && isUidLabel(p.name));
            if (!needLoc && !needName) return;
            if (needLoc) locMap[uid] = locCache[uid] || '';
            fetchUcp(uid).then(r => {
                let changed = false;
                if (r && r.loc && locMap[uid] !== r.loc) { locMap[uid] = r.loc; changed = true; }
                if (r && r.name) {
                    applyCachedNames(lastData && lastData.posts);
                    applyCachedNames(lastData && lastData.hot);
                    changed = true;
                }
                if (changed) scheduleLocRender();
            });
        });
    }

    function scheduleLocRender() {
        if (locRenderTimer) return;
        locRenderTimer = setTimeout(() => {
            locRenderTimer = null;
            if (store.on && !covered && !document.hidden) renderApp();
        }, 400);
    }

    let nameWatchStarted = false;
    function watchHydratedNames() {
        if (TEST || nameWatchStarted) return;
        nameWatchStarted = true;
        [400, 1200, 3000, 8000].forEach(ms => setTimeout(() => {
            ingestLiveUserInfo();
            ingestHydratedAuthors();
            if (lastData && lastData.kind === 'posts') {
                const before = (lastData.posts || []).map(p => p.name).join('\0');
                applyCachedNames(lastData.posts);
                applyCachedNames(lastData.hot);
                if ((lastData.posts || []).map(p => p.name).join('\0') !== before) scheduleLocRender();
            }
            ensureLocs();
        }, ms));
    }

    /* ================= links ================= */
    function linkifySegments(value) {
        const textValue = String(value || '');
        const re = /https?:\/\/[^\s<>"']+/g;
        const out = [];
        let last = 0;
        let m;
        while ((m = re.exec(textValue))) {
            if (m.index > last) out.push({ type: 'text', value: textValue.slice(last, m.index) });
            let url = m[0];
            const trail = url.match(/[),.;:!?]+$/);
            let extra = '';
            if (trail) { extra = trail[0]; url = url.slice(0, -extra.length); }
            out.push({ type: 'link', value: url });
            if (extra) out.push({ type: 'text', value: extra });
            last = m.index + m[0].length;
        }
        if (last < textValue.length) out.push({ type: 'text', value: textValue.slice(last) });
        return out;
    }

    function linkProps(url) {
        try {
            const u = new URL(url, location.href);
            if (/nga\.cn|ngabbs\.com|ngacn\.cc|nga\.178\.com/i.test(u.host)) return { href: u.href };
            return { href: u.href, target: '_blank', rel: 'noopener noreferrer' };
        } catch (err) {
            return { href: url };
        }
    }

    /* ================= commands ================= */
    const CMDS = ['help', 'home', 'search:', 'board', 'board list', 'board add', 'board del', 'board fid', 'next page', 'prev page', 'go page', 'open', 'ls', 'top', 'floor', 'sort reply', 'sort post', 'author', 'author off', 'reply', 'quote', 'post', 'bookmark', 'bookmark list', 'unbookmark', 'vote', 'noti', 'user', 'send', 'theme', 'claude', 'reddit', 'lobsters', 'hn', 'dark', 'light', 'img', 'op', 'expand', 'vim', 'autopage', 'compact', 'pause', 'togglekey', 'clear', 'exit', 'version', 'pwd', 'whoami'];
    const NEEDS_ARG = new Set(['search:', 'board', 'board add', 'board del', 'board fid', 'go page', 'open', 'floor', 'author', 'reply', 'quote', 'post', 'vote', 'user', 'togglekey']);

    function helpOut() {
        return [
            line('<b>boards and threads</b>  <span class="cad-faint">a leading / is optional</span>', 'cad-sect'),
            line(esc('ls · open <n>          list what is loaded, or open topic n'), 'cad-dim'),
            line(esc('home               open the board picker'), 'cad-dim'),
            line(esc('next · prev · go page <n> · top · floor <n>'), 'cad-dim'),
            line(esc('sort reply · sort post latest reply, or latest new thread'), 'cad-dim'),
            line(esc('search: <words>        this board when a fid is known'), 'cad-dim'),
            line(esc('search: -g <words>     the whole site'), 'cad-dim'),
            line(esc('op · author <uid|name> · author off'), 'cad-dim'),
            line('<b>saved</b>', 'cad-sect'),
            line(esc('board list · board add [name] · board <n> · board del <n> · board fid <fid>'), 'cad-dim'),
            line(esc('bookmark · unbookmark  this thread. y confirms. bookmark list'), 'cad-dim'),
            line('<b>write</b>', 'cad-sect'),
            line(esc('reply [text] · reply <floor> [text] · quote <floor> [text]'), 'cad-dim'),
            line(esc('post [title]           new thread in the current board'), 'cad-dim'),
            line(esc('vote <floor>           recommend that floor'), 'cad-dim'),
            line(esc('y / n / edit           nothing is posted before y. quote <floor> quotes that floor.'), 'cad-dim'),
            line('<b>people</b>', 'cad-sect'),
            line(esc('user [uid|name] · whoami · noti'), 'cad-dim'),
            line('<b>view</b>', 'cad-sect'),
            line(esc('img · op · expand · vim · autopage · compact · pause'), 'cad-dim'),
            line(esc('theme · claude · reddit · lobsters · hn · dark · light · togglekey <key>'), 'cad-dim'),
            line('<b>keys</b>', 'cad-sect'),
            line(esc('` toggles outside text fields. Esc closes help or a draft, then covers.'), 'cad-dim'),
            line(esc('Ctrl+[ leaves the prompt. Tab completes. Click a post to expand it.'), 'cad-dim'),
            line(esc('vim is off until you run vim. h/l scroll one screen and do not change pages.'), 'cad-dim'),
            line(esc('clear · exit · version · pwd'), 'cad-dim'),
        ];
    }

    function saveBoards() { GM_setValue('cad_boards', boards); }

    function gotoBoard(fid) {
        const u = new URL('/thread.php', location.href);
        u.searchParams.set('fid', fid);
        location.href = u.href;
    }

    function resolveBoardOp(op) {
        if (!/^-?\d+$/.test(op)) return null;
        const n = parseInt(op, 10);
        if (n >= 1 && n <= boards.length) return { type: 'index', index: n - 1, fid: String(boards[n - 1].fid) };
        return { type: 'fid', fid: op };
    }

    function boardCmd(sub) {
        const parts = sub.split(/\s+/).filter(Boolean);
        const op = parts[0] || '';
        const arg = parts.slice(1).join(' ');
        if (!op || op === 'list' || op === 'ls') {
            const cur = pageFid();
            const rows = boards.map((b, i) =>
                line('<span class="cad-topicnum">' + (i + 1) + '</span> <a class="cad-pagelink' + (String(b.fid) === String(cur) ? ' cad-boardcur' : '') + '" href="/thread.php?fid=' + encodeURIComponent(b.fid) + '">' + esc(b.name) + '</a> <span class="cad-faint">fid=' + esc(String(b.fid)) + (String(b.fid) === String(cur) ? ' · current' : '') + '</span>'));
            return [
                line(esc('board add [name] · board <n> · board del <n> · board fid <fid>'), 'cad-faint'),
                ...(rows.length ? rows : [line('No favorites yet. board add saves this board, or use board fid <fid>.', 'cad-faint')]),
            ];
        }
        if (op === 'add') {
            const fid = pageFid();
            if (!fid) return [line('No board id on this page. Open a board, or use board fid <fid>.', 'cad-faint')];
            const name = arg || pageBoardName() || knownBoardName(fid) || (lastData && lastData.board) || ('fid ' + fid);
            if (!boards.some(b => String(b.fid) === String(fid))) {
                boards.push({ fid: String(fid), name });
                saveBoards();
            }
            return [line('Saved ' + esc(name) + ' (fid=' + esc(String(fid)) + ').', 'cad-faint')];
        }
        if (op === 'del' || op === 'rm') {
            const n = parseInt(arg, 10);
            if (n >= 1 && n <= boards.length) {
                const removed = boards.splice(n - 1, 1)[0];
                saveBoards();
                return [line('Removed ' + esc(removed.name) + '.', 'cad-faint')];
            }
            return [line(esc('usage: board del <n>'), 'cad-faint')];
        }
        if (op === 'fid' && arg) {
            gotoBoard(arg);
            return null;
        }
        const target = resolveBoardOp(op);
        if (target) {
            gotoBoard(target.fid);
            return null;
        }
        return [line(esc('usage: board list | add [name] | del <n> | <n> | fid <fid>'), 'cad-faint')];
    }

    function doSearch(kw, global) {
        const u = new URL('/thread.php', location.href);
        u.searchParams.set('key', kw);
        const fid = pageFid();
        if (!global && fid) u.searchParams.set('fid', fid);
        location.href = u.href;
    }

    function loadedPosts() {
        return lastData && lastData.kind === 'posts' ? lastData.posts.filter(p => !p.sep) : [];
    }

    function sortTarget(kind, doc) {
        doc = doc || document;
        const replySort = kind !== 'post' && kind !== 'new';
        const labelRe = replySort ? /\u6700\u65b0\u56de\u590d|\u6700\u540e\u56de\u590d|\u56de\u590d\u65f6\u95f4/ : /\u6700\u65b0\u53d1\u5e03|\u53d1\u5e16\u65f6\u95f4|\u53d1\u5e03\u65f6\u95f4|\u4e3b\u9898\u65f6\u95f4/;
        const link = [...doc.querySelectorAll('a[href*="order_by"], a[href*="orderby"]')].find(a => labelRe.test(a.textContent || ''));
        if (link) {
            try { return new URL(link.getAttribute('href'), location.href).href; } catch (err) { /* fall through */ }
        }
        const u = new URL('/thread.php', location.href);
        const fid = pageFid(doc);
        if (fid) u.searchParams.set('fid', fid);
        u.searchParams.set('order_by', replySort ? 'lastpostdesc' : 'postdatedesc');
        return u.href;
    }

    function floorTarget(n, posts, tid) {
        const perPage = 20;
        const post = (posts || []).find(p => p.floor === n);
        if (post && post.pid && tid) {
            const u = new URL('/read.php', location.href);
            u.searchParams.set('tid', tid);
            u.searchParams.set('pid', String(post.pid));
            return { type: 'pid', href: u.href, page: Math.floor(Math.max(0, n) / perPage) + 1 };
        }
        const page = Math.floor(Math.max(0, n) / perPage) + 1;
        const u = new URL('/read.php', location.href);
        if (tid) u.searchParams.set('tid', tid);
        u.searchParams.set('page', String(page));
        return { type: 'page', href: u.href, page };
    }

    function authorTarget(token, posts, tid) {
        const raw = String(token || '').trim();
        if (!raw || raw === 'off' || raw === 'clear') return { type: 'off' };
        let uid = /^\d+$/.test(raw) ? raw : '';
        let name = '';
        if (!uid) {
            const hit = (posts || []).find(p => p.name && p.name.toLowerCase() === raw.toLowerCase());
            if (!hit || !hit.uid) return { error: 'No uid for that name in the loaded posts. Use author <uid>.' };
            uid = hit.uid;
            name = hit.name;
        }
        const u = new URL('/read.php', location.href);
        if (tid) u.searchParams.set('tid', tid);
        u.searchParams.set('authorid', uid);
        u.searchParams.delete('page');
        return { type: 'author', uid, name, href: u.href };
    }

    function userCard(token) {
        const raw = String(token || '').trim();
        const posts = loadedPosts();
        let uid = /^\d+$/.test(raw) ? raw : '';
        let name = '';
        if (!raw) {
            name = currentUser();
            return { name: name || 'reader', uid: '', loc: '', floors: [] };
        }
        if (!uid) {
            const hit = posts.find(p => p.name && p.name.toLowerCase() === raw.toLowerCase());
            if (hit) { uid = hit.uid; name = hit.name; }
        }
        const mine = posts.filter(p => (uid && p.uid === uid) || (name && p.name === name));
        if (!name && mine[0]) name = mine[0].name;
        const loc = uid && locMap[uid] ? locMap[uid] : '';
        return {
            name: name || raw,
            uid,
            loc,
            floors: mine.map(p => p.floor),
            href: uid ? new URL('/nuke.php?func=ucp&uid=' + encodeURIComponent(uid), location.href).href : '',
        };
    }

    function buildVotePayload(post, tid, fid) {
        if (!post || !post.pid) return { error: 'That floor has no pid, so it cannot be recommended.' };
        const link = document.querySelector('a[href*="recommend"][href*="' + post.pid + '"], a[href*="post_recommend"]');
        const href = link && link.getAttribute('href') && !/^javascript:/i.test(link.getAttribute('href')) ? link.getAttribute('href') : '';
        return {
            action: href || '/nuke.php?__output=11',
            method: 'POST',
            acceptCharset: 'UTF-8',
            fields: [
                { name: '__lib', value: 'post_recommend' },
                { name: '__act', value: 'recommend' },
                { name: '__output', value: '11' },
                { name: 'pid', value: String(post.pid) },
                { name: 'tid', value: String(tid || '') },
                { name: 'fid', value: String(fid || '') },
                { name: 'value', value: '1' },
            ],
            body: 'Upvote #' + post.floor + ' ' + (post.name || '') + ' pid=' + post.pid + ' current ' + (post.likes === '' ? '0' : formatScore(post.likes)),
        };
    }

    function recommendScore(raw) {
        const match = String(raw || '').match(/-?\d+/);
        return match ? String(parseInt(match[0], 10)) : '0';
    }

    function formatScore(likes) {
        if (likes === '' || likes == null) return '';
        const n = Number(likes);
        if (!Number.isFinite(n)) return '';
        return n > 0 ? '+' + n : String(n);
    }

    function bookmarkActionHref(doc) {
        const links = [...(doc || document).querySelectorAll('a[href]')];
        const hit = links.find(a => {
            const href = a.getAttribute('href') || '';
            if (!href || /^javascript:/i.test(href)) return false;
            let path = href;
            try {
                const u = new URL(href, location.href);
                path = u.pathname + u.search;
            } catch (err) { path = href; }
            const low = path.toLowerCase();
            // thread.php?favor=1 is the favorites list, not the add/remove call.
            if (/thread\.php/.test(low)) return false;
            return /topic_favor/.test(low) || (/nuke\.php/.test(low) && /favor/.test(low));
        });
        return hit ? hit.getAttribute('href') : '';
    }

    function buildBookmarkPayload(opts) {
        opts = opts || {};
        const remove = !!opts.remove;
        const link = bookmarkActionHref(document);
        return {
            action: link || '/nuke.php?__output=11',
            method: 'POST',
            acceptCharset: 'UTF-8',
            fields: [
                { name: '__lib', value: 'topic_favor' },
                { name: '__act', value: remove ? 'del' : 'add' },
                { name: '__output', value: '11' },
                { name: 'tid', value: String(opts.tid || '') },
                { name: 'fid', value: String(opts.fid || '') },
            ],
            body: (remove ? 'Remove bookmark' : 'Bookmark thread') + ' tid=' + (opts.tid || '') + (opts.title ? ' ' + opts.title : ''),
        };
    }

    function rememberThread(entry, remove) {
        const tid = String(entry.tid || '');
        if (!tid) return;
        savedThreads = (savedThreads || []).filter(t => String(t.tid) !== tid);
        if (!remove) savedThreads.unshift({ tid, fid: String(entry.fid || ''), title: entry.title || ('tid ' + tid) });
        if (savedThreads.length > 200) savedThreads.length = 200;
        GM_setValue('cad_threads', savedThreads);
    }

    function buildThreadPayload(form, opts) {
        opts = opts || {};
        const fields = formFields(form);
        const contentName = contentFieldName(form);
        if (!contentName) return { error: 'This new-thread form has no content field.' };
        if (!String(opts.subject || '').trim()) return { error: 'A new thread needs a title.' };
        if (!String(opts.text || '').trim()) return { error: 'Write the thread body first.' };
        fields.forEach(f => { if (f.name === contentName) f.value = opts.text; });
        const subjectName = ['post_subject', 'subject', 'title'].find(n => fields.some(f => f.name === n)) || 'post_subject';
        const subject = fields.find(f => f.name === subjectName);
        if (subject) subject.value = opts.subject;
        else fields.push({ name: subjectName, value: opts.subject });
        const actionField = fields.find(f => f.name === 'action');
        if (actionField) actionField.value = 'new';
        else fields.push({ name: 'action', value: 'new' });
        ensureField(fields, 'fid', opts.fid || pageFid());
        ensureField(fields, 'step', '2');
        return {
            action: form.getAttribute('action') || '/post.php?action=new',
            method: (form.getAttribute('method') || 'POST').toUpperCase(),
            acceptCharset: form.getAttribute('accept-charset') || 'GBK',
            fields,
            contentName,
            body: opts.subject + '\n\n' + opts.text,
        };
    }

    function opModeOn() {
        return store.opOnly && !!lastData && lastData.kind === 'posts' && !!opUidSticky;
    }

    function withAuthorid(u) {
        if (!opModeOn()) return u;
        try {
            const x = new URL(u, location.href);
            if (x.pathname.includes('read.php')) x.searchParams.set('authorid', opUidSticky);
            return x.href;
        } catch (err) { return u; }
    }

    function pageNav(dir) {
        if (dir > 0) { goForward(); return; }
        const bounds = pagerBounds();
        if (dir < 0 && bounds.cur <= 1) return;
        const pager = (lastData && lastData.pager) || [];
        const pick = pager.find(l => /^(\u4e0a\u4e00\u9875|\u4e0a\u9875|<{1,2})$/.test(l.t));
        if (pick) { openPageInPlace(withAuthorid(pick.href)); return; }
        const u = new URL(location.href);
        const cur = parseInt(u.searchParams.get('page') || '1', 10);
        const nxt = cur + dir;
        if (nxt < 1) return;
        u.searchParams.set('page', String(nxt));
        openPageInPlace(withAuthorid(u.href));
    }

    function canonPageUrl(href) {
        try {
            const u = new URL(href, location.href);
            const out = new URL(u.pathname, u.origin);
            ['tid', 'stid', 'fid', 'page', 'authorid'].forEach(k => {
                const v = u.searchParams.get(k);
                if (v != null && v !== '') out.searchParams.set(k, v);
            });
            if (!out.searchParams.get('page')) out.searchParams.set('page', '1');
            return out.href;
        } catch (err) { return String(href || ''); }
    }

    function pageNoFromUrl(href) {
        try { return Math.max(1, parseInt(new URL(href, location.href).searchParams.get('page') || '1', 10) || 1); }
        catch (err) { return 1; }
    }

    function postsPerPageNow() {
        const meta = pageMeta(document);
        return meta && meta.per ? meta.per : 20;
    }

    function pageOfFloor(floor, per) {
        const size = per >= 5 ? per : 20;
        return Math.floor(Math.max(0, floor) / size) + 1;
    }

    // Pages whose posts are already in the column. The address bar stays on
    // the page that was opened, so it is not the frontier.
    function loadedPageNumbers() {
        const per = postsPerPageNow();
        const set = new Set([curPageNo()]);
        const posts = (lastData && lastData.posts) || [];
        posts.forEach(p => {
            if (!p || p.sep) {
                const m = String(p && p.sep || '').match(/page\s+(\d+)/);
                if (m) set.add(+m[1]);
                return;
            }
            if (Number.isFinite(p.floor)) set.add(pageOfFloor(p.floor, per));
        });
        loadedPages.forEach(href => set.add(pageNoFromUrl(href)));
        return set;
    }

    function maxLoadedPage() {
        let hi = curPageNo();
        loadedPageNumbers().forEach(n => { if (n > hi) hi = n; });
        return hi;
    }

    function knownLastPage() {
        const meta = pageMeta(document);
        return Math.max(maxPageNo(lastData && lastData.pager), meta && meta.max > 0 ? meta.max : 0);
    }

    function scrollToPage(n) {
        if (!bodyEl || !n) return false;
        const per = postsPerPageNow();
        const sep = [...document.querySelectorAll('.cad-pagesep')].find(el => {
            const m = (el.textContent || '').match(/page\s+(\d+)/);
            return m && +m[1] === n;
        });
        const floorEl = document.getElementById('cad-floor-' + ((n - 1) * per));
        const target = n <= 1 ? (floorEl || bodyEl) : (sep || floorEl);
        if (!target || target === bodyEl) {
            if (n <= 1) { bodyEl.scrollTop = 0; return true; }
            return false;
        }
        const top = Math.max(0, (target.offsetTop || 0) - 8);
        const prev = bodyEl.style.scrollBehavior;
        bodyEl.style.scrollBehavior = 'auto';
        bodyEl.scrollTop = top;
        try { bodyEl.scrollTo({ top, behavior: 'auto' }); } catch (err) { /* scrollTop is already set */ }
        bodyEl.style.scrollBehavior = prev;
        return true;
    }

    function hrefForPage(n) {
        const pager = (lastData && lastData.pager) || [];
        const numbered = pager.find(p => parseInt(p.t, 10) === n);
        if (numbered && numbered.href) return numbered.href;
        const u = new URL(location.href);
        u.searchParams.set('page', String(n));
        return u.href;
    }

    // Next means the page after the last one already in the column, not
    // "whatever the address bar's 下一页 link still points at" (that link
    // stays on page 2 after pages 2 and 3 have been appended).
    function goForward() {
        const target = maxLoadedPage() + 1;
        const last = knownLastPage();
        if (last > 0 && target > last) {
            scrollToPage(maxLoadedPage());
            return;
        }
        if (scrollToPage(target)) return;
        openPageInPlace(withAuthorid(hrefForPage(target)));
    }

    // Stay on this document. A full location load paints the next page at
    // scroll 0 and throws away the posts the reader is looking at.
    function openPageInPlace(href) {
        let abs = href;
        try { abs = canonPageUrl(href); } catch (err) { return; }
        const n = pageNoFromUrl(abs);
        if (loadedPages.has(abs) || inflightPages.has(abs)) {
            scrollToPage(n);
            return;
        }
        nextPageUrl = abs;
        nextPageGuessed = false;
        autoPageError = false;
        loadNextPage();
    }

    function jumpPost(n) {
        const pager = (lastData && lastData.pager) || [];
        const hit = pager.find(l => l.t === String(n));
        if (hit) { openPageInPlace(withAuthorid(hit.href)); return; }
        const u = new URL(location.href);
        u.searchParams.set('page', String(n));
        openPageInPlace(withAuthorid(u.href));
    }

    function contextLine(data) {
        const ctx = viewBits();
        if (data && data.kind === 'topics') {
            const n = (data.topics || []).reduce((a, t) => a + (t.sep ? 0 : 1), 0);
            return [ctx.key ? 'search: ' + ctx.key : data.board, n + ' topics', ctx.sort].filter(Boolean).join(' · ');
        }
        if (data && data.kind === 'posts') {
            const list = store.opOnly ? (data.posts || []).filter(p => p.isOP || p.sep) : (data.posts || []);
            const n = list.reduce((a, p) => a + (p.sep ? 0 : 1), 0);
            const label = store.opOnly
                ? (n ? n + ' OP posts' : (autoPageLoading ? 'loading OP posts' : 'no OP posts on this page'))
                : n + ' posts';
            return [label, ctx.filter, ctx.sort].filter(Boolean).join(' · ');
        }
        return 'No thread or board on this page. /help · /board fid';
    }

    function viewBits() {
        let order = '';
        let key = '';
        let author = '';
        try {
            const u = new URL(location.href);
            order = u.searchParams.get('order_by') || '';
            key = u.searchParams.get('key') || '';
            author = u.searchParams.get('authorid') || '';
        } catch (err) { /* keep defaults */ }
        const sort = /postdate/i.test(order) ? 'latest post' : (order || (key ? '' : 'latest reply'));
        const filter = store.opOnly ? 'OP only' : (author ? 'author ' + author : '');
        return { order, key, author, sort, filter };
    }

    function clearToggleLeak() {
        if (!inputEl) return;
        const key = (store.toggleKey || '`').split('+').pop();
        const v = inputEl.value || typed || '';
        if (v && (v === key || v === '`')) {
            typed = '';
            inputEl.value = '';
            renderApp();
        }
    }

    function focusPrompt() {
        const delay = suppressToggleChar ? 80 : 0;
        setTimeout(() => {
            if (!store.on || covered || !inputEl) return;
            const active = document.activeElement;
            if (active && active !== inputEl && root && !root.contains(active) && active.blur) active.blur();
            inputEl.focus();
            clearToggleLeak();
        }, delay);
    }

    function focusInput(preset) {
        if (!inputEl) return;
        if (typeof preset === 'string') {
            typed = preset;
            inputEl.value = preset;
            renderApp();
        }
        inputEl.focus();
        const len = inputEl.value.length;
        try { inputEl.setSelectionRange(len, len); } catch (err) { /* ignore */ }
    }

    function lsOut() {
        if (!lastData || lastData.kind === 'idle') {
            if (!boards.length) return [line('Nothing loaded. Try help, board list, or board fid <fid>.', 'cad-faint')];
            return [line('favorites', 'cad-sect')].concat(boards.map((b, i) =>
                line('<span class="cad-topicnum">' + (i + 1) + '</span> ' + esc(b.name) + ' <span class="cad-faint">fid=' + esc(String(b.fid)) + '</span>')));
        }
        if (lastData.kind === 'topics') {
            const list = lastData.topics.filter(t => !t.sep);
            return [line(list.length + ' topics', 'cad-faint')].concat(list.map((t, i) =>
                line('<span class="cad-topicnum">' + (i + 1) + '</span> ' + esc(t.title) + ' <span class="cad-faint">· ' + esc(t.replies || '0') + ' replies</span>')));
        }
        if (lastData.kind === 'posts') {
            const list = lastData.posts.filter(p => !p.sep);
            return [line(list.length + ' posts', 'cad-faint')].concat(list.map(p => line(esc(p.head), 'cad-faint')));
        }
        return [line('Nothing loaded.', 'cad-faint')];
    }

    function openN(n) {
        if (!lastData || lastData.kind !== 'topics') {
            finish('open ' + n, [line('This is not a topic list.', 'cad-faint')]);
            return;
        }
        const list = lastData.topics.filter(t => !t.sep);
        const topic = list[n - 1];
        if (!topic) {
            finish('open ' + n, [line('No topic ' + n + ' (' + list.length + ' loaded).', 'cad-faint')]);
            return;
        }
        location.href = topic.href;
    }

    function commandPrefix(v) {
        const raw = String(v || '');
        const slash = raw.startsWith('/');
        return { slash, rest: slash ? raw.slice(1) : raw, raw };
    }

    function slashHits(v) {
        const { rest } = commandPrefix(v);
        const q = rest.toLowerCase();
        return CMDS.filter(c => ('/' + c).startsWith('/' + q) || c.startsWith(q));
    }

    function applyCompletion(cmd, slash) {
        const next = (slash ? '/' : '') + cmd + (NEEDS_ARG.has(cmd) ? ' ' : '');
        typed = next;
        slashIndex = 0;
        renderApp();
        if (inputEl) {
            inputEl.value = next;
            try { inputEl.setSelectionRange(next.length, next.length); } catch (err) { /* ignore */ }
            inputEl.focus();
        }
        return next;
    }

    function tabComplete(v) {
        const { slash, rest } = commandPrefix(v);
        const hits = slashHits(v);
        if (hits.length === 1) {
            applyCompletion(hits[0], slash);
        } else if (hits.length > 1) {
            let p = hits[0];
            for (const c of hits) while (!c.startsWith(p)) p = p.slice(0, -1);
            if (p.length > rest.length) {
                typed = (slash ? '/' : '') + p;
                renderApp();
                if (inputEl) {
                    inputEl.value = typed;
                    try { inputEl.setSelectionRange(typed.length, typed.length); } catch (err) { /* ignore */ }
                }
            } else finish(v, [line(esc(hits.map(c => (slash ? '/' : '') + c).join('  ')), 'cad-faint')]);
        }
    }

    function findFloor(n) {
        if (!lastData || lastData.kind !== 'posts') return null;
        const want = Number(n);
        return lastData.posts.find(p => !p.sep && p.floor === want) || null;
    }

    function parseTarget(rest) {
        const trimmed = String(rest || '').trim();
        if (!trimmed) return { text: '' };
        const m = trimmed.match(/^(\d+)(?:\s+([\s\S]*))?$/);
        if (!m) return { text: trimmed };
        const floor = parseInt(m[1], 10);
        const post = findFloor(floor);
        if (post) return { floor, post, text: (m[2] || '').trim() };
        if (lastData && lastData.kind === 'posts') return { error: 'No floor #' + floor + ' in the loaded posts.' };
        return { text: trimmed };
    }

    /* ================= reply ================= */
    function quoteBlock(quote, tid) {
        const excerpt = String(quote.text || '').replace(/%%IMG\d+%%/g, '[image]').split('\n').slice(0, 12).join('\n');
        const pidTag = quote.pid ? '[pid=' + quote.pid + ',' + (tid || 0) + ',' + quote.floor + ']Reply[/pid] ' : '';
        const who = quote.uid ? '[uid=' + quote.uid + ']' + (quote.author || quote.uid) + '[/uid]' : (quote.author || 'user');
        return '[quote]' + pidTag + '[b]Post by ' + who + ' (#' + quote.floor + '):[/b]\n' + excerpt + '[/quote]\n';
    }

    function findReplyForm(doc) {
        const forms = [...(doc || document).querySelectorAll('form')].filter(f => {
            const action = (f.getAttribute('action') || '').toLowerCase();
            const id = (f.id || '').toLowerCase();
            const name = (f.getAttribute('name') || '').toLowerCase();
            return id === 'postform' || name === 'postform' || action.includes('post.php');
        });
        return forms.find(contentFieldName) || forms[0] || null;
    }

    function contentFieldName(form) {
        if (!form) return '';
        const names = [...form.querySelectorAll('textarea[name], input[name]')].map(el => el.name);
        for (const name of ['post_content', 'content', 'message']) {
            if (names.includes(name)) return name;
        }
        const area = form.querySelector('textarea[name]');
        return area ? area.name : '';
    }

    function formFields(form) {
        const fields = [];
        form.querySelectorAll('input, textarea, select').forEach(el => {
            if (!el.name || el.disabled) return;
            const type = (el.type || '').toLowerCase();
            if (type === 'button' || type === 'submit' || type === 'reset' || type === 'image' || type === 'file') return;
            if ((type === 'checkbox' || type === 'radio') && !el.checked) return;
            let value = el.value;
            if (el.tagName === 'SELECT') {
                const opt = el.selectedOptions && el.selectedOptions[0];
                value = opt ? opt.value : el.value;
            }
            fields.push({ name: el.name, value: value == null ? '' : String(value) });
        });
        return fields;
    }

    function ensureField(fields, name, value) {
        if (value == null || value === '') return;
        const found = fields.find(f => f.name === name);
        if (found) { if (!found.value) found.value = String(value); }
        else fields.push({ name, value: String(value) });
    }

    function buildReplyPayload(form, opts) {
        opts = opts || {};
        const fields = formFields(form);
        const contentName = contentFieldName(form);
        if (!contentName) return { error: 'This reply form has no content field.' };
        const quote = opts.quote || null;
        const body = (quote ? quoteBlock(quote, opts.tid || curTid()) : '') + (opts.text || '');
        if (!String(body).trim()) return { error: 'Write a reply first.' };
        fields.forEach(f => { if (f.name === contentName) f.value = body; });
        if (quote && quote.pid) {
            const pidField = fields.find(f => f.name === 'pid');
            if (pidField) pidField.value = String(quote.pid);
            else fields.push({ name: 'pid', value: String(quote.pid) });
        }
        ensureField(fields, 'tid', opts.tid || curTid());
        ensureField(fields, 'fid', opts.fid || pageFid());
        ensureField(fields, 'action', 'reply');
        ensureField(fields, 'step', '2');
        return {
            action: form.getAttribute('action') || '/post.php',
            method: (form.getAttribute('method') || 'POST').toUpperCase(),
            acceptCharset: form.getAttribute('accept-charset') || 'GBK',
            fields,
            contentName,
            body,
        };
    }

    function interpretReplyResponse(res) {
        res = res || {};
        const plain = String(res.text || '')
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (/\u8bf7\u5148\u767b\u5f55|\u5c1a\u672a\u767b\u5f55|\u8bf7\u767b\u5f55|\u4f60\u8fd8\u6ca1\u6709\u767b\u5f55|not logged in/i.test(plain)) {
            return { ok: false, message: 'NGA says you are not logged in. Sign in on the site, then retry. ' + plain.slice(0, 180) };
        }
        if (/\u53d1\u5e16\u5b8c\u6bd5|\u56de\u590d\u5b8c\u6bd5|\u53d1\u8868\u6210\u529f|\u64cd\u4f5c\u6210\u529f|\u56de\u590d\u6210\u529f/.test(plain)) {
            return { ok: true, message: 'Reply submitted. Refresh the thread to see it.' };
        }
        if (!res.ok) return { ok: false, message: ('NGA reply failed (HTTP ' + (res.status || 0) + '). ' + plain).trim() };
        if (/\u9519\u8bef|\u5931\u8d25|\u9a8c\u8bc1\u7801|\u6ca1\u6709\u6743\u9650|\u7981\u6b62|\u592a\u77ed/.test(plain)) {
            return { ok: false, message: plain.slice(0, 300) || 'NGA rejected the reply.' };
        }
        if (res.url && /read\.php/.test(res.url)) return { ok: true, message: 'Reply submitted. Refresh the thread to see it.' };
        return { ok: false, message: plain.slice(0, 300) || ('Unexpected reply response (HTTP ' + (res.status || 0) + ').') };
    }

    function replyBody(pending) {
        return (pending.quote ? quoteBlock(pending.quote, curTid()) : '') + (pending.text || '');
    }

    function confirmHtml(body) {
        const quote = pendingReply && pendingReply.quote;
        const form = findReplyForm(document);
        const names = form ? formFields(form).map(f => f.name).filter((n, i, a) => a.indexOf(n) === i).join(', ') : '';
        const where = 'tid ' + (curTid() || '?') + ' · fid ' + (pageFid() || 'unknown') + ' · ' + (
            quote ? ('quote #' + quote.floor + (quote.pid ? ' · pid ' + quote.pid : ' · no pid on that floor')) : 'new reply'
        );
        const fields = names
            ? 'Form fields copied from this page: ' + names + '. Hidden values stay in the form and are not shown here.'
            : 'The reply form is not in this page. y loads post.php for this thread and uses its hidden fields.';
        return [
            line(esc('Nothing is sent until you confirm.\n' + where), 'cad-faint'),
            '<pre class="cad-preview">' + esc(body) + '</pre>',
            line(esc(fields), 'cad-faint'),
            line('Submit this reply? <b>y</b> sends it, <b>n</b> cancels, <b>edit</b> revises.', 'cad-faint'),
        ].join('');
    }

    function beginReply(opts) {
        if (!curTid()) {
            finish('reply', [line('Open a thread before replying.', 'cad-faint')]);
            return;
        }
        const post = opts.post || null;
        const quote = post ? {
            pid: post.pid || '',
            floor: post.floor,
            author: post.name || '',
            uid: post.uid || '',
            text: post.text || '',
        } : (opts.quote || null);
        const replyText = opts.text || '';
        if (opts.compose || !String(replyText).trim()) {
            pendingReply = { phase: 'compose', kind: 'reply', quote, text: replyText, sending: false };
            composeText = replyText;
            panel = null;
            if (root) renderApp();
            return;
        }
        pendingReply = { phase: 'confirm', kind: 'reply', quote, text: replyText, sending: false };
        panel = { title: 'reply', html: confirmHtml(replyBody(pendingReply)) };
        if (root) renderApp();
    }

    function cmdReply(rest, kind) {
        const parsed = parseTarget(rest);
        if (parsed.error) {
            finish(kind, [line(esc(parsed.error), 'cad-faint')]);
            return;
        }
        if (kind === 'quote' && !parsed.post) {
            finish('quote', [line(esc('usage: quote <floor> [text]'), 'cad-faint')]);
            return;
        }
        beginReply({ post: parsed.post || null, text: parsed.text || '', compose: !String(parsed.text || '').trim() });
    }

    async function loadNewThreadForm() {
        const live = [...document.querySelectorAll('form')].find(f => {
            const action = ((f.getAttribute('action') || '') + ' ' + (f.querySelector('input[name="action"]') || {}).value).toLowerCase();
            return action.includes('new') && contentFieldName(f);
        });
        if (live) return live;
        const fid = pageFid();
        if (!fid) throw new Error('Open a board before posting a new thread. board fid <fid> goes there.');
        const url = new URL('/post.php', location.href);
        url.searchParams.set('action', 'new');
        url.searchParams.set('fid', fid);
        let res;
        try { res = await fetch(url.href, { credentials: 'include' }); }
        catch (err) { throw new Error('Could not load the new-thread form.'); }
        if (!res.ok) throw new Error('Could not load the new-thread form (HTTP ' + res.status + ').');
        const htmlText = await decodeRes(res);
        const doc = new DOMParser().parseFromString(htmlText, 'text/html');
        const form = findReplyForm(doc);
        if (!form || !contentFieldName(form)) {
            const bodyText = doc.body ? doc.body.textContent : '';
            if (/\u8bf7\u5148\u767b\u5f55|\u5c1a\u672a\u767b\u5f55|\u8bf7\u767b\u5f55|not logged in/i.test(bodyText))
                throw new Error('NGA says you are not logged in. Sign in on the site, then retry.');
            throw new Error('NGA did not return a new-thread form.');
        }
        return form;
    }

    async function loadReplyForm() {
        const live = findReplyForm(document);
        if (live && contentFieldName(live)) return live;
        const tid = curTid();
        if (!tid) throw new Error('Open a thread before replying.');
        const url = new URL('/post.php', location.href);
        url.searchParams.set('action', 'reply');
        url.searchParams.set('tid', tid);
        const fid = pageFid();
        if (fid) url.searchParams.set('fid', fid);
        let res;
        try { res = await fetch(url.href, { credentials: 'include' }); }
        catch (err) { throw new Error('Could not load the reply form.'); }
        if (!res.ok) throw new Error('Could not load the reply form (HTTP ' + res.status + ').');
        const htmlText = await decodeRes(res);
        const doc = new DOMParser().parseFromString(htmlText, 'text/html');
        const form = findReplyForm(doc);
        if (!form || !contentFieldName(form)) {
            const bodyText = doc.body ? doc.body.textContent : '';
            if (/\u8bf7\u5148\u767b\u5f55|\u5c1a\u672a\u767b\u5f55|\u8bf7\u767b\u5f55|not logged in/i.test(bodyText))
                throw new Error('NGA says you are not logged in. Sign in on the site, then retry.');
            throw new Error('NGA did not return a reply form.');
        }
        return form;
    }

    function submitViaIframe(payload) {
        return new Promise((resolve, reject) => {
            let iframe = document.getElementById('cad__replyframe');
            if (!iframe) {
                iframe = document.createElement('iframe');
                iframe.id = 'cad__replyframe';
                iframe.name = 'cad__replyframe';
                iframe.hidden = true;
                iframe.setAttribute('aria-hidden', 'true');
                document.body.appendChild(iframe);
            }
            const previous = document.getElementById('cad__replyform');
            if (previous) previous.remove();
            const form = document.createElement('form');
            form.id = 'cad__replyform';
            form.method = payload.method || 'POST';
            form.action = new URL(payload.action || '/post.php', location.href).href;
            form.target = 'cad__replyframe';
            form.acceptCharset = payload.acceptCharset || 'GBK';
            form.style.display = 'none';
            payload.fields.forEach(f => {
                const input = document.createElement('textarea');
                input.name = f.name;
                input.value = f.value == null ? '' : String(f.value);
                form.appendChild(input);
            });
            document.body.appendChild(form);
            let settled = false;
            const timer = setTimeout(() => finish(reject, new Error('Timed out waiting for NGA.')), 20000);
            const finish = (fn, arg) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                iframe.onload = null;
                form.remove();
                fn(arg);
            };
            iframe.onload = () => {
                let href = '';
                try {
                    href = iframe.contentWindow.location.href || '';
                    if (!href || href === 'about:blank') return;
                    const textBody = iframe.contentDocument && iframe.contentDocument.documentElement
                        ? iframe.contentDocument.documentElement.outerHTML : '';
                    finish(resolve, { ok: true, status: 200, url: href, text: textBody });
                } catch (err) {
                    finish(resolve, {
                        ok: false,
                        status: 0,
                        url: href,
                        text: '',
                        message: 'NGA responded in a document this page cannot read. Check the thread before sending again.',
                    });
                }
            };
            form.submit();
        });
    }

    async function submitReplyPayload(payload) {
        if (typeof globalThis.__cadMockSubmit === 'function') {
            const result = await globalThis.__cadMockSubmit(payload);
            if (!result || typeof result.ok !== 'boolean') throw new Error('Reply was not submitted.');
            return result;
        }
        const raw = await submitViaIframe(payload);
        if (raw && raw.message && raw.ok === false && !raw.text) return raw;
        return interpretReplyResponse(raw);
    }

    async function confirmSend() {
        if (!pendingReply || pendingReply.phase !== 'confirm' || pendingReply.sending) return;
        pendingReply.sending = true;
        const snapshot = pendingReply;
        const title = snapshot.kind || 'reply';
        panel = { title, html: line('Sending…', 'cad-faint') };
        renderApp();
        try {
            let payload;
            if (snapshot.kind === 'vote') payload = buildVotePayload(snapshot.post, curTid(), pageFid());
            else if (snapshot.kind === 'bookmark') payload = buildBookmarkPayload(snapshot);
            else if (snapshot.kind === 'thread') {
                const form = await loadNewThreadForm();
                payload = buildThreadPayload(form, { subject: snapshot.subject, text: snapshot.text, fid: pageFid() });
            } else {
                const form = await loadReplyForm();
                payload = buildReplyPayload(form, {
                    text: snapshot.text,
                    quote: snapshot.quote,
                    tid: curTid(),
                    fid: pageFid(),
                });
            }
            if (payload.error) throw new Error(payload.error);
            const result = await submitReplyPayload(payload);
            if (result.ok && snapshot.kind === 'bookmark') rememberThread(snapshot, snapshot.remove);
            if (!result.ok) {
                snapshot.sending = false;
                pendingReply = snapshot;
                panel = {
                    title: 'reply',
                    html: line(esc(result.message || 'NGA rejected the reply.'), '')
                        + line('The reply was not posted. y retries, n cancels, edit revises.', 'cad-faint'),
                };
            } else {
                pendingReply = null;
                composeText = '';
                panel = { title: 'reply', html: line(esc(result.message || 'Reply submitted.'), 'cad-faint') };
            }
        } catch (err) {
            if (pendingReply === snapshot) pendingReply.sending = false;
            panel = { title: 'reply', html: line(esc(err && err.message ? err.message : String(err)), '') };
        }
        renderApp();
    }

    function previewCompose() {
        if (!pendingReply || pendingReply.phase !== 'compose') return;
        pendingReply.text = composeText;
        if (pendingReply.kind === 'thread') {
            if (!String(pendingReply.subject || '').trim() || !String(composeText || '').trim()) {
                finish('post', [line('A new thread needs a title and a body. post <title>, then preview.', 'cad-faint')]);
                return;
            }
            pendingReply.phase = 'confirm';
            pendingReply.sending = false;
            panel = {
                title: 'post',
                html: line(esc(pendingReply.subject), 'cad-faint')
                    + '<pre class="cad-preview">' + esc(composeText) + '</pre>'
                    + line('Submit this new thread? <b>y</b> sends it, <b>n</b> cancels, <b>edit</b> revises.', 'cad-faint'),
            };
            renderApp();
            return;
        }
        const empty = !String(composeText || '').trim() && !(pendingReply.quote && (pendingReply.quote.text || pendingReply.quote.pid));
        if (empty) {
            finish('reply', [line('Write a reply first.', 'cad-faint')]);
            return;
        }
        pendingReply.phase = 'confirm';
        pendingReply.sending = false;
        panel = { title: 'reply', html: confirmHtml(replyBody(pendingReply)) };
        renderApp();
    }

    async function loadNoti() {
        const link = document.querySelector('a[href*="func=noti"], a[href*="__lib=noti"], a[href*="action=noti"]');
        const url = link ? new URL(link.getAttribute('href'), location.href).href : new URL('/nuke.php?func=noti', location.href).href;
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) throw new Error('Could not load notifications (HTTP ' + res.status + ').');
        const htmlText = await decodeRes(res);
        const doc = new DOMParser().parseFromString(htmlText, 'text/html');
        const rows = collectThreadLinks(doc, url);
        const login = /\u8bf7\u5148\u767b\u5f55|\u5c1a\u672a\u767b\u5f55|\u8bf7\u767b\u5f55|not logged in/i.test(doc.body ? doc.body.textContent : '');
        return { rows: rows.slice(0, 20), url, login };
    }

    function collectThreadLinks(doc, baseUrl) {
        const out = [];
        const seen = new Set();
        (doc || document).querySelectorAll('a[href*="read.php"], a[href*="tid="]').forEach(a => {
            const href = a.getAttribute('href') || '';
            const title = text(a);
            if (!title || title.length < 2 || seen.has(href)) return;
            seen.add(href);
            let abs = href;
            try { abs = new URL(href, baseUrl || location.href).href; } catch (err) { abs = href; }
            out.push({ title, href: abs });
        });
        return out;
    }

    function favoriteLinks(doc) {
        const data = extractTopics(doc);
        if (data && data.topics && data.topics.filter(t => !t.sep).length) return data.topics.filter(t => !t.sep);
        return collectThreadLinks(doc, location.href);
    }

    async function cmdUser(token) {
        const card = userCard(token);
        let name = card.name;
        let loc = card.loc;
        if (card.uid) {
            try {
                const info = await fetchUcp(card.uid);
                if (info && info.name) name = info.name;
                if (info && info.loc) { loc = info.loc; locMap[card.uid] = info.loc; }
            } catch (err) { /* keep the name already on the page */ }
        }
        const href = card.href || (card.uid ? new URL('/nuke.php?func=ucp&uid=' + encodeURIComponent(card.uid), location.href).href : '');
        panel = {
            title: 'user',
            html: [
                line(esc((name || 'reader') + (card.uid ? ' · uid ' + card.uid : '') + (loc ? ' · ' + loc : '')), 'cad-faint'),
                href ? line('<a class="cad-pagelink" href="' + esc(href) + '">profile</a>', 'cad-faint') : line('No profile id on this page.', 'cad-faint'),
                line(card.floors && card.floors.length ? esc('floors on this page: ' + card.floors.join(', ')) : 'No posts by that person are loaded.', 'cad-faint'),
            ].join(''),
        };
        renderApp();
    }

    function sourceOfName(uid) {
        return nameSources[String(uid)] || (nameCache[String(uid)] ? 'cache' : (userNameMap[String(uid)] ? 'page-dom' : ''));
    }

    async function cmdDebugNames() {
        if (lastData && lastData.kind === 'posts') {
            applyCachedNames(lastData.posts);
            applyCachedNames(lastData.hot);
        }
        const posts = ((lastData && lastData.posts) || []).filter(p => !p.sep);
        const byUid = new Map();
        posts.forEach(p => {
            if (!p.uid) return;
            if (!byUid.has(p.uid)) byUid.set(p.uid, { uid: p.uid, name: p.name, floors: [] });
            const row = byUid.get(p.uid);
            row.floors.push(p.floor);
            if (p.name && !isUidLabel(p.name)) row.name = p.name;
        });
        const authors = [...byUid.values()];
        const resolved = authors.filter(a => a.name && !isUidLabel(a.name));
        const unresolved = authors.filter(a => !a.name || isUidLabel(a.name));
        const lines = [
            line('<b>debug names</b> · v' + VERSION, 'cad-sect'),
            line(esc(resolved.length + ' resolved, ' + unresolved.length + ' unresolved, ' + authors.length + ' unique authors on ' + posts.length + ' posts'), 'cad-faint'),
        ];
        if (resolved.length) {
            const sample = resolved.slice(0, 12).map(a => {
                const src = sourceOfName(a.uid) || 'unknown';
                return a.name + ' (' + a.uid + ', ' + src + ')';
            }).join(', ');
            lines.push(line(esc('resolved: ' + sample + (resolved.length > 12 ? '…' : '')), 'cad-faint'));
        }
        if (!unresolved.length) {
            lines.push(line('Every loaded author already has a real name. Sources are on-page (userInfo / DOM); ucp was not called.', 'cad-faint'));
            panel = { title: 'debug names', html: lines.join('') };
            renderApp();
            return;
        }
        const first = unresolved[0];
        lines.push(line(esc('first unresolved: uid ' + first.uid + ' · floors ' + first.floors.join(', ') + ' · display ' + (first.name || '—')), 'cad-faint'));
        if (ucpGaveUp) {
            lines.push(line('ucp skipped: a previous request in this session returned HTTP 503. Names come from the page only.', 'cad-faint'));
            if (lastNameProbe) {
                lines.push(line(esc('last ucp: HTTP ' + (lastNameProbe.status || '—') + ' ' + (lastNameProbe.url || '')), 'cad-faint'));
                lines.push(line('decoded body (first 300 characters):', 'cad-faint'));
                lines.push('<pre class="cad-preview">' + esc(lastNameProbe.bodyHead || '(empty)') + '</pre>');
            }
            panel = { title: 'debug names', html: lines.join('') };
            renderApp();
            return;
        }
        panel = { title: 'debug names', html: lines.join('') + line('Probing NGA ucp…', 'cad-faint') };
        renderApp();
        const result = await fetchUcp(first.uid);
        const probe = (result && result.report) || lastNameProbe;
        if (!probe) {
            lines.push(line('No probe result. The fetch may have been blocked.', 'cad-faint'));
        } else {
            lines.push(line(esc('URL: ' + probe.url), 'cad-faint'));
            lines.push(line(esc('HTTP ' + (probe.status || '—') + (probe.contentType ? ' · ' + probe.contentType : '')), 'cad-faint'));
            lines.push(line('decoded body (first 300 characters):', 'cad-faint'));
            lines.push('<pre class="cad-preview">' + esc(probe.bodyHead || '(empty)') + '</pre>');
            if (probe.parseError) lines.push(line(esc('parse error: ' + probe.parseError), ''));
            else {
                const bit = probe.name
                    ? 'JSON parsed · name ' + probe.name + (probe.loc ? ' · loc ' + probe.loc : '')
                    : 'JSON parsed · no display name in the payload' + (probe.loc ? ' · loc ' + probe.loc : '');
                lines.push(line(esc(bit), 'cad-faint'));
            }
            if (result && result.name) {
                applyCachedNames(lastData && lastData.posts);
                applyCachedNames(lastData && lastData.hot);
                lines.push(line(esc('applied name: ' + result.name + ' (ucp)'), 'cad-faint'));
                scheduleLocRender();
            }
            if (result && result.blocked) {
                lines.push(line('ucp is now stopped for this session after HTTP 503. Further names come from the page only.', 'cad-faint'));
            }
        }
        panel = { title: 'debug names', html: lines.join('') };
        renderApp();
    }

    async function cmdNoti() {
        panel = { title: 'noti', html: line('Loading notifications…', 'cad-faint') };
        renderApp();
        try {
            const data = await loadNoti();
            const lines = [line(esc('Source: ' + data.url), 'cad-faint')];
            if (data.login && !data.rows.length) lines.push(line('NGA says you are not logged in. Sign in on the site, then retry.', ''));
            else if (!data.rows.length) lines.push(line('No notification links were found on that page.', 'cad-faint'));
            data.rows.forEach(r => lines.push(line('<a class="cad-pagelink" href="' + esc(r.href) + '">' + esc(r.title) + '</a>')));
            panel = { title: 'noti', html: lines.join('') };
        } catch (err) {
            panel = { title: 'noti', html: line(esc(err && err.message ? err.message : String(err)), '') };
        }
        renderApp();
    }

    async function cmdBookmarkList() {
        const local = (savedThreads || []).map(t => line('<a class="cad-pagelink" href="/read.php?tid=' + encodeURIComponent(t.tid) + '">' + esc(t.title) + '</a> <span class="cad-faint">tid=' + esc(String(t.tid)) + '</span>'));
        panel = { title: 'bookmark', html: line('Loading NGA favorites…', 'cad-faint') };
        renderApp();
        let remote = [];
        let note = '';
        try {
            const url = new URL('/thread.php?favor=1', location.href).href;
            const res = await fetch(url, { credentials: 'include' });
            if (!res.ok) throw new Error('Could not load favorites (HTTP ' + res.status + ').');
            const htmlText = await decodeRes(res);
            const doc = new DOMParser().parseFromString(htmlText, 'text/html');
            remote = favoriteLinks(doc).slice(0, 30);
            if (!remote.length && /\u8bf7\u5148\u767b\u5f55|\u8bf7\u767b\u5f55|not logged in/i.test(doc.body ? doc.body.textContent : ''))
                note = 'NGA asked you to log in before listing favorites.';
        } catch (err) {
            note = err && err.message ? err.message : String(err);
        }
        const lines = [line('<b>saved in this browser</b>', 'cad-sect')];
        lines.push.apply(lines, local.length ? local : [line('None yet. bookmark on a thread, then y.', 'cad-faint')]);
        lines.push(line('<b>NGA favorite list</b>', 'cad-sect'));
        if (note) lines.push(line(esc(note), 'cad-faint'));
        remote.forEach((t, i) => lines.push(line('<span class="cad-topicnum">' + (i + 1) + '</span> <a class="cad-pagelink" href="' + esc(t.href) + '">' + esc(t.title) + '</a>')));
        if (!remote.length && !note) lines.push(line('The favorite page returned no topics.', 'cad-faint'));
        panel = { title: 'bookmark', html: lines.join('') };
        renderApp();
    }

    function finish(cmd, lines) {
        if (lines) panel = { title: cmd, html: lines.join('') };
        if (store.on && !root) build();
        else refresh(true);
    }

    function cancelNoun(kind) {
        if (kind === 'bookmark') return 'Bookmark';
        if (kind === 'thread') return 'New thread';
        if (kind === 'vote') return 'Vote';
        return 'Reply';
    }

    function runCmd(raw) {
        const cmd = normalizeCommand(raw);
        if (!cmd) return Promise.resolve();
        return Promise.resolve(dispatchCmd(cmd));
    }

    function dispatchCmd(cmd) {
        cmdHistory.push(cmd);
        if (cmdHistory.length > 100) cmdHistory.shift();
        const m = cmd.toLowerCase();

        if (pendingReply && pendingReply.phase === 'confirm') {
            if (pendingReply.sending) return;
            if (m === 'y' || m === 'yes') return confirmSend();
            if (m === 'n' || m === 'no' || m === 'cancel') {
                const noun = cancelNoun(pendingReply.kind);
                pendingReply = null;
                finish(noun, [line(noun + ' cancelled.', 'cad-faint')]);
                return;
            }
            if (m === 'edit') {
                composeText = pendingReply.text || '';
                pendingReply.phase = 'compose';
                pendingReply.sending = false;
                panel = null;
                renderApp();
                return;
            }
            finish('reply', [line('A reply is waiting. y sends it, n cancels, edit revises.', 'cad-faint')]);
            return;
        }
        if (pendingReply && pendingReply.phase === 'compose' && (m === 'send' || m === 'preview')) {
            previewCompose();
            return;
        }

        let out;
        if (m === 'help' || m === '?') out = helpOut();
        else if (m === 'clear' || m === 'cls') {
            if (pendingReply && pendingReply.sending) return;
            panel = null;
            pendingReply = null;
            composeText = '';
            refresh(true);
            return;
        }
        else if (m === 'exit' || m === 'quit' || m === 'q') {
            if (pendingReply && pendingReply.sending) return;
            pendingReply = null;
            toggleDisguise();
            return;
        }
        else if (m === 'debug names' || m === 'debug name') return cmdDebugNames();
        else if (m === 'version' || m === 'about')
            out = [line('NGA Code Agent Disguise <b>v' + VERSION + '</b> · ` toggles outside text fields · /help', 'cad-faint')];
        else if (m === 'pwd') out = [line(esc(cwdFor(lastData || { kind: 'idle' })), 'cad-faint')];
        else if (m === 'whoami') {
            const name = currentUser();
            out = [line(name
                ? esc(name) + ' — name taken from this NGA page header'
                : 'reader — no signed-in name found in the page header', 'cad-faint')];
        }
        else if (m.startsWith('sudo')) out = [line(esc('sudo: permission denied'), 'cad-faint')];
        else if (m === 'ls' || m === 'topics') out = lsOut();
        else if (/^open\s+\d+$/.test(m)) { openN(+m.match(/\d+$/)[0]); return; }
        else if (/^search\s*[:：]/i.test(cmd)) {
            let q = cmd.replace(/^search\s*[:：]\s*/i, '');
            let global = false;
            if (/^-(?:g|a|global|all)(?:\s+|$)/i.test(q)) {
                global = true;
                q = q.replace(/^-(?:g|a|global|all)(?:\s+|$)/i, '').trim();
            }
            if (!q) out = [line(esc('usage: search: <words> · search: -g <words>'), 'cad-faint')];
            else { doSearch(q, global); return; }
        }
        else if (m === 'home') { homeForced = true; homeQuery = ''; refresh(true); return; }
        else if (m === 'boards') { out = boardCmd('list'); }
        else if (m === 'board' || m.startsWith('board ')) {
            const r = boardCmd(cmd.slice(5).trim());
            if (r === null) return;
            out = r;
        }
        else if (m === 'next page' || m === 'next') { pageNav(1); return; }
        else if (m === 'prev page' || m === 'previous page' || m === 'prev') { pageNav(-1); return; }
        else if (/^go\s+page\s+\d+$/.test(m)) { jumpPost(+m.match(/\d+$/)[0]); return; }
        else if (m === 'top') { if (bodyEl) bodyEl.scrollTop = 0; return; }
        else if (m === 'reply' || m.startsWith('reply ')) { cmdReply(cmd.slice(5).trim(), 'reply'); return; }
        else if (m === 'quote' || m.startsWith('quote ')) { cmdReply(cmd.slice(5).trim(), 'quote'); return; }
        else if (m === 'post' || m.startsWith('post ') || m === 'new' || m.startsWith('new ')) {
            const subject = cmd.replace(/^(post|new)\s*/i, '').trim();
            pendingReply = { phase: 'compose', kind: 'thread', subject, text: '', quote: null, sending: false };
            composeText = '';
            panel = null;
            renderApp();
            return;
        }
        else if (m === 'floor' || m.startsWith('floor ')) {
            const n = parseInt(cmd.replace(/^floor\s*/i, ''), 10);
            if (!Number.isFinite(n)) { out = [line(esc('usage: floor <n>'), 'cad-faint')]; }
            else if (!curTid()) { out = [line('Open a thread before jumping to a floor.', 'cad-faint')]; }
            else {
                const el = document.getElementById('cad-floor-' + n);
                if (el) {
                    try { el.scrollIntoView({ block: 'start' }); } catch (err) { if (bodyEl) bodyEl.scrollTop = el.offsetTop || 0; }
                    out = [line('Floor #' + n + ' is on this page.', 'cad-faint')];
                } else {
                    location.href = floorTarget(n, loadedPosts(), curTid()).href;
                    return;
                }
            }
        }
        else if (m === 'sort reply' || m === 'sort post' || m === 'sort new' || m === 'sort') {
            if (m === 'sort') out = [line(esc('usage: sort reply · sort post'), 'cad-faint')];
            else { location.href = sortTarget(m === 'sort post' || m === 'sort new' ? 'post' : 'reply'); return; }
        }
        else if (m === 'author' || m.startsWith('author ')) {
            const target = authorTarget(cmd.slice(6).trim(), loadedPosts(), curTid());
            if (target.error) out = [line(esc(target.error), 'cad-faint')];
            else if (target.type === 'off') {
                store.opOnly = false;
                opNextNo = null;
                opEnd = false;
                const u = new URL(location.href);
                u.searchParams.delete('authorid');
                location.href = u.href;
                return;
            } else if (!curTid()) out = [line('Open a thread before filtering by author.', 'cad-faint')];
            else {
                store.opOnly = false;
                location.href = target.href;
                return;
            }
        }
        else if (m === 'user' || m.startsWith('user ')) return cmdUser(cmd.slice(4).trim());
        else if (m === 'vote' || m.startsWith('vote ') || m === 'upvote' || m.startsWith('upvote ')) {
            const n = parseInt(cmd.replace(/^(vote|upvote)\s*/i, ''), 10);
            const post = findFloor(n);
            if (!post) out = [line(esc('usage: vote <floor>'), 'cad-faint')];
            else {
                const payload = buildVotePayload(post, curTid(), pageFid());
                if (payload.error) out = [line(esc(payload.error), 'cad-faint')];
                else {
                    pendingReply = { phase: 'confirm', kind: 'vote', post, text: '', sending: false };
                    panel = { title: 'vote', html: line(esc(payload.body), 'cad-faint') + line('Submit this vote? <b>y</b> sends it, <b>n</b> cancels.', 'cad-faint') };
                    renderApp();
                    return;
                }
            }
        }
        else if (m === 'bookmark list' || m === 'fav list' || m === 'favorites') return cmdBookmarkList();
        else if (m === 'bookmark' || m === 'fav' || m === 'unbookmark' || m === 'unfav') {
            if (!curTid()) out = [line('Open a thread to bookmark it.', 'cad-faint')];
            else {
                const remove = m === 'unbookmark' || m === 'unfav';
                const payload = buildBookmarkPayload({ tid: curTid(), fid: pageFid(), title: lastData && lastData.title, remove });
                pendingReply = { phase: 'confirm', kind: 'bookmark', tid: curTid(), fid: pageFid(), title: lastData && lastData.title, remove, text: '', sending: false };
                panel = { title: 'bookmark', html: line(esc(payload.body), 'cad-faint') + line('Submit this bookmark? <b>y</b> sends it, <b>n</b> cancels.', 'cad-faint') };
                renderApp();
                return;
            }
        }
        else if (m === 'noti' || m === 'notifications' || m === 'inbox') return cmdNoti();
        else if (m === 'theme' || m === 't') {
            cycleTheme();
            out = [line('theme → ' + store.style + ' ' + store.mode, 'cad-faint')];
        }
        else if (m === 'claude' || m === 'style claude') { store.style = 'claude'; applyAttrs(); if (store.on) setFavicon(true); out = [line('style → claude', 'cad-faint')]; }
        else if (m === 'reddit' || m === 'style reddit') { store.style = 'reddit'; store.mode = 'light'; applyAttrs(); if (store.on) setFavicon(true); out = [line('style → reddit', 'cad-faint')]; }
        else if (m === 'lobsters' || m === 'style lobsters') { store.style = 'lobsters'; store.mode = 'light'; applyAttrs(); if (store.on) setFavicon(true); out = [line('style → lobsters', 'cad-faint')]; }
        else if (m === 'hn' || m === 'style hn' || m === 'hackernews' || m === 'hacker news') { store.style = 'hn'; store.mode = 'light'; applyAttrs(); if (store.on && disguiseShown()) setFavicon(true); out = [line('style → hn', 'cad-faint')]; }
        else if (m === 'dark') { store.mode = 'dark'; applyAttrs(); out = [line('mode → dark', 'cad-faint')]; }
        else if (m === 'light') { store.mode = 'light'; applyAttrs(); out = [line('mode → light', 'cad-faint')]; }
        else if (m === 'img' || m === 'images') {
            store.img = !store.img;
            if (!store.img) revealedImages.clear();
            out = [line('images → ' + (store.img ? 'on (lazy thumbnails)' : 'off ([image] until you open one)'), 'cad-faint')];
        }
        else if (m === 'op' || m === 'op only') {
            cancelPageRequest();
            autoPageError = false;
            store.opOnly = !store.opOnly;
            nextPageUrl = null;
            loadedPages = new Set([canonPageUrl(location.href)]);
            inflightPages.clear();
            opNextNo = null;
            opEnd = false;
            if (store.opOnly) {
                if (!opUidSticky) {
                    const args = parsePostArgs(document);
                    opUidSticky = args.topicAuthor || '';
                    if (curTid()) opUidTid = curTid();
                }
                lastData = extract();
                const hasOP = lastData && lastData.posts && lastData.posts.some(p => p.isOP && !p.sep);
                if (!hasOP && opUidSticky) {
                    out = [line('op only → on. Loading the original poster\'s posts via authorid.', 'cad-faint')];
                    loadNextPage();
                } else {
                    out = [line('op only → on (author pages append below)', 'cad-faint')];
                }
            } else {
                lastData = extract();
                out = [line('op only → off', 'cad-faint')];
            }
        }
        else if (m === 'expand') {
            store.expand = !store.expand;
            out = [line('expand → ' + (store.expand ? 'on' : 'off'), 'cad-faint')];
        }
        else if (m === 'vim') {
            store.vim = !store.vim;
            out = [line('vim → ' + (store.vim ? 'on (h/l scroll; they do not change pages)' : 'off'), 'cad-faint')];
        }
        else if (m === 'autopage' || m === 'auto page') {
            store.autopage = !store.autopage;
            if (!store.autopage) cancelPageRequest();
            // Re-enabling after a failed load retries instead of staying
            // latched on the old error.
            if (store.autopage) { clearHold(); maybeAutoLoad(); }
            out = [line('autopage → ' + (store.autopage ? 'on' : 'off'), 'cad-faint')];
        }
        else if (m === 'compact') {
            store.compact = !store.compact;
            out = [line('compact → ' + (store.compact ? 'on' : 'off'), 'cad-faint')];
        }
        else if (m === 'pause') { toggleCover(); return; }
        else if (m === 'togglekey' || m.startsWith('togglekey ')) {
            const arg = cmd.slice('togglekey'.length).trim();
            if (!arg) out = [line('toggle key is ' + esc(store.toggleKey || '`') + '. togglekey f2, or togglekey reset.', 'cad-faint')];
            else if (arg.toLowerCase() === 'reset' || arg.toLowerCase() === 'default') {
                store.toggleKey = '`';
                out = [line('toggle key → `', 'cad-faint')];
            } else if (!parseToggleSpec(arg).key) out = [line(esc('usage: togglekey <key>'), 'cad-faint')];
            else {
                store.toggleKey = arg.toLowerCase().replace(/\s+/g, '');
                out = [line('toggle key → ' + esc(store.toggleKey), 'cad-faint')];
            }
        }
        else out = [line(esc('command not found: ' + cmd + ' — help lists commands'), 'cad-faint')];

        finish(cmd, out);
    }

    /* ================= chrome ================= */
    function fakeTitle() {
        if (store.style === 'reddit') return 'reddit';
        if (store.style === 'lobsters') return 'Lobsters';
        if (store.style === 'hn') return 'Hacker News';
        return '✻ Claude Code';
    }
    const REDDIT_FAVICON = 'data:image/svg+xml,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#ff4500"/><circle cx="24" cy="28" r="4" fill="#fff"/><circle cx="40" cy="28" r="4" fill="#fff"/><path d="M22 42c4 5 16 5 20 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>'
    );

    const LOBSTERS_FAVICON = 'data:image/svg+xml,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#ac130d"/><text x="32" y="47" font-family="Georgia,serif" font-size="44" font-weight="700" text-anchor="middle" fill="#fff">L</text></svg>'
    );

    const HN_FAVICON = 'data:image/svg+xml,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#ff6600"/><text x="32" y="48" font-family="Verdana,sans-serif" font-size="42" font-weight="700" text-anchor="middle" fill="#fff">Y</text></svg>'
    );

    function setFavicon(on) {
        let link = document.querySelector('link[rel*="icon"]');
        if (on) {
            if (origIcon === null) origIcon = link ? link.href : '';
            if (!link) {
                link = document.createElement('link');
                link.rel = 'icon';
                (document.head || document.documentElement).appendChild(link);
            }
            link.href = store.style === 'reddit' ? REDDIT_FAVICON : (store.style === 'lobsters' ? LOBSTERS_FAVICON : (store.style === 'hn' ? HN_FAVICON : FAVICON));
            document.title = fakeTitle();
        } else {
            if (origIcon !== null && link) link.href = origIcon;
            origIcon = null;
            if (realTitle) document.title = realTitle;
        }
    }

    function applyAttrs() {
        if (document.documentElement) document.documentElement.classList.toggle('cad-on', disguiseShown());
        if (root) root.className = 'cad-' + store.style + ' cad-' + store.mode + (covered ? ' cad-covered' : '');
    }

    const THEME_ORDER = ['claude-dark', 'claude-light', 'reddit-light', 'reddit-dark', 'lobsters-light', 'lobsters-dark'].concat(['hn-light', 'hn-dark']);
    function cycleTheme() {
        const cur = store.style + '-' + store.mode;
        const nxt = THEME_ORDER[(THEME_ORDER.indexOf(cur) + 1 + THEME_ORDER.length) % THEME_ORDER.length];
        const parts = nxt.split('-');
        store.style = parts[0];
        store.mode = parts[1];
        applyAttrs();
        renderApp();
        if (disguiseShown()) setFavicon(true);
        else if (!store.on || !isRebuiltRoute()) setFavicon(false);
        renderChip();
    }

    function quickSig() {
        const el = document.querySelector('#m_posts') || document.querySelector('#m_threads');
        const pagerSig = [...document.querySelectorAll('#m_pbtnbtm a, #m_pbtntop a, #pagebbtm a, #pagebtop a')].map(a => pagerToken(a) || '').join(',');
        return [
            location.href,
            el ? el.id : 'idle',
            document.querySelectorAll('.forumbox.postbox').length,
            document.querySelectorAll('.topicrow').length,
            el ? el.childElementCount : 0,
            pagerSig,
        ].join('|');
    }

    function findNextUrl(pager) {
        const hit = (pager || []).find(x => /^(\u4e0b\u4e00\u9875|\u4e0b\u9875|>{1,2})$/.test(x.t));
        return hit ? hit.href : null;
    }

    // The link NGA actually printed, or page+1 when __PAGE / the numbered
    // pager says this is not the last page. Exact "下一页" is not required.
    function resolveNextUrl(pager, doc) {
        const direct = findNextUrl(pager);
        if (direct) return direct;
        const cur = curPageNo();
        const numberedMax = maxPageNo(pager);
        const meta = pageMeta(doc || document);
        const max = Math.max(numberedMax, meta && meta.max > 0 ? meta.max : 0);
        if (!(max > cur)) return null;
        const numbered = (pager || []).find(p => parseInt(p.t, 10) === cur + 1);
        if (numbered) return numbered.href;
        try {
            const u = new URL((meta && meta.base) || location.href, location.href);
            if (!/read\.php|thread\.php/.test(u.pathname)) return null;
            if (!u.searchParams.get('tid')) {
                const tid = curTid();
                if (tid) u.searchParams.set('tid', tid);
            }
            u.searchParams.set('page', String(cur + 1));
            return u.href;
        } catch (err) { return null; }
    }

    // Highest numbered page in a pager, or 0 when the pager has no numbers.
    // The first page's pager already knows the last page, so a later page
    // must not guess its way past it.
    function maxPageNo(pager) {
        const nums = (pager || []).map(p => parseInt(p.t, 10)).filter(n => Number.isFinite(n) && n > 0);
        return nums.length ? Math.max.apply(null, nums) : 0;
    }

    // { cur, max, hasPrev, hasNext } from the loaded page's pager.
    function pagerBounds() {
        const pager = (lastData && lastData.pager) || [];
        return {
            cur: curPageNo(),
            max: maxPageNo(pager),
            hasPrev: pager.some(l => /^(\u4e0a\u4e00\u9875|\u4e0a\u9875|<{1,2})$/.test(l.t)),
            hasNext: !!findNextUrl(pager),
        };
    }

    function authoridUrl(n) {
        const u = new URL('/read.php', location.href);
        u.searchParams.set('tid', curTid());
        u.searchParams.set('page', String(n));
        u.searchParams.set('authorid', opUidSticky);
        return u.href;
    }

    function cancelPageRequest() {
        if (pageRequest) pageRequest.abort();
        pageRequest = null;
        autoPageLoading = false;
    }

    function postsPerPage(doc) {
        try {
            for (const src of scriptTexts(doc)) {
                const m = src.match(/__PAGE\s*=\s*\{[^}]*?\b3\s*:\s*(\d+)/);
                if (!m) continue;
                const n = parseInt(m[1], 10);
                if (n >= 5 && n <= 100) return n;
            }
        } catch (err) { /* default */ }
        return 20;
    }

    // Fetched pages usually already carry absolute floors (name="l20"). A page
    // whose rows are only 0..n or 1..n, with no original post, is the local
    // shape (page 2, 20 per page → #1 becomes #20).
    // Later pages and authorid pages repeat the original post (floor 0, pid 0).
    // That floor is already absolute. Shifting it appends the same body again
    // as #20, then #40.
    function liftLocalFloors(posts, pageNo, per) {
        if (!pageNo || pageNo < 2 || !posts || !posts.length) return;
        if (posts.some(p => p.floor === 0 || String(p.pid) === '0')) return;
        const size = per >= 5 && per <= 100 ? per : 20;
        const start = (pageNo - 1) * size;
        let min = Infinity;
        let max = -1;
        posts.forEach(p => {
            if (!Number.isFinite(p.floor)) return;
            if (p.floor < min) min = p.floor;
            if (p.floor > max) max = p.floor;
        });
        if (max < 0 || min > 1 || max > size || min >= start) return;
        const delta = start - min;
        if (delta <= 0) return;
        posts.forEach(p => {
            p.floor += delta;
            if (p.head) p.head = String(p.head).replace(/^#\d+/, '#' + p.floor);
            if (p.id) p.id = String(p.id).replace(/^floor:\d+/, 'floor:' + p.floor);
        });
    }

    function appendPage(doc, pageUrl, opMode) {
        let pageNo = 0;
        try { pageNo = +(new URL(pageUrl).searchParams.get('page') || 0); } catch (err) { pageNo = 0; }
        const label = pageNo ? 'page ' + pageNo : 'next page';
        loadedPages.add(canonPageUrl(pageUrl));
        const end = () => { if (opMode) opEnd = true; else { nextPageUrl = null; nextPageGuessed = false; } };
        const emptyFail = containerSel => {
            if (doc.querySelector(containerSel)) end();
            else holdAuto();
        };
        if (lastData.kind === 'posts') {
            const opUid = opUidSticky || (lastData.posts.find(p => p.isOP) || {}).uid || '';
            const data = extractPosts(doc, opUid);
            if (!data || !data.posts.length) { emptyFail('#m_posts'); return; }
            liftLocalFloors(data.posts, pageNo, postsPerPage(doc));
            const seenId = new Set();
            const seenPid = new Set();
            const seenFloor = new Set();
            lastData.posts.forEach(p => {
                if (!p || p.sep) return;
                seenId.add(p.id);
                if (p.pid !== undefined && p.pid !== '') seenPid.add(String(p.pid));
                if (Number.isFinite(p.floor)) seenFloor.add(p.floor);
            });
            const freshPosts = [];
            data.posts.forEach(p => {
                if (!isCommitablePost(p)) return;
                if (seenId.has(p.id)) return;
                if (p.pid !== undefined && p.pid !== '' && seenPid.has(String(p.pid))) return;
                // One row per floor. A second #20 from a raced fetch is the same post.
                if (seenFloor.has(p.floor)) return;
                freshPosts.push(p);
                seenId.add(p.id);
                if (p.pid !== undefined && p.pid !== '') seenPid.add(String(p.pid));
                seenFloor.add(p.floor);
            });
            if (!freshPosts.length) {
                // authorid page 1 can be entirely inside the current page; keep walking.
                let onAuthor = false;
                try { onAuthor = new URL(location.href).searchParams.has('authorid'); } catch (err) { onAuthor = false; }
                if (opMode && pageNo === 1 && !onAuthor) opNextNo = 2;
                else end();
                return;
            }
            if (opMode) freshPosts.forEach(p => { p.isOP = true; });
            lastData.posts.push({ sep: label + ' · ' + freshPosts.length + ' posts' });
            lastData.posts.push(...freshPosts);
            if (opMode) opNextNo++;
        } else if (lastData.kind === 'topics') {
            const data = extractTopics(doc, pageUrl);
            if (!data || !data.topics.length) { emptyFail('#m_threads'); return; }
            const seenT = new Set(lastData.topics.filter(t => !t.sep).map(t => t.href));
            const freshTopics = data.topics.filter(t => !seenT.has(t.href));
            if (!freshTopics.length) { nextPageUrl = null; nextPageGuessed = false; return; }
            lastData.topics.push({ sep: label + ' · ' + freshTopics.length + ' topics' });
            lastData.topics.push(...freshTopics);
        } else return;
        if (!opMode) {
            // The fetched page's own pager is authoritative: when it has no
            // next link and its numbered pages end at (or before) the page
            // just loaded, this was the last page — stop instead of guessing
            // page+1 and failing on a URL that does not exist.
            const fetchedPager = extractPager(doc, pageUrl);
            let u = findNextUrl(fetchedPager);
            let guessed = false;
            if (!u) {
                const knownMax = Math.max(maxPageNo(fetchedPager), maxPageNo(lastData && lastData.pager));
                const pagerEmpty = !fetchedPager.length && !((lastData && lastData.pager) || []).length;
                if (pageNo < knownMax || pagerEmpty) {
                    try {
                        const x = new URL(pageUrl);
                        if (/read\.php|thread\.php/.test(x.pathname)) {
                            x.searchParams.set('page', String(Math.max(1, pageNo || 1) + 1));
                            u = x.href;
                            guessed = true;
                        }
                    } catch (err) { /* keep empty */ }
                }
            }
            nextPageUrl = (u && !loadedPages.has(canonPageUrl(u))) ? u : null;
            nextPageGuessed = !!nextPageUrl && guessed;
        }
        ensureLocs();
    }

    function normalizeCharset(cs) {
        const c = String(cs || '').trim().toLowerCase().replace(/_/g, '-');
        if (!c) return '';
        if (/^(gbk|gb2312|gb-2312|gb18030|windows-936|cp936|x-gbk|csgb2312)$/i.test(c)) return 'gbk';
        if (/^utf-?8$/.test(c)) return 'utf-8';
        return c;
    }

    function textDecoder(cs, opts) {
        const TD = (typeof TextDecoder === 'function')
            ? TextDecoder
            : (typeof globalThis !== 'undefined' && typeof globalThis.TextDecoder === 'function' && globalThis.TextDecoder);
        if (typeof TD !== 'function') throw new Error('TextDecoder is not available');
        return new TD(cs, opts);
    }

    function asBytes(buf) {
        if (!buf) return new Uint8Array(0);
        try {
            if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(buf)) {
                return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
            }
        } catch (err) { /* cross-realm views */ }
        const len = (buf.byteLength != null) ? buf.byteLength : (buf.length != null ? buf.length : 0);
        try {
            const view = new Uint8Array(buf);
            if (view.byteLength === len) return view;
        } catch (err) { /* copy below */ }
        const out = new Uint8Array(len);
        try { out.set(new Uint8Array(buf)); }
        catch (err) {
            for (let i = 0; i < len; i++) out[i] = buf[i] & 0xff;
        }
        return out;
    }

    function decodeBuffer(buf, hint) {
        const raw = asBytes(buf);
        const trials = [];
        const add = cs => { if (cs && trials.indexOf(cs) < 0) trials.push(cs); };
        const declared = normalizeCharset(hint);
        // NGA serves GBK. Prefer it when UTF-8 is full of replacement glyphs.
        // A clean UTF-8 decode must win a 0-replacement tie: GBK can "decode"
        // almost any byte sequence without U+FFFD, including real UTF-8.
        add('gbk');
        add('gb18030');
        if (declared && declared !== 'gbk') add(declared);
        add('utf-8');
        let best = '', bestScore = -1e9, bestCs = '';
        for (const cs of trials) {
            try {
                const t = textDecoder(cs, { fatal: false }).decode(raw);
                const bad = (t.match(/\uFFFD/g) || []).length;
                const score = (-bad * 10000)
                    + (bad === 0 && cs === 'utf-8' ? 500 : 0)
                    + ((cs === 'gbk' || cs === 'gb18030') ? 2 : 0)
                    + (cs === declared ? 1 : 0);
                if (score > bestScore) { best = t; bestScore = score; bestCs = cs; }
            } catch (err) { /* try next */ }
        }
        return best;
    }

    function decodeRes(r) {
        const headerCs = ((r.headers && r.headers.get && r.headers.get('content-type')) || '').match(/charset=([\w-]+)/i);
        return r.arrayBuffer().then(buf => {
            let cs = headerCs && headerCs[1];
            if (!cs) {
                const head = textDecoder('latin1').decode(asBytes(buf).slice(0, 4096));
                const mm = String(head).match(/charset=["']?([\w-]+)/i);
                cs = mm && mm[1];
            }
            return decodeBuffer(buf, cs);
        });
    }

    function stripNukePrefix(text) {
        let s = String(text || '').replace(/^\uFEFF/, '').trim();
        s = s.replace(/^\/\*[\s\S]*?\*\/\s*/, '');
        s = s.replace(/^(?:window\s*\.\s*)?script_muti_get_var_store\s*=\s*/i, '');
        s = s.replace(/^\/\/[^\n]*\n/, '');
        s = s.replace(/;\s*$/, '');
        return s.trim();
    }

    function parseNukeJson(text) {
        const stripped = stripNukePrefix(text);
        const tryParse = raw => {
            try { return { ok: true, data: JSON.parse(raw), error: null }; }
            catch (err) { return { ok: false, data: null, error: (err && err.message) ? err.message : String(err) }; }
        };
        let out = tryParse(stripped);
        if (out.ok) return out;
        const i = stripped.indexOf('{');
        const j = stripped.lastIndexOf('}');
        if (i >= 0 && j > i) {
            const inner = tryParse(stripped.slice(i, j + 1));
            if (inner.ok) return inner;
            out = inner;
        }
        const k = stripped.indexOf('[');
        const l = stripped.lastIndexOf(']');
        if (k >= 0 && l > k) {
            const inner = tryParse(stripped.slice(k, l + 1));
            if (inner.ok) return inner;
        }
        return { ok: false, data: null, error: out.error || 'parse failed' };
    }

    function clearHold() {
        autoHoldUntil = 0;
        autoPageError = false;
        if (autoHoldTimer) { clearTimeout(autoHoldTimer); autoHoldTimer = null; }
    }

    // A failed auto-load pauses instead of retrying on every scroll. HTTP 429
    // waits out the server's Retry-After (or 30s). Anything else waits 15s.
    // A click on Retry, loadNextPage, or choosing auto-load again tries now.
    function holdAuto(err) {
        const status = err && err.status;
        const sec = status === 429 ? (err.wait || 30) : 15;
        autoPageError = true;
        if (autoHoldUntil > Date.now() && autoHoldTimer) return;
        autoHoldUntil = Date.now() + sec * 1000;
        if (autoHoldTimer) clearTimeout(autoHoldTimer);
        autoHoldTimer = null;
        // The browser retries when the pause ends. Tests move the clock and call
        // maybeAutoLoad themselves; a live timer would also pin the test process
        // open, because a failed retry schedules another pause.
        if (TEST) return;
        autoHoldTimer = setTimeout(() => {
            autoHoldTimer = null;
            if (Date.now() < autoHoldUntil) return;
            autoPageError = false;
            maybeAutoLoad();
        }, sec * 1000 + 50);
    }

    function loadNextPage() {
        if (!store.on || covered || document.hidden || autoPageLoading || !lastData || lastData.kind === 'idle') return;
        const opMode = opModeOn();
        if (!opMode && !nextPageUrl && lastData) {
            const again = resolveNextUrl(lastData.pager, document);
            // The live pager still points at the first unread page. Once that
            // URL has been appended, do not fetch it again from here.
            if (again && !loadedPages.has(canonPageUrl(again)) && !inflightPages.has(canonPageUrl(again))) nextPageUrl = again;
        }
        if (opMode ? opEnd : !nextPageUrl) return;
        clearHold();
        // A URL synthesised as page+1 (no pager link pointed at it) is a
        // guess. When it fails, that is evidence there is no next page —
        // not a broken load — so it ends the list instead of latching the
        // retry error. A pager-linked URL keeps the retry error.
        const guessed = !opMode && nextPageGuessed;
        if (opMode && opNextNo === null) {
            opNextNo = new URLSearchParams(location.search).has('authorid') ? curPageNo() + 1 : 1;
        }
        const fetchUrl = opMode ? authoridUrl(opNextNo) : nextPageUrl;
        const flightKey = canonPageUrl(fetchUrl);
        if (inflightPages.has(flightKey) || loadedPages.has(flightKey)) {
            if (loadedPages.has(flightKey)) scrollToPage(pageNoFromUrl(flightKey));
            return;
        }
        inflightPages.add(flightKey);
        autoPageLoading = true;
        autoPageError = false;
        const hrefAtStart = location.href;
        const controller = new AbortController();
        pageRequest = controller;
        let timedOut = false;
        let settledAsEnd = false;
        const endOfPages = () => {
            settledAsEnd = true;
            nextPageUrl = null;
            nextPageGuessed = false;
            autoPageLoading = false;
            clearHold();
        };
        const timeout = setTimeout(() => {
            // Still the active request: this abort is the deadline, not a navigation cancel.
            if (pageRequest !== controller) return;
            timedOut = true;
            autoPageLoading = false;
            if (guessed) endOfPages();
            else holdAuto();
            controller.abort();
            renderApp();
        }, 15000);
        const isCurrent = () => pageRequest === controller && location.href === hrefAtStart && opMode === opModeOn();
        // A stale result (mode or page changed while the fetch was in flight)
        // must not leave the spinner stuck on: if no newer request owns the
        // slot, release it.
        const releaseStale = () => { if (pageRequest === controller) { autoPageLoading = false; pageRequest = null; } };
        renderApp();
        fetch(fetchUrl, { credentials: 'include', signal: controller.signal })
            .then(r => {
                if (!r.ok) {
                    const err = new Error('HTTP ' + r.status);
                    err.status = r.status;
                    let wait = 0;
                    try {
                        const ra = r.headers && r.headers.get && r.headers.get('retry-after');
                        if (ra && /^\d+$/.test(String(ra).trim())) wait = parseInt(ra, 10);
                    } catch (e) { /* header is optional */ }
                    if (r.status === 429 && !wait) wait = 30;
                    err.wait = wait;
                    throw err;
                }
                return decodeRes(r);
            })
            .then(txt => {
                if (!isCurrent()) { releaseStale(); return; }
                autoPageLoading = false;
                appendPage(new DOMParser().parseFromString(txt, 'text/html'), fetchUrl, opMode);
                renderApp();
                setTimeout(maybeAutoLoad, 250);
            })
            .catch(err => {
                if (!isCurrent()) { releaseStale(); return; }
                if (settledAsEnd) return;
                // A cancel nulls pageRequest first, so it never reaches here. A deadline abort does.
                if (err && err.name === 'AbortError' && !timedOut) return;
                autoPageLoading = false;
                if (guessed) endOfPages();
                else holdAuto(err);
                renderApp();
            })
            .finally(() => { clearTimeout(timeout); inflightPages.delete(flightKey); if (pageRequest === controller) pageRequest = null; });
    }

    function nearBottom() {
        return bodyEl && bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 600;
    }

    function maybeAutoLoad() {
        if (!store.on || covered || document.hidden || !store.autopage || autoPageLoading) return;
        if (Date.now() < autoHoldUntil) return;
        if (autoPageError) {
            if (autoHoldUntil && Date.now() >= autoHoldUntil) autoPageError = false;
            else return;
        }
        if (nearBottom()) loadNextPage();
    }

    function onBodyScroll() { maybeAutoLoad(); }

    function refresh(force) {
        if (!store.on || !root) return;
        const tidNow = curTid();
        if (opUidTid !== tidNow) {
            opUidTid = tidNow;
            opUidSticky = '';
            expandedPosts.clear();
            revealedImages.clear();
        }
        const sig = quickSig();
        if (!force && sig === lastSig) return;
        lastSig = sig;
        const fresh = homeForced ? extractHome() : extract();
        if (!fresh || fresh.kind !== 'home') homeFocused = false;
        if (fresh && fresh.kind === 'posts') {
            if (!opUidSticky) {
                const args = parsePostArgs(document);
                opUidSticky = args.topicAuthor || ((curPageNo() <= 1 || new URLSearchParams(location.search).has('authorid')) && fresh.posts[0] && fresh.posts[0].uid) || '';
            }
        }
        let merged = false;
        if (fresh && lastData && fresh.kind === lastData.kind && location.href === dataHref
            && (fresh.kind === 'posts' || fresh.kind === 'topics')) {
            const key = fresh.kind;
            const sepIdx = lastData[key].findIndex(x => x.sep);
            if (sepIdx >= 0) {
                let tail = lastData[key].slice(sepIdx);
                if (key === 'topics') {
                    const freshHrefs = new Set(fresh.topics.map(t => t.href));
                    tail = tail.filter(x => x.sep || !freshHrefs.has(x.href));
                } else {
                    // A new reply can push the last floor of this page onto
                    // the next one; without this the pushed floor shows twice
                    // (once fresh, once in the appended tail).
                    const freshIds = new Set(fresh.posts.map(p => p.id));
                    tail = tail.filter(x => x.sep || !freshIds.has(x.id));
                }
                fresh[key] = fresh[key].concat(tail);
                merged = true;
            }
        }
        lastData = fresh;
        dataHref = location.href;
        if (!merged) {
            nextPageUrl = resolveNextUrl(lastData && lastData.pager, document);
            loadedPages.add(canonPageUrl(location.href));
        }
        ensureLocs();
        watchHydratedNames();
        renderApp();
        maybeAutoLoad();
    }

    function build() {
        if (document.getElementById('cad__root')) {
            root = document.getElementById('cad__root');
            applyAttrs();
            return;
        }
        root = document.createElement('div');
        root.id = 'cad__root';
        // Release any in-flight auto-page fetch as soon as the reader follows a
        // normal link, without interfering with native browser navigation.
        root.addEventListener('click', (ev) => {
            if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
            const a = ev.target && ev.target.closest && ev.target.closest('a[href]');
            if (!a || a.classList.contains('cad-pagelink') || (a.target && a.target !== '_self')) return;
            const href = a.getAttribute('href') || '';
            if (!href || href.startsWith('#') || /^javascript:/i.test(href)) return;
            cancelPageRequest();
        });
        (document.body || document.documentElement).appendChild(root);
        applyAttrs();
        renderApp();
        refresh(true);
    }

    function toggleCover() {
        if (!store.on) return;
        covered = !covered;
        if (covered) {
            coverFocus = document.activeElement === inputEl;
            cancelPageRequest();
            if (inputEl) inputEl.blur();
        }
        applyAttrs();
        renderApp();
        if (!covered) {
            if (sourceDirty || location.href !== dataHref) scheduleRefresh();
            if (coverFocus && inputEl) inputEl.focus();
            maybeAutoLoad();
        }
    }

    function toggleDisguise() {
        if (pendingReply && pendingReply.sending) return;
        cancelPageRequest();
        covered = false;
        store.on = !store.on;
        if (store.on) {
            suppressToggleChar = true;
            openedAt = Date.now();
            const active = document.activeElement;
            if (active && active.blur && (!root || !root.contains(active))) active.blur();
            build();
            applyAttrs();
            setFavicon(true);
            refresh(true);
            // Leave focus where it was. Focusing the composer here makes the
            // next backtick type into it instead of switching back.
            if (inputEl && document.activeElement === inputEl) inputEl.blur();
            const done = () => {
                clearToggleLeak();
                suppressToggleChar = false;
            };
            document.addEventListener('keyup', done, { once: true, capture: true });
            setTimeout(done, 200);
        } else {
            if (inputEl && document.activeElement === inputEl) inputEl.blur();
            setFavicon(false);
            applyAttrs();
            renderChip();
        }
    }

    function onEscape() {
        if (pendingReply && pendingReply.sending) return true;
        if (pendingReply && pendingReply.phase === 'confirm') {
            pendingReply = null;
            panel = { title: 'reply', html: line('Reply cancelled.', 'cad-faint') };
            renderApp();
            return true;
        }
        if (panel) {
            panel = null;
            renderApp();
            return true;
        }
        if (pendingReply && pendingReply.phase === 'compose') {
            pendingReply = null;
            composeText = '';
            panel = { title: 'reply', html: line('Reply discarded.', 'cad-faint') };
            renderApp();
            return true;
        }
        return false;
    }

    function closePanel() {
        if (pendingReply && pendingReply.phase === 'confirm' && !pendingReply.sending) pendingReply = null;
        panel = null;
        renderApp();
    }

    function scrollBy(delta) {
        if (!bodyEl) return;
        if (typeof bodyEl.scrollBy === 'function') {
            try { bodyEl.scrollBy({ top: delta }); return; } catch (err) { /* jsdom */ }
        }
        bodyEl.scrollTop += delta;
    }

    function onInputKey(e) {
        e.stopPropagation();
        if (isImeArtifact(e)) return;
        const el = e.currentTarget;
        if (suppressToggleChar && isToggleEvent(e)) {
            e.preventDefault();
            clearToggleLeak();
            return;
        }
        if (e.ctrlKey && (e.key === '[' || e.code === 'BracketLeft')) {
            e.preventDefault();
            el.blur();
            return;
        }
        if (e.ctrlKey && (e.key === 'o' || e.key === 'O')) {
            e.preventDefault();
            store.expand = !store.expand;
            renderApp();
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const hits = typed.trim().startsWith('/') ? slashHits(typed) : [];
        if (hits.length && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault();
            if (e.key === 'ArrowDown') slashIndex = (slashIndex + 1) % hits.length;
            else slashIndex = (slashIndex - 1 + hits.length) % hits.length;
            renderApp();
            return;
        }
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (hits.length) {
                const cmd = hits[Math.max(0, Math.min(slashIndex, hits.length - 1))];
                const { slash } = commandPrefix(typed);
                const next = applyCompletion(cmd, slash);
                if (!NEEDS_ARG.has(cmd)) {
                    typed = '';
                    histIdx = -1;
                    slashIndex = 0;
                    renderApp();
                    runCmd(next);
                }
                return;
            }
            const v = el.value;
            typed = '';
            histIdx = -1;
            slashIndex = 0;
            renderApp();
            runCmd(v);
            return;
        }
        if (e.key === 'Tab') {
            e.preventDefault();
            if (hits.length) {
                const { slash } = commandPrefix(typed);
                applyCompletion(hits[Math.max(0, Math.min(slashIndex, hits.length - 1))], slash);
            } else if (el.value) tabComplete(el.value);
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            if (hits.length && typed.trim().startsWith('/')) {
                typed = '';
                slashIndex = 0;
                if (inputEl) inputEl.value = '';
                renderApp();
                return;
            }
            if (pendingReply && !pendingReply.sending) pendingReply = null;
            panel = null;
            toggleCover();
            return;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!cmdHistory.length) return;
            histIdx = histIdx < 0 ? cmdHistory.length - 1 : Math.max(0, histIdx - 1);
            typed = cmdHistory[histIdx];
            renderApp();
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (histIdx < 0) return;
            histIdx++;
            if (histIdx >= cmdHistory.length) { histIdx = -1; typed = ''; }
            else typed = cmdHistory[histIdx];
            renderApp();
        }
    }

    function onGlobalKey(e) {
        if (isImeArtifact(e)) return;
        // Theme and light/dark are not text. They still work while the composer
        // is focused, which is where focus sits after a slash command.
        if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && (e.code === 'KeyK' || e.code === 'KeyN')) {
            e.preventDefault();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            if (e.code === 'KeyK') cycleTheme();
            else {
                store.mode = store.mode === 'dark' ? 'light' : 'dark';
                applyAttrs();
                if (disguiseShown()) { renderApp(); setFavicon(true); }
                else renderChip();
            }
            return;
        }
        if (isEditableTarget(e.target)) return;
        if (isToggleEvent(e)) {
            e.preventDefault();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            if (covered) return;
            toggleDisguise();
            return;
        }
        // Stock-only routes keep store.on so the chip can bring the view back,
        // but the reader is not on screen. Escape and vim must not capture keys there.
        if (!disguiseShown()) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            if (!onEscape()) toggleCover();
            return;
        }
        if (covered) {
            if (e.target && e.target.closest && e.target.closest('button, a, [role="button"]')) return;
            e.preventDefault();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            return;
        }
        if (e.ctrlKey && (e.key === 'o' || e.key === 'O')) {
            e.preventDefault();
            store.expand = !store.expand;
            renderApp();
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target && e.target.closest && e.target.closest('button, a, [role="button"]')) return;
        if (!store.vim) return;
        const k = e.key;
        const vimKey = new Set(['j', 'k', 'h', 'l', 'g', 'G', '/', ':', 'i', 'o', 't', '?']);
        const handled = /^\d$/.test(k) || vimKey.has(k) || (k === 'Enter' && pendingCount);
        if (handled) {
            e.preventDefault();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        }
        if (/^\d$/.test(k)) {
            pendingCount += k;
            renderApp();
            return;
        }
        const count = Math.max(1, parseInt(pendingCount || '1', 10) || 1);
        const hadCount = !!pendingCount;
        switch (k) {
            case 'j': scrollBy(120 * count); break;
            case 'k': scrollBy(-120 * count); break;
            case 'h': scrollBy(-((bodyEl && bodyEl.clientHeight) || 400) * 0.9 * count); break;
            case 'l': scrollBy(((bodyEl && bodyEl.clientHeight) || 400) * 0.9 * count); break;
            case 'g': {
                const now = Date.now();
                if (now - gTs < 600) { if (bodyEl) bodyEl.scrollTop = 0; gTs = 0; }
                else gTs = now;
                break;
            }
            case 'G': if (bodyEl) bodyEl.scrollTop = bodyEl.scrollHeight; break;
            case '/': focusInput('search: '); break;
            case ':': focusInput(); break;
            case 'i': focusInput(); break;
            case 'o':
                focusInput(lastData && lastData.kind === 'topics' ? 'open ' : 'search: ');
                break;
            case 't': cycleTheme(); break;
            case '?': runCmd('help'); break;
            case 'Enter':
                if (pendingCount && lastData && lastData.kind === 'topics') openN(count);
                break;
            default: break;
        }
        pendingCount = '';
        if (hadCount) renderApp();
    }

    function focusHomeSearch() {
        const el = document.querySelector('.cad-home-search');
        if (!el) return false;
        el.focus();
        el.select();
        return true;
    }

    // On the board picker, / focuses the board search instead of the prompt.
    // Registered before the vim handler so it wins the key first.
    function onHomeKey(e) {
        if (!lastData || lastData.kind !== 'home') return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
        if (e.key === '/') {
            if (focusHomeSearch()) {
                e.preventDefault();
                if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            }
        }
    }
    document.addEventListener('keydown', onHomeKey, true);

    document.addEventListener('keydown', onGlobalKey, true);

    function scheduleRefresh() {
        sourceDirty = true;
        if (TEST || sourceTimer || !store.on || covered || document.hidden) return;
        sourceTimer = setTimeout(() => {
            sourceTimer = null;
            if (!store.on || covered || document.hidden) return;
            sourceDirty = false;
            refresh(true);
        }, 180);
    }

    function watchSource() {
        if (!document.documentElement) return;
        new MutationObserver(records => {
            if (root && !root.isConnected && document.body) document.body.appendChild(root);
            if (records.some(r => {
                const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
                if (!el || (el.closest && el.closest('#cad__root, #cad__replyframe, #cad__replyform'))) return false;
                return (el.closest && el.closest('#m_posts, #m_threads, #m_nav, #m_forums, #m_left, #mc, #m_pbtnbtm, #m_pbtntop, #pagebbtm, #pagebbtop'))
                    || [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === 1 && n.matches && (n.matches('#m_posts, #m_threads, #m_forums, .forumbox') || (n.querySelector && n.querySelector('#m_posts, #m_threads, a[href*="fid="]'))));
            })) scheduleRefresh();
        }).observe(document.documentElement, {
            childList: true, subtree: true, characterData: true, attributes: true,
            attributeFilter: ['src', 'data-src', 'data-lazy-src', 'data-original', 'href'],
        });
    }

    function watchTitle() {
        const t = document.querySelector('title');
        if (!t) return;
        new MutationObserver(() => {
            if (!store.on) { realTitle = document.title; return; }
            if (document.title !== fakeTitle()) {
                realTitle = document.title;
                document.title = fakeTitle();
            }
        }).observe(t, { childList: true, characterData: true, subtree: true });
    }

    function stripTrackerErrors() {
        window.addEventListener('error', e => {
            if (/ubbcode|common\.js|ngaco|track|_hmt|hm\.baidu/i.test((e.filename || '') + ' ' + (e.message || ''))) {
                e.preventDefault();
                e.stopPropagation();
            }
        }, true);
    }

    /* ================= view ================= */
    const { h, render: preactRender } = vendored.preact;
    const html = vendored.htm.bind(h);

    const Img = ({ o }) => html`<img class="cad-img" src=${o.main} loading="lazy" alt="" referrerpolicy="no-referrer"
        onError=${e => { const t = e.currentTarget; if (o.alt && t.src !== o.alt) t.src = o.alt; else t.classList.add('cad-imghide'); }} />`;
    const Loc = ({ uid }) => (uid && locMap[uid]) ? html`<span> · ${locMap[uid]}</span>` : null;
    const Quote = ({ q }) => html`<div class="cad-qline" style=${'margin-left:' + ((q.depth || 0) * 12) + 'px'}>
        ${(q.author || q.uid || q.time) ? html`<div class="cad-qhead">${q.author || q.uid ? displayName(q.author, q.uid) : 'quote'}${q.time ? ' · ' + q.time : ''}</div>` : null}
        ${q.text ? html`<div>${q.text}</div>` : null}
    </div>`;
    const TextWithLinks = ({ text: value }) => html`${linkifySegments(value).map(seg => seg.type === 'link'
        ? html`<a class="cad-pagelink" ...${linkProps(seg.value)}>${seg.value}</a>`
        : seg.value)}`;

    function imageNode(p, index) {
        const o = p.imgs[index];
        if (!o) return null;
        const token = p.id + ':' + index;
        if (store.img || revealedImages.has(token)) return html`<a href=${o.main} target="_blank" rel="noopener noreferrer"><${Img} key=${o.main} o=${o} /></a>`;
        return html`<button type="button" class="cad-action cad-imglink" onClick=${() => { revealedImages.add(token); renderApp(); }}>[image]</button>`;
    }

    function clipState(text, maxLines) {
        const raw = String(text || '');
        const lines = raw.split('\n');
        if (lines.length > maxLines) return { clipped: true, shown: lines.slice(0, maxLines).join('\n'), extra: lines.length - maxLines };
        const limit = maxLines * 80;
        if (raw.length > limit) return { clipped: true, shown: raw.slice(0, limit), extra: Math.max(1, Math.ceil((raw.length - limit) / 80)) };
        return { clipped: false, shown: raw, extra: 0 };
    }

    const PostBody = ({ p, maxLines }) => {
        const expanded = store.expand || expandedPosts.has(p.id);
        const clip = clipState(p.text, maxLines);
        const clipped = !expanded && clip.clipped;
        const shown = clipped ? clip.shown : (p.text || '');
        const parts = shown.split(/%%IMG(\d+)%%/);
        return html`<div class="cad-text cad-line">${parts.map((part, i) => i % 2
            ? imageNode(p, +part)
            : html`<${TextWithLinks} text=${part} />`)}
            ${clip.clipped && !store.expand ? html`<button type="button" class="cad-action cad-expand" onClick=${() => {
                if (expandedPosts.has(p.id)) expandedPosts.delete(p.id); else expandedPosts.add(p.id);
                renderApp();
            }}>${clipped ? 'expand ' + clip.extra + ' more lines' : 'collapse'}</button>` : null}</div>`;
    };

    const ClaudeLogo = ({ size = 18 }) => html`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2v4.4M12 17.6V22M4.93 4.93l3.11 3.11M15.96 15.96l3.11 3.11M2 12h4.4M17.6 12H22M4.93 19.07l3.11-3.11M15.96 8.04l3.11-3.11M7.4 3.45l1.95 3.96M14.65 16.59l1.95 3.96M3.45 16.6l3.96-1.95M16.59 9.35l3.96-1.95" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
    const FolderIcon = () => html`<svg class="cad-side-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.2 4.2A1.4 1.4 0 0 1 3.6 2.8h2.9l1.3 1.5h4.6a1.4 1.4 0 0 1 1.4 1.4v6.1a1.4 1.4 0 0 1-1.4 1.4H3.6a1.4 1.4 0 0 1-1.4-1.4V4.2Z" stroke="currentColor" stroke-width="1.3"/></svg>`;
    const HomeIcon = () => html`<svg class="cad-side-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 8.5 8 3l5.5 5.5M4.5 7.5v5h7v-5" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
    const StarIcon = () => html`<svg class="cad-side-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.2l1.65 3.35 3.7.54-2.68 2.61.63 3.68L8 10.64l-3.3 1.74.63-3.68L2.65 6.09l3.7-.54L8 2.2Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/></svg>`;
    const ChatIcon = () => html`<svg class="cad-side-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4.2A1.7 1.7 0 0 1 4.7 2.5h6.6A1.7 1.7 0 0 1 13 4.2v5a1.7 1.7 0 0 1-1.7 1.7H6.8L4 13.3v-2.4A1.7 1.7 0 0 1 3 9.2v-5Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/></svg>`;
    const SendArrow = () => html`<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 12.5V3.5M8 3.5L4 7.5M8 3.5L12 7.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    const PostBlock = ({ p, maxLines }) => {
        const clip = clipState(p.text, maxLines);
        const clipped = !store.expand && !expandedPosts.has(p.id) && clip.clipped;
        const tip = (p.uid ? 'uid ' + p.uid : p.name) + (p.uid && locMap[p.uid] ? ' · ' + locMap[p.uid] : '');
        const userTurn = p.floor === 0;
        const shownName = displayName(p.name, p.uid);
        return html`<article id=${'cad-floor-' + p.floor} class=${'cad-post' + (userTurn ? ' cad-post-op' : '') + (clipped ? ' cad-collapsed' : '')} onClick=${e => {
            if (!clipped) return;
            const t = e.target;
            if (t && t.closest && t.closest('a, button, textarea, input')) return;
            if (expandedPosts.has(p.id)) expandedPosts.delete(p.id); else expandedPosts.add(p.id);
            renderApp();
        }}>
            <header class="cad-posthead">
                <button type="button" class="cad-action cad-author" title=${tip} onClick=${() => runCmd('user ' + (p.uid || p.name))}>${shownName}</button>
                <span class="cad-floor">#${p.floor}</span>
                ${p.isOP && !userTurn ? html`<span class="cad-op">OP</span>` : null}
                ${p.date ? html`<span class="cad-time">${p.date}</span>` : null}
                ${p.likes !== '' ? html`<span class="cad-likes">${formatScore(p.likes)}</span>` : null}
                <${Loc} uid=${p.uid} />
                <span style="flex:1"></span>
                <button type="button" class="cad-action cad-quote" onClick=${() => beginReply({ post: p, text: '', compose: true })}>quote</button>
            </header>
            ${(p.quotes || []).map(q => html`<${Quote} q=${q} />`)}
            <${PostBody} p=${p} maxLines=${maxLines} />
        </article>`;
    };

    const Pager = ({ pager }) => (pager && pager.length) ? html`<div class="cad-line" style="margin-top:8px"><span class="cad-sect">pages</span>${pager.map(l => html` <a class="cad-pagelink" href=${l.href} onClick=${e => { e.preventDefault(); if (/^(下一页|下页|>+)$/.test(l.t)) goForward(); else openPageInPlace(l.href); }}>${l.t}</a>`)}</div>` : null;
    const PageSep = ({ label }) => html`<div class="cad-pagesep">${label}</div>`;
    const TopicRow = ({ t, i }) => html`<div class="cad-trow cad-line">
        <span class="cad-topicnum">${i + 1}</span><span class="cad-trep">${t.replies || '0'}</span><a class="cad-tlink" href=${t.href}>${t.title}</a>
        <span class="cad-meta">${t.author}${t.postDate ? ' ' + t.postDate : ''}${t.replyer ? ' · last ' + t.replyer : ''}${t.replyDate ? ' ' + t.replyDate : ''}</span>
    </div>`;

    function topicNodes(topics) {
        let n = 0;
        return (topics || []).map(t => t.sep
            ? html`<${PageSep} key=${t.sep} label=${t.sep} />`
            : html`<${TopicRow} key=${t.href} t=${t} i=${n++} />`);
    }

    function visiblePosts(data) {
        return store.opOnly ? data.posts.filter(p => p.isOP || p.sep) : data.posts;
    }

    function postNodes(posts) {
        return (posts || []).map(p => p.sep
            ? html`<${PageSep} key=${p.sep} label=${p.sep} />`
            : html`<${PostBlock} key=${p.id} p=${p} maxLines=${POST_PREVIEW_LINES} />`);
    }

    function hotBlock(data) {
        if (store.opOnly || !data.hot || !data.hot.length) return null;
        return html`<div class="cad-line" style="margin-top:6px"><span class="cad-sect">${store.compact ? 'highlights' : 'hot replies'}</span></div>
            ${data.hot.map(p => html`<${PostBlock} key=${'hot-' + p.id} p=${p} maxLines=${POST_PREVIEW_LINES} />`)}`;
    }

    const CmdLine = ({ cwd, cmd }) => html`<div class="cad-cmd"><span class="cad-ps1">➜ ${cwd}</span><span>${cmd}</span></div>`;
    const Welcome = ({ cwd }) => store.compact
        ? html`<div class="cad-banner"><span><b>Claude Code</b> · ${cwd}</span><span class="cad-faint">/help · Esc covers</span></div>`
        : html`<div class="cad-welcome">
            <div class="left">
                <div class="logo"><${ClaudeLogo} size=${22} /><span>Claude Code</span></div>
                <div class="dim">cwd: ${cwd}</div>
                <div class="dim">Claude Sonnet 4.5 · /help for commands</div>
            </div>
            <div class="right">
                <div><span class="sec">Workspace shortcuts</span></div>
                <div>· <b>/help</b> lists commands. A leading / is optional.</div>
                <div>· <b>board list</b> and <b>board fid</b> open a board from an empty page.</div>
                <div>· <b>img</b> toggles lazy thumbnails. Click [image] to open one.</div>
                <div class="dim">vim is off. h/l scroll and do not change pages. \` toggles outside text fields.</div>
            </div>
        </div>`;
    function saveHomeBoard(fid, name) {
        if (!boards.some(b => String(b.fid) === String(fid))) {
            boards.push({ fid: String(fid), name });
            saveBoards();
        }
        renderApp();
        filterHome(homeQuery);
    }

    function homeRecentBoards() {
        // Boards from recently read threads, named from saved boards or the
        // parsed groups; unknown names stay as fid so nothing is invented.
        // Saved boards are left out: Saved is the canonical list for them.
        const seen = new Set();
        const savedIds = new Set((boards || []).map(b => String(b.fid)));
        const favIds = new Set(((lastData && lastData.kind === 'home' ? lastData.favorites : []) || []).map(b => String(b.fid)));
        const out = [];
        const nameOf = fid => {
            const fromSaved = (boards || []).find(b => String(b.fid) === String(fid));
            if (fromSaved && !isFidLabel(fromSaved.name, fid)) return fromSaved.name;
            const gs = (lastData && lastData.kind === 'home' ? lastData.groups : []) || [];
            for (const g of gs) { const hit = g.boards.find(b => String(b.fid) === String(fid)); if (hit) return hit.name; }
            const fs = (lastData && lastData.kind === 'home' ? lastData.favorites : []) || [];
            const fav = fs.find(b => String(b.fid) === String(fid));
            if (fav) return fav.name;
            if (String(fid) === String(pageFid())) { const here = pageBoardName(); if (here) return here; }
            return knownBoardName(fid);
        };
        (sidebarRecent() || []).forEach(t => {
            const fid = String(t.fid || '');
            if (!fid || seen.has(fid) || savedIds.has(fid) || favIds.has(fid)) return;
            seen.add(fid);
            out.push({ fid, name: nameOf(fid) || ('fid ' + fid) });
        });
        return out.slice(0, 8);
    }

    // One predicate for the home search, shared by the typing fast path
    // (filterHome) and the render path: what is shown always derives from
    // homeQuery, so any re-render (theme switch, save) cannot desync it.
    function homeMatches(b, needle) {
        return !needle || ((b.name + ' ' + b.fid).toLowerCase().includes(needle));
    }

    // Filter without re-rendering: toggling display keeps focus in the search box.
    function filterHome(q) {
        homeQuery = q;
        const rootEl = document.querySelector('#cad__root');
        if (!rootEl) return;
        const needle = q.trim().toLowerCase();
        let shown = 0, total = 0;
        rootEl.querySelectorAll('.cad-board-card').forEach(card => {
            total++;
            const hit = homeMatches({ name: card.dataset.name || '', fid: card.dataset.fid || '' }, needle);
            card.style.display = hit ? '' : 'none';
            if (hit) shown++;
        });
        rootEl.querySelectorAll('.cad-home-sect').forEach(sec => {
            const grid = sec.querySelector('.cad-board-grid');
            const any = grid ? [...grid.children].some(c => c.style.display !== 'none') : false;
            sec.style.display = any ? '' : 'none';
        });
        const count = rootEl.querySelector('.cad-home-count');
        if (count) count.textContent = needle
            ? (shown ? shown + ' of ' + total + ' boards' : 'No boards match "' + q.trim() + '"')
            : total + ' boards';
    }

    const HomeView = () => {
        const data = lastData || { kind: 'home', groups: [] };
        const loading = indexStillLoading(data);
        const saved = boards || [];
        const favorites = data.favorites || [];
        const savedIds = new Set(saved.map(s => String(s.fid)));
        const mineIds = new Set([...savedIds, ...favorites.map(f => String(f.fid))]);
        const recent = homeRecentBoards();
        // Saved and favorited boards move out of their groups: the two "mine"
        // sections are the one place for them.
        const groups = (data.groups || [])
            .map(g => ({ name: g.name, boards: g.boards.filter(b => !mineIds.has(String(b.fid))) }))
            .filter(g => g.boards.length);
        const total = favorites.length + saved.length + recent.length + groups.reduce((a, g) => a + g.boards.length, 0);
        // Card visibility and the count derive from homeQuery at render time,
        // so they survive any re-render (theme switch included).
        const needle = homeQuery.trim().toLowerCase();
        const shown = favorites.filter(b => homeMatches(b, needle)).length
            + saved.filter(b => homeMatches(b, needle)).length
            + recent.filter(b => homeMatches(b, needle)).length
            + groups.reduce((a, g) => a + g.boards.filter(b => homeMatches(b, needle)).length, 0);
        const boardCard = b => {
            const isSaved = saved.some(s => String(s.fid) === String(b.fid));
            return html`<div class="cad-board-card" data-name=${b.name} data-fid=${b.fid} style=${homeMatches(b, needle) ? '' : 'display:none'}>
                <a href=${'/thread.php?fid=' + encodeURIComponent(b.fid)} title=${'fid ' + b.fid}>
                    <span class="cad-board-name">${b.name}</span>
                    <span class="cad-board-fid">fid ${b.fid}</span>
                </a>
                <button type="button" class="cad-board-save" disabled=${isSaved} title=${isSaved ? 'Saved to sidebar' : 'Save to sidebar'} onClick=${() => saveHomeBoard(b.fid, b.name)}>${isSaved ? 'Saved ✓' : '+ Save'}</button>
            </div>`;
        };
        const section = (label, list, key) => list.length ? html`<div class="cad-home-sect" key=${key} style=${list.some(b => homeMatches(b, needle)) ? '' : 'display:none'}>
            <div class="cad-line"><span class="cad-sect">${label}</span></div>
            <div class="cad-board-grid">${list.map(boardCard)}</div>
        </div>` : null;
        return html`<div>
            <div class="cad-home-head">
                <div class="cad-home-title">Boards</div>
                <div class="cad-home-kicker">Pick a board to open · press / to search</div>
            </div>
            <div class="cad-home-search-wrap">
                <input type="search" class="cad-home-search" placeholder="Search boards by name or fid…" aria-label="Search boards"
                    value=${homeQuery}
                    ref=${el => { if (el && !homeFocused) { homeFocused = true; el.focus(); } }}
                    onInput=${e => filterHome(e.target.value)} />
            </div>
            <div class="cad-home-count">${loading ? 'Loading boards…' : (total ? (needle ? (shown ? shown + ' of ' + total + ' boards' : 'No boards match "' + homeQuery.trim() + '"') : total + ' boards') : '')}</div>
            ${section('Favorite boards', favorites, 'favorites')}
            ${section('Saved', saved, 'saved')}
            ${section('Recent', recent, 'recent')}
            ${groups.map((g, i) => section(g.name || 'Boards', g.boards, 'g' + i))}
            ${!total && !loading ? html`<div class="cad-home-empty">
                <div><b>No board groups found on this page.</b></div>
                <div class="cad-faint">${'Saved boards and fid search still work — open a board with board fid <fid>, or pick one from the sidebar.'}</div>
            </div>` : null}
        </div>`;
    };

    const IdleView = () => html`<div>
        <div class="cad-line">No thread or board list on this page.</div>
        <div class="cad-line cad-faint">The disguise reads #m_posts and #m_threads. Other pages stay idle.</div>
        <div class="cad-line" style="margin-top:8px"><span class="cad-sect">try</span></div>
        <div class="cad-line">· <button type="button" class="cad-action cad-idlebtn" onClick=${() => runCmd('help')}>help</button> — commands and keys</div>
        <div class="cad-line">· <button type="button" class="cad-action cad-idlebtn" onClick=${() => runCmd('board list')}>board list</button> — favorites</div>
        <div class="cad-line">· <button type="button" class="cad-action cad-idlebtn" onClick=${() => focusInput('board fid ')}>${'board fid <fid>'}</button> — open a board by id</div>
        <div class="cad-line cad-faint">board add reads the fid from the URL, the reply form, or the breadcrumb.</div>
    </div>`;

    function boardBlurb(board) {
        const meta = document.querySelector('meta[name="description"]');
        let t = meta ? tidyName(meta.getAttribute('content') || '') : '';
        if (!t || t.length > 180 || /NGA/.test(t)) t = '';
        return t || ('Threads from ' + (board || 'this board') + '.');
    }

    function pointCount(p) {
        const n = Number(p && p.likes);
        if (p && p.likes !== '' && p.likes != null && Number.isFinite(n)) return String(Math.abs(n));
        return '1';
    }

    function loginHref() {
        const a = document.querySelector('a[href*="func=login"], a[href*="login.php"]');
        return a ? (a.getAttribute('href') || '') : '';
    }

    function showStock() {
        if (pendingReply && pendingReply.sending) return;
        cancelPageRequest();
        covered = false;
        store.on = false;
        setFavicon(false);
        applyAttrs();
        renderChip();
    }

    // The signed-in name is read from the page every time. An empty read is
    // not remembered: the header often is not there yet, and a later read has
    // to be able to replace "login".
    const ViewerSlot = ({ cls }) => {
        const name = currentUser();
        if (name) return html`<span class=${cls || 'cad-me'}>${name}</span>`;
        // A passport uid with no name yet is still a signed-in reader. "login"
        // is only for a page that has neither.
        if (currentUid()) return html`<span class=${cls || 'cad-me'} title="signed in"></span>`;
        const href = loginHref();
        if (href) return html`<a class="cad-login" href=${href}>login</a>`;
        return html`<button type="button" class="cad-login" onClick=${() => showStock()}>login</button>`;
    };

    const StockLink = () => html`<button type="button" class="cad-stock" title="Show the stock NGA page" onClick=${() => showStock()}>stock page</button>`;

    function toggleFloor(floor) {
        const k = String(floor);
        if (collapsedFloors.has(k)) collapsedFloors.delete(k);
        else collapsedFloors.add(k);
        renderApp();
    }

    function commentCountText(loaded, total) {
        const n = loaded || 0;
        const m = parseInt(total, 10);
        if (Number.isFinite(m) && m > n) return n + ' of ' + m + ' comments loaded';
        if (Number.isFinite(m) && m > 0) return 'all ' + m + ' comments';
        return 'all ' + n + ' comments';
    }

    function submitThemeSearch(e) {
        e.preventDefault();
        const inp = e.currentTarget && e.currentTarget.querySelector('input');
        const q = (inp && inp.value || '').trim();
        if (q) runCmd('search: ' + q);
    }

    const WebFooter = () => html`<div class="cad-web-foot">nga-code-agent-disguise ${VERSION} · rebuilt view · press <kbd>\`</kbd> for the stock page</div>`;

    const RedditTabs = () => {
        const sort = viewBits().sort;
        const tab = (id, label, cmd) => html`<button type="button" class=${'cad-rd-tab' + (((id === 'new' && sort === 'latest post') || (id === 'hot' && sort !== 'latest post')) ? ' cad-rd-tab-on' : '')} onClick=${cmd ? () => runCmd(cmd) : null}>${label}</button>`;
        return html`<div class="cad-rd-tabs">${tab('hot', 'hot', 'sort reply')}${tab('new', 'new', 'sort post')}${tab('rising', 'rising', '')}${tab('top', 'top', '')}</div>`;
    };

    const RedditListSort = () => {
        const hot = viewBits().sort !== 'latest post';
        return html`<div class="cad-rd-sortbar cad-rd-listsort"><span>sorted by:</span> <details class="cad-rd-sortmenu"><summary>${hot ? 'hot' : 'new'} ▾</summary><div class="cad-rd-sortpop"><button type="button" class=${hot ? 'cad-cur' : ''} onClick=${() => runCmd('sort reply')}>hot</button><button type="button" class=${hot ? '' : 'cad-cur'} onClick=${() => runCmd('sort post')}>new</button></div></details></div>`;
    };

    const RedditMore = () => {
        const bounds = pagerBounds();
        if (bounds.max > 0 && bounds.cur >= bounds.max && !bounds.hasNext) return null;
        return html`<div class="cad-rd-more">view more: <button type="button" class="cad-rd-next" onClick=${() => pageNav(1)}>next ›</button></div>`;
    };

    const RedditSide = ({ sub, board }) => {
        const subs = pageSubBoards().slice(0, 12);
        const sideBoards = subs.length ? subs : discoverPageBoards().slice(0, 12).map(b => ({ href: '/thread.php?fid=' + encodeURIComponent(b.fid), name: b.name }));
        return html`<aside class="cad-rd-side">
            <form class="cad-rd-search" role="search" onSubmit=${submitThemeSearch}>
                <input type="search" placeholder=${'search ' + (board || 'NGA')} aria-label="search" autocomplete="off" />
            </form>
            <div class="cad-rd-sidebtns">
                <button type="button" class="cad-rd-submit" onClick=${() => runCmd('post')}>Submit a new link</button>
                <button type="button" class="cad-rd-submit" onClick=${() => runCmd('post')}>Submit a new text post</button>
            </div>
            <div class="cad-rd-box">
                <div class="cad-rd-boxhead">${sub}</div>
                <p>${boardBlurb(board)}</p>
                ${sideBoards.length ? html`<ul class="cad-rd-sidelist">${sideBoards.map(b => html`<li><a href=${b.href}>${b.name}</a></li>`)}</ul>` : null}
                <a class="cad-rd-allboards" href=${pageHomeHref()}>all boards »</a>
            </div>
        </aside>`;
    };

    const RedditTopic = ({ t, i, sub }) => html`<div class="cad-rd-row">
        <div class="cad-rd-rank">${i + 1}</div>
        <div class="cad-rd-votes"><button type="button" class="cad-rd-arrow" tabindex="-1" aria-hidden="true">▲</button><div class="cad-rd-score">${t.replies || '0'}</div><button type="button" class="cad-rd-arrow" tabindex="-1" aria-hidden="true">▼</button></div>
        <div class="cad-rd-entry">
            <div><a class="cad-rd-title" href=${t.href}>${t.title}</a><span class="cad-rd-domain">(${location.host})</span></div>
            <div class="cad-rd-tag">submitted ${agoLabel(t.postDate)} by <span class="cad-rd-author">${shownAuthor(t.author)}</span> to ${sub}</div>
            <div class="cad-rd-links"><a href=${t.href}>${t.replies || '0'} comments</a><button type="button">share</button><button type="button">save</button><button type="button">hide</button><button type="button">report</button></div>
        </div>
    </div>`;

    function commentQuoteNodes(node) {
        if (node.hideQuote && node.parent) return html`<div class="cad-qref cad-faint">${'quoted #' + node.parent.floor}</div>`;
        return ((node.post && node.post.quotes) || []).map(q => html`<${Quote} q=${q} />`);
    }

    const RedditComment = ({ node, depth }) => {
        const p = node.post;
        const d = depth || 0;
        const collapsed = collapsedFloors.has(String(p.floor));
        return html`<article id=${'cad-floor-' + p.floor} class=${'cad-rd-comment' + (d % 2 ? ' cad-rd-odd' : '') + (collapsed ? ' cad-collapsed' : '')}>
            <div class="cad-rd-votes" aria-hidden="true"><button type="button" class="cad-rd-arrow" tabindex="-1">▲</button><button type="button" class="cad-rd-arrow" tabindex="-1">▼</button></div>
            <div class="cad-rd-centry">
                <div class="cad-rd-tagline"><button type="button" class="cad-expand" aria-label="collapse" onClick=${() => toggleFloor(p.floor)}>[–]</button> <button type="button" class="cad-action cad-author cad-rd-author" title=${p.uid ? 'uid ' + p.uid : p.name} onClick=${() => runCmd('user ' + (p.uid || p.name))}>${shownAuthor(p.name, p.uid)}</button>${p.isOP ? [' ', html`<span class="cad-op-tag">OP</span>`] : null} ${pointCount(p)} points ${agoLabel(p.date)}<span class="cad-floor">#${p.floor}</span></div>
                <div class="cad-cbody">
                    ${commentQuoteNodes(node)}
                    <${PostBody} p=${p} maxLines=${POST_PREVIEW_LINES} />
                    <div class="cad-rd-links">
                        <button type="button">permalink</button>
                        <button type="button" class="cad-quote" onClick=${() => runCmd('reply ' + p.floor)}>reply</button>
                        <button type="button" onClick=${() => runCmd('quote ' + p.floor)}>quote</button>
                        <button type="button" onClick=${() => runCmd('bookmark')}>save</button>
                        <button type="button">report</button>
                    </div>
                </div>
            </div>
            ${node.children.length ? html`<div class="cad-rd-nested">${node.children.map(c => html`<${RedditComment} key=${c.post.id} node=${c} depth=${d + 1} />`)}</div>` : null}
        </article>`;
    };

    const RedditListing = ({ data }) => {
        const sub = subredditName(data.board, pageFid());
        let n = 0;
        const rows = [];
        (data.topics || []).forEach(t => {
            if (t.sep) rows.push(html`<${PageSep} key=${t.sep} label=${t.sep} />`);
            else { rows.push(html`<${RedditTopic} key=${t.href || ('t' + n)} t=${t} i=${n} sub=${sub} />`); n += 1; }
        });
        return html`<div class="cad-rd-wrap">
            <div class="cad-rd-main">
                <${ReplyDock} />
                <${RedditListSort} />
                ${rows}
                <${RedditMore} />
                <${AutoLoadState} />
            </div>
            <${RedditSide} sub=${sub} board=${data.board} />
        </div>`;
    };

    const RedditThread = ({ data }) => {
        const sub = subredditName(pageBoardName() || '', pageFid());
        const list = visiblePosts(data);
        const op = list.find(p => !p.sep && p.floor === 0) || list.find(p => !p.sep) || null;
        let passed = !op;
        const comments = [];
        list.forEach(p => {
            if (!passed) { if (p === op) passed = true; return; }
            comments.push(p);
        });
        const n = comments.filter(p => !p.sep).length;
        return html`<div class="cad-rd-wrap">
            <div class="cad-rd-main">
                <${ReplyDock} />
                ${op ? html`<div class="cad-rd-linkpost" id=${'cad-floor-' + op.floor}>
                    <div class="cad-rd-votes"><button type="button" class="cad-rd-arrow" tabindex="-1" aria-hidden="true">▲</button><div class="cad-rd-score">${pointCount(op)}</div><button type="button" class="cad-rd-arrow" tabindex="-1" aria-hidden="true">▼</button></div>
                    <div class="cad-rd-entry">
                        <div class="cad-rd-title">${data.title || 'thread'}<span class="cad-rd-domain">(${location.host})</span></div>
                        <div class="cad-rd-tag">submitted ${agoLabel(op.date)} by <button type="button" class="cad-action cad-author cad-rd-author" onClick=${() => runCmd('user ' + (op.uid || op.name))}>${shownAuthor(op.name, op.uid)}</button> <span class="cad-op-tag">OP</span> to ${sub} <span class="cad-floor">#${op.floor}</span></div>
                        <div class="cad-rd-self"><${PostBody} p=${op} maxLines=${POST_PREVIEW_LINES} /></div>
                        <div class="cad-rd-links"><span>${commentCountText(n, data.replies)}</span><button type="button">share</button><button type="button" onClick=${() => runCmd('bookmark')}>save</button><button type="button">hide</button><button type="button">report</button></div>
                    </div>
                </div>` : null}
                <div class="cad-rd-sortbar cad-rd-threadhead">${commentCountText(n, data.replies)}<span class="cad-rd-sortfloat">sorted by: ${viewBits().sort === 'latest post' ? 'new' : 'best'}</span></div>
                <div class="cad-rd-replybox"><button type="button" class="cad-rd-create" onClick=${() => runCmd('reply')}>add a comment</button></div>
                ${commentForest(comments, op ? [op] : []).map(node => node.sep
                    ? html`<${PageSep} key=${node.sep.sep} label=${node.sep.sep} />`
                    : html`<${RedditComment} key=${node.post.id} node=${node} depth=${0} />`)}
                <${RedditMore} />
                <${AutoLoadState} />
            </div>
            <${RedditSide} sub=${sub} board=${pageBoardName() || ''} />
        </div>`;
    };

    const RedditView = ({ data }) => {
        if (data.kind === 'home') {
            return html`<div class="cad-rd-wrap">
                <div class="cad-rd-main"><${ReplyDock} /><${HomeView} /></div>
                <${RedditSide} sub="NGA" board="NGA" />
            </div>`;
        }
        if (data.kind === 'topics') return html`<${RedditListing} data=${data} />`;
        if (data.kind === 'posts') return html`<${RedditThread} data=${data} />`;
        return html`<div class="cad-rd-wrap"><div class="cad-rd-main"><${ReplyDock} /><div class="cad-rd-tag">No thread or board list.</div></div></div>`;
    };

    /* lobste.rs view: same data as the reddit view, laid out as stories and threaded comments. */
    const LobstersTabs = () => {
        const sort = viewBits().sort;
        const tab = (label, cmd, on) => html`<button type="button" class=${'cad-lb-tab' + (on ? ' cad-lb-tab-on' : '')} aria-current=${on ? 'page' : null} onClick=${() => runCmd(cmd)}>${label}</button>`;
        return html`${tab('Active', 'sort reply', sort !== 'latest post')}${tab('Recent', 'sort post', sort === 'latest post')}`;
    };

    const LobstersMore = () => {
        const bounds = pagerBounds();
        const atFirst = bounds.cur <= 1 && !bounds.hasPrev;
        const atLast = bounds.max > 0 && bounds.cur >= bounds.max && !bounds.hasNext;
        if (atFirst && atLast) return null;
        return html`<nav class="cad-lb-more" aria-label="Pages">
            ${atFirst ? null : html`<button type="button" class="cad-lb-prev" onClick=${() => pageNav(-1)}>${'<< Page ' + Math.max(1, bounds.cur - 1)}</button>`}
            ${atLast ? null : html`<button type="button" class="cad-lb-next" onClick=${() => pageNav(1)}>${'Page ' + (bounds.cur + 1) + ' >>'}</button>`}
        </nav>`;
    };

    const LobstersTag = ({ board }) => {
        const href = pageBoardHref();
        return board ? (href ? html`<a class="cad-lb-tag" href=${href}>${board}</a>` : html`<span class="cad-lb-tag">${board}</span>`) : null;
    };

    const LobstersTopic = ({ t, board }) => html`<li class="cad-lb-story">
        <div class="cad-lb-voters"><span class="cad-lb-up" aria-hidden="true">${t.replies || '0'}</span></div>
        <div class="cad-lb-details">
            <h2 class="cad-lb-link"><a class="cad-lb-title" href=${t.href}>${t.title}</a></h2>
            <${LobstersTag} board=${board} />
            <span class="cad-lb-domain">${location.host}</span>
            <div class="cad-lb-byline"><span>via </span><span class="cad-lb-author">${shownAuthor(t.author)}</span> ${agoLabel(t.postDate)}<span class="cad-lb-sep">|</span><a href=${t.href}>${t.replies || '0'} comments</a></div>
        </div>
    </li>`;

    const LobstersComment = ({ node }) => {
        const p = node.post;
        const collapsed = collapsedFloors.has(String(p.floor));
        return html`<li id=${'cad-floor-' + p.floor} class=${'cad-lb-comment' + (collapsed ? ' cad-collapsed' : '')}>
            <div class="cad-lb-cbox">
                <div class="cad-lb-voters"><span class="cad-lb-up" aria-hidden="true"></span></div>
                <div class="cad-lb-cbody">
                    <div class="cad-lb-byline"><button type="button" class="cad-expand" aria-label="collapse" onClick=${() => toggleFloor(p.floor)}>[–]</button> <button type="button" class="cad-action cad-author cad-lb-author" title=${p.uid ? 'uid ' + p.uid : p.name} onClick=${() => runCmd('user ' + (p.uid || p.name))}>${shownAuthor(p.name, p.uid)}</button>${p.isOP ? [' ', html`<span class="cad-op-tag">OP</span>`] : null} ${agoLabel(p.date)}<span class="cad-lb-sep">|</span>${pointCount(p)} likes<span class="cad-lb-sep">|</span><span class="cad-floor">#${p.floor}</span></div>
                    <div class="cad-cbody">
                        ${commentQuoteNodes(node)}
                        <${PostBody} p=${p} maxLines=${POST_PREVIEW_LINES} />
                        <div class="cad-lb-byline cad-lb-cacts"><button type="button" class="cad-quote" onClick=${() => runCmd('reply ' + p.floor)}>reply</button><span class="cad-lb-sep">|</span><button type="button" onClick=${() => runCmd('quote ' + p.floor)}>quote</button><span class="cad-lb-sep">|</span><button type="button" onClick=${() => runCmd('bookmark')}>save</button></div>
                    </div>
                </div>
            </div>
            ${node.children.length ? html`<ol class="cad-lb-nested">${node.children.map(c => html`<${LobstersComment} key=${c.post.id} node=${c} />`)}</ol>` : null}
        </li>`;
    };

    const LobstersListing = ({ data }) => {
        const board = data.board || pageBoardName() || '';
        let n = 0;
        const rows = [];
        (data.topics || []).forEach(t => {
            if (t.sep) rows.push(html`<li key=${t.sep}><${PageSep} label=${t.sep} /></li>`);
            else { rows.push(html`<${LobstersTopic} key=${t.href || ('t' + n)} t=${t} board=${board} />`); n += 1; }
        });
        const recent = viewBits().sort === 'latest post';
        return html`<div class="cad-lb-main">
            <div class="cad-lb-sort">sort: <button type="button" class=${recent ? '' : 'cad-cur'} onClick=${() => runCmd('sort reply')}>active</button> · <button type="button" class=${recent ? 'cad-cur' : ''} onClick=${() => runCmd('sort post')}>recent</button></div>
            <ol class="cad-lb-stories">${rows}</ol>
            <${LobstersMore} />
        </div>`;
    };

    const LobstersThread = ({ data }) => {
        const board = pageBoardName() || '';
        const list = visiblePosts(data);
        const op = list.find(p => !p.sep && p.floor === 0) || list.find(p => !p.sep) || null;
        let passed = !op;
        const comments = [];
        list.forEach(p => {
            if (!passed) { if (p === op) passed = true; return; }
            comments.push(p);
        });
        const n = comments.filter(p => !p.sep).length;
        return html`<div class="cad-lb-main">
            ${op ? html`<div class="cad-lb-storyhead" id=${'cad-floor-' + op.floor}>
                <div class="cad-lb-voters"><span class="cad-lb-up" aria-hidden="true">${pointCount(op)}</span></div>
                <div class="cad-lb-details">
                    <h2 class="cad-lb-link"><span class="cad-lb-title">${data.title || 'thread'}</span></h2>
                    <${LobstersTag} board=${board} />
                    <span class="cad-lb-domain">${location.host}</span>
                    <div class="cad-lb-byline"><span>authored by </span><button type="button" class="cad-action cad-author cad-lb-author" onClick=${() => runCmd('user ' + (op.uid || op.name))}>${shownAuthor(op.name, op.uid)}</button> <span class="cad-op-tag">OP</span> ${agoLabel(op.date)}<span class="cad-lb-sep">|</span><span class="cad-floor">#${op.floor}</span><span class="cad-lb-sep">|</span><span>${commentCountText(n, data.replies)}</span><span class="cad-lb-sep">|</span><button type="button" onClick=${() => runCmd('bookmark')}>save</button></div>
                </div>
            </div>
            <div class="cad-lb-storytext"><${PostBody} p=${op} maxLines=${POST_PREVIEW_LINES} /></div>` : null}
            <div class="cad-lb-heading"><span>${commentCountText(n, data.replies)}</span><button type="button" class="cad-lb-create" onClick=${() => runCmd('reply')}>Post a comment</button></div>
            <ol class="cad-lb-comments">
                ${commentForest(comments, op ? [op] : []).map(node => node.sep
                    ? html`<li key=${node.sep.sep}><${PageSep} label=${node.sep.sep} /></li>`
                    : html`<${LobstersComment} key=${node.post.id} node=${node} />`)}
            </ol>
            <${LobstersMore} />
        </div>`;
    };

    const LobstersView = ({ data }) => {
        if (data.kind === 'home') return html`<${HomeView} />`;
        if (data.kind === 'topics') return html`<${LobstersListing} data=${data} />`;
        if (data.kind === 'posts') return html`<${LobstersThread} data=${data} />`;
        return html`<div class="cad-lb-empty">No thread or board list.</div>`;
    };

    const HnSort = () => {
        const recent = viewBits().sort === 'latest post';
        return html`<div class="cad-hn-sort">sort: <button type="button" class=${recent ? '' : 'cad-cur'} onClick=${() => runCmd('sort reply')}>active</button> | <button type="button" class=${recent ? 'cad-cur' : ''} onClick=${() => runCmd('sort post')}>recent</button></div>`;
    };

    const HnMore = () => {
        const bounds = pagerBounds();
        if (bounds.max > 0 && bounds.cur >= bounds.max && !bounds.hasNext) return null;
        return html`<div class="cad-hn-more"><button type="button" class="cad-hn-next" onClick=${() => pageNav(1)}>More</button></div>`;
    };

    const HnFooter = () => html`<div class="cad-hn-foot">
        <form class="cad-hn-search" role="search" onSubmit=${submitThemeSearch}>Search: <input type="search" size="17" aria-label="Search" autocomplete="off" /></form>
        <div>nga-code-agent-disguise ${VERSION} · Hacker News view · press \` for the stock page</div>
    </div>`;

    const HnTopic = ({ t, i }) => html`<div class="cad-hn-row">
        <span class="cad-hn-rank">${i + 1}.</span>
        <span class="cad-hn-vote" aria-hidden="true"></span>
        <span class="cad-hn-titleline"><a class="cad-hn-title" href=${t.href}>${t.title}</a> <span class="cad-hn-site">(${location.host})</span></span>
        <div class="cad-hn-sub"><span>${t.replies || '0'} points</span> by <span class="cad-hn-author">${shownAuthor(t.author)}</span> ${agoLabel(t.postDate)} | <a href=${t.href}>${(t.replies && t.replies !== '0') ? t.replies + ' comments' : 'discuss'}</a></div>
    </div>`;

    const HnComment = ({ node, depth }) => {
        const p = node.post;
        const d = Math.min(depth || 0, 12);
        const collapsed = collapsedFloors.has(String(p.floor));
        return html`<div id=${'cad-floor-' + p.floor} class=${'cad-hn-com' + (collapsed ? ' cad-collapsed' : '')}>
            <div class="cad-hn-comrow" style=${'padding-left:' + (6 + d * 40) + 'px'}>
                <span class="cad-hn-vcol"><span class="cad-hn-vote" aria-hidden="true"></span></span>
                <div class="cad-hn-cell">
                    <div class="cad-hn-comhead"><button type="button" class="cad-action cad-author cad-hn-author" title=${p.uid ? 'uid ' + p.uid : p.name} onClick=${() => runCmd('user ' + (p.uid || p.name))}>${shownAuthor(p.name, p.uid)}</button>${p.isOP ? [' ', html`<span class="cad-op-tag">OP</span>`] : null} ${agoLabel(p.date)} | ${pointCount(p)} points | <span class="cad-floor">#${p.floor}</span> <button type="button" class="cad-expand" aria-label="collapse" onClick=${() => toggleFloor(p.floor)}>[–]</button></div>
                    <div class="cad-cbody cad-hn-cbody">
                        ${commentQuoteNodes(node)}
                        <${PostBody} p=${p} maxLines=${POST_PREVIEW_LINES} />
                        <div class="cad-hn-reply"><button type="button" class="cad-quote" onClick=${() => runCmd('reply ' + p.floor)}>reply</button> | <button type="button" onClick=${() => runCmd('quote ' + p.floor)}>quote</button> | <button type="button" onClick=${() => runCmd('bookmark')}>favorite</button></div>
                    </div>
                </div>
            </div>
            ${node.children.length ? html`<div class="cad-hn-nested">${node.children.map(c => html`<${HnComment} key=${c.post.id} node=${c} depth=${d + 1} />`)}</div>` : null}
        </div>`;
    };

    const HnListing = ({ data }) => {
        let n = 0;
        const rows = [];
        (data.topics || []).forEach(t => {
            if (t.sep) rows.push(html`<${PageSep} key=${t.sep} label=${t.sep} />`);
            else { rows.push(html`<${HnTopic} key=${t.href || ('t' + n)} t=${t} i=${n} />`); n += 1; }
        });
        return html`<div class="cad-hn-main">
            <${HnSort} />
            <div class="cad-hn-items">${rows}</div>
            <${HnMore} />
        </div>`;
    };

    const HnThread = ({ data }) => {
        const list = visiblePosts(data);
        const op = list.find(p => !p.sep && p.floor === 0) || list.find(p => !p.sep) || null;
        let passed = !op;
        const comments = [];
        list.forEach(p => {
            if (!passed) { if (p === op) passed = true; return; }
            comments.push(p);
        });
        const n = comments.filter(p => !p.sep).length;
        return html`<div class="cad-hn-main">
            ${op ? html`<div class="cad-hn-fat" id=${'cad-floor-' + op.floor}>
                <div class="cad-hn-row">
                    <span class="cad-hn-vote" aria-hidden="true"></span>
                    <span class="cad-hn-titleline"><span class="cad-hn-title">${data.title || 'thread'}</span> <span class="cad-hn-site">(${location.host})</span></span>
                    <div class="cad-hn-sub"><span>${pointCount(op)} points</span> by <button type="button" class="cad-action cad-author cad-hn-author" onClick=${() => runCmd('user ' + (op.uid || op.name))}>${shownAuthor(op.name, op.uid)}</button> <span class="cad-op-tag">OP</span> ${agoLabel(op.date)} | ${commentCountText(n, data.replies)} | <span class="cad-floor">#${op.floor}</span></div>
                </div>
                <div class="cad-hn-text"><${PostBody} p=${op} maxLines=${POST_PREVIEW_LINES} /></div>
                <div class="cad-hn-addcom"><button type="button" class="cad-hn-addbtn" onClick=${() => runCmd('reply')}>add comment</button></div>
            </div>` : null}
            <div class="cad-hn-comments">
                ${commentForest(comments, op ? [op] : []).map(node => node.sep
                    ? html`<${PageSep} key=${node.sep.sep} label=${node.sep.sep} />`
                    : html`<${HnComment} key=${node.post.id} node=${node} depth=${0} />`)}
            </div>
            <${HnMore} />
        </div>`;
    };

    const HnView = ({ data }) => {
        if (data.kind === 'home') return html`<div class="cad-home-wrap"><${HomeView} /></div>`;
        if (data.kind === 'topics') return html`<${HnListing} data=${data} />`;
        if (data.kind === 'posts') return html`<${HnThread} data=${data} />`;
        return html`<div class="cad-hn-sub" style="padding-left:54px">No thread or board list.</div>`;
    };

    const ClaudeView = ({ data }) => {
        const cwd = cwdFor(data);
        if (data.kind === 'home') {
            return html`<div>
                <${CmdLine} cwd=${cwd} cmd=${'open ~/boards'} />
                <${HomeView} />
            </div>`;
        }
        if (data.kind === 'topics') {
            return html`<div>
                <${Welcome} cwd=${cwd} />
                <${CmdLine} cwd=${cwd} cmd=${contextLine(data)} />
                <div class="cad-kicker"><span class="cad-sect">${data.board}</span> · ${data.topics.reduce((a, t) => a + (t.sep ? 0 : 1), 0)} topics</div>
                ${topicNodes(data.topics)}
                <${Pager} pager=${data.pager} />
            </div>`;
        }
        if (data.kind === 'posts') {
            return html`<div class="cad-thread">
                ${hotBlock(data)}
                ${postNodes(visiblePosts(data))}
                <${Pager} pager=${data.pager} />
            </div>`;
        }
        return html`<${IdleView} />`;
    };

    const AutoLoadState = () => {
        if (autoPageLoading) {
            let nextNo = '';
            try { nextNo = nextPageUrl ? (new URL(nextPageUrl).searchParams.get('page') || '') : ''; } catch (err) { /* keep empty */ }
            return html`<div role="status" aria-live="polite">
                <div class="cad-statusline cad-faint">Loading${nextNo ? ' page ' + nextNo : ' the next page'}…</div>
                <div class="cad-skel" aria-hidden="true"><div class="cad-skel-head"></div><div class="cad-skel-line"></div><div class="cad-skel-line cad-skel-short"></div></div>
                <div class="cad-skel" aria-hidden="true"><div class="cad-skel-head"></div><div class="cad-skel-line"></div><div class="cad-skel-line cad-skel-short"></div></div>
            </div>`;
        }
        if (autoPageError) return html`<div class="cad-statusline cad-error" role="alert">
            <span>Could not load the next page.</span>
            <button type="button" class="cad-action cad-idlebtn" onClick=${() => loadNextPage()}>Retry</button>
            <button type="button" class="cad-action" onClick=${() => runCmd('autopage')}>Turn autopage off</button>
        </div>`;
        const list = lastData && (lastData.posts || lastData.topics);
        if (store.opOnly && !(lastData && lastData.posts && lastData.posts.some(p => p.isOP && !p.sep)) && !autoPageLoading) {
            const msg = autoPageError
                ? 'Could not load the OP authorid view.'
                : (opUidSticky ? 'No OP posts on this page. Loading the authorid view…' : 'No original-poster uid on this page.');
            return html`<div class="cad-statusline cad-faint">${msg}</div>`;
        }
        if (store.autopage && (opModeOn() ? opEnd : !nextPageUrl) && list && list.some(x => x.sep)) {
            const bounds = pagerBounds();
            const loaded = 1 + list.filter(x => x.sep).length;
            return html`<div class="cad-statusline cad-end">
                <span>End of pages${bounds.max ? ' · ' + loaded + ' of ' + bounds.max + ' pages' : ''}</span>
                <button type="button" class="cad-action cad-idlebtn" onClick=${() => { if (bodyEl) { try { bodyEl.scrollTo({ top: 0, behavior: 'smooth' }); } catch (err) { bodyEl.scrollTop = 0; } } }}>Back to top ↑</button>
            </div>`;
        }
        return null;
    };

    const HintBar = () => {
        if (!String(typed || '').trim().startsWith('/')) return null;
        const hint = (name, label, run) => html`<button type="button" class="cad-action cad-hint" data-hint=${name} onClick=${run}>${label}</button>`;
        return html`<div class="cad-hints">
            ${hint('help', '/help', () => runCmd('help'))}
            ${hint('reply', '/reply', () => focusInput('/reply '))}
            ${hint('quote', '/quote', () => focusInput('/quote '))}
            ${hint('post', '/post', () => focusInput('/post '))}
            ${hint('search', '/search', () => focusInput('/search: '))}
            ${hint('board', '/board', () => { typed = 'board list'; if (inputEl) inputEl.value = 'board list'; runCmd('board list'); })}
            ${hint('sort', 'sort', () => focusInput('sort '))}
            ${hint('noti', 'noti', () => runCmd('noti'))}
            <span class="cad-faint" style="font-size:11.5px">Tab completes · y confirms a post</span>
        </div>`;
    };

    const ReplyDock = () => {
        if (pendingReply && pendingReply.phase === 'confirm') return html`<div class="cad-modal"><div class="cad-modal-card">
            <div class="cad-panelhead"><span>${pendingReply.kind || 'confirm'}</span><button type="button" class="cad-action" onClick=${() => runCmd('n')}>Cancel</button></div>
            <div class="cad-panel" dangerouslySetInnerHTML=${{ __html: (panel && panel.html) || '' }} />
            <div><button type="button" class="cad-send" onClick=${() => runCmd('y')}>Send</button> <button type="button" class="cad-action" onClick=${() => runCmd('n')}>Cancel</button> <span class="cad-dim">or y / n</span></div>
        </div></div>`;
        if (panel) return html`<div class="cad-panel">
            <div class="cad-panelhead"><span>${panel.title}</span><button type="button" class="cad-action" onClick=${() => closePanel()}>close</button></div>
            <div dangerouslySetInnerHTML=${{ __html: panel.html }} />
        </div>`;
        if (pendingReply && pendingReply.phase === 'compose') return html`<div class="cad-panel">
            <div class="cad-panelhead"><span>${pendingReply.kind === 'thread' ? 'new thread' : (pendingReply.quote ? 'quote #' + pendingReply.quote.floor : 'reply')}</span><button type="button" class="cad-action" onClick=${() => { pendingReply = null; composeText = ''; renderApp(); }}>cancel</button></div>
            ${pendingReply.kind === 'thread' ? html`<input class="cad-compose" style="min-height:0" aria-label="Thread title" placeholder="Title" value=${pendingReply.subject || ''} onInput=${e => { if (pendingReply) pendingReply.subject = e.currentTarget.value; }} />` : null}
            <div class="cad-faint">${pendingReply.quote ? 'Quote is included when you preview. ' : ''}Enter inserts a newline. Nothing is posted from here.</div>
            <textarea class="cad-compose" value=${composeText}
                onInput=${e => { composeText = e.currentTarget.value; if (pendingReply) pendingReply.text = composeText; }}
                onCompositionEnd=${() => noteCompositionEnd()}></textarea>
            <div><button type="button" class="cad-action cad-idlebtn" onClick=${() => previewCompose()}>preview</button></div>
        </div>`;
        return null;
    };

    const InputBar = () => {
        const placeholder = pendingReply && pendingReply.phase === 'confirm'
            ? 'y sends, n cancels'
            : (store.style === 'claude' ? 'Reply to Claude or type /command...' : 'comment or type /command...');
        const slash = typed.trim().startsWith('/') ? slashHits(typed).slice(0, 10) : [];
        if (slashIndex >= slash.length) slashIndex = Math.max(0, slash.length - 1);
        const modelLabel = store.style === 'reddit' ? 'old reddit ⌄' : (store.style === 'lobsters' ? 'lobste.rs ⌄' : (store.style === 'hn' ? 'Hacker News ⌄' : 'Claude Sonnet 4.5 ⌄'));
        return html`<div class="cad-inputbar" onClick=${() => { if (inputEl) inputEl.focus(); }}>
            ${slash.length ? html`<div class="cad-slash" role="listbox" aria-label="Commands">${slash.map((c, i) => html`<button type="button" role="option" aria-selected=${i === slashIndex} class=${'cad-slash-item' + (i === slashIndex ? ' cad-slash-on' : '')} onMouseDown=${e => { e.preventDefault(); applyCompletion(c, true); }}><span class="cad-slash-cmd">${'/' + c}</span>${NEEDS_ARG.has(c) ? html`<span class="cad-slash-hint">arg</span>` : null}</button>`)}</div>` : null}
            <div class="cad-composer-box">
                <textarea class="cad-real" rows="2" aria-label="Message" placeholder=${placeholder} ref=${el => { inputEl = el; }} value=${typed}
                    spellcheck="false" autocomplete="off" autocapitalize="off"
                    onInput=${e => {
                        if (suppressToggleChar) {
                            const key = (store.toggleKey || '`').split('+').pop();
                            e.currentTarget.value = e.currentTarget.value.split(key).join('').replace(/`/g, '');
                        }
                        const prev = typed;
                        typed = e.currentTarget.value;
                        const slashNow = typed.trim().startsWith('/');
                        const slashPrev = String(prev || '').trim().startsWith('/');
                        if (slashNow && !slashPrev) slashIndex = 0;
                        if (slashNow || slashPrev) {
                            const s = e.currentTarget.selectionStart, e2 = e.currentTarget.selectionEnd;
                            renderApp();
                            if (inputEl) {
                                try { inputEl.setSelectionRange(s, e2); inputEl.focus(); } catch (err) { /* ignore */ }
                            }
                        }
                    }}
                    onKeyDown=${onInputKey}
                    onCompositionEnd=${() => noteCompositionEnd()}
                    onFocus=${() => { focused = true; }}
                    onBlur=${() => { focused = false; }}></textarea>
                <div class="cad-composer-foot">
                    <div class="cad-composer-meta">
                        <span>${store.style === 'reddit' ? 'reddit' : (store.style === 'lobsters' ? 'lobsters' : (store.style === 'hn' ? 'hn' : 'Local workspace'))}</span>
                        <span>·</span>
                        <span>${store.style === 'claude' ? 'Enter runs' : 'y confirms'}</span>
                    </div>
                    <div class="cad-composer-right">
                        <button type="button" class="cad-model-pill" title="Switch client style" onClick=${e => { e.stopPropagation(); cycleTheme(); }}>
                            <span style="width:6px;height:6px;border-radius:50%;background:var(--accent);display:inline-block"></span>
                            <span>${modelLabel}</span>
                        </button>
                        <button type="button" class="cad-send" aria-label="Send" onClick=${e => { e.stopPropagation(); const v = typed; typed = ''; if (inputEl) inputEl.value = ''; runCmd(v); }}><${SendArrow} /></button>
                    </div>
                </div>
            </div>
        </div>`;
    };

    const StatusBar = () => {
        const flag = (name, label, cmd) => html`<button type="button" class="cad-action cad-flag" data-flag=${name} title=${name} onClick=${() => runCmd(cmd)}>${label}</button>`;
        const ctx = viewBits();
        const data = lastData || { kind: 'idle' };
        const bounds = pagerBounds();
        const atFirst = bounds.cur <= 1 && !bounds.hasPrev;
        const atLast = data.kind === 'home' || (bounds.max > 0 && bounds.cur >= bounds.max && !bounds.hasNext);
        return html`<div class="cad-statusbar">
            <span class="seg hi">help</span><span class="sep">·</span>
            ${flag('img', 'img ' + (store.img ? 'on' : 'off'), 'img')}
            <span class="sep">·</span>
            ${flag('op', 'op ' + (store.opOnly ? 'on' : 'off'), 'op')}
            <span class="sep">·</span>
            ${flag('autopage', 'autopage ' + (store.autopage ? 'on' : 'off'), 'autopage')}
            <span class="sep">·</span>
            <button type="button" class="cad-action cad-topbar-btn" disabled=${atFirst} aria-label="Previous page" onClick=${() => pageNav(-1)}>‹ Prev</button>
            <span class="seg">${pageLabel()}</span>
            ${autoPageLoading ? html`<span role="status">Loading…</span>` : null}
            <button type="button" class="cad-action cad-topbar-btn" disabled=${atLast} aria-label="Next page" onClick=${() => pageNav(1)}>Next ›</button>
            ${ctx.sort && data.kind === 'topics' ? html`<span class="sep">·</span><button type="button" class="cad-action" onClick=${() => runCmd(ctx.sort === 'latest post' ? 'sort reply' : 'sort post')}>${ctx.sort}</button>` : null}
            ${ctx.filter ? html`<span class="sep">·</span><button type="button" class="cad-action" onClick=${() => runCmd(store.opOnly ? 'op' : 'author off')}>${ctx.filter}</button>` : null}
            <span class="grow"></span>
            ${(store.vim && pendingCount) ? html`<span class="seg hi">${pendingCount}</span><span class="sep">·</span>` : null}
            ${store.vim ? html`<span class="seg">vim</span><span class="sep">·</span>` : null}
            <button type="button" class="cad-action cad-secondary" title="Toggle dark or light" onClick=${() => { store.mode = store.mode === 'dark' ? 'light' : 'dark'; applyAttrs(); renderApp(); }}>${store.mode}</button>
            <button type="button" class="cad-action" title="cycle theme" onClick=${() => cycleTheme()}>${store.style}</button>
            <span class="sep cad-secondary">·</span>
            <span class="seg cad-secondary cad-clock">${new Date().toTimeString().slice(0, 5)}</span>
        </div>`;
    };

    const Sidebar = () => {
        const boardList = discoverPageBoards();
        const favs = sidebarFavorites();
        const recent = sidebarRecent();
        const cur = String(pageFid() || '');
        if (store.style === 'claude' && disguiseShown()) ensureFavs();
        return html`<aside class=${'cad-side' + (sideOpen ? ' cad-side-open' : '')}>
            <div class="cad-side-top">
                <span class="cad-traffic" aria-hidden="true"><i></i><i></i><i></i></span>
                <button type="button" class="cad-action" title="Switch client style" onClick=${() => cycleTheme()}>${(() => { const i = THEME_ORDER.indexOf(store.style + '-' + store.mode); return THEME_ORDER[(i + 1 + THEME_ORDER.length) % THEME_ORDER.length].split('-')[0]; })()}</button>
            </div>
            <div class="cad-brand">
                <${ClaudeLogo} size=${19} />
                <span>Claude</span>
                <span class="cad-brand-badge">Code</span>
            </div>
            <button type="button" class="cad-newbtn" onClick=${() => focusInput('/post ')}>
                <span>+</span>
                <span>New thread</span>
                <span class="cad-kbd">/post</span>
            </button>
            <a class=${lastData && lastData.kind === 'home' ? 'cad-onitem' : ''} href="/" title="Boards home"><${HomeIcon} /><span>Home</span></a>
            <div class="cad-side-label">Boards</div>
            ${boardList.length ? boardList.map(b => html`<a class=${String(b.fid) === cur ? 'cad-onitem' : ''} href=${'/thread.php?fid=' + encodeURIComponent(b.fid)} title=${b.name + ' · fid ' + b.fid}>${store.style === 'claude' ? html`<${FolderIcon} />` : html`<span class="cad-side-dot"></span>`}<span>${b.name}</span></a>`) : html`<button type="button" class="cad-sideitem" onClick=${() => runCmd('board add')}><span>Save this board</span></button>`}
            ${cur && !boardList.some(b => String(b.fid) === cur) ? html`<button type="button" class="cad-sideitem" onClick=${() => runCmd('board add')}><span>Save this board</span></button>` : null}
            <div class="cad-side-label">Favorites</div>
            ${favs.length ? favs.slice(0, 16).map(t => html`<a href=${t.href || ('/read.php?tid=' + encodeURIComponent(t.tid))} title=${t.title}><${StarIcon} /><span>${t.title}</span></a>`) : html`<div class="cad-sideitem cad-dim"><span>bookmark a thread, or open your favorites</span></div>`}
            <div class="cad-side-label">Recent</div>
            ${recent.length ? recent.slice(0, 10).map(t => html`<a href=${t.href || ('/read.php?tid=' + encodeURIComponent(t.tid))} title=${t.title}><${ChatIcon} /><span>${t.title}</span></a>`) : html`<div class="cad-sideitem cad-dim"><span>recent threads appear here</span></div>`}
            <div class="cad-side-foot">
                <span class="cad-avatar">C</span>
                <div class="cad-side-footmeta">
                    <div class="cad-side-footname">Claude Desktop</div>
                    <div class="cad-side-footsub">${cwdFor(lastData || { kind: 'idle' })}</div>
                </div>
            </div>
        </aside>`;
    };

    const TopBar = ({ data }) => {
        if (store.style === 'reddit') {
            const sub = subredditName((data && data.board) || pageBoardName() || '', pageFid());
            const homeHref = pageHomeHref();
            const boardHref = pageBoardHref();
            const subs = pageSubBoards();
            const srLinks = [];
            srLinks.push(html`<a class="cad-rd-srhome" href=${homeHref}>nga</a>`);
            subs.forEach(b => {
                srLinks.push(html`<span class="cad-rd-srsep">-</span>`);
                srLinks.push(html`<a href=${b.href}>${b.name}</a>`);
            });
            return html`<div class="cad-rd-headwrap">
                <nav class="cad-rd-srbar" aria-label="NGA and sub-boards">${srLinks}</nav>
                <div class="cad-topbar cad-rd-header">
                    <a class="cad-rd-logo" href=${homeHref}><span class="cad-rd-snoo" aria-hidden="true"></span>reddit</a>
                    ${boardHref ? html`<a class="cad-rd-sub" href=${boardHref}>${sub}</a>` : html`<span class="cad-rd-sub">${sub}</span>`}
                    ${data && data.kind === 'topics' ? html`<${RedditTabs} />` : null}
                    <div class="cad-rd-hright"><${ViewerSlot} cls="cad-rd-me" /><span>|</span><${StockLink} /></div>
                </div>
            </div>`;
        }
        if (store.style === 'lobsters') {
            const homeHref = pageHomeHref();
            const boardHref = pageBoardHref();
            const boardName = (data && data.board) || pageBoardName() || '';
            return html`<div class="cad-lb-headwrap">
                <header class="cad-topbar cad-lb-header">
                    <a class="cad-lb-logo" href=${homeHref} title="NGA home" aria-label="NGA home">L</a>
                    <nav class="cad-lb-nav" aria-label="Menu">
                        <a class="cad-lb-home" href=${homeHref}>NGA</a>
                        ${boardHref && boardName ? html`<a class="cad-lb-board" href=${boardHref}>${boardName}</a>` : null}
                        ${data && data.kind === 'topics' ? html`<${LobstersTabs} />` : null}
                    </nav>
                    <div class="cad-lb-hright">
                        <form class="cad-lb-search" role="search" onSubmit=${submitThemeSearch}><input type="search" placeholder="search" aria-label="search" autocomplete="off" /></form>
                        <${ViewerSlot} cls="cad-lb-me" />
                        <span>·</span>
                        <${StockLink} />
                    </div>
                </header>
            </div>`;
        }
        if (store.style === 'hn') {
            const homeHref = pageHomeHref();
            const boardHref = pageBoardHref();
            const boardName = (data && data.board) || pageBoardName() || '';
            const subs = pageSubBoards();
            return html`<div>
                <div class="cad-hn-bar">
                    <a class="cad-hn-logo" href=${homeHref} aria-label="NGA home">Y</a>
                    <span class="cad-hn-name"><a href=${homeHref}>nga</a></span>
                    <nav class="cad-hn-nav" aria-label="NGA navigation">
                        ${boardHref && boardName ? html`<a class="cad-hn-board" href=${boardHref}>${boardName}</a>` : null}
                        ${boardHref && boardName ? html`<span class="cad-hn-sep">|</span>` : null}
                        <button type="button" class="cad-hn-submit" onClick=${() => runCmd('post')}>submit</button>
                    </nav>
                    <span class="cad-hn-right"><${ViewerSlot} cls="cad-hn-me" /><span>|</span><${StockLink} /></span>
                </div>
                ${subs.length ? html`<nav class="cad-hn-nav cad-hn-subbar" aria-label="Sub-boards">
                    <span>sub-boards: </span>
                    ${subs.map((b, i) => html`${i ? html`<span> | </span>` : null}<a href=${b.href}>${b.name}</a>`)}
                </nav>` : null}
            </div>`;
        }
        const title = data && data.kind === 'posts' ? (data.title || 'New chat')
            : data && data.kind === 'topics' ? (data.board || 'Board')
            : data && data.kind === 'home' ? 'Boards'
            : 'New chat';
        return html`<div class="cad-topbar cad-topbar-chat">
            <button type="button" class="cad-action cad-topbar-btn cad-menu-btn" aria-label="Boards and favorites" onClick=${() => { sideOpen = !sideOpen; renderApp(); }}>☰</button>
            <span class="cad-crumb">${title}</span>
        </div>`;
    };

    const CoverScreen = () => html`<div class="cad-cover" role="dialog" aria-label="Code review">
        <div class="cad-cover-bar">
            <i></i><i></i><i></i>
            <div class="cad-cover-bar-title">src/server.ts — api-server — Review</div>
        </div>
        <div class="cad-cover-work">
            <nav class="cad-cover-tree" aria-label="Files">
                <div class="cad-cover-dir">src</div>
                <div class="cad-cover-file cad-onitem">server.ts</div>
                <div class="cad-cover-file">handleRequest.ts</div>
                <div class="cad-cover-file">errors.ts</div>
                <div class="cad-cover-dir">test</div>
                <div class="cad-cover-file">handleRequest.test.ts</div>
            </nav>
            <div class="cad-cover-editor">
                <div class="cad-cover-tabs">
                    <div class="cad-cover-tab cad-onitem">server.ts</div>
                    <div class="cad-cover-tab">handleRequest.test.ts</div>
                </div>
                <div class="cad-cover-diff">
                    ${COVER_DIFF.map(row => row.kind === 'hunk'
                        ? html`<div class="cad-cover-hunk">${row.text}</div>`
                        : html`<div class=${'cad-dline' + (row.kind === 'del' ? ' cad-del' : row.kind === 'add' ? ' cad-add' : '')}>
                            <span>${row.oldN || ''}</span><span>${row.newN || ''}</span><span>${(row.kind === 'del' ? '- ' : row.kind === 'add' ? '+ ' : '  ') + row.text}</span>
                        </div>`)}
                </div>
                <div class="cad-cover-foot">src/server.ts · Ln 43, Col 12 · TypeScript · UTF-8 · LF</div>
            </div>
        </div>
    </div>`;

    const App = () => {
        const data = lastData || { kind: 'idle' };
        const style = store.style;
        const isWeb = style === 'reddit' || style === 'lobsters' || style === 'hn';
        const lbSubs = style === 'lobsters' ? pageSubBoards() : [];
        return html`<div style="flex:1;min-height:0;display:flex;flex-direction:column;position:relative">
            ${covered ? html`<${CoverScreen} />` : null}
            <div class="cad-app">
            <${Sidebar} />
            <div class="cad-main">
                ${!isWeb ? html`<${TopBar} data=${data} />` : null}
                <div class="cad-body" id="cad__body" ref=${el => { bodyEl = el; }} onScroll=${onBodyScroll}>
                    <div class="cad-measure">
                        ${style === 'reddit' ? html`<div class="cad-rd-page">
                            <${TopBar} data=${data} />
                            <${RedditView} data=${data} />
                            <${WebFooter} />
                        </div>` : style === 'lobsters' ? html`<div class="cad-lb-page">
                            <${TopBar} data=${data} />
                            <div class="cad-lb-shell">
                                ${lbSubs.length ? html`<nav class="cad-lb-subbar" aria-label="Sub-boards">
                                    <span class="cad-lb-sublabel">sub-boards</span>
                                    ${lbSubs.map(b => html`<a class="cad-lb-tag" href=${b.href}>${b.name}</a>`)}
                                </nav>` : null}
                                <${ReplyDock} />
                                <${LobstersView} data=${data} />
                                <${AutoLoadState} />
                                <${WebFooter} />
                            </div>
                        </div>` : style === 'hn' ? html`<div class="cad-hn-page">
                            <div class="cad-hn-sheet">
                                <${TopBar} data=${data} />
                                <div class="cad-hn-pagespace"></div>
                                <${ReplyDock} />
                                <${HnView} data=${data} />
                                <${AutoLoadState} />
                                <${HnFooter} />
                            </div>
                        </div>` : html`<div>
                            <${ReplyDock} />
                            <${ClaudeView} data=${data} />
                            <${AutoLoadState} />
                        </div>`}
                    </div>
                </div>
                <${HintBar} />
                <${InputBar} />
                <${StatusBar} />
            </div>
        </div>
        </div>`;
    };

    function chipLabel() {
        const view = !store.on ? ' · stock' : (!isRebuiltRoute() ? ' · stock page' : '');
        return store.style + ' · ' + store.mode + view;
    }

    let chipEl = null;
    function renderChip() {
        if (!document.body) return;
        if (!chipEl) chipEl = buildChip();
        if (!chipEl.isConnected) document.body.appendChild(chipEl);
        const btn = chipEl.querySelector('.cad-chip-btn');
        const text = chipLabel();
        if (btn.textContent !== text) btn.textContent = text;
        const tip = 'NGA theme: ' + store.style + ', ' + store.mode + (disguiseShown() ? '' : ', stock page');
        if (btn.title !== tip) btn.title = tip;
        const cur = {
            theme: store.style,
            mode: store.mode,
            view: store.on ? 'on' : 'off',
            auto: store.autopage ? 'on' : 'off',
        };
        chipEl.querySelectorAll('.cad-chip-group').forEach(g => {
            const want = cur[g.dataset.kind];
            g.querySelectorAll('button').forEach(b => {
                const on = String(b.dataset.value === want);
                if (b.getAttribute('aria-checked') !== on) b.setAttribute('aria-checked', on);
            });
        });
    }

    function buildChip() {
        const el = document.createElement('div');
        el.id = 'cad__chip';
        const panel = document.createElement('div');
        panel.className = 'cad-chip-panel';
        panel.hidden = true;
        panel.setAttribute('role', 'menu');
        const group = (kind, items, onPick) => {
            const g = document.createElement('div');
            g.className = 'cad-chip-group';
            g.dataset.kind = kind;
            items.forEach(([value, label]) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.setAttribute('role', 'menuitemradio');
                b.dataset.value = value;
                b.textContent = label;
                b.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    onPick(value);
                    panel.hidden = true;
                    el.querySelector('.cad-chip-btn').setAttribute('aria-expanded', 'false');
                });
                g.appendChild(b);
            });
            return g;
        };
        panel.appendChild(group('theme', [['claude', 'Claude'], ['reddit', 'old.reddit'], ['lobsters', 'lobste.rs'], ['hn', 'Hacker News']], (v) => {
            store.style = v;
            applyAttrs();
            if (disguiseShown()) { renderApp(); setFavicon(true); }
            else { setFavicon(false); renderChip(); }
        }));
        panel.appendChild(group('mode', [['light', 'Light'], ['dark', 'Dark']], (v) => {
            store.mode = v;
            applyAttrs();
            if (disguiseShown()) renderApp();
            else renderChip();
        }));
        panel.appendChild(group('view', [['on', 'Rebuilt view'], ['off', 'Stock page  ( ` )']], (v) => {
            if (v === 'on') {
                store.on = true;
                build();
                if (disguiseShown()) { setFavicon(true); refresh(true); }
                else { setFavicon(false); applyAttrs(); renderChip(); }
            } else showStock();
        }));
        panel.appendChild(group('auto', [['on', 'Auto-load more'], ['off', 'Load more by click']], (v) => {
            const already = store.autopage && v === 'on';
            store.autopage = v === 'on';
            if (!store.autopage) { cancelPageRequest(); renderChip(); return; }
            clearHold();
            renderChip();
            if (already) loadNextPage();
            else maybeAutoLoad();
        }));
        const hint = document.createElement('div');
        hint.className = 'cad-chip-hint';
        hint.textContent = 'Alt+Shift+K theme · Alt+Shift+N light/dark · ` stock page';
        panel.appendChild(hint);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cad-chip-btn';
        btn.setAttribute('aria-haspopup', 'true');
        btn.setAttribute('aria-expanded', 'false');
        btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            panel.hidden = !panel.hidden;
            btn.setAttribute('aria-expanded', String(!panel.hidden));
        });
        document.addEventListener('click', (ev) => {
            if (!panel.hidden && !el.contains(ev.target)) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
        }, true);
        el.appendChild(panel);
        el.appendChild(btn);
        return el;
    }

    function checkViewer() {
        const now = !!currentUser();
        if (viewerSeen === undefined) { viewerSeen = now; return; }
        if (now === viewerSeen) return;
        viewerSeen = now;
        if (root && disguiseShown()) renderApp();
    }

    function resync() {
        if (document.hidden) return;
        const style = store.style;
        const mode = store.mode;
        const on = store.on;
        const changed = !synced || synced.style !== style || synced.mode !== mode || synced.on !== on;
        synced = { style, mode, on };
        renderChip();
        if (changed) {
            applyAttrs();
            if (disguiseShown()) {
                if (!root) build();
                else renderApp();
                setFavicon(true);
            } else setFavicon(false);
        }
        checkViewer();
    }

    function renderApp() {
        if (!root) return;
        if (!root.isConnected && document.body) document.body.appendChild(root);
        // The reader scrolls .cad-body, not the window. Rebuilding that node
        // (or assigning scrollTop 0 on a URL change) throws them to the top.
        const y = bodyEl ? bodyEl.scrollTop : 0;
        const hrefChanged = lastHref && location.href !== lastHref;
        lastHref = location.href;
        if (hrefChanged) {
            cancelPageRequest();
            expandedPosts.clear();
            revealedImages.clear();
            pendingReply = null;
            composeText = '';
            panel = null;
            clearHold();
            autoPageLoading = false;
            collapsedFloors.clear();
            loadedPages = new Set([canonPageUrl(location.href)]);
            inflightPages.clear();
            opNextNo = null;
            opEnd = false;
        }
        applyAttrs();
        preactRender(html`<${App} />`, root);
        if (bodyEl && y) {
            const node = bodyEl;
            const prev = node.style.scrollBehavior;
            node.style.scrollBehavior = 'auto';
            if (node.scrollTop !== y) node.scrollTop = y;
            node.style.scrollBehavior = prev;
        }
        viewerSeen = !!currentUser();
        renderChip();
    }

    function boot() {
        if (isAdPage()) {
            if (document.documentElement) document.documentElement.classList.remove('cad-on');
            skipAdInterstitial();
            if (startupGuard) clearTimeout(startupGuard);
            return;
        }
        // Write back a fallback for a style that no longer exists (e.g. codex).
        if (GM_getValue('cad_style', 'claude') !== store.style) store.style = store.style;
        realTitle = document.title || realTitle;
        lastHref = location.href;
        if (!TEST) {
            watchTitle();
            stripTrackerErrors();
            watchSource();
        }
        if (store.on) {
            build();
            if (disguiseShown()) {
                setFavicon(true);
                // On Claude, focus the composer unless on the board picker; the
                // three web skins keep focus on the page so backtick works at once.
                if (store.style === 'claude' && (!lastData || lastData.kind !== 'home')) focusPrompt();
            } else setFavicon(false);
        } else applyAttrs();
        renderChip();
        synced = { style: store.style, mode: store.mode, on: store.on };
        viewerSeen = !!currentUser();
        if (!boot.listening) {
            boot.listening = true;
            window.addEventListener('focus', resync);
            document.addEventListener('visibilitychange', () => { if (!document.hidden) resync(); });
        }
        if (startupGuard) clearTimeout(startupGuard);
    }

    if (!TEST) {
        setInterval(() => {
            if (!store.on || covered || document.hidden) return;
            checkViewer();
            if (sourceDirty || location.href !== dataHref) scheduleRefresh();
        }, 1000);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) cancelPageRequest();
            else {
                resync();
                if (sourceDirty || location.href !== dataHref) scheduleRefresh();
                maybeAutoLoad();
            }
        });
        // The clock is the only thing that used to rebuild the whole tree on a timer.
        setInterval(() => {
            if (!store.on || !root || covered || document.hidden) return;
            const clock = root.querySelector('.cad-clock');
            if (!clock) return;
            const next = new Date().toTimeString().slice(0, 5);
            if (clock.textContent !== next) clock.textContent = next;
            checkViewer();
        }, 30000);
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
        else boot();
    } else {
        globalThis.__cad = {
            VERSION,
            store,
            extract,
            extractTopics,
            extractPosts,
            pageFid,
            pageBoardName,
            forumDataNames,
            knownBoardName,
            resolveQuoteParent,
            collapseQuoteAgainst,
            commentForest,
            normalizeCommand,
            runCmd,
            buildReplyPayload,
            quoteBlock,
            interpretReplyResponse,
            findReplyForm,
            isImeArtifact,
            isToggleEvent,
            isEditableTarget,
            onGlobalKey,
            onInputKey,
            noteCompositionEnd,
            boot,
            resolveBoardOp,
            linkifySegments,
            findFloor,
            sortTarget,
            floorTarget,
            authorTarget,
            userCard,
            buildVotePayload,
            buildBookmarkPayload,
            buildThreadPayload,
            tabComplete,
            slashHits,
            applyCompletion,
            tidyName,
            postBoxes,
            parseQuoteNode,
            parseTopicArgs,
            parsePostArgs,
            parseUserInfoMap,
            parseAttachLoads,
            decodeUuname,
            absImg,
            imgSrc,
            nameFromUcpData,
            locFromUcpData,
            rememberName,
            decodeBuffer,
            decodeRes,
            parseNukeJson,
            stripNukePrefix,
            ucpUrls,
            get lastNameProbe() { return lastNameProbe; },
            ensureLocs,
            ingestLiveUserInfo,
            ingestHydratedAuthors,
            applyCachedNames,
            nameCache,
            get nameSources() { return nameSources; },
            get ucpGaveUp() { return ucpGaveUp; },
            titleLooksGarbled,
            applyFavorDoc,
            readFavorCache,
            sanitizeJsonText,
            formatUnix,
            sidebarFavorites,
            sidebarRecent,
            discoverPageBoards,
            extractHome,
            isIndexPage,
            isAdPage,
            adSkipTarget,
            isUidLabel,
            pseudonym,
            displayName,
            subredditName,
            pageHomeHref,
            pageBoardHref,
            pageSubBoards,
            parseForumDate,
            agoLabel,
            getPanel: () => panel,
            loadNextPage,
            appendPage,
            maybeAutoLoad,
            refresh,
            pagerBounds,
            maxPageNo,
            getAutoPage: () => ({ loading: autoPageLoading, error: autoPageError, next: nextPageUrl, guessed: nextPageGuessed, holdUntil: autoHoldUntil }),
            isRebuiltRoute,
            resync,
            checkViewer,
            currentUser,
            getLastData: () => lastData,
            getPending: () => pendingReply,
            getTyped: () => typed,
            setTyped: v => { typed = v; },
        };
    }
})();
