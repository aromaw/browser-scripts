# Changelog

The script file now lives at `nga-code-agent-disguise/nga-code-agent-disguise.user.js`. `@updateURL` and `@downloadURL` point at that path. The root URL no longer serves the script. Behavior of the versions below is unchanged.

## 4.5.0 — 2026-12-08

### Added

- **Hacker News** is a fourth style, light and dark, after lobsters in the theme cycle. `/hn` (or `theme hn`) selects it. A board is a ranked list (`N points by author | N comments`); a thread is the story plus a comment tree indented 40px per level. Reply, quote and save still go through the confirm step.
- **Switcher chip** (bottom-right): theme (Claude, old.reddit, lobste.rs, Hacker News), light/dark, rebuilt view or stock page, and auto-load. `Alt+Shift+K` cycles the theme. `Alt+Shift+N` toggles light and dark. `` ` `` still shows the stock page. Slash commands and the status bar keep working.
- **old.reddit sort** is a `sorted by: ▾` menu (hot / new, or best / new on a thread). lobste.rs and Hacker News use `sort:` text links. The old hot/new/rising/top tabs and Active/Recent tabs stay.
- Vote arrows are drawn as triangles, lobste.rs comments sit in a bordered box with a solid thread line, and each rebuilt header shows the signed-in name or `login` plus a stock-page link.

### Fixed

- **Chip label** no longer shows a past state. The saved on/off, theme and light/dark settings are shared by every NGA tab, so a tab reads them again when it is looked at (focus or visible) and redraws when they changed.
- **Auto-load** after a failure pauses instead of hammering. HTTP 429 waits for `Retry-After` or 30s; any other HTTP or network error waits 15s. Retry, `loadNextPage`, or choosing "Auto-load more" again while it is already on tries immediately.
- **Login** is not remembered when the header has no name yet. Only a found name sticks; "nobody" is read again, and the view is drawn again when the answer changes. A page that stays logged out is not redrawn for that.
- **Pages that are not rebuilt** (nuke, the favorites list, the post form, noti, anything that is not the index, a board, or a thread) show the stock NGA page. The chip stays, and says "stock page". Reader keys (Escape, vim, Ctrl+O) do not run on those pages, so the stock page keeps its own keys.
- **Comment sort on a thread** is a label, not a board navigation. `sort reply` / `sort post` still change a board. On a thread they are not offered: the old.reddit line says `sorted by: best` (or `new` when the thread URL is already `order_by=postdatedesc`), and the Hacker News thread has no `sort:` links. The status-bar sort button is only on a board list.
- **Signed-in name.** The rebuilt header reads `__CURRENT_UID` / `__CURRENT_UNAME` (and the same fields on `__CURRENT_USER`), then `ngaPassportUid` plus `commonui.userInfo.setAll`, then a header link for that uid. A post author link is not the viewer. An empty read is not cached, and a passport uid is not shown as "login".
- **Backtick and Alt+Shift.** Turning the rebuilt view back on does not focus the composer, so the next backtick switches to the stock page. `Alt+Shift+K` and `Alt+Shift+N` work while the composer is focused.
- **Home picker.** Before the index has printed its board list, the count says "Loading boards…" instead of a Recent-only total.
- **Reddit board name.** A non-Latin name is the name the other themes show (`网事杂谈`), not `r/<fid>`. `r/slug` stays for a Latin name.
- **Comment count.** All three themes use one label. When `postArg.setDefault` has a reply total, it is "N of M comments loaded"; otherwise "all N comments".
- **Quotes.** `blockquote` and the other quote class names NGA uses (`ubb_quote`, `quote_content`, …) are quote blocks in every theme, not body text.
- **Header navigation.** `.cad-hn-bar` keeps `flex-shrink: 0`, hidden `Sidebar` views no longer fire background `favor=1` fetches outside the Claude theme, and clicking a normal link cancels any in-flight auto-page fetch without calling `preventDefault()`.

### Performance

- List rows and comment floors that are off screen are skipped by the browser (`content-visibility: auto`) in the reddit, lobsters and Hacker News views.
- The status-bar clock no longer rebuilds the whole tree every 30 seconds. It updates the time text, and redraws only when the signed-in name appears or disappears.

## 4.4.2 — 2026-12-07

### Fixed: reddit and lobsters comment trees hanging a reply under the wrong floor

- A reply is now nested under the floor it actually quotes (pid first, then author and time, then author and text). If the target cannot be resolved, the reply stays top-level and the quote block stays visible. The previous comment is never used as a fallback, so a reply that quotes an earlier floor is no longer indented under whoever happened to post just above it.
- When a reply sits directly under the floor it quotes and the quote is the full (or nearly full) text of that floor, the quote block is collapsed to a one-line "quoted #N". A partial or ambiguous quote is left in place.
- The same tree is used in the reddit and lobsters themes.

## 4.4.1 — 2026-12-07

### Fixed: recent boards on the home picker showing "fid 510570" instead of a name

- Recent cards on the Boards page took their names only from saved boards or from groups parsed on the NGA index. Visiting a thread stored the board id but never the name, so any board that was not listed on the index (and was not already saved with a name) showed as "fid N" in every theme.
- Opening a board or a thread now reads the name from `#m_nav`, `__ALL_FORUM_DATA` on the page, or the board listing's document title, and stores it in `cad_board_names`. The next visit to the home picker uses that name.
- A saved board whose name was stored as "fid N" is rewritten the next time that board is visited. "fid N" remains only when no name can be found.

