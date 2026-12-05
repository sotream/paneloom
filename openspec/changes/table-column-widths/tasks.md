Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 `packages/design-system/src`: the pure width estimate (7 px per character plus 16 px, min 72, fill min 120, max 280), the identifier `<wbr>` helper; unit tests for rules 1 to 6 (content width, header counts, two-line cell by longer line, one fill column, no-fill total, `<wbr>` after each underscore, shared widths across tables)
- [x] 2.2 `.pl-jobs` / `JobTable` / the row components: no fill column, name column and Schedule to content up to 280 px, table as wide as its columns at the start, wrapping instead of ellipsis, rows 56 px at least; remove the fixed `--pl-jobs-*` widths that become content widths; stories updated
- [x] 2.3 `.pl-activity` / `ActivityRow`: Event fills, the other columns to content; wrapping; stories updated
- [x] 2.4 App `Table` in `packages/frontend/src/ui` and `SourceOverview.tsx`: Samples as the fill column (none when sample values are off), no-fill table at the start and not stretched, identifiers wrap after `_`, widths shared across the source's tables
- [x] 2.5 Overflow unchanged: `.table-wrap` scroll and the `jobs-table` media queries kept; `columnWidths` and the widget `DataTable` untouched
- [x] 2.6 `CHANGELOG.md`; `pnpm check`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Browser test, from the issue steps: View data with sample values on and off (widths, 424 px mockup case, left edge, shared widths across two tables, `<wbr>` wrapping of a long snake_case name), Reports ("Daily ops" next to Schedule, longest schedule on one line), Alerts and Webhooks (no fill, name column at most 280 px and wrapping), Activity (Event fills); narrow window keeps the horizontal scroll; a table widget still fills its card; run the browser suites with A11Y_BROWSER set
