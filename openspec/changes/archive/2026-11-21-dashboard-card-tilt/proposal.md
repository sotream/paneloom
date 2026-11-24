## Why

Decided in #522 (20 Nov 2026): Dashboards and Sources use one hover language, and only the dashboard thumbnail tilts, up to 7°; a `SourceCard` does not tilt.

The branch `design/dashboard-card-tilt` (one commit, `02ab371`, written before this change) already draws the tilt on `DashboardCard`, with a metallic rim, and also changes the grid gaps of the Dashboards page and the side margins of the two list pages. It has no OpenSpec change. Today `DashboardCard` lifts 2 px on hover and `SourceCard` only takes `border-strong`, so the two pages hover differently.

## What Changes

- **Dashboard card tilt.** With a mouse and without a reduced-motion preference the thumbnail leans toward the pointer by up to 7° and grows by 2 %; a 1.5 px metallic rim runs round its edge and follows the pointer; the text under it stays put; no glare on the surface. Motion tokens only. No tilt and no rim on touch or with reduced motion. The 2 px lift of the card goes away.
- **One hover language.** `DashboardCard` and `SourceCard` both take `border-strong` and `shadow-popover` on the framed part while hovered, show the ⋯ button on hover and on focus within, and show `focus-ring-canvas` on keyboard focus. `SourceCard` hovers like that and does not tilt.
- **Grid gaps and page margins** (a separate requirement). The Dashboards grid has `space-7` (32 px) between columns and `space-8` (48 px) between rows; both list pages have `space-8` (48 px) at their sides (was `space-6`). The Sources grid keeps its `space-6` gap.

## Capabilities

### Modified Capabilities

- `app-navigation`: "Dashboards page" (hover and tilt in place of the lift); new requirements "One hover language for cards" and "Dashboard card tilt".
- `app-shell`: "Page frame and grid" (side margins, the Dashboards gaps).
- `source-screens`: "A source card" (its hover).

## Impact

`packages/design-system` (`DashboardCard.tsx`, `styles/cards.css`, `styles/app-shell.css`, tests and the token fixture of the tests), `packages/frontend` (`screens/Dashboards.tsx`, `ui/ui.css`, tests), `packages/storybook` (stories for the hover and the tilt), `docs/design-system.md`, `docs/ui.md`, `CHANGELOG.md`. No API change. No new token: `space-7` (32 px) and `space-8` (48 px) are in the export. The literals of the tilt (7°, perspective, 2 %, the rim's 1.5 px, the gradient stops and mix percentages) have no token: they become named custom properties with a comment in `cards.css` and `DashboardCard.tsx`, not export or Figma tokens (see `design.md`).

Archive order: `app-shell`, `app-shell-corrections-2`, `review-fixes-3`, then this change. `per-resource-access-corrections-4` no longer modifies "Dashboards page" (its `app-navigation` delta was removed because this change carries its sentence and scenario), so it can be archived at any point before this change.

- "Dashboards page" is modified by two open changes that disagree: `app-shell` (the card's layout, the hover with the lift) and `per-resource-access-corrections-4` (built on the text of `main`, with the rule for Rename and Delete). This change builds on the text of `app-shell` and adds the sentence and the scenario of `per-resource-access-corrections-4`. The Engineer confirmed this merge in PR #553.
- "Page frame and grid" lives only in `app-shell`, which is not yet archived.
- "A source card" lives only in open changes: added by `app-shell`, modified by `app-shell-corrections-2` and then `review-fixes-3`, whose text this change builds on.
