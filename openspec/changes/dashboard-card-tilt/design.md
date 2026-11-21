## Context

The commit `02ab371` on `design/dashboard-card-tilt` (19 Nov 2026, 118 commits behind `main` when read) is the starting point. It changes `DashboardCard.tsx`, `cards.css`, `app-shell.css`, `ui.css`, `Dashboards.tsx` and the tests that read those files. It does not touch `SourceCard` or the Sources page. This design records what the specs take from it, and what is unclear.

## Decisions

1. **Where the tilt lives.** The thumbnail only; the pointer over the whole card (the stretched link, the name row, the meta line) drives it, read against the thumbnail and held at its edge. A rAF-throttled `pointermove` handler on the card writes `--pl-tilt-x`, `--pl-tilt-y` and `--pl-rim-angle` on the thumbnail, for `pointerType === "mouse"` only; the CSS applies them while a `pl-dcard--tilting` class is on.
2. **The rim.** A 1.5 px ring cut from a conic gradient with a mask, on the thumbnail's `::before`; its alpha is scaled by a registered `@property --pl-rim` (0 to 1), which is what fades it in and out (the stylesheets use no `opacity`). The colours are `text-default` and `surface-default` mixed with `color-mix`; no new token. No glare on the surface (the designer's answer of 19 Nov: it would shine over the data).
3. **The lift goes.** The tilt replaces the 2 px lift of the card. The text never moves.
4. **Hover language, in one requirement.** "One hover language for cards" says what both cards share, so that "Dashboards page" and "A source card" each point to it and the two cannot drift. The shared parts are the border and shadow of the framed part, the ⋯ visibility and the focus ring; the tilt belongs to "Dashboard card tilt".
5. **Gaps and margins are a requirement of their own** ("Page frame and grid"), because they are not about hover. They follow the commit: Dashboards 32 px between columns and 48 px between rows (the name and meta line under each thumbnail), 48 px at the sides of both list pages.

## Open questions

1. **What does a `SourceCard` do besides the border and shadow?** The commit gives the dashboard thumbnail a 1.02 growth while it tilts and removes the 2 px lift. "SourceCard hovers like DashboardCard but does not tilt" does not say whether it also grows, lifts, or stays still. The spec says only `border-strong`, `shadow-popover` and "no tilt, no transform". Confirm "no movement at all".
2. **`shadow-popover` on a `SourceCard`.** A `DashboardCard` has `shadow-popover` on its thumbnail. A `SourceCard` today has only `border-strong` on hover. The spec adds `shadow-popover` ("hovers like DashboardCard"). Confirm.
3. **Sources grid.** The commit leaves the Sources gap at `space-6` (24 px) and the spec follows it, which breaks the statement of `app-shell` that the grid is "the same on both pages" (the columns are still the same, the gap is not). Should Sources get 32/48 too? Its cards have no text under them, so 48 px rows may be too much. The 48 px page margins apply to both pages because `.screen--page` is shared.
4. **Literals without a token.** The 7° maximum, the 800 px perspective, the 2 % growth, the rim's 1.5 px and the gradient's stops and mix percentages have no token. The commit writes them in `cards.css` and `DashboardCard.tsx` (`TILT_MAX`). Should they become named custom properties with a comment, as the 1200 px and 320 px did?
5. **Motion tokens.** The commit uses `--motion-duration-fast` for the border and shadow transition and for the tilt while the pointer moves, `slow` for the return to flat and `base` for the rim; `main` has since moved the border and shadow to `--motion-duration-hover`. The spec names `hover` for the border and shadow and keeps `fast`, `slow` and `base` for the tilt and the rim, as in the commit. Confirm, or name other tokens.
6. **The commit's rim is not gated by the pointer type.** Its tilt is (mouse only, in JavaScript), but its rim fades in on `:hover` under `(hover: hover)` and no reduced motion, so a pen or touch on a device that also has hover would show the rim without the tilt. The spec says no rim for anything but a mouse; the task 1.2 closes that gap. Confirm that is the intent.
7. **Two open changes modify "Dashboards page" and disagree.** `app-shell` has the card's layout and the lift; `per-resource-access-corrections-4` was written on the text of `main`, without the layout, and adds the rule for Rename and Delete. Whichever is archived last would erase the other's text. This change takes the text of `app-shell`, adds the sentence and the scenario "A card of a view-only row" of `per-resource-access-corrections-4`, and keeps `app-shell`'s scenarios (its "Empty for a viewer" covers the other's "Empty"). Confirm that merge, and the archive order it implies.
8. **Reduced motion.** The commit also has `.pl-dcard__thumb { transition: none; }` under `prefers-reduced-motion: reduce`, which the `(no-preference)` gate already makes redundant. No spec text depends on it.

## Not in this change

- No tilt for a `SourceCard`, and no tilt on keyboard focus.
- No change to the Sources grid's gaps (see open question 3), to the dashboard page or View data, or to widths below 640 px.
- No change of the metallic colours into tokens (see open question 4).
