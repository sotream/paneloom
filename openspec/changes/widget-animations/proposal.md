## Why

The designer's round 7 (point 12, with the reduced-motion rule in point 3) adds motion tokens (`motion-duration-fast|base|slow|chart`, `motion-stagger`, `motion-ease-standard|enter|exit`; change `motion-tokens`) and says where each is used. Nothing animates today except the skeleton shimmer and the progress bar. This change specifies the animations, so that the implementation uses the tokens and no literal durations or curves. Principle: motion only where it explains something; a KPI value does not count up from zero.

## What Changes

- Widget appears: when a widget is ready it fades in and rises 4 px over `--motion-duration-base` with `--motion-ease-enter`. Widgets ready at the same time start `--motion-stagger` apart, in layout order, at most 4 steps. Content is never held back to play an animation.
- Chart first draw: only when a dashboard is assembled or opened. The line draws left to right, with its dashed incomplete-bucket segment drawing together with it; bars grow from the axis; over `--motion-duration-chart` with `--motion-ease-standard`. Table and KPI only fade in.
- After a filter or a refine (a new query): the loading state as today, then the new data fades in over `--motion-duration-base`, with no redraw.
- After a sort or chart to table (no new query): bars move to their new places over `--motion-duration-slow` with `--motion-ease-standard`; chart and table cross-fade.
- Highlight of a widget changed through chat: an `accent-wash` fill over the body, in over `--motion-duration-base`, held 1200 ms, out over `--motion-duration-slow`; separate from the selected state.
- Menus and popovers: fade in and rise 4 px from the trigger over `--motion-duration-base` with `--motion-ease-enter`; out over `--motion-duration-fast` with `--motion-ease-exit`.
- Inspector: slides in from the right over `--motion-duration-slow` with `--motion-ease-standard`; the canvas shrinks in sync, or the inspector overlays it (chat-panel change). Dialog: scales 0.98 to 1 and fades in over `--motion-duration-slow`; the scrim fades in.
- Skeleton to content: cross-fade over `--motion-duration-base`.
- Hover, press, focus, checkbox and tab underline: `--motion-duration-fast`.
- Reduced motion (designer point 3): all movement is removed (shifts, scale, draw, growth, bar move, stagger, shimmer), but a state change is not instant: opacity changes over `--motion-duration-fast`. A sort is a cross-fade (content out, bars placed, content in); a panel width changes at once and its content fades in.
- No artificial delay: content is shown as soon as it is ready.

## Capabilities

### New Capabilities

- `widget-animations`: which element animates, with which duration and curve, and when it does not.

### Modified Capabilities

None.

## Impact

- `packages/design-system` (CSS and small state hooks for enter and exit), `packages/frontend/src/canvas` (stagger order, first-draw flag, highlight timer, canvas width transition). No backend, catalog or model change.
- Depends on `motion-tokens` being merged.

## Out of scope

- Animations owned by other changes: navigation and page transitions (owned by `app-navigation`, #192; the designer's point 7 lives there), chat (including chat messages appearing and the chat panel collapse; #194), deletion and dirty data.
- The progress bar's reduced-motion pulse (designer point 3) belongs to the loading/progress component, not this change.
- Any literal duration or curve in component CSS: only tokens (the 1200 ms highlight hold is the one named exception, see design).
