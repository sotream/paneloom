## Why

The `Other` row of `BarChart` (`.pl-bar-row--other .pl-bar-row__bar`) is drawn with `data-series-context`, a translucent grey with about 1.9:1 contrast to the background. In dark it nearly merges with the row on hover (`surface-sunken`). It is a data mark, so it needs 3:1 (WCAG 1.4.11).

Decided in #518 (Designer, 21 Nov 2026).

## What Changes

- New opaque data token `series-other`: light `#84817A`, dark `#767470`. Checked against the token exports: light 3.6:1 on `surface-default` (`#F8F6F1`) and 3.18:1 on `surface-sunken` (`#ECE8DF`); dark 3.53:1 on `#1E1F22` and 3.77:1 on `#18191B`.
- The `other` bar uses `var(--data-series-other)`, at rest and on hover.
- `series-context` is unchanged (LineChart context lines still use it). The `Other` label stays `text-subtle`.
- Closes task 8.1 of the open change `alerts-review-448` (item 14).

## Capabilities

### Modified Capabilities

- `bar-chart`: the `BarRow` requirement names `data-series-other` for an `other` row.

## Impact

`packages/catalog/tokens/export/data.light.json`, `data.dark.json`, `packages/design-system/src/styles/bar-chart.css`, `docs/design-system.md`, `CHANGELOG.md`, tests. No tokens spec lists the data tokens, so no token requirement is added.
