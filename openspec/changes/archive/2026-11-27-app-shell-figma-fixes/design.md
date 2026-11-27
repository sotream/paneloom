## Context

Rim today: `.pl-dcard__thumb::before`, angle from `--pl-rim-angle` set by the pointer handler of `DashboardCard`. The designer decided one hover language on 20 Nov.

## Decisions

- Rim on `SourceCard`: the same rule and tokens on the card's own `::before`, driven by the same pointer-angle logic (shared helper, not a copy). Only `--pl-rim-angle` is set; no `--pl-tilt-*`, no transform. Gated by the same `hover: hover` / mouse / no-reduced-motion condition.
- `EmptyState` gets an optional `mark` (ReactNode), drawn in the icon slot without the tile, with the same 16 px gap to the heading. `icon` and `mark` are mutually exclusive. No `page` prop, alignment untouched.
- `Sources.tsx` passes `<PaneloomLogo />` as `mark` and drops the sibling and the "interim: waiting for the designer" comment. The logo stays one inline copy in a stable position so it does not remount.
- One copy constant for the empty line, used by `Sources.tsx` and `Dashboards.tsx`.
