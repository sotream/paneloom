## 1. Backend and tokens

- [ ] 1.1 `run-extras.ts`: `partialBuckets` gains `from` and `until`; unit and integration tests; `docs/api.md`
- [ ] 1.2 Tokens: ask the designer for the new `data` export (series 4 and 5 swapped); replace `data.light.json` and `data.dark.json` unchanged in one pull request, nothing hand-edited; drift and contrast tests pass

## 2. Design system

- [ ] 2.1 Pure helpers: ticks and date labels, X label thinning, geometry for 6x4 and 4x3, partial dash/point, tooltip placement, end-label push-apart, breach points; tests
- [ ] 2.2 `LineChart` body (plot, axes, lines, partial bucket, legend, end labels, threshold), `ChartTooltip`, crosshair, keyboard, live region and hidden table; `src/styles/line-chart.css`; tests
- [ ] 2.3 Stories for the six frames of the design in light and dark; `docs/design-system.md`; `CHANGELOG.md`

## 3. Frontend

- [ ] 3.1 `LineChart` widget on the design-system component: series (at most 4), labels rule, dates, `yFormat`, partial facts, notes; the measuring hook; remove the own line chart; the "Show as table" toggle stays
- [ ] 3.2 `data-notes.ts`, `messages.ts`, `types.ts`: the partial note with dates and the cap note; tests; `docs/ui.md`, `docs/catalog.md` (`showLegend` has no effect)
- [ ] 3.3 `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; the browser check against the Figma frames is manual
