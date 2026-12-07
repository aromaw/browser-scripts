# Changelog

## 0.2.3 — 2026-12-07

### Fixed

- **Header showed "login | sign up" while logged in** (seen intermittently after a hard load, for example `/search?q=Go`; it stayed until F5). The login state was decided once while Discourse's data was not in the page yet, and a "nobody" answer was remembered: an empty read of `#data-preloaded` was cached for the whole page life, and the `<html class="anon">` marker was taken as final. Now only a found user is remembered; "nobody" is asked again each time (preloaded data first, then Discourse's own user model), and the view is drawn again as soon as the answer changes (on the URL poll, on focus or visibility, and on every `apply()`). Logged-out pages are not redrawn.

### Checked, not changed

- **Quote leaves a draft and X shows no prompt.** The "quote" action opens the stock composer with the stock reply button and then types the quote into it with an input event, so Discourse sees it as typed text. In Discourse's source (main), the composer's header close button saves a draft without asking when the text is typed, while the stock selection-quote sets the quote as the composer's original text, so it counts as unchanged and closing it deletes the draft. So the draft is Discourse's normal behaviour for typed text, not a bypassed prompt; the trash button still asks. The script sends no write requests and never touches drafts.

## 0.2.2 — 2026-12-07

### Fixed

- **Chip label** no longer shows a past state. The saved on/off setting is shared by every linux.do tab, so a tab now reads it again when it is looked at (focus or visible), and the label is drawn again right after a toggle and after a route change (Chrome's Navigation API announces it at once; the 400 ms poll remains as the fallback).
- **Auto-load more** after a failure: a failed load (HTTP 429 or a network error) used to be retried every ~0.7 s, and the toast flashed each time. Auto-load now pauses (the server's wait for 429, otherwise 15 s). Clicking "load more", loading posts by hand, or choosing "Auto-load more" in the chip or menu again clears the pause and tries at once. Choosing the already selected "Auto-load more" is a "try now".
- **Sign up** in the rebuilt view mirrors the stock header: it is shown only where the stock page has a Sign Up button (or the site settings do not close registration). If the stock header never offers one, the link is removed and a note offers the stock page, instead of doing nothing. Login is unchanged.

### Checked, not changed

- **Raw `[quote=...]` text in a post.** The view draws each post's `cooked` HTML exactly as Discourse sent it and never reads or rewrites post text, so literal bbcode in `cooked` is on the stock page too (Discourse did not parse that quote). A test pins that literal text stays text and real quotes keep their structure.

### Performance

- Long lists: rows off screen are skipped by the browser (`content-visibility: auto`). With 450 rows loaded, at 4× CPU slowdown: appending a page 400–500 ms → about 150–190 ms of style work, hovering 300 ms → 160 ms per 30 moves, and switching to the stock page and back 514 ms → 234 ms. Scrolling cost is about the same.

## 0.2.1 — 2026-12-07

Fixes from an anonymous retest of 0.2.0 on linux.do.

### Fixed

- **Non-ASCII tags** (for example 纯水, which Discourse links as `/tag/1461-tag/1461`) loaded "Rebuilt view unavailable": the script asked for `/tag/1461-tag.json`, which is a 404. Tag routes now keep the id and request `/tag/<slug>/<id>.json`; the page shows the tag's real name, and tag links, filter links and period links all use the id form. ASCII tags are unchanged.
- **Topic header counter** ("20 of 41 comments loaded") now follows **load earlier** and **load later**, and so do the gap links.
- **Reading position** on **load earlier** is held on the post you were reading, also while images in the inserted posts load (until you scroll yourself).
- **First topic opened scrolled down.** A topic opened without a post number starts at the top. The stock page rewrites the URL to the post under the reader while it scrolls; such a rewrite on the same history entry no longer moves the view. A real navigation (Back, a link, a typed URL) still does. This guard uses Chrome's Navigation API and is a no-op elsewhere.
- **History.** Route handling in the view only goes through Discourse's router, so one click is one history entry. (The skipped Back entry was not reproduced on meta.discourse.org; a test now pins the behaviour.)
- **Lists did not keep auto-loading**: the scroll check could miss a short list or a throttled event and then stall. It now re-checks after every paint and load. `ldt_autopage` is on by default, as designed; it is now also in the chip ("Auto-load more" / "Load more by click") and in the menu.
- **HN dark**: titles, meta lines, "go to post" and visited titles are lighter, with contrast of 7:1 or more on the page and the table; visited titles are still distinguishable.

### Changed

- **Sorting** is drawn the way each site does it: old.reddit `sorted by: activity ▾` text menu, then `ascending` / `descending` as a link; lobste.rs and HN `sort:` text links. The select and checkbox are gone.
- The HN footer search input is visible.

### Performance

- Appending posts at the end of a long topic re-renders only the threads that changed (390 posts: first 20 comments 195 ms, and about 257 ms for the next ones, flat; it used to grow from 236 ms to 395 ms with 56 to 208 ms long tasks). Opening a chunk of posts above the reader repaints once.
- `apply()` no longer rewrites the chip title; an idle page has zero DOM mutations and zero long tasks.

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
