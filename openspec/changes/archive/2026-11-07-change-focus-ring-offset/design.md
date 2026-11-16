## Decisions

1. **One ring, one variable.** `box-shadow: 0 0 0 2px var(--ring-offset, var(--color-surface-canvas)), 0 0 0 4px var(--color-accent-fill)`. The gap hides the border of the control and takes the colour of whatever is behind it, so the ring looks the same on every surface.
2. **The geometry is written once in CSS** because the effect tokens bake the gap colour in and cannot take an override. A test reads `--effect-focus-ring-canvas` from the neutral fixture (and from the newest local export when present) and fails when its spreads differ from the stylesheet's 2 px and 4 px.
3. **Inheritance does the work.** A custom property set on the shell reaches every control inside it, including controls in the body (for example a Retry button in the footer).

## Risks

- A surface with its own fill that forgets to set `--ring-offset` shows a canvas-coloured gap. Only `WidgetShell` exists today and sets it; the docs say popovers must.
