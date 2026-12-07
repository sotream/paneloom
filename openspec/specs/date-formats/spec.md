# date-formats Specification

## Purpose
TBD - created by archiving change one-date-format. Update Purpose after archive.

## Requirements

### Requirement: A day is written "4 Dec 2026"

A day SHALL be written as the day number without a leading zero, a space and the English three-letter month ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"), then, where the year is written, a space and the four-digit year: "4 Dec 2026". It SHALL NOT be written as ISO ("2026-12-04"), with the month first ("Dec 4, 2026") or as numbers ("12/4/2026"), and it SHALL NOT follow the browser's language or locale. The month is an abbreviation; a month on its own is "Dec 2026" (month, year).

#### Scenario: The same day everywhere

- **WHEN** the day 4 Dec 2026 is shown in a chart axis, the date filter, an "updated" cell, the Activity list and Query details
- **THEN** each reads "4 Dec 2026" (or "4 Dec" where "The year" omits the year), never "Dec 4, 2026", "2026-12-04" or "12/4/2026"

#### Scenario: A browser in another language

- **WHEN** the browser's language is German or Ukrainian
- **THEN** the day still reads "4 Dec 2026", in English

### Requirement: The year

A date from the data (the inspector's period and Query details, table cells, the values of a filter) SHALL always carry the year. A date of a thing in the app (when a dashboard was updated, version history, run history, Activity, a webhook's secret) SHALL carry the year only when it is not the current year in the viewer's time zone ("12 Nov" this year, "12 Nov 2025" another year). The dates of an access token (Created, Expires, Expired, Revoked, and "Expires on 4 Mar 2027." in the Create dialog) SHALL always carry the year, as `api-tokens` says: an expiry is far ahead, and the tab reads in one style. A tooltip that gives the full date and time SHALL always carry the year. The axis labels, tooltips and data notes of the charts SHALL keep their own rule: the year only when the range crosses a calendar year (`line-chart`, `data-notes`).

#### Scenario: Data and app dates

- **GIVEN** it is 6 Dec 2026
- **WHEN** a table cell holds 1 Feb 2026 and a dashboard was updated on 12 Nov 2026 and another on 12 Nov 2025
- **THEN** the cell reads "1 Feb 2026", and the updates read "12 Nov" and "12 Nov 2025"

#### Scenario: Token dates

- **GIVEN** it is 6 Dec 2026
- **WHEN** a token that expires on 17 Nov 2027 and one created on 3 Nov 2026 are listed
- **THEN** the Expires cell reads "17 Nov 2027" and the line under the name reads "Created 3 Nov 2026", the year always

#### Scenario: A chart keeps its own rule

- **WHEN** a line chart's weekly points run from 5 Jan 2026 to 23 Mar 2026
- **THEN** its labels have no year, as `line-chart` says, though the table cells of the same data read "5 Jan 2026"

### Requirement: A range

A range of days SHALL be written with an en dash (U+2013) with a space on each side and the repeated part once: "2 – 22 Mar 2026" (one month), "1 Feb – 31 Mar 2026" (one year), "28 Dec 2025 – 3 Jan 2026" (two years); one day is a single day ("4 Dec 2026"). Inside a sentence the range SHALL be "from 1 Feb to 31 Mar 2026" (and "on 4 Dec 2026" for one day). The function `rangeText` of the date filter has this output already and SHALL stay the model for it. The period under a widget's title SHALL be the range without the date column ("1 Feb – 31 Mar 2026", not "1 Feb to 31 Mar 2026" or "Created at, 1 Feb to 31 Mar 2026").

#### Scenario: Three ranges

- **WHEN** the ranges 2026-03-02 to 2026-03-22, 2026-02-01 to 2026-03-31 and 2025-12-28 to 2026-01-03 are written
- **THEN** they read "2 – 22 Mar 2026", "1 Feb – 31 Mar 2026" and "28 Dec 2025 – 3 Jan 2026"

#### Scenario: A range in a sentence

- **WHEN** the empty state of a widget names its period
- **THEN** it reads "No leads from 1 to 28 Feb 2025", with "to" and no dash, as before

#### Scenario: The widget header

- **WHEN** a widget's period is 2026-02-01 to 2026-03-31
- **THEN** the period under its title reads "1 Feb – 31 Mar 2026"

### Requirement: A date with a time

