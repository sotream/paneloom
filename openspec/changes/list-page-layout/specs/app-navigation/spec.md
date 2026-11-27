## ADDED Requirements

### Requirement: List page layout

The list pages Dashboards, Sources and Monitoring SHALL be laid out in these rows, top to bottom:

1. The top bar (`AppNav`).
2. The tab bar, only on a page that has sub-pages (Monitoring: Alerts | Reports). It SHALL sit directly under the top bar and use the design-system `Tabs`; its bottom line SHALL run the full width of the window, and its first tab SHALL line up with the left edge of the page content (the 1200 px cap of `app-shell` "Page frame and grid").
3. The toolbar row, the first row of the content, only when the list of the page or tab has at least one item and the row has something to hold: at its left the search and filters of the page (none today), at its right the action of the page or tab ("Add source" on Sources for an admin, "New report" on Reports). Dashboards and the Alerts tab have no action ("New dashboard" is a global action of the top bar, and alerts start from a widget), so they have no toolbar row.
4. The content: the list, the form or the empty state. With an empty list there SHALL be no toolbar row, and the action SHALL be in the empty state only, nowhere else on the page.

None of these pages SHALL show a visible page title, empty or not. Each SHALL keep one `h1`, visually hidden (in the accessibility tree, not drawn), that takes focus after a navigation as "Page header" says: "Dashboards", "Sources" and "Monitoring". The current item of the top bar tells where the person is. "New dashboard" stays in the top bar as a global action.

From the top bar, or from the tab bar where there is one, to the first row SHALL be `space-7` (32 px) when the page or tab shows a list and `space-8` (48 px) when it shows an empty state. From the toolbar row to the list SHALL be `space-4` (16 px).

Settings is not changed by this requirement: it keeps its visible page header "Settings" and its tabs where they are today, until the designer decides how Settings is named without a title. The dashboard page and View data keep their header (the link to the parent, the name, the meta row and the actions): it is content, not a page title.

#### Scenario: Sources with sources, for an admin

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** no page title is drawn, `getByRole("heading", { level: 1 })` is "Sources" and is visually hidden, the toolbar row is 32 px under the top bar with "Add source" at its right, and the grid of cards starts 16 px under the toolbar row

#### Scenario: Sources for an editor

- **GIVEN** an editor and two sources
- **WHEN** `#/sources` is shown
- **THEN** there is no toolbar row and the grid of cards starts 32 px under the top bar

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with three dashboards
- **THEN** no page title and no toolbar row are drawn, the first row of cards is 32 px under the top bar, and New dashboard is in the top bar only

#### Scenario: An empty Reports tab

- **GIVEN** the caller sees no report
- **WHEN** `#/alerts/reports` is shown
- **THEN** there is no toolbar row, the empty state is 48 px under the tab bar, and "New report" is on the page exactly once, in the empty state

#### Scenario: Reports with a report

- **GIVEN** the caller sees one report
- **WHEN** `#/alerts/reports` is shown
- **THEN** the toolbar row is 32 px under the tab bar with "New report" at its right, the table starts 16 px under it, and "New report" is on the page exactly once

#### Scenario: The Alerts tab has no action

- **GIVEN** the caller sees two alerts
- **WHEN** `#/alerts` is shown
- **THEN** there is no toolbar row and no button outside the rows, and the table starts 32 px under the tab bar

#### Scenario: The tab bar

- **WHEN** `#/alerts` is shown in a 1920 px window
- **THEN** the tab bar is directly under the top bar, its bottom line is 1920 px wide, and the left edge of the "Alerts" tab is the left edge of the 1200 px page content

#### Scenario: Focus after a navigation

- **WHEN** the person follows the Monitoring item of the top bar
- **THEN** the visually hidden `h1` "Monitoring" has focus

#### Scenario: Settings is unchanged

- **WHEN** an admin opens `#/settings/general`
- **THEN** the page header with the visible title "Settings" and the tabs under it are shown as before this change

## MODIFIED Requirements

### Requirement: Dashboards page

