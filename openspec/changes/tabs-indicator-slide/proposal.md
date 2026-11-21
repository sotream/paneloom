## Why

Issue #525: the Designer confirmed (comment of 21 Nov 2026, 15:38 UTC) that the active-tab indicator of `Tabs` slides between tabs. `tabs-row-indicator` draws the indicator as a `::after` of each selected tab and only fades its colour, so the indicator cannot travel. One moving indicator needs a change to `Tabs.tsx`; `tabs-row-indicator`'s `design.md` says `Tabs.tsx` stays untouched, and this change supersedes that note.

## What Changes

- One 2 px `accent-fill` indicator for the whole row. It moves to the newly selected tab and takes that tab's width; position and width animate together over `motion-duration-base` (200 ms) with `motion-ease-standard`. No new token.
- Keyboard: ArrowLeft and ArrowRight activate at once, so the indicator follows each press; a new press retargets from the indicator's current position.
- No animation on first render.
- Reduced motion: no slide; the indicator keeps the existing colour fade over `motion-duration-fast`.
- `Tabs.tsx` changes (a measured indicator element). Roles, keys, activation, ids and ARIA do not change.

## Capabilities

### Modified Capabilities

- `widget-inspector`: the `Tabs` requirement. It is `tabs-row-indicator`'s version of the requirement (not archived yet), whole, with the indicator rules and scenarios for the slide.

## Archive order

Archive after `tabs-row-indicator` (this change's MODIFIED text builds on that change's version of "Tabs"). `nav-count-badge` and `alerts-ui` also touch `widget-inspector` tabs, but only with ADDED requirements ("A tab can carry a count") and an extension of "Selection and modes"; they do not modify "Tabs", so there is no ordering constraint with them. Their text on the indicator ("the tab's height, padding, indicator ... SHALL not change") still holds.

## Impact

`packages/design-system/src/Tabs.tsx`, the `.pl-tabs*` block of `packages/design-system/src/styles/inspector.css`, `packages/design-system/src/styles/motion.css`, `packages/design-system/test/tabs-css.test.ts`, the `Tabs` story, `CHANGELOG.md`. `packages/frontend` does not change (it passes the same props).