A day with a time SHALL be written as the day, a comma, a space and the time as "HH:mm" in 24 hours, with a leading zero and no seconds: "4 Dec 2026, 14:30". The year follows "The year". The time zone SHALL be the viewer's, except in an email and a webhook text, where it is UTC and ends with " UTC" ("4 Dec 2026, 14:30 UTC"), and for a raw timestamp of the data ("A raw timestamp"). There is no AM or PM anywhere. The `title` of an "updated" time (a dashboard card, the dashboard page's meta line, a History entry, a source card) SHALL be written this way, the year always, in place of the browser's `toLocaleString` ("12/4/2026, 2:30:00 PM").

#### Scenario: A tooltip

- **WHEN** a person hovers "Updated 1 h ago" of a dashboard changed at 14:30 on 4 Dec 2026
- **THEN** the tooltip reads "4 Dec 2026, 14:30"

#### Scenario: An email

- **WHEN** an alert email is built for a check at 14:30:05 UTC on 4 Dec 2026
- **THEN** its line reads "Time: 4 Dec 2026, 14:30 UTC", not "Time: 2026-12-04 14:30:05 UTC"

### Requirement: Relative times stay

A relative time ("just now", "20 min ago", "2 h ago", "Yesterday", "3 days ago", `app-navigation` "Relative time") SHALL stay as it is; only the date it falls back to ("12 Nov", "12 Nov 2025") follows this capability.

#### Scenario: Unchanged

- **WHEN** a dashboard was updated 2 hours ago
- **THEN** the card reads "Updated 2 h ago"

### Requirement: ISO stays where a machine reads it

A date SHALL stay ISO (`YYYY-MM-DD`, `YYYY-MM-DDTHH:mm:ssZ`) where a machine or another tool reads it: the SQL and its parameters, "Copy for AI", exports (CSV, XLSX, JSON), the API, `describeQuery` and `queryDetails`, and the sample values on View data (they show the source as it is), and the JSON of a webhook. A person reading a screen never sees ISO elsewhere.

#### Scenario: Copy for AI

- **WHEN** a widget with the period 2026-02-01 to 2026-03-31 is copied for AI
- **THEN** its text and its SQL carry "2026-02-01" and "2026-03-31", while the Query tab shows "1 Feb – 31 Mar 2026"

#### Scenario: View data

- **WHEN** View data shows the sample values of a date column
- **THEN** they read "2026-02-01", as the source holds them

### Requirement: Dates in a table cell and a category

A value of a `date` column in a table cell or a bar chart category SHALL be written as a day with the year ("1 Feb 2026"). A bucketed value SHALL be written by its bucket: day or week "1 Feb 2026" (a week by its start day), month "Feb 2026", quarter "Q1 2026", year "2026", hour "1 Feb 2026, 14:00"; the year is always written, as in the table view of a chart (`frontend-components`). A blank value, and a value that is not an ISO date, SHALL stay as they are. The tooltip of a cell SHALL carry the full value as the cell shows it; for a raw timestamp see "A raw timestamp".

#### Scenario: Buckets

- **WHEN** a table has the values 2026-02-01, 2026-02-01 (month), 2026-01-01 (quarter), 2026-01-01 (year) and 2026-02-01T14:00 (hour)
- **THEN** its cells read "1 Feb 2026", "Feb 2026", "Q1 2026", "2026" and "1 Feb 2026, 14:00"

#### Scenario: A plain date column

- **WHEN** a `date` column has the value 2026-02-01 and no bucket
- **THEN** its cell reads "1 Feb 2026"

### Requirement: A raw timestamp

A `timestamp` value that has no bucket (a table cell, a bar chart category, a timestamp inside a Filters line of Query details) SHALL be written as a day with a time in UTC without seconds: "1 Feb 2026, 14:30", the year always. The time zone is UTC, not the viewer's, because timestamps are read as UTC: in the viewer's zone a row could land on another day than in the chart. When every value of that column shown in the table (the rows on screen) is at midnight UTC, the cells SHALL show the day alone ("1 Feb 2026"). The cell's tooltip SHALL carry the full value with the seconds and "UTC": "1 Feb 2026, 14:30:05 UTC". Sorting SHALL stay by the value, not by the text, and exports (CSV, XLSX, JSON) SHALL stay ISO ("ISO stays where a machine reads it").

#### Scenario: A timestamp cell

- **WHEN** a `timestamp` column has the value 2026-02-01T14:30:05Z and no bucket
- **THEN** its cell reads "1 Feb 2026, 14:30" and its tooltip "1 Feb 2026, 14:30:05 UTC", whatever the viewer's time zone

#### Scenario: A viewer in another zone

