# activity-log Specification

## Purpose
TBD - created by archiving change settings-activity-log. Update Purpose after archive.

## Requirements

### Requirement: The Activity tab

This requirement extends `app-navigation` "Settings tabs" and "Routes and old links" and `settings-screen` "The Webhooks tab" without restating them. Settings SHALL have a last tab in its tab bar (`app-navigation` "Settings tabs"), "Activity" (`#/settings/activity`), after Webhooks, for `admin` only. Another role SHALL NOT see the tab, and for them `#/settings/activity` SHALL show the not-found screen and send no `GET /api/v1/runs` (the route is `admin` only, `roles`). The tab SHALL show, top to bottom, the toolbar row of `app-navigation` "List page layout" with the filters at its left and no action at its right, then, `space-6` (24 px, `app-navigation` "List page layout") below it, the list of events. The tab bar SHALL show no action on this tab, and the block of the tab is `layout-max-page` (1200 px) wide, because the Event column fills the rest (`app-navigation` "A tabbed page is one block").

#### Scenario: An admin

- **WHEN** an admin opens Settings
- **THEN** the tabs end with "Activity", and choosing it sets the address to `#/settings/activity` and reads `GET /api/v1/runs?limit=50`

#### Scenario: Not an admin

- **WHEN** an editor opens Settings, and then `#/settings/activity`
- **THEN** there is no Activity tab, the address shows the not-found screen, and no request goes to `/api/v1/runs`

#### Scenario: Activity is 1200 px wide

- **WHEN** an admin opens `#/settings/activity` in a 1920 px window
- **THEN** the tab bar has no action, and the line under the tabs and the list of events are 1200 px wide, starting 40 px from the left edge of the window

### Requirement: The Activity filters

The toolbar row SHALL hold two `Select`s, each 200 px wide (the second is the design-system `Select`, the first stays native), labelled for assistive technology "Event" and "Dashboard". The first SHALL offer "All events" and then the kinds in the words of "The event column", in this order: generate, edit, run, delete, chat, replace, export, alert, report, notify, job, access. The second SHALL be the design-system `Select` and offer "All dashboards" and then the dashboards by title, from all pages of `GET /api/v1/dashboards`; when two or more dashboards have the same title, each of those options SHALL show secondary (`trailing`) text, its creation date ("4 Mar 2026"), and an option with a unique title shows none. A choice SHALL be sent as the query parameter `kind` or `dashboardId` of `GET /api/v1/runs` (none for "All …"), and SHALL read the list again from its first page. When no entry matches the filters, the list SHALL be replaced by "No events match these filters" and a ghost button "Clear filters", which sets both to "All …". With no filter and no entry at all, the list SHALL read "No events yet.".

#### Scenario: Filter by kind

- **WHEN** the admin chooses "Query" in the first `Select`
- **THEN** `GET /api/v1/runs?limit=50&kind=run` is sent and only `run` entries are listed

#### Scenario: Both filters

- **WHEN** the admin chooses "Alert check" and the dashboard "Shop sales"
- **THEN** the request carries `kind=alert` and `dashboardId=<Shop sales id>`

#### Scenario: Nothing matches

- **GIVEN** no `export` entry exists
- **WHEN** the admin chooses "Exported"
- **THEN** the list reads "No events match these filters" with "Clear filters", and pressing it reads the list with no filter

#### Scenario: No events at all

- **GIVEN** the log has no entry
- **WHEN** the admin opens the tab with no filter
- **THEN** the list reads "No events yet." and there is no "Clear filters"

#### Scenario: Duplicate titles

- **GIVEN** two dashboards titled "Sales overview", created on 4 Mar 2026 and 9 Apr 2026, and one titled "Shop sales"
- **WHEN** the admin opens the Dashboard filter
- **THEN** the options "Sales overview" show "4 Mar 2026" and "9 Apr 2026" as secondary text and "Shop sales" shows none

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

### Requirement: The event column

Line 1 of the Event cell SHALL be the kind in words: `generate` "Generated", `edit` "Edited", `run` "Query", `delete` "Deleted", `chat` "Chat", `replace` "File replaced", `export` "Exported", `alert` "Alert check", `report` "Report", `notify` "Notification", `job` "Alert or report changed", `access` "Access". A kind not in this list SHALL be shown as it is. Line 2, in `label` / `text-subtle`, one line with an ellipsis, SHALL be the entry's `text`, or, when it has none, its `widgetTitle` (`audit-log` "An entry names its widget"), or the dashboard's title, or nothing.

#### Scenario: Words and the second line

- **GIVEN** a `replace` entry with the text "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)" and a `run` entry with no text on "Shop sales"
- **THEN** the first reads "File replaced" over its text, and the second "Query" over its `widgetTitle`, or over "Shop sales" when the entry has no `widgetTitle`

#### Scenario: A rejected run

- **GIVEN** a `run` entry with `status` `rejected` and `reason` `budget_exceeded`, and an older one with no `reason`
- **THEN** their Status reads "Rejected: source budget used up" and "Rejected", neither in `status-error`

### Requirement: Activity details

The chevron of a row SHALL open its details below it on `surface-sunken`, as label and value pairs, each shown only when the entry has the field:

- "SQL": `displaySql` in a code block (`code` on `surface-popover`, a 1 px `border-default` line, radius 4 px) with a ghost `s` button "Copy SQL" that copies `displaySql`;
- "Parameters": `params`, one per line;
- "Widget": `widgetTitle`, or `widgetId` when the widget no longer exists;
- "Model" and "Prompt ids": `model` and `promptIds` (the `generate` and `chat` entries);
- "Trace id": `traceId`.

The tab SHALL show only these fields and the cells above. It SHALL NOT show `actor.id`, and SHALL NOT show any value of a token, a secret, a connection string, a password or an address. The audit log holds none of them (`audit-log`); the tab adds nothing from elsewhere.

#### Scenario: A query's details

- **GIVEN** a `run` entry with `sql`, `displaySql`, two `params`, `widgetId` `leads-total` and a `traceId`
- **WHEN** its chevron is activated and "Copy SQL" is pressed
- **THEN** the details show the SQL as `displaySql`, the two parameters, the widget's `widgetTitle` and the trace id, and the clipboard holds `displaySql`

#### Scenario: Nothing secret

- **GIVEN** a token named "Grafana sync" whose value is `T` and the canaries of `audit-log`
- **WHEN** every row of the tab is opened
- **THEN** the page text contains "Grafana sync" but not `T`, no canary and no `actor.id`

### Requirement: The Activity table header spans the row

The background of the Activity table header SHALL cover the whole row, including the column of the expand chevron: no part of the header row is without it.

#### Scenario: The chevron column

- **WHEN** the Activity list is shown
- **THEN** the header's background is continuous from its first to its last edge, with no gap over the chevron column
