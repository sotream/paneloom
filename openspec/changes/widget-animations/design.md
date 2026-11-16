## Context

Tokens give five durations and three curves. The designer's descriptions fix the use of each (see the proposal). The rest is how to keep it cheap, testable and calm.

## Decisions

1. **Tokens only.** Component CSS uses `var(--motion-*)`; a literal `ms` or `cubic-bezier(` in design-system CSS fails a check (a grep-based test in the design-system package).
2. **CSS first.** Enter animations are CSS keyframes started by a class or `data-state`; exits need the element to stay mounted for `--motion-duration-fast`, so menus, popovers, inspector and dialog get a `data-state="closed"` phase and unmount on `animationend`. Under reduced motion `animationend` still fires (the fade runs), so the same code path works.
3. **Stagger is computed, not stored.** The canvas gives each widget that becomes ready in the same frame an index in layout order (row, then column), and sets `--stagger-index: min(index, 3)`; the delay is `calc(var(--stagger-index) * var(--motion-stagger))`. A widget that becomes ready later starts at 0.
4. **Chart draw once.** A chart plays its draw the first time it has data in that mount. A flag in the widget's view state (not stored) stops a second draw on re-run, filter change, sort or resize. A line draws with `stroke-dashoffset`, bars grow with `transform: scaleY` from the baseline. Under reduced motion both are replaced by the opacity fade.
5. **Sorting bars.** Position changes use `transform` over `--motion-duration-slow`; reduced motion removes it and the bars jump.
6. **Highlight.** The "changed by the assistant" highlight is a background tint that fades; it does not move the widget and does not need a timer longer than `--motion-duration-slow`.
7. **No layout animation.** Width, height and top are never animated; a resize of the grid is instant, so the layout check stays valid.

## Risks

- A widget that mounts during an exit animation of another could flash; the exit is on the leaving element only, which is out of flow once closed.
- The layout check (`pnpm --filter @paneloom/storybook layout`) measures boxes; it runs with reduced motion forced on, so animations cannot change a measurement.
