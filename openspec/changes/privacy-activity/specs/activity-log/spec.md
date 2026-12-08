## MODIFIED Requirements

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

### Requirement: The event column

Line 1 of the Event cell SHALL be the kind in words: `generate` "Generated", `edit` "Edited", `run` "Query", `delete` "Deleted", `chat` "Chat", `replace` "File replaced", `export` "Exported", `alert` "Alert check", `report` "Report", `notify` "Notification", `job` "Alert or report changed", `access` "Access", `settings` "Settings changed". A kind not in this list SHALL be shown as it is. Line 2, in `label` / `text-subtle`, one line with an ellipsis, SHALL be the entry's `text`, or, when it has none, its `widgetTitle` (`audit-log` "An entry names its widget"), or the dashboard's title, or nothing.

#### Scenario: Words and the second line

- **GIVEN** a `replace` entry with the text "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)" and a `run` entry with no text on "Shop sales"
- **THEN** the first reads "File replaced" over its text, and the second "Query" over its `widgetTitle`, or over "Shop sales" when the entry has no `widgetTitle`

#### Scenario: A rejected run

- **GIVEN** a `run` entry with `status` `rejected` and `reason` `budget_exceeded`, and an older one with no `reason`
- **THEN** their Status reads "Rejected: source budget used up" and "Rejected", neither in `status-error`

#### Scenario: A settings entry

- **GIVEN** a `settings` entry with the text "Sample values: on" by the person "Ariel"
- **THEN** its Event reads "Settings changed" over "Sample values: on", its By "Ariel", its Dashboard "—" and its Status "OK"
