## Context

Issue: [#877 One date format across the app: "4 Dec 2026"](https://github.com/sotream/paneloom/issues/877) (the designer, no comments yet). The rule has six points: a day "4 Dec 2026" (never ISO, never month first); the year always for data dates and only when not this year for dates of things in the app (chart axes, chart tooltips and data notes keep their own rule); a range with an en dash and spaces, the repeated part once, "from 1 Feb to 31 Mar 2026" in a sentence; a date with a time "4 Dec 2026, 14:30" in 24 h; relative times as they are; ISO where a machine reads it (SQL, Copy for AI, exports, the API, View data's sample values). Her table of 13 places is covered by the requirements of this change: inspector header, Period "No date limit", Query details Period, the new Date column row, Filters, Choices Period, widget header period, table cells and categories (day/week, month/quarter/year, hour), updated/versions/runs/Activity/webhooks, tooltips, the email "Time:", the report dialog rows.

This supersedes the date text proposed in the open spec PR #876 (`report-dialog-kpi-dashboards`, design.md "date text 'Dec 4'"): the rows there become "Sales CRM · 4 Dec".

## Decisions

**Decision (designer, #877): day first, the month in letters.** Why: charts, the calendar and the date filter already write it so; it can't be misread in any country; it goes with 24-hour time and weeks from Monday, which we already have. Rejected: "Dec 4, 2026" (would mean redoing charts, filter and calendar); ISO (reads as raw data); the browser's locale (an English interface with dates in another language, different screenshots for everyone).

**Decision (designer, #877): the inspector header shows the period without the column, as the widget header does; the column is its own row in Query details.** Why: next to "Tickets · KPI card", "Created at" reads as the date the widget was created; the column still matters (tickets created in February and tickets closed in February are different numbers), so it stays in the details. Rejected: "Created at, 1 Feb – 31 Mar 2026"; "Data from …" (we already use "data from 3 Jan" for where the data starts).

**Decision (designer, #877): with no period set, "No date limit" instead of "All time".** Why: it says what the query does; "All time" argues with titles like "Recent slow tickets" and means nothing for a table with no dates. Rejected: "All time"; "No date set" (reads as something left to fill in).

Her note, not a decision block: "Ideally one shared formatter, so a new screen can't bring a new format." Taken as a requirement ("One formatter") with a test.

## Engineering decisions

1. **One module, in `@paneloom/catalog`.** `date-format.ts` exports `formatDay(iso, { year })`, `formatRange(from, to)`, `formatDayTime(ms, { zone, year })`, `formatBucketDate(value, bucket)` and the month table. The catalog is the one package every other package already depends on (design system, frontend, backend, data), pure, and has no clock: "today" and the zone are parameters, as `design-system/src/date.ts` already does. Reason for not the design system: the backend's email and the catalog's readable naming cannot import it. `design-system/src/date.ts` keeps the calendar arithmetic (`addDays`, `monthGrid`, presets) and its `rangeText` delegates to `formatRange`, so the filter and the inspector cannot drift (`rangeText`'s output is the reference and its tests stay).
2. **Machine text stays in the machine functions.** `describeQuery` and `queryDetails` keep ISO (they feed Copy for AI and the model); `readableNaming` gets a date writer, so `readableQueryDetails` is the only place the readable dates change. `readableQueryDetails` adds `dateColumn`; `QueryDetails` of the keyed functions does not, so their output and the existing fixtures do not change. `shortDateSpan`, `shortDateRange` and `dataSpanText` call `formatRange`; the empty-state sentence keeps "from 1 to 28 Feb 2025".
3. **The year rule is a parameter.** `formatDay(..., { year: "always" | "unless-current" })` with `nowMs` in the viewer's zone; the callers say which they are: data dates "always", app dates "unless-current". A test guards that the choice is made at the call site (no default), so a new caller must decide.
4. **A guard test for "no screen writes its own".** One vitest file scans `packages/frontend/src`, `packages/design-system/src` and `packages/backend/src/notify` for `toLocaleDateString`, `toLocaleString(`, `toLocaleTimeString`, `Intl.DateTimeFormat`, `MONTHS`/`MONTH_SHORT` tables outside `date-format.ts`, with an explicit allow list for the time-zone logic (`time-zones.ts`, `jobs/schedule.ts`, `job-texts.ts` zone helpers that do not write dates). Numbers (`toLocaleString("en-US")` on numbers) are not dates: the guard looks at calls on `Date` values by name pattern and the allow list names the rest, with a comment each. If the pattern proves noisy it becomes a lint rule; the test is the first version.
5. **The relative time's date fallback and the History/Activity/run headings** call `formatDay(..., "unless-current")`; `dayLabel`, `dateLabel`, `dayHeading`, `shortTime`, `dayText` and the private `MONTHS` of `messages.ts` and `Access.tsx` are deleted or reduced to calls.
6. **Token dates stay as they are for now.** `Access.tsx` and `api-tokens` write "17 Nov 2027" with the year always ("Every date in the tab uses that style"), day first already. An expiry is a date of a thing in the app, so the rule would drop the year this year; the main spec and the open change `settings-and-view-data` (#881) say otherwise. Not changed here; see Open questions.
7. **Weekday dates.** "The first report goes on Mon, Dec 1 at 08:30" becomes "Mon, 1 Dec" (the weekday and comma as now, only the day swapped), with the year when not this year: "Mon, 4 Jan 2027". The rule does not name weekdays.
8. **Timestamps without a bucket.** A raw `timestamp` value in a cell is not in her table and is not changed; only `date` values and bucketed values are. See Open questions.
9. **Email.** The "Time:" line is "4 Dec 2026, 14:30 UTC" (seconds dropped). The ISO bucket after a report line's number ("Revenue: $12,400 (2026-03-01)") is not in her table; it is the bucket of a value read by a person, so by the rule it should be "(1 Mar 2026)"; written in the requirements as unchanged text pending the question below, to avoid a silent change of the email body that `email-channel` tests pin.

## Risks and edge cases

- Tests pin the old strings in many places ("Nov 15", "2026-02-01", "All time", "12/4/2026"): the implementation updates them; the tester suites are written from the specs.
- A date in a clipped table cell is longer ("1 Feb 2026" is 10 characters, as "2026-02-01"), so column widths (`page-table-widths`, `columnWidths`) do not change; "Feb 2026" and "Q1 2026" are shorter; "1 Feb 2026, 14:00" is 17 characters against 16 for "2026-02-01 14:00".
- Time zones: "today" for the year rule and the day headings is the viewer's zone, as the relative time already is; the email is UTC.

## Other open changes that mention dates (to align)

- `report-dialog-kpi-dashboards` (PR #876): "Sales CRM · Dec 4", "Dec 4, 2025", search "matches the date text", scenario dates "Dec 4", "Nov 20", task 3.2 "the date helper"; all become "4 Dec", "4 Dec 2025" (year only when not this year), using `formatDay`, no local helper. Update that change before it is built.
- `settings-and-view-data` (PR #881, implementation in flight): the Activity "Dashboard" options "4 Mar 2026" and token dates "17 Nov 2027" are already day first with the year; its webhook Secret text "Created <date>" / "Rotated <date>" must use "The year" rule and `formatDay`; tokens' year-always style is the open question below.
- `dashboards-page-tools` (#878, this PR): none of its texts holds a date; the card line "Updated 1 h ago" is a relative time.
- `ask-ai-panel-answers`, `ask-ai-panel-scope`, `release-images`, `start-screen-motion` (PR #871): no displayed date ("Updated just now" only).

## Open questions

1. Token dates (Access tokens: "Expires 17 Nov 2027", "Created ...", "Expired ...", "Revoked ..."): keep the year always (an expiry is far ahead) or follow "unless this year"? Kept as is.
2. A raw timestamp in a table cell (not bucketed), and a timestamp value inside a Filters line: shown ISO as now, or "1 Feb 2026, 14:30" in UTC (stated as UTC) or the viewer's zone? Not changed.
3. The bucket after a number in an email line ("(2026-03-01)"): "(1 Mar 2026)"? Not changed.
4. A weekday date: "Mon, 1 Dec" (my reading) or "Mon 1 Dec"?
5. A Query details Filters line for a `between` that is not a period ("Created at between 1 Jan 2026 and 30 Nov 2026"): the days written in full as shown; confirm.
