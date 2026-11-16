## Context

Tokens give five durations and three curves. The designer's text (round 7, points 3 and 12) fixes the use of each (see the proposal). The rest is how to keep it cheap, testable and calm.

## Decisions

1. **Tokens only.** Component CSS uses `var(--motion-*)`; a literal `ms` or `cubic-bezier(` in design-system CSS fails a check (a grep-based test in the design-system package). The one number without a token is the highlight hold (1200 ms, designer's value): it is a timer constant in the canvas code (`HIGHLIGHT_HOLD_MS`), not CSS.
2. **CSS first.** Enter animations are CSS keyframes started by a class or `data-state`; exits need the element to stay mounted for `--motion-duration-fast`, so menus, popovers, inspector and dialog get a `data-state="closed"` phase and unmount on `animationend`. Under reduced motion the opacity part still runs, so `animationend` still fires and the same code path works.
3. **Stagger is computed, not stored.** The canvas gives each widget that becomes ready in the same frame an index in layout order (row, then column), and sets `--stagger-index: min(index, 3)`; the delay is `calc(var(--stagger-index) * var(--motion-stagger))`. A widget that becomes ready later starts at 0. Nothing is held back: a widget with data is shown at once, the stagger only offsets the animation start of widgets that are ready together, and it is off under reduced motion.
4. **Chart draw once, on assembly or open.** A chart plays its draw the first time it has data in that mount (assembly or opening a dashboard). A flag in the widget's view state (not stored) stops a second draw on a new query, filter, refine, sort, chart/table switch or resize. A line draws with `stroke-dashoffset` (the dashed incomplete-bucket segment draws together with it, as part of the same clip/reveal); bars grow with `transform: scaleY` from the axis. Table and KPI only fade in.
5. **Data change.** After a new query the loading state is shown as today; the new data fades in over `--motion-duration-base` on top of the old/loading content, with no redraw. When no new data is needed (sort, chart to table), bars move with `transform` over `--motion-duration-slow` with `--motion-ease-standard`, and chart and table cross-fade. Under reduced motion a sort is a cross-fade too: the content fades out, the bars are placed at once, the content fades in (opacity over `--motion-duration-fast`). The bars never visibly jump.
6. **Highlight.** The "changed through chat" highlight is an `accent-wash` fill laid over the widget body: in over `--motion-duration-base`, held 1200 ms, out over `--motion-duration-slow`. It does not move the widget, and it is a separate state from "selected" (different attribute, can be on together with it).
7. **Layout animation is limited.** Width, height and top of widgets are never animated; a resize of the grid is instant. The one allowed exception is the canvas width when the inspector opens (it shrinks in sync with the slide, `--motion-duration-slow`, `--motion-ease-standard`), unless the inspector overlays the canvas (chat-panel change). Under reduced motion the width changes at once and the panel content fades in over `--motion-duration-fast`. The layout check runs with reduced motion forced on, so it never sees a width in transition.
8. **Reduced motion keeps opacity.** Only motion (`transform`, `width`, `clip-path`, `top`) is zeroed; `opacity` transitions stay on `--motion-duration-fast`. Skeleton shimmer is off; stagger is off.
9. **Menus and popovers** rise 4 px from the trigger (towards their final place) while fading in; closing is opacity only.

## Risks

- A widget that mounts during an exit animation of another could flash; the exit is on the leaving element only, which is out of flow once closed.
- The layout check (`pnpm --filter @paneloom/storybook layout`) measures boxes; it runs with reduced motion forced on, so animations cannot change a measurement, including the canvas width transition.
