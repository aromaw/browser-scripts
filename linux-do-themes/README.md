[中文说明](README.zh-CN.md)

# linux.do Themes

A Tampermonkey script that reskins [linux.do](https://linux.do) as old.reddit, lobste.rs, or Hacker News. Each theme has a light and a dark look. It is a CSS reskin of linux.do's own Discourse pages. Nothing is rebuilt, hidden, or removed, so every forum feature keeps working.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Open [linux-do-themes.user.js](https://raw.githubusercontent.com/aromaw/browser-scripts/main/linux-do-themes/linux-do-themes.user.js).

`@updateURL` and `@downloadURL` point at that file on `main`. The script only runs on `linux.do`.

If you also use [Readable Theme](../readable-theme/README.md), leave it Off on linux.do so the two don't both recolor the page.

## Switching

- **Switcher chip** in the bottom-right corner: click it to pick old.reddit, lobste.rs, Hacker News or Off, and Auto, Light or Dark. It is faint until you hover it. The userscript menu can hide it.
- **Shortcuts**: `Alt+Shift+K` cycles old.reddit → lobste.rs → Hacker News → Off. `Alt+Shift+N` cycles Auto → Light → Dark. They are ignored while you type in the composer, search, or any other text field (IME input included), and every other key still reaches linux.do's own shortcuts.
- **Userscript menu**: one entry per theme, per mode, and show or hide the chip. The current choice has a ✓.

The choice is saved and applies on every linux.do page. **Off** restores stock linux.do at once, without a reload. **Auto** follows the light or dark scheme linux.do is showing (its own setting, or your system's).

## What each theme changes

All three themes recolor through Discourse's own color variables, so the header, sidebar, menus, the composer, user cards, modals, the topic timeline, polls, code blocks, and admin pages all follow the theme.

| | old.reddit | lobste.rs | Hacker News |
|---|---|---|---|
| Colors | `#cee3f8` header, `#369` accents, blue titles that turn purple when read, orangered likes. Dark is reddit night mode | lobste.rs's own light and dark tokens (red accent, `#1c59d1` links) | `#ff6600` header, `#f6f6ef` page, black titles that turn grey when read. Dark keeps the orange bar |
| Font | Verdana | Helvetica Neue | Verdana |
| Topic list | Rank numbers, tab-style Latest/New/Unread/Top filters, small grey meta line, flair-style tags | Plain filter links, yellow tag pills, airy rows | Rank numbers, `\|`-separated filter links, grey subtext, plain-text tags |
| Topic | First post in reddit's self-post box, bold blue usernames, dotted reply threads | Small grey bylines, thin thread lines | Grey bylines, underlined links, light thread lines |

Chinese text falls back to PingFang SC, Hiragino Sans GB, Noto Sans SC or Microsoft YaHei. Font sizes are relative to your linux.do text-size setting, and post text stays at full size.

Rank numbers are CSS counters, so they keep counting as infinite scroll loads more topics. They appear on the desktop layout only.

![Latest, old.reddit light](docs/screenshots/latest-reddit-light.png)

![Latest, lobste.rs light](docs/screenshots/latest-lobsters-light.png)

![Latest, Hacker News light](docs/screenshots/latest-hn-light.png)

![Topic, old.reddit light](docs/screenshots/topic-reddit-light.png)

More (dark modes and topics): [docs/screenshots](docs/screenshots/). They were taken on meta.discourse.org, which runs the same Discourse software, because linux.do blocks headless browsers.

## Nothing is lost

- The script adds three classes to `<html>`, one `<style>`, and the switcher chip at the end of `<body>`. It never removes, moves, or re-renders linux.do's elements, and never intercepts linux.do's clicks or keys.
- The stylesheet never uses `display:none`, `visibility:hidden`, `opacity:0`, `pointer-events:none`, zero sizes, or overflow clipping. A test enforces this.
- Every themed rule sits under `html.ldt-on`, so Off is exactly stock linux.do.
- Discourse is a single-page app. When it rewrites `<html>` classes or swaps stylesheets on a route or color-scheme change, the script puts its classes back.

Search, notifications and the user menu, the sidebar, categories and tags, the Latest/New/Unread/Top filters, column sorting, infinite scroll, the composer, likes and reactions, bookmarks, the share/flag/edit menus, quote on select, the topic timeline, polls, code blocks, the image lightbox, mentions, emoji, user cards, PMs, admin pages, and keyboard shortcuts are all styled in place.

Left stock on purpose:

- The page layout and sizes: header height, sidebar width, timeline position, composer size, and the mobile layout (which only gets the colors and fonts).
- Category colors and badges, avatars, emoji, and images.
- The site logo. Its dark variant still follows your system scheme, not the theme's mode.

## Development

From the repository root, `npm test` runs `tests/linux-do-themes.test.js` with the other suites. It loads rendered Discourse pages saved from meta.discourse.org (the latest, category, categories, topic, poll, search, search menu and user pages) plus a hand-built page with the composer, reply threads, the quote button, the user menu, a flag modal, the lightbox and an admin table. For each theme and mode it checks that the DOM is unchanged, and that no control (or any of its ancestors) changes its display or visibility. It also checks the stylesheet, contrast, persistence, Off, auto mode, and the shortcuts.

`npm run linuxdo-shots` drives real Chrome on meta.discourse.org with the script injected. It runs search, sorting, filters, infinite scroll, keyboard shortcuts, the sidebar toggle, a route change into a topic, the timeline, user cards, the post menu, quote on select, and the lightbox, first stock and then in every theme, and fails if a theme breaks something that works stock. It also rewrites the screenshots. Pass another Discourse origin as an argument to run it elsewhere.
