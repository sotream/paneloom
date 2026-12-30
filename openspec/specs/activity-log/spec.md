# activity-log Specification

## Purpose
TBD - created by archiving change settings-activity-log. Update Purpose after archive.

## Requirements

### Requirement: The Activity filters

The toolbar row SHALL hold two `Select`s, each 200 px wide (the second is the design-system `Select`, the first stays native), labelled for assistive technology "Event" and "Dashboard". The first SHALL offer "All events" and then the kinds in the words of "The event column", in this order: generate, edit, run, delete, chat, replace, export, alert, report, notify, job, access, settings. The second SHALL be the design-system `Select` and offer "All dashboards" and then the dashboards by title, from all pages of `GET /api/v1/dashboards`; when two or more dashboards have the same title, each of those options SHALL show secondary (`trailing`) text, its creation date ("4 Mar 2026"), and an option with a unique title shows none. A choice SHALL be sent as the query parameter `kind` or `dashboardId` of `GET /api/v1/runs` (none for "All …"), and SHALL read the list again from its first page. When no entry matches the filters, the list SHALL be replaced by "No events match these filters" and a ghost button "Clear filters", which sets both to "All …". With no filter and no entry at all, the list SHALL read "No events yet.".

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

The list SHALL be a table of `ActivityRow`s (`kind=header`, then `kind=row`): the columns Time, Event, By, Dashboard, Status, Took and the chevron. Event SHALL be 400 px wide, and text longer than that wraps (`page-table-widths`); Time, By, Dashboard, Status and Took SHALL be as wide as their longest value, header included, within the min and max of `page-table-widths`, and the table SHALL be as wide as its columns and not stretch to the content width. Text that is wider than its column wraps and is not cut with an ellipsis, and a row is 56 px high at least, with 10 px above and below and grows with its wrapped lines. Every cell of a row SHALL start on the line of the event's name, aligned to the top of the row and not to its middle, so that Time, By, Dashboard, Status, Took and the chevron are level with the name. The header row and the day rows ("Today", "Yesterday", the date; `caption`) SHALL have no fill. The Time column is 52 px and `text-muted`, the chevron column 40 px; an open row's chevron has no fill. The chevron SHALL point right when the row is closed and down when it is open, as `Disclosure` does (`alert-components`). The header labels SHALL be "Time", "Event", "By", "Dashboard", "Status" and "Took". The entries of `GET /api/v1/runs` SHALL be listed newest first and grouped by the day of `at` in the viewer's time zone under "Today", "Yesterday", then the short date ("Nov 25"). The list SHALL read 50 entries a page. While `next` is not `null`, a secondary `s` button "Load older events" SHALL be under the list and read the next page with `before=<next>` and the same filters. A failed read SHALL show a `Notice` error "The activity could not be loaded." with "Try again". The cells:

- **Time**: `at` as `HH:mm` (within its day group) in the viewer's time zone, in tabular figures.
- **Event**: see "The event column".
- **By**: for `actor.kind` `token`, 'Token "<label>"' ('Token "Grafana sync"'); for `actor.kind` `job`, "scheduler"; for `actor.kind` `static` (the token set in the server's configuration), "Server token", also for entries written earlier with the label "static token"; for `user`, `actor.label`; with `actor` `null` (an entry older than actors), "—".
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
- **THEN** By, Dashboard, Status, Time and Took are as wide as their longest value, Event is 400 px wide and its text wraps inside it, and the table is as wide as its columns, not as wide as the content area

#### Scenario: Cells start on the name's line

- **GIVEN** an entry whose Event cell has the name "Query" over a text that wraps to three lines
- **THEN** the first line of Time, By, Dashboard, Status and Took and the centre of the chevron are on the line of "Query", not in the middle of the row, and "Query" is in `body-strong`

#### Scenario: No fill on header and days

- **WHEN** the Activity list is shown with the groups "Today" and "Yesterday"
- **THEN** the header row and both day rows have no background fill, and a row has the hover fill as before

#### Scenario: The chevron's direction

- **WHEN** a row is closed and then opened
- **THEN** its chevron points right, then down

#### Scenario: A server token

- **GIVEN** an entry whose `actor.kind` is `static` and whose `actor.label` is "static token"
- **THEN** its By reads "Server token"

### Requirement: The event column

Line 1 of the Event cell SHALL be the kind in words: `generate` "Generated", `edit` "Edited", `run` "Query", `delete` "Deleted", `chat` "Chat", `replace` "File replaced", `export` "Exported", `alert` "Alert check", `report` "Report", `notify` "Notification", `job` "Alert or report changed", `access` "Access", `settings` "Settings changed". A kind not in this list SHALL be shown as it is. Line 2, in `label` / `text-muted`, one line with an ellipsis, SHALL be the entry's `text`, or, when it has none, its `widgetTitle` (`audit-log` "An entry names its widget"), or the dashboard's title, or nothing.

#### Scenario: Words and the second line

- **GIVEN** a `replace` entry with the text "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)" and a `run` entry with no text on "Shop sales"
- **THEN** the first reads "File replaced" over its text, and the second "Query" over its `widgetTitle`, or over "Shop sales" when the entry has no `widgetTitle`

#### Scenario: A rejected run

- **GIVEN** a `run` entry with `status` `rejected` and `reason` `budget_exceeded`, and an older one with no `reason`
- **THEN** their Status reads "Rejected: source budget used up" and "Rejected", neither in `status-error`

#### Scenario: A settings entry

- **GIVEN** a `settings` entry with the text "Sample values: on" by the person "Ariel"
- **THEN** its Event reads "Settings changed" over "Sample values: on", its By "Ariel", its Dashboard "—" and its Status "OK"

### Requirement: Activity details

A row SHALL open and close when it is clicked anywhere (not only on the chevron), as its hover suggests; a click that ends a text selection SHALL NOT toggle it. The chevron SHALL stay the button for the keyboard (`aria-expanded`, `aria-controls`); one click on the chevron toggles once. The chevron's tooltip SHALL read "Show details" when the row is closed and "Hide details" when it is open; its accessible name stays "Details of the <time> <kind>".

The details SHALL continue the row: the same fill as the open row, the full width of the table, with no line between the row and its details and no rounded corners; the row's bottom line SHALL be under the details. Their content SHALL start on the text line of the Event column (where the event's name starts), as label and value pairs, each shown only when the entry has the field:

- the SQL, with no "SQL" label: `displaySql` in a code block (`code` on `surface-popover`, a 1 px `border-default` line, radius 4 px) that takes the whole width of the details, with a ghost `s` button "Copy SQL" in its corner (its place stays as in the build) that copies `copySql` (`audit-log` "A run entry carries the SQL to copy"): the query with the values filled in, as "Copy SQL" of the inspector does, so it runs as it is;
- "Parameters": `params`, one per line, each as `$<n> = <value>` ("$1 = month", "$2 = 2026-02-01"), n from 1 in the order of `params`; a string is written as it is, any other value as JSON;
- "Widget": `widgetTitle`, or `widgetId` when the widget no longer exists;
- "Model" and "Prompt ids": `model` and `promptIds` (the `generate` and `chat` entries);
- "Trace id": `traceId`.

The tab SHALL show only these fields and the cells above. It SHALL NOT show `actor.id`, and SHALL NOT show any value of a token, a secret, a connection string, a password or an address. The audit log holds none of them (`audit-log`); the tab adds nothing from elsewhere.

#### Scenario: A query's details

- **GIVEN** a `run` entry with `sql`, `displaySql`, two `params` ("month", "2026-02-01"), `widgetId` `leads-total` and a `traceId`
- **WHEN** its chevron is activated and "Copy SQL" is pressed
- **THEN** the details show the SQL as `displaySql` with no "SQL" label, the parameters "$1 = month" and "$2 = 2026-02-01" one per line, the widget's `widgetTitle` and the trace id, and the clipboard holds `copySql`, in which `$1` and `$2` are replaced by `'month'` and `'2026-02-01'`

#### Scenario: Nothing secret

- **GIVEN** a token named "Grafana sync" whose value is `T` and the canaries of `audit-log`
- **WHEN** every row of the tab is opened
- **THEN** the page text contains "Grafana sync" but not `T`, no canary and no `actor.id`

#### Scenario: A click on the row

- **WHEN** a person clicks the Time cell of a closed row, and then the Status cell of the same row
- **THEN** the details open, then close, and the chevron's `aria-expanded` follows

#### Scenario: A selection does not toggle

- **WHEN** a person selects text of an open row by dragging
- **THEN** the details stay open

#### Scenario: The keyboard

- **WHEN** focus is on the chevron and Enter is pressed
- **THEN** the row opens once, and the tooltip of the chevron reads "Hide details" while its accessible name is unchanged

#### Scenario: The details continue the row

- **WHEN** a row is open
- **THEN** the details have the row's fill, are as wide as the table, have no corner radius and no line above them, the line is under them, and their content starts on the text line of the Event column

#### Scenario: The code block

- **WHEN** a `run` entry is open
- **THEN** there is no label "SQL", and the code block takes the whole width of the details, with "Copy SQL" in its corner

### Requirement: The Activity table header spans the row

The Activity table header SHALL have no fill, over any of its columns, the column of the expand chevron included: no part of the header row has a background. The same holds for the day rows.

#### Scenario: The chevron column

- **WHEN** the Activity list is shown
- **THEN** no cell of the header row, the chevron column included, has a background, and the header's bottom line is continuous from its first to its last edge

