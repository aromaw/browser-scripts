# Changelog

## 0.1.0 — 2026-12-07

### Added: old.reddit, lobste.rs and Hacker News themes for linux.do

- Three themes, each in light and dark, plus Off. Auto follows the scheme linux.do is showing.
- CSS-only reskin of linux.do's Discourse pages through Discourse's own color variables. The DOM is never removed, moved or re-rendered, and nothing is hidden.
- Rank numbers in the desktop topic list (old.reddit and Hacker News). They keep counting through infinite scroll.
- Switching with a bottom-right chip, `Alt+Shift+K` (theme) and `Alt+Shift+N` (light/dark), or the userscript menu. The choice is saved.
- Classes are put back when Discourse rewrites `<html>` classes or swaps stylesheets on route and color-scheme changes.
