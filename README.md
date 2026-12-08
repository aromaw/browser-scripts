# browser-scripts

Userscripts for Tampermonkey and Violentmonkey. Install links use `aromaw/browser-scripts`.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Open the install link for a script below and confirm the install.
3. Each script sets `@updateURL` and `@downloadURL` to its file on `main`, so the extension can update it.

## Scripts

### [NGA Code Agent Disguise](nga-code-agent-disguise/README.md)

Shows NGA (`bbs.nga.cn`, `ngabbs.com`, `bbs.ngacn.cc`, `nga.178.com`) as a Claude desktop session, or as an old.reddit, lobste.rs, or Hacker News page. The Claude theme is unchanged.

- Themes: `claude`, `reddit`, `lobsters`, and `hn`, each with light and dark. Switch with `/theme`, `/claude`, `/reddit`, `/lobsters`, `/hn`, `/dark`, `/light`, the status bar, or the bottom-right chip. `Alt+Shift+K` cycles the theme, `Alt+Shift+N` toggles light and dark, and `` ` `` shows the stock page. A saved `codex` style falls back to `claude`.
- In reddit, lobsters and Hacker News, the logo goes to the NGA home and the board name goes to the board home. A board page also lists sub-boards. Post body text is 14px in reddit and 16px in lobsters. Pages that are not the index, a board, or a thread show the stock NGA page.
- The NGA index is a board picker (search, Recent, Saved). Board names are learned when you visit a board or a thread; older nameless entries fill in on the next visit, and `fid N` is the fallback.
- Install: [nga-code-agent-disguise.user.js](https://raw.githubusercontent.com/aromaw/browser-scripts/main/nga-code-agent-disguise/nga-code-agent-disguise.user.js)
- Notes: [English](nga-code-agent-disguise/README.md), [中文](nga-code-agent-disguise/README.zh-CN.md)

The script used to live at the repository root. The old raw URL (`/nga-code-agent-disguise.user.js`) no longer serves it. Copies that are already installed keep working, but they will not see later updates until you reinstall from the link above. The script's behavior is unchanged.

### [Readable Theme](readable-theme/README.md)

Switches a page between a light and a dark appearance, per site. The default is off, so a site stays as it is until you choose a mode. It follows the site's own theme switch when that switch is a normal `data-theme`, `class="dark"`, or `prefers-color-scheme` hook, and otherwise inverts the page while putting images, video, and canvas back.

- Install: [readable-theme.user.js](https://raw.githubusercontent.com/aromaw/browser-scripts/main/readable-theme/readable-theme.user.js)
- Shortcut: `Alt+Shift+L` cycles Off → Light → Dark
- Userscript menu: Light, Dark, Off, and show or hide the floating button

### [linux.do Themes](linux-do-themes/README.md)

Turns [linux.do](https://linux.do) into old.reddit, lobste.rs, or Hacker News, each in light and dark, the way the NGA script does: the page is rebuilt from Discourse's own JSON (lists, categories, tags, topics with a threaded reply tree, search, user pages) with each site's real layout. Reply, quote, like, bookmark and new topic go through Discourse's own controls. The stock page stays one click (or the `` ` `` key) away, and anything not rebuilt shows it automatically.

- Install: [linux-do-themes.user.js](https://raw.githubusercontent.com/aromaw/browser-scripts/main/linux-do-themes/linux-do-themes.user.js)
- Switch: the bottom-right chip, `Alt+Shift+K` (theme: old.reddit → lobste.rs → Hacker News → Off), `Alt+Shift+N` (Auto → Light → Dark), `` ` `` (stock page), or the userscript menu
- Notes: [English](linux-do-themes/README.md), [中文](linux-do-themes/README.zh-CN.md)

## Development

From the repository root:

```sh
npm install
npm test
```

`npm test` runs the NGA jsdom suites, the Readable Theme unit and headless-Chromium tests, and the linux.do Themes jsdom suites. It does not contact NGA, linux.do, or the sites used for screenshots. `npm run theme-shots` writes the Readable Theme before/after screenshots. `npm run linuxdo-disguise-shots` runs the linux.do rebuilt-view live smoke test on meta.discourse.org and writes its screenshots (`npm run linuxdo-shots` is the older recolour one).
