## 1. Server

- [ ] 1.1 `applyFilters`: a date range replaces the widget's period (decision 1), `applied[].period`; tests (period replaced on its own column, open-ended range, no period + own column, neither, target/hidden/type order, the stored widget unchanged, Copy SQL)
- [ ] 1.2 A date Filter's run is the min/max aggregate with `dataBounds`; tests

## 2. Design system

- [ ] 2.1 Pure date functions (presets, month grid, texts) and tests, including today at month, quarter and year edges and leap days
- [ ] 2.2 `CalendarDay`, `Calendar`, `DateFilterPopover`, `DateRangeFilter`; stories light and dark; keyboard and ARIA tests; axe with the popover open

## 3. Frontend

- [ ] 3.1 The canvas draws a `date_range` Filter with `DateRangeFilter` in the bar; the request carries `from`/`to`; Per widget is no value; Applies to / Reset as for the others
- [ ] 3.2 The header period, the period-outside-data state and Query details read `applied[].period`; tests

## 4. Docs

- [ ] 4.1 `docs/ui.md`, `docs/design-system.md`, `docs/api.md` (the meaning of a date range), `CHANGELOG.md` (the semantic change)
