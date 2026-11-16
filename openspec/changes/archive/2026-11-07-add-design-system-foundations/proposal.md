## Why

Group 5 starts. The designer delivered the first Figma components on 2026-11-07: `Button`, `IconButton` and `ShowQuery` (controls), and `WidgetShell` with its parts `WidgetHeader`, `WidgetFooter`, `StateMessage`, `Hint`, `Skeleton` and `ProgressBar`: seven states plus `selected`. `docs/spec.md` puts `Button` and `WidgetShell` first. The token export they use converts completely (`add-dimension-export`), and every CSS variable these components reference exists in it, in both themes. The package `@paneloom/design-system` is an empty stub today.

## What Changes

- **Controls**: React `Button` (`primary`, `secondary`, `ghost`; sizes `m` and `s`; optional leading icon), `IconButton` (28 x 28, `pressed`), `ShowQuery` (with and without a label). Hover and focus come from CSS, not from props; disabled is a colour, never an opacity.
- **WidgetShell** with seven states (`ready`, `loading`, `assembling`, `error`, `slow`, `empty`, `low_confidence`) and a boolean `selected`, built from the parts above. The shell renders the lifecycle; it never fetches or decides.
- **Catalog**: `widgetStates` in `@paneloom/catalog` grows from three states to the seven; `docs/catalog.md` follows.
- **Styling**: plain CSS files that use only the exported variables (`--color-*`, `--space-*`, `--typography-*`, `--effect-*`), shipped as `@paneloom/design-system/styles.css`. No colour, size or font value is written in a component.
- **Icons**: `lucide-react`, exact pin, the five icons these components use.
- **Tests**: a drift test (every `var(--x)` a stylesheet uses exists in the generated token CSS, light and dark), state-by-state render tests, and accessibility checks (roles, `aria-pressed`, `disabled`, labels).

## Capabilities

### New Capabilities

- `controls`: Button, IconButton, ShowQuery.
- `widget-shell`: WidgetShell, its parts, states, selection and motion.

### Modified Capabilities

None. The `widgetStates` extension is a catalog export, not a change to the dashboard description or its version.

## Impact

- `packages/design-system` (components, CSS, tests, dependencies `react`, `react-dom`, `lucide-react`; dev `@testing-library/react`, `jsdom`), `packages/catalog/src/widget-states.ts`, `docs/catalog.md`, `CHANGELOG.md`.
- `packages/frontend` is not changed here; wiring the shell into the canvas is group 6.

## Out of scope

- `KpiCard` (with `Delta`, `Sparkline`, `ThresholdMeter`), `LineChart`, `BarChart`, `DataTable`, `Filter`: own changes, as the designer delivers them.
- Font files (Geist and Geist Mono): self-hosting needs a licence check and is its own change. Until then the variables name the fonts and the browser falls back.
- A tooltip: no Figma component exists yet (see design, open question 2).
- Storybook: a later change in group 5, once more components exist.
- Committing anything from the designer's Figma file. Tests use neutral sample text of the same shape; her extension namespace and file links stay out of the repository.
