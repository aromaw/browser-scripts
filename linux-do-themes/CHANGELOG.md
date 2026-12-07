# Changelog

## 0.2.0 — 2026-12-07

### Added: a rebuilt view, like the NGA disguise

- linux.do is now drawn as old.reddit, lobste.rs or Hacker News from its own Discourse JSON: topic lists (latest, new, unread, top by period, hot), categories and sub-categories, category and tag pages, topic pages with a reply tree built from `reply_to_post_number`, search, and user pages. Cooked post HTML is kept (images and lightbox, code, onebox, quotes, spoilers, emoji).
- Paging: load more (and auto-load on scroll), load earlier or later posts in long topics, jump to a post.
- Logged-in actions reuse Discourse's own controls and run only when clicked: reply, quote, like, bookmark, edit, flag, new topic, log in and sign up. A read-only notification dropdown. The script sends no write requests itself.
- Native view toggle: the view's "native view" link, the `` ` `` key, the chip, and the menu. Routes that are not rebuilt (admin, preferences, messages, bookmarks, groups, badges, review, …) show the stock page. The URL is always Discourse's own URL, and route changes are followed. A 15 s failsafe hands back the stock page.
- Requests are GET only, paced, cached and stopped on HTTP 429; no prefetching.
- New settings `ldt_on` and `ldt_autopage`; `/` focuses the view's search, `Esc` closes the lightbox and notifications; new `@grant unsafeWindow` (to use Discourse's router for in-app navigation).
- The 0.1 recolour remains as the layer under the view and as the "stock page" look.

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