### Requirement: The server token has one name wherever a person sees it

Wherever a person sees the name of the actor that is the token set in the server's configuration (`actor.kind` `static`, stored label "static token"), the interface SHALL show "Server token": the By cell of Activity, the actor of a version in Version history of the dashboard and of a widget ("Server token · 14:02"), the author of a chat message of another actor, and "Set by Server token" in the Choices of a widget. The change is one display mapping in the frontend, applied wherever an actor label is drawn: where the kind is not in the answer (the versions list and the choices carry only `you` and `label`), the stored label "static token" is the one that is mapped. The stored label, the API answers and `STATIC_ACTOR.label` SHALL NOT change, and no stored entry is migrated; older entries are shown with the new name. The account menu keeps its own rule ("static token" is never a name there: the role).

#### Scenario: Version history

- **GIVEN** a version saved by the static token, stored with the label "static token"
- **WHEN** Version history lists it
- **THEN** its meta reads "Server token · HH:mm", and the stored label is unchanged

#### Scenario: One name in two places

- **WHEN** the same static token appears in Activity (By) and in Version history
- **THEN** both read "Server token"

### Requirement: The Activity tab and its framed table (1 of 3)

This requirement extends `app-navigation` "The Alerts section" without restating it. Monitoring SHALL have a last tab, "Activity" (`#/alerts/activity`), after Reports, for `admin` only. Settings SHALL NOT have an Activity tab. The tab has no count badge.

#### Scenario: An admin

- **WHEN** an admin opens Monitoring
- **THEN** the tabs are "Alerts", "Reports", "Activity", and choosing the last sets the address to `#/alerts/activity` and reads `GET /api/v1/runs?limit=50`

### Requirement: The Activity tab and its framed table (2 of 3)

Another role SHALL NOT see the tab, and for them `#/alerts/activity` SHALL show the not-found screen and send no `GET /api/v1/runs` (the route is `admin` only, `roles`).

The tab SHALL show, top to bottom, the toolbar row of `app-navigation` "List page layout" with the filters at its left and no action at its right, then, `space-3` (12 px) below it, the list of events.

#### Scenario: Not an admin

- **WHEN** an editor opens Monitoring, and then `#/alerts/activity`
- **THEN** there is no Activity tab, the not-found screen shows, and no request goes to `/api/v1/runs`

### Requirement: The Activity tab and its framed table (3 of 3)

The tab bar SHALL show no action on this tab, and the line under the tabs runs inset to inset (`app-navigation` "The tab bar holds the tabs only"). The framed table SHALL be 960 px wide, or as wide as a narrower window allows ("Fixed columns of the Activity table").

#### Scenario: Activity is at most 960 px wide

- **WHEN** an admin opens `#/alerts/activity` in a 1920 px window
- **THEN** the tab bar has no action, the line under the tabs runs from 40 px to 1880 px, and the framed table of events is 960 px wide, its left border 40 px from the left edge of the window

### Requirement: The Where column

The column "Dashboard" of "The Activity list" SHALL be "Where". For "Source added", "Source changed", "Source deleted" and `replace` entries it names the source; for any other entry the dashboard of `dashboardId`, else the source of `sourceId`. "—" only when the entry has neither. A missing one reads "Deleted dashboard" or "Deleted source" in `text-muted`.

#### Scenario: A source event

- **WHEN** a value rule of the source "Shop orders" was added from a dashboard's chat
- **THEN** its Where reads "Shop orders"

#### Scenario: A query and a global setting

- **WHEN** a `run` entry has both ids, and a "Sample values: on" entry has neither
- **THEN** the first reads the dashboard's title and the second "—"

### Requirement: A deleted thing keeps its name in its delete entry

For a `delete` entry whose dashboard or source no longer exists, Where SHALL show the name taken from the entry's text ("Deleted dashboard <title>", "Deleted source <name> with ..."), so that dropping it from the second line loses nothing.

#### Scenario: A deleted dashboard

- **WHEN** the dashboard "Sales" was deleted
- **THEN** its delete entry reads "Dashboard deleted" with Where "Sales", and its older entries read "Deleted dashboard"

### Requirement: The Where filter

The second filter of "The Activity filters" SHALL be named "Where" and offer "Everywhere", then a group "Dashboards" and a group "Sources", each by name; an empty group has no heading. A choice sends `dashboardId` or `sourceId`, never both. "Clear filters" sets it to "Everywhere". A typed search lists matches flat.

#### Scenario: A source chosen

- **WHEN** the admin chooses the source "Shop orders"
- **THEN** the request is `GET /api/v1/runs?limit=50&sourceId=<its id>`, without `dashboardId`

#### Scenario: A source named like a dashboard

- **GIVEN** a dashboard and a source both named "Sales"
- **WHEN** the filter is opened
- **THEN** the source's option shows "Source" as secondary text

