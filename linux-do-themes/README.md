[中文说明](README.zh-CN.md)

# linux.do Themes

A Tampermonkey script that turns [linux.do](https://linux.do) into old.reddit, lobste.rs, or Hacker News. It is not a recolour. Like the [NGA disguise script](../nga-code-agent-disguise/README.md), it reads the page's own data and draws a new page with that site's real layout, fonts, density, link rows and comment threads. Each theme has a light and a dark look.

Stock linux.do is never removed. It stays loaded under the rebuilt view, and anything the rebuilt view does not draw is one click (or the `` ` `` key) away.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Open [linux-do-themes.user.js](https://raw.githubusercontent.com/aromaw/browser-scripts/main/linux-do-themes/linux-do-themes.user.js).

`@updateURL` and `@downloadURL` point at that file on `main`. The script only runs on `linux.do`. If you also use [Readable Theme](../readable-theme/README.md), leave it Off on linux.do.

## What is rebuilt

Data comes from linux.do's own same-origin JSON (`/latest.json`, `/c/…`, `/t/<id>.json`, `/search.json`, `/u/<name>.json`, …). Requests are GET only, paced 300 ms apart, cached for a minute, and pause on HTTP 429. There is no prefetching: nothing is fetched until you open or scroll to it.

| View | Route | What you get |
|---|---|---|
| Topic lists | `/latest` `/new` `/unread` `/top` (+ `?period=`) `/hot`, and `/` | Ranked story rows (title, category, tags, author, age, replies, views, likes, last poster), pinned markers, sort as text links like the original site (reddit `sorted by: activity ▾`, lobsters/HN `sort:` links), ascending/descending, top-period links, **Load more** (and auto-load when you scroll) |
| Categories | `/categories` | Category list with descriptions, topic counts and sub-categories |
| Category | `/c/<slug>/<id>`, sub-categories, `/l/latest\|new\|top` | Category header with description and sub-categories, the same list, filters and paging |
| Tag | `/tag/<name>` (with or without the tag id) | Tag header and list |
| Topic | `/t/<slug>/<id>[/<post>]` | Original post as the story, replies as a **threaded comment tree** (built from `reply_to_post_number`), indentation by depth, collapse/expand, parent link, jump to a post, **load earlier / later** chunks for long topics |
| Post content | | Discourse's cooked HTML is kept as is: images with a lightbox, code blocks (with a copy button), onebox link previews, quotes, spoilers, `<details>`, emoji, mentions, tables |
| Search | `/search?q=` | Topic and post results with highlighted excerpts and **more results** |
| User | `/u/<name>`, `/summary`, `/activity/topics`, `/activity/replies` | Profile header, stats, top topics, replies, categories, and the activity lists |
| Notifications | the bell in the view's header | A dropdown of recent notifications (read only) |

The three skins differ in layout, not just colour: old.reddit has the blue header strip, vote arrows and score column, thumbnails and nested boxed comments; lobste.rs has the vote column, tag pills, "via" bylines and thin thread lines; Hacker News has the orange bar, rank numbers, `points by … | N comments` subtext and 40 px comment indent.

![Latest, old.reddit light](docs/screenshots/disguise-list-reddit-light.png)

![Latest, Hacker News dark](docs/screenshots/disguise-list-hn-dark.png)

![Topic, lobste.rs dark](docs/screenshots/disguise-topic-lobsters-dark.png)

![Topic, Hacker News light](docs/screenshots/disguise-topic-hn-light.png)

![Comment tree, old.reddit light](docs/screenshots/disguise-comments-reddit-light.png)

More (every theme, light and dark; categories, category, search, user): [docs/screenshots](docs/screenshots/). They were taken on meta.discourse.org, which runs the same Discourse software, because linux.do blocks headless browsers.

## Actions (logged in)

The script never sends a write request itself. Every action clicks Discourse's **own** control, so linux.do's composer, drafts, rate limits, reactions plugin, permissions and error messages apply exactly as on the stock page. Actions run only when you click them.

| Action | How |
|---|---|
| Reply to topic / to a post | Clicks the stock Reply button; the stock composer opens above the view |
| Quote | Opens the stock composer and fills it with a `[quote="user, post:N, topic:T"]` block. Select text first to quote only that part |
| Like (reaction) | Clicks the stock like button; the count is re-read from `/posts/<id>.json` afterwards |
| Bookmark, Edit, Flag | Click the stock buttons or menu entries |
| New topic | Clicks the stock "New Topic" button |
| Log in / Sign up | Clicks the stock buttons (a modal, or `/login` on sites that use a page) |
| Share, Copy link | Done by the view (copies the post URL) |

If the post is outside the stock page's loaded window, the stock page is moved to that post first. If a control can't be found, the view says so and offers the stock page.

## Stock page stays one step away

- **Native view**: the "native view" link in the view's header, the `` ` `` (backtick) key, the chip's View group, or the userscript menu. It flips back and forth without reloading.
- **Routes that are not rebuilt** show the stock page automatically: `/admin`, `/u/<name>/preferences`, messages, bookmarks, the notifications page, `/tags` index, groups, badges, review, login and sign-up pages, and any URL the view does not recognise. Poll voting is also done on the stock page.
- If the rebuilt view fails to render within 15 seconds, the stock page is handed back and the chip says "view failed".
- The disguised URL **is** the Discourse URL, so links, bookmarks and the address bar are the same. Route changes (SPA navigation, back/forward) are followed.

## Switching and keys

- **Chip** (bottom-right): theme (old.reddit, lobste.rs, Hacker News, Off), mode (Auto, Light, Dark) and view (Rebuilt view / Stock page).
- `Alt+Shift+K` cycles old.reddit → lobste.rs → Hacker News → Off. `Alt+Shift+N` cycles Auto → Light → Dark.
- `` ` `` toggles the stock page. `/` focuses the view's search box. `Esc` closes the lightbox or notifications. None of these fire while you type in a text field.
- **Userscript menu**: theme, mode, chip, "Show the stock page", "Auto-load more when scrolling".
- Saved settings (`GM_setValue`): `ldt_theme`, `ldt_mode`, `ldt_chip`, `ldt_on` (rebuilt view on/off, default on), `ldt_autopage` (default on; also in the chip as "Auto-load more" and in the script menu).

Off restores stock linux.do at once. With the rebuilt view switched off (`ldt_on` false, or the `` ` `` key) the script falls back to the 0.1 recolour of the stock page, so the theme still applies.

## How it covers the page

The view is a fixed full-window layer **under** Discourse's composer, modals, menus and toasts, so they appear on top of it. Only the stock header and footer navigation are hidden. The stock page keeps rendering underneath, which is what lets the view reuse its buttons.

## Limits

- Plain DOM rendering, not linux.do's own components. Features linux.do adds with plugins are only available on the stock page unless they are standard Discourse controls.
- The stock page also loads under the view, so data is fetched twice. The view does not send read-tracking, so unread counts and "read" state follow what the stock page tracks.
- Not done: syntax highlighting, poll voting, quote expand, `j`/`k` keys, a drafts list, and a mobile-specific layout (narrow windows are only lightly handled).
- It has been tested with fixtures and live on meta.discourse.org. linux.do blocks the headless browser used for tests, so linux.do-specific behaviour (its reactions plugin, login-only search) needs a manual check.

## Development

`npm test` runs `tests/linux-do-themes.test.js` (the recolour layer, with saved Discourse pages) and `tests/linux-do-disguise.test.js` (the rebuilt view: routes, three skins, pagination, request pacing, native fallbacks, actions, hotkeys, SPA races) in jsdom, using JSON captured from meta.discourse.org in `tests/fixtures/linux-do/json/`.

`npm run linuxdo-disguise-shots` drives real Chrome on meta.discourse.org with the script injected, in all six theme/mode states, anonymous only. It checks lists, load more, topics, long topics, rich posts, the lightbox, categories, tags, top, search, user, the native toggle, deep links, the login handoff, `Alt+Shift+K` and SPA route changes, and writes `docs/screenshots/disguise-*.png`. `npm run linuxdo-shots` is the older recolour smoke test.
