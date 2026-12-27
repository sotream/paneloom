## Why

Three rows dated in January 2027 made December 2026 look complete while today was still in December, so the chart showed a collapse that did not happen (https://github.com/sotream/paneloom/issues/1258). The partial rule looks only at the latest date in the data.

## What Changes

- A week, month, quarter or year bucket that holds today (UTC), or is after it, is always partial.
- "Data until" is the latest date that is not after today.
- `partialBuckets` can say that several trailing buckets are partial (`lastCount`); the line, the sparkline and the KPI follow it.

This is a change of existing spec text (`widget-run` judges `last` by the maximum date only), so the spec delta is needed. No model prompt change, no database migration. API: one additive optional field in the run result.

## Capabilities

### New Capabilities

### Modified Capabilities

- `widget-run`: today counts in `partialBuckets`; `lastCount`.
- `data-notes`: the note for two or more partial periods.
- `line-chart`: several partial points.
- `kpi-card`: compare skips every trailing partial bucket.

## Impact

`packages/backend/src/api/run-extras.ts`; `packages/frontend/src/{types.ts,messages.ts,canvas/{line-model,money,data-notes,widgets}.ts(x)}`; `packages/design-system/src/{line-chart.ts,LineChart.tsx,Sparkline.tsx,KpiCard.tsx}`.