### Requirement: Event names say what happened to what

Line 1 of "The event column" SHALL read: a `delete` entry "Dashboard deleted" with a `dashboardId`, else "Source deleted"; a `settings` entry with a `sourceId` "Source added" when its text is that of a new source ("Added source …"), else "Source changed"; without a `sourceId` "Settings changed". Other kinds keep their word. The options of the Event filter are unchanged.

#### Scenario: Deletions

- **WHEN** a source is deleted with one dashboard
- **THEN** one entry reads "Source deleted" and one "Dashboard deleted"

#### Scenario: A value rule and a switch

- **WHEN** a value rule is removed and sample values are switched on
- **THEN** the first reads "Source changed" and the second "Settings changed"

#### Scenario: A new source

- **WHEN** the CSV source "Shop orders" is added
- **THEN** the entry reads "Source added" over "CSV", with Where "Shop orders"

### Requirement: The second line does not repeat the name

Line 2 SHALL drop from the entry's text what line 1 or Where already say. For "Source added" it is the type alone ("CSV", "PostgreSQL", "MySQL", "MariaDB"). A text of a shape the app does not know is shown as it is. With no text it is the `widgetTitle` or nothing, never the dashboard's title. Stored texts and the API answer SHALL NOT change.

#### Scenario: A removed rule

- **WHEN** the text is "Value rule removed (3 spellings) in “channel” (Shop orders)"
- **THEN** line 2 reads "Value rule removed (3 spellings) in “channel”"

#### Scenario: A deleted dashboard with jobs

- **WHEN** the text is "Deleted dashboard Sales, and 2 alerts and reports"
- **THEN** line 2 reads "With 2 alerts and reports"

#### Scenario: A replaced file

- **WHEN** the text is "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)"
- **THEN** line 2 reads "3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets"

#### Scenario: An older removal

- **WHEN** the stored text is "Value rule removed in “channel” (Shop orders)"
- **THEN** line 2 reads "Value rule removed in “channel”"

### Requirement: Activity in the source card menu

This extends `source-screens` "A source card". For an `admin`, the ⋯ menu of every source card SHALL hold "Activity" as the last item before the divider. It opens `#/alerts/activity?source=<id>`: the log with Where set to that source. The address then loses the parameter.

#### Scenario: From a card

- **WHEN** an admin chooses "Activity" in the menu of "Shop orders"
- **THEN** the Activity tab opens, Where reads "Shop orders", and the request carries its `sourceId`

#### Scenario: Not an admin

- **WHEN** an editor or a viewer looks at a source card
- **THEN** there is no ⋯ menu

### Requirement: Fixed columns of the Activity table

The Activity columns SHALL have fixed widths, padding included: Time 52 px, By 128, Where 176, Status 112, Took 64, chevron 40; Event takes the rest (about 386 px). This replaces the Event width of 400 px and the content widths of "The Activity list" and of its scenario "Event fills, the rest fits". Loading older events SHALL NOT move a column.

#### Scenario: A wide window

- **GIVEN** an admin in a 1440 px window
- **THEN** the framed table is 960 px wide with no sideways scroll, Took is whole, the chevron is in view and Event is about 386 px

#### Scenario: Older events

- **WHEN** "Load older events" brings an entry with a longer name than any before
- **THEN** every column keeps its left edge and width

### Requirement: Long values in By, Where and Status

A By, Where or Status value wider than its column SHALL wrap to at most two lines and then end with "…", with the whole value as the cell text's tooltip (`title`) and in the DOM. This replaces, for these three columns, "wraps and is not cut with an ellipsis" of "The Activity list". Event keeps wrapping with no cut; Time and Took stay on one line.

#### Scenario: A long name in Where

- **GIVEN** a source named with 80 characters
- **THEN** its Where shows two lines ending in "…", and the tooltip shows the whole name

### Requirement: A narrow window

In a window narrower than the table needs, Event SHALL shrink first, down to 240 px (the table is then 812 px plus its frame). Narrower still, the table SHALL scroll sideways inside its frame, and the chevron column, header cell included, SHALL stay pinned at the right edge over the scrolled columns. The page itself SHALL NOT scroll sideways.

#### Scenario: Event shrinks

- **WHEN** the frame has 900 px
- **THEN** there is no sideways scroll and Event is about 310 px

#### Scenario: Pinned chevron

- **WHEN** the tab is shown in a 700 px window and the table is scrolled to its start
- **THEN** the chevron of every row is visible at the right edge and opens the row

### Requirement: Copy SQL in the details

"Copy SQL" in the Activity details SHALL be a ghost `CopyButton` with no icon, `space-2` from the top and the right of the code block.

#### Scenario: Open details

- **WHEN** a row is open
- **THEN** "Copy SQL" has no icon
