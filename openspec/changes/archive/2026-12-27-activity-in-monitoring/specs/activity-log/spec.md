## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: The Where column

The column "Dashboard" of "The Activity list" SHALL be "Where". For "Source changed", "Source deleted" and `replace` entries it names the source; for any other entry the dashboard of `dashboardId`, else the source of `sourceId`. "—" only when the entry has neither. A missing one reads "Deleted dashboard" or "Deleted source" in `text-muted`.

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

Line 1 of "The event column" SHALL read: a `delete` entry with a `dashboardId` "Dashboard deleted", without one "Source deleted"; a `settings` entry with a `sourceId` "Source changed", without one "Settings changed". Every other kind keeps its word. The options of the Event filter are unchanged.

#### Scenario: Deletions

- **WHEN** a source is deleted with one dashboard
- **THEN** one entry reads "Source deleted" and one "Dashboard deleted"

#### Scenario: A value rule and a switch

- **WHEN** a value rule is removed and sample values are switched on
- **THEN** the first reads "Source changed" and the second "Settings changed"

### Requirement: The second line does not repeat the name

Line 2 SHALL drop from the entry's text what line 1 or Where already say, by the table in this change's design ("Second line"); a text of another shape is shown as it is. With no text it is the `widgetTitle` or nothing, never the dashboard's title. Stored texts and the API answer SHALL NOT change.

#### Scenario: A removed rule

- **WHEN** the text is "Value rule removed in “channel” (Shop orders)"
- **THEN** line 2 reads "Value rule removed in “channel”"

#### Scenario: A deleted dashboard with jobs

- **WHEN** the text is "Deleted dashboard Sales, and 2 alerts and reports"
- **THEN** line 2 reads "With 2 alerts and reports"

#### Scenario: A replaced file

- **WHEN** the text is "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)"
- **THEN** line 2 reads "3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets"

### Requirement: Activity in the source card menu

This extends `source-screens` "A source card". For an `admin`, the ⋯ menu of every source card SHALL hold "Activity" as the last item before the divider. It opens `#/alerts/activity?source=<id>`: the log with Where set to that source. The address then loses the parameter.

#### Scenario: From a card

- **WHEN** an admin chooses "Activity" in the menu of "Shop orders"
- **THEN** the Activity tab opens, Where reads "Shop orders", and the request carries its `sourceId`

#### Scenario: Not an admin

- **WHEN** an editor or a viewer looks at a source card
- **THEN** there is no ⋯ menu