The Dashboards page SHALL follow "List page layout": no visible title, the visually hidden `h1` "Dashboards", no toolbar row (the page has no search, filter or action), and the grid of dashboard cards (the grid of "Page frame and grid") `space-7` under the top bar. A card SHALL be its layout thumbnail with no frame around it, and under it, `space-3` below, a name row 28 px high with the title in `title` (one line, an ellipsis when it is long) and, at the right, the ⋯ menu button, then one meta line in `label` and `text-subtle`: the source's name, the widget count and the update time ("Shop orders · 4 widgets · Updated 1 h ago"); a dashboard with no widget says "No widgets yet" in place of the count. A dashboard whose row has `restricted: true` SHALL start its meta line with the `lock` icon (12 px, `text-subtle`, `aria-hidden`, `space-1` before the text) and "Restricted · " ("Restricted · Sales CRM · 4 widgets · Updated 2 h ago"); the word is text, so it is read and copied with the line, and the line keeps one line with an ellipsis at its end. `DashboardCard` SHALL take the boolean `restricted` for this. The card SHALL link to the dashboard (the title is the link, stretched over the thumbnail and the text). The thumbnail SHALL be the `LayoutThumbnail` of "Layout thumbnail": 16:10, the layout drawn as a schematic, no title, query or data, hidden from assistive technology. On hover and on keyboard focus the card SHALL behave as "One hover language for cards" says, and with a mouse its thumbnail SHALL tilt as "Dashboard card tilt" says; the card SHALL NOT lift. The card's ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover) and SHALL be a sibling of the link, not inside it. The list endpoint SHALL return each dashboard's `layout` and `widgetCount`. Rename and Delete dashboard in a card's ⋯ menu SHALL be present only for the roles that may use them (`editor`, `admin`) and, when the row carries `level`, only when it is `edit` or `manage`; a row with no `level` (an older server) follows the role alone. Duplicate follows the role alone: a person who has `use` on the source and the editor role may duplicate a dashboard they only `view`, which creates their own new dashboard from data they can already see. A page with no dashboards SHALL show the `EmptyState` of "Empty pages": for an editor and an admin "Build your first dashboard" with a primary New dashboard button, or, with no source, "Add your data" with a button to Sources.

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a KPI cell above a wide line-chart cell in the same proportions as the grid, and the card has no border of its own

#### Scenario: The meta line

- **WHEN** a dashboard "Sales pipeline" on the source "Sales CRM" has 4 widgets and was updated an hour ago
- **THEN** the card shows "Sales pipeline" and the one line "Sales CRM · 4 widgets · Updated 1 h ago"

#### Scenario: A restricted dashboard (Figma 593:22146 light, 593:22321 dark)

- **WHEN** the row of "Sales pipeline" on "Sales CRM" has `restricted: true`, 4 widgets, and was updated 2 hours ago
- **THEN** its meta line shows the lock icon, then "Restricted · Sales CRM · 4 widgets · Updated 2 h ago", and an open dashboard's line has no lock and no "Restricted"

#### Scenario: Hover and focus

- **WHEN** the pointer is over a card, and when a card's link has keyboard focus
- **THEN** the thumbnail has `border-strong` and `shadow-popover` on hover, and `focus-ring-canvas` on focus, and the ⋯ button is visible in both; the card does not move up

#### Scenario: Menu on a card

- **WHEN** keyboard focus reaches a card's ⋯ button
- **THEN** the button is visible, and it is not a descendant of the card's link

#### Scenario: An empty dashboard

- **WHEN** a dashboard has no widget
- **THEN** its thumbnail is the dashed `empty` variant with "No widgets yet" and its meta line reads "<source> · No widgets yet · Updated <time>"

#### Scenario: No sources

- **WHEN** there are no sources and the person is an editor
- **THEN** the page shows "Add your data" and a button "Add your data" that goes to `#/sources`, and no card

#### Scenario: No dashboards

- **WHEN** there are no dashboards and a source exists and the person is an editor
- **THEN** the page shows "Build your first dashboard" with the New dashboard button

#### Scenario: Empty

- **WHEN** there are no dashboards and the person is a `viewer`
- **THEN** the page says there are none and offers no button

#### Scenario: A card of a view-only row

- **GIVEN** an editor and a row whose `level` is `view`
- **WHEN** the editor opens that card's menu
- **THEN** it holds Duplicate and Copy link and no Rename, divider or Delete dashboard

