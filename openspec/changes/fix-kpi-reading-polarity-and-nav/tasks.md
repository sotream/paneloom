## 1. KPI reading order

- [ ] 1.1 Sort the KPI rows by the time-bucket dimension, oldest first; tests: newest-first rows give the latest month as current, a query without a time dimension keeps its order

## 2. Polarity

- [ ] 2.1 Optional `polarity` in `kpiCardProps`; regenerate the schema; fixture and tests (valid values, rejects others, old dashboards still validate)
- [ ] 2.2 The frontend passes `polarity` to the design-system card; test that a favourable rise is not neutral and an unset prop is neutral
- [ ] 2.3 `docs/catalog.md` and `docs/ui.md` (the paragraph that says polarity is not set)

## 3. Navigation

- [ ] 3.1 Neutral navigation links, accent only on the active tab; test on the stylesheet and a contrast check for the pair

## 4. Closing

- [ ] 4.1 `CHANGELOG.md`; `pnpm check` and `pnpm build` pass
