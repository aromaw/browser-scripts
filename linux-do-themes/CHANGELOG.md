# Changelog

## 0.1.1 — 2026-12-07

### Fixed: parts of linux.do that kept stock colors

- The left sidebar (column, section headers, links, hover and active rows, footer) now has its own surface and link colors in every theme, light and dark. The variables are set on the sidebar elements themselves and the surfaces are set directly, so linux.do's own scoped values no longer win.
- Primary buttons (header Log In and Sign Up, composer Reply) use the theme's accent, with white or black text chosen for contrast. The dark branch of Discourse's `light-dark()` button colors is no longer used.
- The "See N new or updated topics" pill and clickable info alerts use the theme's accent tint and border.
- The topic-timeline handle and rail use the theme's accent.
- Nothing is hidden or removed; the tests cover the new selectors.

## 0.1.0 — 2026-12-07

### Added: old.reddit, lobste.rs and Hacker News themes for linux.do

- Three themes, each in light and dark, plus Off. Auto follows the scheme linux.do is showing.
- CSS-only reskin of linux.do's Discourse pages through Discourse's own color variables. The DOM is never removed, moved or re-rendered, and nothing is hidden.
- Rank numbers in the desktop topic list (old.reddit and Hacker News). They keep counting through infinite scroll.
- Switching with a bottom-right chip, `Alt+Shift+K` (theme) and `Alt+Shift+N` (light/dark), or the userscript menu. The choice is saved.
- Classes are put back when Discourse rewrites `<html>` classes or swaps stylesheets on route and color-scheme changes.
