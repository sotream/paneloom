## Why

The designer's round 7 adds motion tokens (`motion-duration-fast|base|slow|chart`, `motion-stagger`, `motion-ease-standard|enter|exit`; change `motion-tokens`) and says where each is used. Nothing animates today except the skeleton shimmer and the progress bar. This change specifies the animations, so that the implementation uses the tokens and no literal durations or curves.

## What Changes

- Widget appears: when a widget goes from skeleton to content it fades in and rises slightly over `--motion-duration-base` with `--motion-ease-enter`. Widgets that became ready at the same time start `--motion-stagger` apart, in layout order, at most 4 steps (the fifth and later start with the fourth).
- Chart first draw: the line draws left to right and bars grow from the baseline over `--motion-duration-chart`, on the first appearance of a chart only. A re-run, a filter change or a resize does not redraw it.
- Bars after a sort move to their new place over `--motion-duration-slow` with `--motion-ease-standard`.
- Menus, popovers and tooltips: in over `--motion-duration-base` with `--motion-ease-enter`; out over `--motion-duration-fast` with `--motion-ease-exit`.
- Inspector and dialog (and the dialog scrim): in over `--motion-duration-slow` with `--motion-ease-enter`; the inspector slides in and resizes with `--motion-ease-standard`; out over `--motion-duration-fast`.
- Skeleton to content: cross-fade over `--motion-duration-base`.
- A widget changed by the assistant is highlighted: in over `--motion-duration-base`, out over `--motion-duration-slow`.
- Hover, press, focus, checkbox and tab underline: `--motion-duration-fast`.
- Reduced motion follows `motion-tokens`: only the opacity part of each animation remains, over `--motion-duration-fast`.

## Capabilities

### New Capabilities

- `widget-animations`: which element animates, with which duration and curve, and when it does not.

### Modified Capabilities

None.

## Impact

- `packages/design-system` (CSS and small state hooks for enter and exit), `packages/frontend/src/canvas` (stagger order, first-draw flag). No backend, catalog or model change.
- Depends on `motion-tokens` being merged.

## Out of scope

- Animations for navigation, chat, pages, deletion and dirty data: they belong to their own changes.
- Page transitions between routes.
- Any literal duration or curve in component CSS: only tokens.
