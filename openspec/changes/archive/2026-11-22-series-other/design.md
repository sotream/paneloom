## Decisions

- **A new token, not a darker `series-context`.** `series-context` also draws up to ten LineChart context lines, where its translucent grey is right; changing it would change every line chart. Rejected.
- **Opaque.** The two values are solid, so hover on `surface-sunken` cannot blend the bar into the row.
- **Label unchanged.** The `Other` label stays `text-subtle`.
- **Wiring.** The catalog generates `--data-*` CSS variables from `data.light.json` and `data.dark.json`; the new entry needs no other wiring than `var(--data-series-other)` in `bar-chart.css`.
- **Order with `alerts-review-448`.** That open change also MODIFIES `BarRow` (adds a scenario). This delta copies its version of the requirement and changes only the `other` sentence; archive `alerts-review-448` first.