- **GIVEN** the viewer's zone is UTC+10 and the value is 2026-02-01T20:00:00Z
- **WHEN** the cell is shown
- **THEN** it reads "1 Feb 2026, 20:00", the day of the chart, not "2 Feb 2026, 06:00"

#### Scenario: All at midnight

- **WHEN** every value shown in a `timestamp` column is at 00:00:00 UTC
- **THEN** the cells read "1 Feb 2026" with no time, and one value at 14:30 among them makes every cell show its time

#### Scenario: Sorting and export

- **WHEN** the column is sorted and then exported to CSV
- **THEN** the order follows the instants, not the text, and the CSV holds "2026-02-01T14:30:05.000Z"

#### Scenario: A Filters line

- **WHEN** the query has `created_at` `gte` 2026-02-01T14:30:00Z
- **THEN** the Filters line reads "Created at is at least 1 Feb 2026, 14:30"

### Requirement: The bucket in an email

The date after a number in an email line of an alert or a report SHALL be written by the rule of the table cells ("Dates in a table cell and a category") and not as ISO: "Revenue: $12,400 (1 Mar 2026)" for a day or week bucket, "(Mar 2026)" for a month, "(Q1 2026)" for a quarter, "(2026)" for a year, where the bucket is known; with no known bucket, a day. The JSON of the webhook SHALL stay ISO.

#### Scenario: A month bucket

- **WHEN** a report line has the value $12,400 for the month bucket 2026-03-01
- **THEN** the line reads "Revenue: $12,400 (Mar 2026)"

#### Scenario: A day bucket

- **WHEN** an alert line has the day bucket 2026-03-01
- **THEN** it reads "(1 Mar 2026)", and the webhook JSON of the same notice holds "2026-03-01"

### Requirement: A webhook's secret dates

The Secret column of the Webhooks tab SHALL write its days by "The year": "Created 3 Nov", "Rotated 12 Nov 2025", or "Rotated today · old secret valid until 14:20".

#### Scenario: A rotated secret

- **GIVEN** a secret rotated on 12 Nov of this year and one rotated on 12 Nov of last year
- **WHEN** the Webhooks tab is shown
- **THEN** the cells read "Rotated 12 Nov" and "Rotated 12 Nov 2025"

### Requirement: The jobs screens and the empty state

A report's Last sent and Next cells SHALL read "Today, 08:30" for today and otherwise the day by "The year" and the time, "17 Nov, 08:30" ("17 Nov 2025, 08:30" in another year), in the report's time zone. An alert's "triggered at" and "since" SHALL read the time ("09:12") for today and otherwise the day alone by "The year" ("12 Nov"). Never "Nov 17". The title of an empty widget SHALL write the dates of its conditions as days ("No leads where created at is at least 1 Feb 2026"), never ISO.

#### Scenario: Next and Last sent

- **GIVEN** it is 6 Dec 2026
- **WHEN** a report's next run is 7 Dec at 08:30 in its zone and its last run was 17 Nov 2025 at 08:30
- **THEN** Next reads "7 Dec, 08:30" and Last sent reads "17 Nov 2025, 08:30"

#### Scenario: An empty widget

- **WHEN** a widget with the condition `created_at` `gte` 2026-02-01 has no rows
- **THEN** its title reads "No leads where created at is at least 1 Feb 2026"

### Requirement: One formatter

The functions that write a day, a range, a date with a time and a bucketed value SHALL be in one module of `@paneloom/catalog` (`date-format.ts`), pure, with the clock and the time zone as parameters. The screens, the design system's date filter (`rangeText`), `describeQuery`'s readable naming, the empty-state texts, the Activity and run history headings, the relative time, the webhook secret text and the email text SHALL call it; no screen SHALL write a date with `toLocaleDateString`, `toLocaleString`, `toLocaleTimeString`, `Intl.DateTimeFormat` or its own month table. A test SHALL fail when a source file under `packages/frontend/src`, `packages/design-system/src` or `packages/backend/src/notify` calls one of these for display (the time zone logic of `time-zones.ts` and the scheduler is not display).

#### Scenario: A new screen

- **WHEN** a source file under `packages/frontend/src` calls `toLocaleDateString` to show a date
- **THEN** the test fails and names the file

#### Scenario: The date filter and the inspector agree

- **WHEN** the date filter shows the range 2026-02-01 to 2026-03-31 and the inspector shows the period of a widget with the same range
- **THEN** both read "1 Feb – 31 Mar 2026"