## 4.4.0 — 2026-12-06

### Added: a lobste.rs view

- `lobsters` is a third style next to `claude` and `reddit`: `/lobsters` (or `theme lobsters`), in the theme cycle after `reddit`, light and dark. It uses lobste.rs's own colors, a Helvetica-style 16px page, and its red `L` logo.
- A board is a story list: a small vote arrow with the reply count above it, the blue title, a yellow board tag, the page's host in grey italics, and a grey line "via author · time ago | N comments". Active and Recent tabs map to `sort reply` and `sort post`.
- A thread is a story header (title, tag, "authored by …") with the original post as the story text, then "N comments" and the replies as lobste.rs-style threaded comments. A reply that quotes another floor nests under it. Reply, quote and save use the existing confirm step.
- The header and a sub-board bar reuse the 4.3.1 links: NGA home, the current board, and the board's sub-boards (including `stid=` links). Post body text is 16px.

### Removed: the codex theme

- The codex CSS, views, the `/codex` command, its status-bar entry and its help line are gone, along with the tests and screenshots that only covered it. `claude` and `reddit` are unchanged.
- A saved `codex` style now reads as `claude` (mode kept) and is written back on boot, so there is no error and no blank page. `/codex` now reports "command not found".

## 4.3.1 — 2026-12-07

### Changed: reddit theme navigation, post body size, and board-list dates

- The reddit header uses links already on the NGA page. The logo (and an `nga` link in a thin subreddit bar) goes to the homepage from `#m_nav a.nav_root` or `#m_nav a[href="/"]`. The `r/…` name goes to the current board from `#m_nav a[href*="fid="]`. From a thread, that is the way back to the board home.
- The bar lists this board's sub-boards from `#sub_forums` / `#sub_forums_c` / `#more_sub_forums_c`, including `stid=` links such as `/thread.php?stid=…`. It uses the hrefs on the page and hides itself down to just `nga` when a thread page has no sub-board block.
- Post body text (`.cad-text` only: the original post and comments) is 14px. Titles, taglines, tabs, and the rest of the chrome stay as they were.
- A board listing no longer says "some time ago" when NGA shows "今天 01:37" or "50分钟前". The real time comes from `topicArg` unix stamps, or from the cell's `title` (`26-11-12 01:37`).

## 4.3.0 — 2026-12-04

### Added: an old.reddit view

- `reddit` joins `claude` and `codex` on the same style switch. It is stored
  the same way, it is in the theme cycle (light, then dark), and `/help`
  lists it. Choosing it starts in the light look.
- A board is a subreddit listing: blue header, rank, vote arrows, reply
  count as the score, blue title, a grey submitted line, and comment links.
  The side box can start a new thread through the existing confirm step.
- A thread is a comments page. Floor 0 is the self-post. Later floors are
  comments with a small `#N` in the tagline. A comment that quotes another
  floor is indented under a left border, still in time order. Reply and
  quote use the existing confirm flow. `view more: next ›` turns the page;
  autopage is unchanged.

## 4.2.0 — 2026-12-04

### Changed: the Claude view reads as a chat

