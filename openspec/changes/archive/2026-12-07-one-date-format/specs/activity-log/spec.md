## MODIFIED Requirements

### Requirement: The Activity list

The list SHALL be a table of `ActivityRow`s (`kind=header`, then `kind=row`): the columns Time, Event, By, Dashboard, Status, Took and the chevron. Event SHALL be the one fill column and take the width the other columns leave; Time, By, Dashboard, Status and Took SHALL be as wide as their longest value, header included, within the min and max of `page-table-widths`, and the table SHALL fill the content width. Text that is wider than its column wraps and is not cut with an ellipsis, and a row is 56 px high at least and grows with its wrapped lines. The header labels SHALL be "Time", "Event", "By", "Dashboard", "Status" and "Took". The entries of `GET /api/v1/runs` SHALL be listed newest first and grouped by the day of `at` in the viewer's time zone under "Today", "Yesterday", then the date ("25 Nov", with the year, "25 Nov 2025", when it is not this year; `date-formats` "The year"). The list SHALL read 50 entries a page. While `next` is not `null`, a secondary `s` button "Load older events" SHALL be under the list and read the next page with `before=<next>` and the same filters. A failed read SHALL show a `Notice` error "The activity could not be loaded." with "Try again". The cells:

- **Time**: `at` as `HH:mm` (within its day group) in the viewer's time zone, in tabular figures.
- **Event**: see "The event column".
- **By**: for `actor.kind` `token`, 'Token "<label>"' ('Token "Grafana sync"'); for `actor.kind` `job`, "scheduler"; for any other kind (`user`, `static`), `actor.label`; with `actor` `null` (an entry older than actors), "—".
- **Dashboard**: the title of `dashboardId` from the dashboards read for the filter; "Deleted dashboard" in `text-muted` when the entry has a `dashboardId` that is not among them (the dashboard was deleted); "—" when the entry has no `dashboardId`.
- **Status**: `ok` as "OK"; `rejected` as "Rejected: " and the short text of its `reason` (`ERROR_CLASSES`, first letter in lower case: "Rejected: source budget used up", "Rejected: query refused"; `audit-log` "A rejected entry names its reason"), or "Rejected" with no `reason`; any other value as its word with a capital first letter and "_" as a space ("Error", "Failed", "Timeout", "Unreachable", "Refused", "Partial", "Clarification"). The failures `error`, `failed`, `timeout`, `unreachable` and `refused` SHALL be in `status-error`; every other status, "Rejected" included, in the cell's default colour (a rejection is a rule that worked, not a failure).
- **Took**: `durationMs` under 1000 as "<n> ms" ("340 ms"), else seconds with one decimal ("6.2 s"); 0 or absent as "—".

#### Scenario: Paging

- **GIVEN** 120 entries
- **WHEN** the tab opens and "Load older events" is pressed twice
- **THEN** the reads are `limit=50`, then `before=<next>` twice, the list holds 120 entries newest first with no duplicate, and the button is gone

#### Scenario: The cells

- **GIVEN** a `run` entry at 09:12 by the token "Grafana sync" on "Shop sales", `status` `ok`, `durationMs` 340, and a `generate` entry by the person "Ariel" with `durationMs` 6200 and `dashboardId` `null`
- **THEN** the first row reads "09:12", "Query", 'Token "Grafana sync"', "Shop sales", "OK", "340 ms", and the second "Generated", "Ariel", "—", and "6.2 s"

#### Scenario: A job's entry

- **GIVEN** an `alert` entry written by the scheduler with `status` `timeout`
- **THEN** its By reads "scheduler" and its Status "Timeout" in `status-error`

#### Scenario: A deleted dashboard

- **GIVEN** a `run` entry whose dashboard was deleted, and an `access` entry with `dashboardId` `null`
- **THEN** the first row's Dashboard reads "Deleted dashboard" in `text-muted`, and the second's "—"

#### Scenario: Which statuses are red

- **GIVEN** entries with the statuses `ok`, `error`, `failed`, `timeout`, `unreachable`, `refused`, `rejected` and `partial`
- **THEN** "Error", "Failed", "Timeout", "Unreachable" and "Refused" are in `status-error`, and "OK", "Rejected" and "Partial" are not

#### Scenario: Event fills, the rest fits

- **GIVEN** entries whose longest By is 'Token "Grafana sync"' and whose longest Event text is a sentence of 120 characters
- **THEN** By, Dashboard, Status, Time and Took are as wide as their longest value, Event takes all the width that remains, and the table is as wide as the content area
