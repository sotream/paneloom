## Why

The designer answered the open question about the focus ring (2026-11-07): the ring depends on the surface under the button and is not a prop. Figma has two styles (`focus-ring-canvas`, `focus-ring-surface`) only because it cannot read the parent's fill. In code one ring is enough, with the gap colour taken from a variable. `add-design-system-foundations` implemented a switch between the two effect tokens; this replaces it with her rule, which also works on surfaces Figma has no style for, such as a popover.

## What Changes

- One ring: 2 px gap in `var(--ring-offset, var(--color-surface-canvas))`, then 4 px `accent-fill`. `--ring-offset` defaults to the canvas colour; a surface that is not the canvas sets it to its own fill.
- `WidgetShell` sets `--ring-offset: var(--color-surface-default)` on itself; a popover will set `--color-surface-popover` when it exists.
- `--focus-ring` is removed. `Button` and `IconButton` use the same ring.
- The effect tokens `focus-ring-canvas` and `focus-ring-surface` stay in the export and are no longer used by components. A test keeps the ring geometry (2 px, 4 px) equal to those tokens.

## Capabilities

### Modified Capabilities

- `controls`: Button and IconButton focus ring.
- `widget-shell`: the frame sets the ring offset.

## Impact

- `packages/design-system/src/styles/*.css`, tests, `docs/design-system.md`, `CHANGELOG.md`.
- No prop changes, no catalog change.

## Out of scope

- A popover component and its `--color-surface-popover` rule (no Figma component yet).
- Removing the two effect tokens from the export: the designer's decision.
