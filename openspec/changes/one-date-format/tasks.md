Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change, no API change, no billed run. Every brief and every merge: `pnpm -r typecheck` (vitest does not typecheck); node from `~/.nvm/versions/node/v26.13.1/bin`.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 `@paneloom/catalog` `date-format.ts`: `formatDay`, `formatRange`, `formatDayTime`, `formatBucketDate`, the month table; unit tests with the examples of `date-formats` (the three ranges, the year rule across 6 Dec 2026, a leap day, 31 Dec to 1 Jan). The design system's `rangeText` delegates and its tests pass unchanged. `pnpm -r typecheck`.
- [x] 2.2 Catalog readable text: `readableNaming` writes `period` as the range without the column and the dates in Filters lines as days with the year; `readableQueryDetails` adds `dateColumn` (null with no period); `choiceRows` writes "Period: 1 Feb – 31 Mar 2026, by Created at"; `shortDateSpan`, `shortDateRange`, `dataSpanText` call `formatRange` (the empty-state sentence "from 1 to 28 Feb 2025" is unchanged); `describeQuery` and `queryDetails` unchanged (ISO); a timestamp value in a Filters line is a day and a UTC time. `formatDayTime` gains the UTC zone and a `seconds` option. `pnpm -r typecheck`.
- [ ] 2.3 Frontend, from the formatter: `messages.ts` (`relativeTime` fallback, `dayLabel`, `dateLabel`, the "Restored the version from" text), `job-texts.ts` (`shortTime`, `dayHeading`, `dayText`, the entry date, the first-report sentence "Mon, 1 Dec"), `Access.tsx` and the private month tables deleted, `charts/format.ts` (`formatBucket`, `formatCell` for `date` values and for raw `timestamp` values in UTC, the midnight-only rule per column, tooltip "1 Feb 2026, 14:30:05 UTC", sorting by the value), the token dates in `Access.tsx` (year always), the `title` of "updated" in `Dashboards.tsx`, `dashboard-header.tsx`, `Sources.tsx`, `canvas/history.tsx` ("4 Dec 2026, 14:30"). `pnpm -r typecheck`.
- [ ] 2.4 Inspector: `canvas/period.ts` ("No date limit"), the meta line without the column, the Date column row under Period in `canvas/query-tab.tsx` (hidden with no period), the widget header's period (find where `WidgetShell`'s `period` is built). `pnpm -r typecheck`.
- [ ] 2.5 Backend `notify/render-text.ts`: "Time: 4 Dec 2026, 14:30 UTC" through the formatter, and the bucket after a number by `formatBucketDate` (the notice item carries the bucket unit); the webhook JSON stays ISO; the email tests follow. `pnpm -r typecheck`.
- [ ] 2.6 The guard test of "One formatter" and its allow list; a pass over `docs/` and the storybook stories for old date strings; `docs/design-system.md`, `CHANGELOG.md`; `pnpm check`; look for orphaned `cli.js serve` processes after the run.

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Formatter: a day, the year rule on both sides of New Year in the viewer's zone, ranges (one day, one month, one year, two years), a date with a time with a leading zero, never AM/PM, never a numeric or ISO day; the browser language set to German does not change a text.
- [ ] 3.2 Places: Dashboards card tooltip, the dashboard page's meta tooltip, History day labels and restored-version texts ("15 Nov, 14:02", "15 Nov 2025, 14:02"), run history and Activity headings, the first-report sentence, the relative-time fallback, the webhook Secret cell.
- [ ] 3.3 Inspector: meta line "KPI card · 1 Feb – 31 Mar 2026", Query details Period, Date column row (present and hidden), Filters line "Created at is at least 1 Feb 2026", "No date limit" in the meta line and in Query details, the Choices Period row and its "Change" prefill; the widget header period "1 Feb – 31 Mar 2026"; a date filter range shows the same text in the filter and in the widgets.
- [ ] 3.3b Timestamps: a `timestamp` column with no bucket reads "1 Feb 2026, 14:30" in UTC in a viewer zone of UTC+10, the tooltip "1 Feb 2026, 14:30:05 UTC", all-midnight columns show the day alone, sorting follows the instants, CSV stays ISO; the Filters line with a timestamp; token dates keep the year in January of the next year.
- [ ] 3.3a Cells and categories: day/week, month, quarter, year, hour buckets and a plain `date` column in a DataTable and a bar chart category; View data's samples stay ISO; Copy for AI, SQL and exports stay ISO.
- [ ] 3.4 Email: the "Time:" line in an alert and a report email, UTC; the bucket "(1 Mar 2026)", "(Mar 2026)", "(Q1 2026)" after a number; the webhook JSON `createdAt` and the API stay ISO.
- [ ] 3.5 Run the browser suites with A11Y_BROWSER set; `pnpm -r typecheck`; look for orphaned `cli.js serve` processes.