- Floor 0 is a right-aligned user bubble. Later floors are prose, without the
  avatar, uid, floor, and timestamp row. That line (author, floor, time,
  quote) stays in the page for keyboard shortcuts and shows on hover or
  focus. Body type is larger, turns have more space, and page dividers are
  lighter.
- The thread title is the only thing in the top bar. Page, Prev, and Next
  sit in the bottom status bar.
- A missing name is a short stable label such as `user·3f2a` instead of the
  raw uid. A real name still replaces it when one is known.
- The slash chips above the composer stay hidden until the composer starts
  with `/`.

## 4.1.11 — 2026-12-04

### Fixed: ghost floor at the page boundary, and Next after several pages are open

- **A blank #20 could appear once, just before the real #20.** A cold load can
  commit a row before its author and body exist (name falls back to "user",
  no date, no text), or commit the same page twice when two fetches overlap.
  Rows without a body and a real author are dropped. A page already in
  flight or already appended is not fetched again, and a second row with the
  same pid or the same floor is not added. While that fetch runs, the top bar
  says Loading… so the wait is visible when the reader is not at the bottom.
- **Next did nothing for several seconds once pages 1–3 were already open.**
  The address bar was still on page 1, so Next followed that page's "next"
  link back to page 2, waited on the network, and then discarded every post
  as a duplicate. Next now asks for the first page that is not in the column
  yet (page 4 in that case). If that page is already loaded, it scrolls to it.

## 4.1.10 — 2026-12-04

### Fixed: autopage on a normal thread, and page turns no longer jump to the top

- **Autopage never started when the filter was off.** NGA's pager says
  `下一页(3)` (and, after its own script, `>` with the title 加载下一页),
  not the exact word `下一页`. Those links were dropped, so there was no
  next URL to fetch. OP-only mode does not use that link — it requests the
  author's pages — which is why only that mode showed "Loading page 3…".
  The parenthetical label, the titled `>` button, and `__PAGE` (current
  page vs last page) all count now.
- **The reader stays put.** The thread scrolls inside the disguise column,
  not the window. Rebuilding that column, and forcing `scrollTop = 0` on a
  URL change, threw the view back to the first post. The column keeps its
  scroll offset across those updates. Next, Prev, and the page links append
  in place instead of loading a new document at the top.

## 4.1.9 — 2026-12-04

### Fixed: autopage no longer repeats the original post as #20 and #40

- A fetched page that still contains floor 0 (pid 0) is already using thread
  floors. NGA repeats that original post on later pages and on the authorid
  pages OP-only mode loads. The local-floor shift was adding one page of
  floors to it, then the "already loaded" check ignored pid 0 unless the
  floor was still 0, so the same body and timestamp were appended again as
  #20 and #40. Pages that include the original post are not shifted, and a
  repeated pid 0 is dropped.

## 4.1.8 — 2026-12-04

### Fixed: ad interstitial and autopage BBCode

- **Ad pages are no longer covered.** Opening a board can land on
  `/misc/adpage_insert_*.html?<target>`. The disguise painted the idle view
  over that interstitial and removed its meta refresh, which hid
  「点此跳过广告」 and stalled navigation. Those URLs are left undisguised,
  and when the target is an NGA board or thread the script follows it.
