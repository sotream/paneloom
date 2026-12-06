## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: The Activity table header spans the row

The background of the Activity table header SHALL cover the whole row, including the column of the expand chevron: no part of the header row is without it.

#### Scenario: The chevron column

- **WHEN** the Activity list is shown
- **THEN** the header's background is continuous from its first to its last edge, with no gap over the chevron column
