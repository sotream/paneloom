## Context

The commit `02ab371` on `design/dashboard-card-tilt` (19 Nov 2026, 118 commits behind `main` when read) is the starting point. It changes `DashboardCard.tsx`, `cards.css`, `app-shell.css`, `ui.css`, `Dashboards.tsx` and the tests that read those files. It does not touch `SourceCard` or the Sources page. This design records what the specs take from it, and what is unclear.

## Decisions

1. **Where the tilt lives.** The thumbnail only; the pointer over the whole card (the stretched link, the name row, the meta line) drives it, read against the thumbnail and held at its edge. A rAF-throttled `pointermove` handler on the card writes `--pl-tilt-x`, `--pl-tilt-y` and `--pl-rim-angle` on the thumbnail, for `pointerType === "mouse"` only; the CSS applies them while a `pl-dcard--tilting` class is on.
2. **The rim.** A 1.5 px ring cut from a conic gradient with a mask, on the thumbnail's `::before`; its alpha is scaled by a registered `@property --pl-rim` (0 to 1), which is what fades it in and out (the stylesheets use no `opacity`). The colours are `text-default` and `surface-default` mixed with `color-mix`; no new token. No glare on the surface (the designer's answer of 19 Nov: it would shine over the data).
3. **The lift goes.** The tilt replaces the 2 px lift of the card. The text never moves.
4. **Hover language, in one requirement.** "One hover language for cards" says what both cards share, so that "Dashboards page" and "A source card" each point to it and the two cannot drift. The shared parts are the border and shadow of the framed part, the ⋯ visibility and the focus ring; the tilt belongs to "Dashboard card tilt".
5. **Gaps and margins are a requirement of their own** ("Page frame and grid"), because they are not about hover. They follow the commit: Dashboards 32 px between columns and 48 px between rows (the name and meta line under each thumbnail), 48 px at the sides of both list pages.
6. **`SourceCard` does not move.** No grow, no lift, no tilt: only `border-strong` and `shadow-popover`, like `DashboardCard` (which also settles `shadow-popover` on a source card).
7. **Sources grid.** It keeps its 24 px gap. The 48 px page margins apply to both pages (`.screen--page` is shared). The statement of `app-shell` that the grid is "the same on both pages" is reworded: the same columns, the gap differs (Dashboards 32/48 because its cards have text under the thumbnail).
8. **Literals without a token.** The 7° maximum, the 800 px perspective, the 2 % growth, the rim's 1.5 px and the gradient's stops and mix percentages become named custom properties with a comment, in `cards.css` and `DashboardCard.tsx` (`TILT_MAX`), as the 1200 px and 320 px did. No export tokens, no Figma tokens (task 1.6).
9. **Motion tokens.** `--motion-duration-hover` for the border and shadow; `fast` while the pointer moves and `slow` for the return to flat (the tilt); `base` for the rim.
10. **The rim is for a mouse only** (by pointer type), as the tilt is; a pen or touch on a device that also has hover shows neither (task 1.2).
11. **Reduced motion.** The commit's `.pl-dcard__thumb { transition: none; }` under `prefers-reduced-motion: reduce` is redundant with the `(no-preference)` gate; no spec text depends on it.

## Open questions

1. **Two open changes modify "Dashboards page" and disagree; the engineer to confirm.** `app-shell` has the card's layout and the lift; `per-resource-access-corrections-4` (the engineer's) was written on the text of `main`, without the layout, and adds the rule for Rename and Delete. Whichever is archived last would erase the other's text. This change keeps the merge as written: it takes the text of `app-shell`, adds the sentence and the scenario "A card of a view-only row" of `per-resource-access-corrections-4`, and keeps `app-shell`'s scenarios (its "Empty for a viewer" covers the other's "Empty"). To confirm with the engineer: that merge, and the archive order it implies (see `proposal.md`).

## Not in this change

- No tilt for a `SourceCard`, and no tilt on keyboard focus.
- No change to the Sources grid's gaps (see decision 7), to the dashboard page or View data, or to widths below 640 px.
- No export or Figma tokens for the tilt and rim literals (see decision 8).
