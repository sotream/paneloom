## Why

Issue [#877](https://github.com/sotream/paneloom/issues/877) (the designer's decision). The app writes a day four ways: "4 Dec 2026" (charts, the date filter, the calendar), "Dec 4, 2026" (updated, versions, runs, Activity, webhooks), "2026-12-04" (the inspector, Query details, table cells) and the browser's "12/4/2026, 2:30:00 PM" in tooltips, in an interface that is otherwise 24-hour. One rule, one shared formatter.

Read on `main` (a566b078): `rangeText` of the design system already writes the target range; `relativeTime`, `dayLabel`, `dateLabel` (`messages.ts`), `shortTime`, `dayHeading`, `dayText` (`job-texts.ts`) write "Nov 12"; `formatBucket` (`charts/format.ts`) writes ISO; `periodText` comes from `readableNaming` (`from 2026-01-01 to 2026-11-30`) and `shortDateSpan` (`1 Feb to 31 Mar 2026`); four `title={... toLocaleString()}`; the email says `Time: 2026-12-04 14:30:00 UTC`.

## What Changes

1. A new capability `date-formats`: the day "4 Dec 2026", the year rule (data dates always, app dates only when not this year), the range "1 Feb – 31 Mar 2026", the date with a time "4 Dec 2026, 14:30" (24 h, UTC in email), relative times unchanged, ISO only where a machine reads it, bucketed cells, one formatter in `@paneloom/catalog`.
2. Query details and the inspector: Period without the column, a new "Date column" row under it (hidden with no period), "No date limit" in place of "All time", dates in Filters lines as "1 Feb 2026", the Choices Period row "1 Feb – 31 Mar 2026, by Created at".
3. The "Dec 4" places become "4 Dec": version history, restored-version text, run history, Activity, the first-report sentence, the relative-time fallback, the webhook secret text.
4. Tooltips on "updated" and the email's "Time:" line are written by the formatter; the bucket after a number in an email too ("(Mar 2026)").
   A raw timestamp in a cell or a Filters line is "1 Feb 2026, 14:30" in UTC (tooltip with seconds and "UTC", the day alone when every value is at midnight); token dates keep the year always.
5. This supersedes the "Dec 4" date text of the open change `report-dialog-kpi-dashboards` (#876, issue #873): its dashboard rows become "Sales CRM · 4 Dec".

## Capabilities

### New Capabilities

- `date-formats`: the rule and the formatter.

### Modified Capabilities

- `app-navigation`: "Relative time".
- `dialog-notice`: "The list dialog", "Version row".
- `run-history`: "The list of runs".
- `activity-log`: "The Activity list".
- `query-details`: "Readable query details", "The inspector's meta line names the period in readable words".
- `widget-inspector`: "Query tab", "A Period row in Choices, and \"Change period\" leads to it".
- `canvas`: "The date range filter on the canvas".

All MODIFIED requirements keep every scenario name.

## Impact

`@paneloom/catalog` (new `date-format.ts`; `describe-query.ts` readable naming and `shortDateSpan`, `dataSpanText`, `shortDateRange`; `reading.ts` `dateColumn` and the Period Choices row), design system (`date.ts` `rangeText` delegates), frontend (`messages.ts`, `job-texts.ts`, `charts/format.ts`, `canvas/period.ts`, `canvas/query-tab.tsx`, `canvas/history.tsx`, `screens/dashboard-header.tsx`, `Dashboards.tsx`, `Sources.tsx`, `Access.tsx`), backend (`notify/render-text.ts`). No API, database or prompt change. Open changes that mention dates: see `design.md`, "Other open changes".