### Requirement: Page header

Every page SHALL have a page header whose title is the page's `h1`. On the list pages of "List page layout" (Dashboards, Sources, Monitoring) the header SHALL NOT be drawn: the `h1` is visually hidden, and the page's action is in the toolbar row or in the empty state as that requirement says. Settings SHALL keep its visible top-level header: the title "Settings" and no action. A visible title SHALL be set in the `page-title` style (24/32 px, weight 500, letter spacing -1%; the token is pending the token export, see `theme-tokens`). A nested page (the dashboard page and View data) SHALL show a link to its parent above the title (the `chevron-left` icon and the parent's name, 2 px apart, `control` and `text-muted`), the title row with the ⋯ menu button (28 px) at its right, and under the title a meta row in `label` and `text-subtle`, 4 px between the rows. The ⋯ button SHALL be drawn only when the page has actions. After a navigation the `h1` SHALL still take focus and the link to the parent SHALL go to the parent's route.

#### Scenario: A top-level page

- **WHEN** an admin opens Sources with at least one source
- **THEN** no title is drawn, the `h1` "Sources" is visually hidden, and "Add source" is at the right of the toolbar row; on `#/settings/general` the title "Settings" is drawn in `page-title`

#### Scenario: A nested page

- **WHEN** a person opens View data of a source
- **THEN** the header has the link "Sources" with a chevron, the title (the source's name) and a meta row, and no ⋯ button because the page has no action

#### Scenario: Focus

- **WHEN** the person follows the link "Dashboards" of a dashboard page
- **THEN** the Dashboards page's `h1` has focus

### Requirement: Empty pages

An empty Dashboards or Sources page SHALL show an `EmptyState` as its first row, with no toolbar row and no action anywhere else on the page ("List page layout"). It SHALL have:

- a 48 px tile (`surface-sunken`, `radius-widget`) holding a 24 px `icon-muted` icon: `layout-grid` for Dashboards, and `database` for the Dashboards page of an editor with no source. The admin's first-run Sources page has no tile: the animated P takes the icon's place, see "The empty Sources page";
- 16 px below the tile, the heading in `heading` (16/24, weight 500; pending the token export);
- 4 px under the heading, one line in `body` and `text-muted`;
- 16 px below those, the action buttons.

The state SHALL be at most 440 px wide, at the left of the page, `space-8` under the top bar.

For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin. With no source:

- an admin SHALL read "Add your data", with the Sources text of "The empty Sources page" ("Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.") and a primary "Add your data" button to `#/sources`;
- an editor who is not an admin SHALL see the `database` tile, "No data yet" and "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." with no button, because only an admin can add a source.

A person who cannot act SHALL see the heading and a line and no button. On Dashboards a viewer sees the `layout-grid` tile, "No dashboards yet" and "Dashboards your team creates will appear here.". On Sources a person who is not an admin sees the `database` tile, "No sources yet" and only the first sentence, "Ask an admin to connect a database or upload a CSV file." ("The empty Sources page").

The design-system `EmptyState` SHALL keep one shape (an optional `icon` or an optional `mark`, `heading`, the line, optional `actions`), with no `page` prop. `mark` is a node drawn in the icon's place with no 48 px tile, with the same 16 px gap to the heading; `icon` and `mark` are never given together. Each drawn variant SHALL be a story in light and dark: `Dashboards no data`, `Dashboards viewer`, `Sources no access`.

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows the `layout-grid` tile, "Build your first dashboard", the line and a primary "New dashboard" button

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** the `layout-grid` tile, the heading "No dashboards yet", the line "Dashboards your team creates will appear here." and no button show

#### Scenario: An admin with no source

- **WHEN** an admin opens an empty Dashboards page and there is no source
- **THEN** the heading "Add your data", the line "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database." and a primary "Add your data" button to `#/sources` show

#### Scenario: An editor with no source

- **WHEN** an editor who is not an admin opens an empty Dashboards page and there is no source
- **THEN** the `database` tile, the heading "No data yet", the line "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." and no button show

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state starts at the page's left edge and is at most 440 px wide

### Requirement: The Alerts item and tabs count what needs attention

For an `editor` or an `admin`, the app SHALL read three counts of the jobs the person can see: enabled alerts in `triggered`, enabled alerts in `error`, and enabled reports in `error`, each with the list filters (`enabled=true`, `state`) and `limit=100`. The Monitoring item (the item called "the Alerts item" in other requirements) of the top bar and of the narrow menu SHALL carry their sum as its `NavItem` count; on the Monitoring page the Alerts tab SHALL carry the two alert counts and the Reports tab the report count. Each `countLabel` SHALL be "1 needs attention" or "<n> need attention". The counts SHALL be read when the app opens, every 60 seconds while the document is visible, when the document becomes visible again, and after the person pauses, resumes, deletes or runs a job on the Alerts page; nothing SHALL be requested while the document is hidden. A failed read SHALL keep the last counts. A `viewer` has no Monitoring item and the app SHALL NOT request the counts. This replaces the sentence "The nav item's count badge is out of scope and waits for the designer." of `alerts-ui`.

#### Scenario: Alerts and a report

- **WHEN** an editor can see two `triggered` alerts, one `error` alert, one `triggered` alert with `enabled: false`, and one `error` report
- **THEN** the Monitoring item shows 4 and its name is "Monitoring, 4 need attention"; on the Monitoring page the Alerts tab shows 3 and the Reports tab 1

#### Scenario: All OK

- **WHEN** every job the person can see is `ok`, paused, or a report whose last run was partial or skipped
- **THEN** the Monitoring item and both tabs have no badge

#### Scenario: Refresh

- **WHEN** the tab is visible for 60 seconds, then hidden for 5 minutes, then visible again
- **THEN** the counts were read at the minute, not while hidden, and again on becoming visible

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** there is no Monitoring item and no request for the counts

### Requirement: The Alerts section

This requirement extends "Top bar" and "Routes and old links" without restating them. `app-shell` holds a pending delta of "Top bar", and both apply. For `editor` and `admin`, the top bar SHALL show a third `NavItem`, "Monitoring", after Sources (`AppNav` `showAlerts`), current on `#/alerts` and `#/alerts/reports`; the addresses stay `#/alerts` and `#/alerts/reports`. Where other requirements say "the Alerts item", they mean this item, and "the Alerts page" is the Monitoring page. A `viewer` SHALL NOT see it. The app SHALL also serve:

- `#/alerts`: the Alerts page on its Alerts tab.
- `#/alerts/reports`: its Reports tab.
- `#/settings/webhooks`: the Webhooks tab of Settings.
- `#/dashboards/<id>/alerts/<widgetId>/<alertId>`: the dashboard with that widget selected, the inspector on its Alerts tab and the form of that alert open (a widget can hold several alerts). An alert id that is unknown, belongs to another widget, or is hidden from the caller (the API answers `404` `alert_not_found`) SHALL open the widget's list of alerts instead. `#/dashboards/<id>/alerts/<widgetId>` SHALL open that list. An unknown widget id SHALL open the dashboard with nothing selected.

For a `viewer`, `#/alerts`, `#/alerts/reports` and `#/settings/webhooks` SHALL show the not-found screen. The Monitoring page SHALL have the tabs "Alerts" and "Reports" in the tab bar of "List page layout", using the design-system `Tabs`; the active tab is in the hash. It has no visible title; its visually hidden `h1` is "Monitoring". The item's count is "The Alerts item and tabs count what needs attention".

#### Scenario: An editor

- **WHEN** an `editor` is signed in on `#/alerts/reports`
- **THEN** the bar shows Dashboards, Sources and Monitoring, Monitoring is current with its accent line, the address is still `#/alerts/reports`, and the Reports tab is selected

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in and opens `#/alerts`
- **THEN** the bar has no Monitoring item and the not-found screen shows

#### Scenario: A deep link to a widget's alerts

- **WHEN** an editor opens `#/dashboards/<id>/alerts/<widgetId>/<alertId>` of one of the two alerts of a KPI card
- **THEN** the dashboard shows with that card selected, the inspector open on Alerts and the form of that alert open; Back returns to the previous page

#### Scenario: An alert id that does not open

- **WHEN** the editor opens the same address with an unknown alert id, and then with the id of an alert of another widget
- **THEN** each time the dashboard shows the card selected and the inspector on Alerts with the card's list, and no form is open
