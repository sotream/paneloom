## Why

The designer's answers on the line chart's colours: series 4 and 5 swap (Iris becomes the fourth line, Moss the fifth), the dark threshold hatch is a little stronger, and a chart with a threshold does not use series slot 2 (ochre), because ochre is the threshold's colour family and a line in it would blur into the hatch. Today a threshold is drawn only with one series; the rule needs it with several.

## What Changes

- Tokens: a new export swaps `data/series-4` and `data/series-5` (light `#927EEC` and `#3D8B3A`; dark `#7C54BE` and `#4E9E49`) and sets the dark `data/threshold-hatch` to `#F0A0404D`. The files are the designer's values, replaced as they are; they carry no `$description`, so the notes on the slots (series 5 "Moss" is not used on a LineChart except as the 4th line when a threshold removes slot 2; series 6 "Lagoon" is not used on a LineChart) go to `docs/design-system.md`.
- `LineChart` with a `threshold` skips series slot 2: its lines, legend swatches, end ticks and tooltip swatches take slots 1, 3, 4 and 5 in series order. Without a threshold they take 1 to 4 as before.
- A threshold is drawn with up to four series (it was one). The breach dot of each point, the line colours and the tooltip follow the series; the tooltip's breach note names the series.

## Capabilities

### Modified Capabilities

- `line-chart` (see `line-chart-redesign`): the series colours, and the threshold with several series.

## Impact

- `packages/catalog/tokens/export/data.light.json`, `data.dark.json`; `packages/design-system/src/LineChart.tsx` and its tests and stories; `docs/design-system.md`, `docs/ui.md`, `CHANGELOG.md`.
- The `LineChart` contract (catalog) has no threshold prop and the frontend passes none, so no widget draws a threshold today; this is the design-system component only. The prompt does not change.

## Out of scope

- A threshold prop in the catalog (not asked).
- Series 6 and the other data tokens.