- **Autopage renders the same posts as the first page.** A fetched
  `read.php` still contains server BBCode (`[quote]`, `[pid]`, `[uid]`,
  `[b]Reply to`, literal `&#160;`) because NGA converts that to HTML only
  after its own scripts run. DOMParser does not run them. The body is the
  `.postcontent` node (not the `postcontentandsubject` wrapper, whose id
  also starts with `postcontent`), and that BBCode is converted before the
  existing quote and body parser. `postArg.proc` supplies the thread floor
  when the fetched markup numbers rows from 1, and a page that is still
  numbered 0/1 is shifted onto that page (page 2 → #20, #21) instead of
  restarting at #1.
- The idle hint and the empty board list say `board fid <fid>` rather than
  the characters `&lt;fid&gt;`.

## 4.1.7 — 2026-11-18

### Added: "Favorite boards" module on the home page

- The home page now leads with a **Favorite boards** section: the boards
  the viewer favorited on NGA itself, read from the page's own favorites
  block (`#favorite_forums` / `#favor_forums`). This is separate from
  Saved, which is the script's local list (`board add` / + Save).
- Favorited boards move out of their category groups (and out of Recent),
  the same way saved boards do, so each board shows once in the "mine"
  sections. A board that is both favorited and saved appears in both
  modules; its card shows "Saved ✓" either way.
- When the current page has no favorites block (e.g. `home` from a thread
  page, or logged out), the module is hidden instead of showing stale or
  invented data.

## 4.1.6 — 2026-11-18

### Added: Boards home page (NGA front page)

- The NGA front page (`/` and `/index.php`) now renders a board picker
  instead of the idle view. Boards are grouped by their category heading
  on the live index page; Saved boards and Recently visited boards get
  their own sections first.
- The page is a Codex-style centered home in both themes: a big "Boards"
  title, a centered search box (560px, composer-styled, autofocused),
  then grouped board cards. Search filters by name or fid as you type
  (no re-render, so the box keeps focus) and shows a "N of M boards"
  count; `/` focuses the search from anywhere on the page.
- Each card shows the board name and fid and links to
  `/thread.php?fid=…`. A "+ Save" button stores the board in the sidebar
  list (the same list `board list` manages); saved boards move out of
  their group into Saved, and the button becomes "Saved ✓".
- `home` opens the picker in place from any page (no navigation); the
  sidebar has a Home entry that links to `/`. On the picker the top-bar
  sort pill is hidden (there is no list to sort) and Next is disabled.
- The parser is defensive: it groups links by the last heading that
  precedes them, skips nav/user/favorites chrome, junk names, and
  parameterized links (favor/page/order_by/…), and never invents a board
  — an unknown board name stays as "fid N", and an index with no groups
  shows an empty state with the `board fid` fallback. The script's own
  rendered output (`#cad__root`) is excluded from the scan, so the
  picker cannot re-parse its own sidebar links as boards. The index page
  has no current board, so `pageFid()` returns empty there instead of
  promoting the last nav link.

## 4.1.5 — 2026-11-17

### Changed: themes now follow the real desktop apps (1:1 pass)

- **Codex theme follows Codex's shipped CSS tokens.** Dark: page `#0d0d0d`,
  primary surface `#212121`, secondary `#181818`, tertiary `#131313`, text
  `#dfdfdf`; light: page `#ffffff`, surfaces `#f9f9f9` / `#f3f3f3`, text
  `#1a1c1f`. Accent is now the Codex blue `#339cff` (dark) / `#0285ff`
  (light), used only for links, focus, and active states. Diff green is
  `#40c977` / `#00a240`. Sidebar is the token-preferred 275px.
- **Claude theme follows Claude's verified canvas/clay values.** Dark canvas
  `#151515`, light canvas `#fcfcfb`, light text `#0b0b0b`, secondary
  `#52514e`, muted `#898781`; brand clay `#c6613f` (light) / `#d97757`
  (dark); light links use the verified blue `#184f95`.
- **Both themes are flat flows now**, like the real apps: replies are
  separated by hairline rules, not cards or a left rail (Codex lost its
  2px left border). The OP post stays a card — the "user turn" — on the
  primary surface.
- **Composer matches the desktop pattern.** Claude's box is 14px radius,
  Codex's stays a squircle 18px; the footer is now a slim control row
  separated from the input by a hairline, with the model picker at the
  right. Codex's send button was already inverted monochrome
  (white bg/black text on dark, black bg/white text on light) and now
  matches the light token too.
- **Sidebar "New" button is a ghost button** in both themes, like the real
  apps' + New; sidebar items are 13px; the top-bar title is 14px/650.
- Hardcoded clay/green tints in the OP badge and bot avatar are now
  theme-aware (`color-mix` / `--band`), so they follow the active theme.
- Borders are hairlines (8% foreground opacity) in all four theme/mode
  combinations; the drawer follows the theme's sidebar width.

### Readability (deliberate deviations from the originals)

- Post text stays 14px / line-height 1.7 instead of Codex's 13px / 1.5.
- Secondary text never goes below `#8f8f8f` (dark) / `#5d5d5d` (light);
  the composer placeholder keeps its faint color at 0.75 opacity instead
  of the dim hint text the real Claude app was flagged for.
- Content column stays capped at 110ch.
- Brand fonts (anthropic-sans, OpenAI Sans) are not distributable, so the
  system font stack is kept.

## 4.1.4 — 2026-11-17

### Fixed: autopage (自动切页)

- **Stopped the runaway fetch past the last page.** `appendPage` used to
  synthesize `page+1` whenever the fetched page's pager had no 下一页 link —
  but the last page legitimately has no 下一页, so scrolling to the bottom of
  any multi-page thread fetched a nonexistent next page. Now `page+1` is only
  synthesized when the fetched page number is below a known page maximum
  (from either pager), or when both pagers are completely empty.
- **Guessed-page failures no longer latch the error state.** A failed
  `page+1` guess (HTTP error, network error, or 15s timeout) now ends the
  list silently ("End of pages") instead of showing "Could not load the next
  page. Retry" forever. Failures of a real pager-linked next page still show
  the Retry card.
- **Re-enabling autopage retries.** The `autopage` command now clears
  `autoPageError` when turning autopage back on.
- **Refresh no longer duplicates pushed posts.** The tail merge in `refresh()`
  now dedupes appended posts by post id, the same way topics were already
  deduped by href.
- **Manual Next/Prev respect page bounds.** `pageNav` returns early past the
  known first/last page; TopBar Prev/Next are disabled (with `aria-label`)
  on the first/last page.

### UI / animation / layout

- Loading state: "Loading page N…" plus two shimmer skeleton post cards
  (`.cad-skel`, `cad-shimmer`).
- Error state: a card with **Retry** and **Turn autopage off** buttons.
- End state: a footer "End of pages · X of Y pages" with a **Back to top ↑**
  smooth-scroll button.
- Page separators now carry counts ("page 2 · 25 posts") and fade in once
  (`cad-fade-up`); appended posts use `content-visibility: auto` so very long
  auto-loaded lists stay cheap to scroll.
- Smooth scrolling on the main column; all animation/smooth-scroll gated
  behind `@media (prefers-reduced-motion: no-preference)`.
- Responsive sidebar: ≤1100px collapses to a 64px icon rail (labels hidden);
  ≤760px hides the sidebar and exposes it as a 256px overlay drawer toggled
  by a ☰ button in the TopBar (visible only at that width).
- Disabled Prev/Next are visibly dimmed.

### Tests

- 6 new tests in `tests/fixes.test.js` ("auto-page (4.1.4)"): stops at the
  last page with exactly the expected fetches, guessed-page failure ends
  silently, pager-linked failure shows Retry and Retry works, refresh does
  not duplicate a pushed floor, Prev/Next disabled at the bounds,
  re-enabling autopage retries after a failure.
- Updated the pre-existing timed-out-page test in `tests/disguise.test.js`
  to click the new "Retry" button.

## 4.1.3

Author names on live read.php pages are stored as `UID:…` in both `commonui.userInfo.setAll` and `#postauthorN`. The ucp API that 4.1.2 used as a fallback returns HTTP 503. Favorite titles were still garbled because a previous GBK-as-UTF-8 cache (`[��¼��]…`) was kept.

### Fixed

- Names are taken from the page first: `userInfo.setAll` (including hex `uuname`, and JSON that contains raw newlines), quote and author `userlink`s, and board/favor author links. Those names are cached. The ucp GET is only a last fallback; after the first HTTP 503 in a session it is not called again.
- `debug names` prints the source of each resolved name (`page-userinfo`, `page-dom`, `cache`, or `ucp`) and reports when ucp has been stopped after a 503.
- Favorite titles are decoded with a UTF-8/GBK scorer that keeps a clean UTF-8 body and still prefers GBK when UTF-8 is full of replacement glyphs. A cached favorites list that contains U+FFFD or the `¼` mojibake from GBK `录` is dropped and refetched, and a garbled decode is not written back.

## 4.1.2

Favorite titles and author names were garbled or missing because NGA serves GBK, and some fetches decoded the body as UTF-8.

### Fixed

- Every fetch now decodes the body with `TextDecoder('gbk')` via `arrayBuffer`, using the response charset or an HTML meta tag as a hint. UTF-8 is only kept when it decodes cleanly. The favor-page fetch, ucp GETs, authorid pages, notifications, and next-page loads all share this path. Calling `response.text()` or `response.json()` is no longer used for NGA responses.
- The ucp name GET follows NGA's own `__API.userInfo`: `/nuke.php?__lib=ucp&__act=get&lite=js&uid=`, then `/nuke.php?__lib=ucp&__act=get&uid=&__output=8` if the first body does not parse. `__output=11` JSON may be prefixed with `window.script_muti_get_var_store=`; that prefix is stripped before `JSON.parse`. Requests are GET only, with `credentials: 'include'`, one at a time, and still at most one successful cache write per uid.

### Added

- Hidden command `debug names` (not in the slash menu). It prints how many authors are resolved vs. unresolved, then for the first unresolved uid: the attempted URL, HTTP status, content-type, the first 300 characters of the decoded body, and the parse error if any.

## 4.1.1

Fixes from a logged-in live test of 4.1.0. Parsing follows NGA's own `commonui.postArg`, attachment lists, and user-info data.

### Fixed

- Quote and vote cards no longer show `pid 0` on later pages. Reply pids come from `commonui.postArg.proc`, which survives NGA's hydration. A non-zero DOM pid is preferred over a parent form's `pid=0`. The original post is genuinely pid 0 and stays that way.
- Author names that the dump stores as `UID:…` are resolved from `commonui.userInfo` (including hex-encoded `uuname`), from a later hydrated `a.author` / `#postauthorN`, and, if those are still empty, from a read-only same-origin GET to NGA's ucp endpoint (`nuke.php?__act=get&__lib=ucp`). Names are cached; at most one GET is sent per uid; nothing is POSTed.
- With `img on`, floors that only showed leftover numerals ("3", "4") now show thumbnails. Sources are `data-srclazy` / `data-srcorg`, `[img]` BBCode (including `./mon_…` paths), and `ubbcode.attach.load`. Relative paths get the `https://img.nga.cn/attachments/` prefix.
- `op` on a page that has no original-poster posts uses `postArg.setDefault`'s topic-author uid (`tAid`) and fetches NGA's `authorid` view. The status counts visible OP posts only. It no longer shows an empty list, "End of pages", and a thread-wide count.
- The sidebar's Favorites list comes from a cached, read-only GET of `thread.php?favor=1`. Recent threads are labeled Recent, and are not mixed into Favorites.
- A quote shows the original time when that time is in the markup or in `postArg` on the same page. The main column is 110ch on wide screens (was 92ch).

### Added

- Tests for postArg pids after a hydrated DOM, ucp name fetching, lazy and BBCode images, `op` on page 2, and the Favorites / Recent split.

## 4.1.0

Parsing follows the live NGA DOM. The overlay was tested against saved logged-in pages, and the boss-key cover, slash menu, and sidebar are the ones those pages need.

### Fixed

- Posts were counted twice: the parser read both `table.forumbox.postbox` and the nested `td#postcontainerN`. It now keeps one box per floor.
- Author names are taken from the author link, quote `userlink`s, and `commonui.userInfo` when that object holds a real name. Bare numeric leftovers from a `UID:` label are not used as a display name. Names that NGA itself has not hydrated stay as `UID:…` until the page fills them in.
- Quote headers show the quoted author and the time when the page has one. A "Reply to + R by [name]" line that is not wrapped in `.quote` is treated as a quote. `+R`, empty brackets, a leftover timestamp, and a leading zero-width space are stripped from the body.
- The sidebar lists the current board, that board's sub-forums, saved boards, favorites from the favor page, and recent threads. It no longer picks up every forum link on the page. The board name drops NGA's spaced-out `&nbsp;` letters (`网事杂谈`, not `网 事 杂 谈`). Horizontal overflow is clipped.
- The Esc cover is a full-viewport editor: a file tree, tabs, a numbered diff, and a status bar. The sidebar and the top bar are hidden while it is up.
- Typing `/` opens a command menu that filters as you type. Arrow keys move, Enter selects (and runs a command that takes no argument), Tab completes `/he` to `/help`.
- Search drops the placeholder rows titled `帖子发布或回复时间超过限制`. Reply counts come from `commonui.topicArg.add`, not from the unhydrated `0` in the table cell.
- Author-filter floors come from `lN`, `postcontainerN`, and `postauthorN`, not from the row index, so floor 1 is `#1`.
- The backtick that opens the overlay is not inserted into the composer.
- Post text and metadata are larger and higher-contrast.

### Added

- jsdom tests for the live markup (`tests/fixes.test.js`, sanitized fixtures) and a dump harness (`tests/dumps.test.js`) that runs when `/workspace/nga-dom` is present.
- `npm run shots` takes Playwright screenshots of the overlay against those dumps.

## 4.0.0

The overlay is a desktop chat app, not a terminal. Parsing follows live NGA markup.

### Changed

- Left sidebar for boards and bookmarks, main pane for the thread, top bar for the board, title, page, and sort or filter pills, and a multi-line composer with a Send button.
- Slash chips insert real commands (`/help`, `/reply`, `/board`, and the rest). `boards` runs `board list`.
- Help and previews sit in the scrolling main pane. Confirm is a card with Send and Cancel, and `y` / `n` still work.
- The Esc cover is a dark code-review session. Backtick does not toggle while the composer is focused. Opening the overlay focuses the composer.
- Post text drops a leading indent. Quotes show author and time, not `+R` or `undefined`. Recommend scores keep a minus sign. Long posts collapse by line count and by length.

### Fixed

- Pid comes from `pid…Anchor` and `pid=` links, including links beside the post.
- `author` and `op` are separate. `author off` clears the author filter and turns `op` off.
- `user` shows the name from the page or from `nuke.php` ucp data, plus a profile link.
- `bookmark list` links open the thread. Bookmark actions ignore the favorites-list URL.
- Cancel copy names the action (`Bookmark cancelled`, `Vote cancelled`, `New thread cancelled`).

## 3.1.0

A cleaner terminal shell, and more of the forum inside it.

### Changed

- Reading text sits in a 92-character column. Posts are cards: floor, author, time, recommend count, a quote bar, and an expand row. Click a collapsed post to open it.
- A hint row above the prompt lists `help`, `reply`, `quote`, `post`, `search:`, `boards`, `sort`, and `noti`. Tab still completes.

### Added

- `sort reply` and `sort post` follow the board's own sort links, or `order_by=lastpostdesc` / `order_by=postdatedesc`.
- `floor <n>` scrolls to a loaded floor, or opens the page that should contain it (20 floors per page, or the floor's pid when it is already loaded).
- `author <uid|name>` and `author off` use NGA's `authorid` filter. `op` is still the original-poster toggle.
- `user [uid|name]` prints the uid, location, loaded floors, and a profile link. Author names show the same tip on hover.
- `post [title]` starts a new thread. `vote <floor>` recommends a floor. `bookmark`, `unbookmark`, and `bookmark list` save a thread. Each of those waits for `y`.
- `noti` reads the notification link on the page, or `nuke.php?func=noti`, and lists the threads it finds.

## 3.0.0

Reading and replies. The disguise is usable with the keyboard, and a reply is posted only after an explicit confirm, through the forum's own form.

### Added

- `reply` and `quote` compose a post, show a preview, and submit only after `y`. The request is the page's own `post.php` form, including its hidden fields. NGA's error text is shown in the terminal.
- Per-post expand, click-to-open images, lazy thumbnails when images are on, and clickable URLs in post bodies.
- Help and other command output sit in a panel above the prompt instead of being appended under a long thread.
- The status bar shows image, original-poster, infinite-scroll, and page state.
- An idle page offers `help`, `board list`, and `board fid`. The favorites bar stays visible when it is empty.
- `board add` reads the board id from the URL, the reply form, or the breadcrumb.
- A leading `/` is accepted on commands, so `/help` works.
- `togglekey` changes the disguise shortcut. `Esc` covers the screen with a static example. `compact` shortens the chrome.
- jsdom tests and saved HTML fixtures for extraction, commands, keys, board ids, and reply payloads.

### Fixed

- The Esc cover hides the thread, prompt, and reply panel inside the shell wrapper.
- That wrapper is a full-height column, so a long thread scrolls and the prompt stays on screen.
- A next-page fetch that hits the 15s deadline shows the retry state instead of staying on "Loading".

### Changed

- Version 3.0.0. `@author` and `@namespace` are this repository. `@updateURL` and `@downloadURL` point at `main`.
- Vim keys default to off. While they are on, `h` and `l` scroll the terminal and do not change pages.
- Single-letter shortcuts do not run while vim is off, inside a text field, or during IME composition.
- `whoami` uses the name in the page header, or `reader` when that name is not there.
- `ls` lists every loaded topic and post.
- User-visible script text and code comments are English. `README.md` is English and `README.zh-CN.md` is Chinese.

### Ported from draft PR #1

Input-method guards, the Esc cover, trimmed `compact` hints (default off), per-post expand, lazy-image extraction, stable post ids, author-page overlap, cancellable page fetches, a private Preact scope, remounting the overlay, and a startup guard if the input never appears.
