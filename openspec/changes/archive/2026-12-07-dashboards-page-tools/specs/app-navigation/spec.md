## MODIFIED Requirements

### Requirement: Dashboards page

The Dashboards page SHALL follow "List page layout": no visible title, the visually hidden `h1` "Dashboards", the toolbar row of `dashboards-toolbar` (search, Source, the count and Sort; drawn only when there is at least one dashboard, and "New dashboard" stays in the top bar), and the grid of dashboard cards (the grid of "Page frame and grid") `space-7` under the top bar (under the toolbar row, `space-6`, "List page layout"). A card SHALL be its layout thumbnail with no frame around it, and under it, `space-3` below, a name row 28 px high with the title in `title` (one line, an ellipsis when it is long) and, at the right, the ⋯ menu button, then one meta line in `label` and `text-subtle`: the source's name, the widget count and the update time ("Shop orders · 4 widgets · Updated 1 h ago"); a dashboard with no widget says "No widgets yet" in place of the count. When a search matched inside the widgets, a match line SHALL follow the meta line ("dashboards-toolbar" "The match line"); `DashboardCard` SHALL take it as an optional `match`. A dashboard whose row has `restricted: true` SHALL start its meta line with the `lock` icon (12 px, `text-subtle`, `aria-hidden`, `space-1` before the text) and "Restricted · " ("Restricted · Sales CRM · 4 widgets · Updated 2 h ago"); the word is text, so it is read and copied with the line, and the line keeps one line with an ellipsis at its end. `DashboardCard` SHALL take the boolean `restricted` for this. The card SHALL link to the dashboard (the title is the link, stretched over the thumbnail and the text). The thumbnail SHALL be the `LayoutThumbnail` of "Layout thumbnail": 16:10, the layout drawn as a schematic, no title, query or data, hidden from assistive technology. On hover and on keyboard focus the card SHALL behave as "One hover language for cards" says, and with a mouse its thumbnail SHALL tilt as "Dashboard card tilt" says; the card SHALL NOT lift. The card's ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover) and SHALL be a sibling of the link, not inside it. The list endpoint SHALL return each dashboard's `layout` and `widgetCount`. Rename and Delete dashboard in a card's ⋯ menu SHALL be present only for the roles that may use them (`editor`, `admin`) and, when the row carries `level`, only when it is `edit` or `manage`; a row with no `level` (an older server) follows the role alone. Duplicate follows the role alone: a person who has `use` on the source and the editor role may duplicate a dashboard they only `view`, which creates their own new dashboard from data they can already see. A page with no dashboards SHALL show the `EmptyState` of "Empty pages": for an editor and an admin "Build your first dashboard" with a primary New dashboard button, or, with no source, "Add your data" with a button to Sources.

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

#### Scenario: A card with a match line

- **GIVEN** a search for "revenue"
- **WHEN** a dashboard "Sales pipeline" has a KPI card titled "Revenue" and a line chart titled "Revenue by month"
- **THEN** the card shows the name row, the meta line "Sales CRM · 4 widgets · Updated 1 h ago" and under it, in `label` and `text-default`, "KPI: Revenue · Line chart: Revenue by month"

### Requirement: List page layout

The list pages Dashboards, Sources and Monitoring SHALL be laid out in these rows, top to bottom, from `layout-page-inset` at the left, at most `layout-max-page` wide and not centred ("Page inset"):

1. The top bar (`AppNav`).
2. The tab bar, only on a page that has sub-pages (Monitoring: Alerts | Reports). It SHALL sit directly under the top bar and use the design-system `Tabs`, 48 px high, and hold the tab's main action at its right ("The tab bar"); its bottom line SHALL span the block of "A tabbed page is one block", not the window, and its first tab's text SHALL be on the text line of the page.
3. The toolbar row, the first row of the content, only on a page or tab that has filters (the Activity tab), on Dashboards (search and Source at the left, the count and Sort at the right: `dashboards-toolbar`) or, on Sources, the action "Add source" for an admin, and only when the list has at least one item: at its left the filters (Activity: on the left, above the table), at its right the action of Sources ("Add source", at the right edge of the card grid; Sources has no tab bar). Filters are not an action, so they do not move to the tab bar, and "Add source" is not in `AppNav`. A tab of Monitoring or Settings has no toolbar row for its action: that action is in the tab bar ("The tab bar"). Dashboards has no action ("New dashboard" is a global action of the top bar) and the Alerts tab has none (alerts start from a widget); the Alerts tab has no toolbar row.
4. The content: the list, the form or the empty state. With an empty list there SHALL be no toolbar row, the tab bar SHALL show no action, and the action SHALL be in the empty state only, nowhere else on the page.

None of these pages SHALL show a visible page title, empty or not. Each SHALL keep one `h1`, visually hidden (in the accessibility tree, not drawn), that takes focus after a navigation as "Page header" says: "Dashboards", "Sources" and "Monitoring". The current item of the top bar tells where the person is. "New dashboard" stays in the top bar as a global action.

From the top bar, or from the tab bar where there is one, to the first row SHALL be `space-7` (32 px) when the page or tab shows a list or an intro text and `space-8` (48 px) when it shows an empty state. An intro text of a tab (Webhooks, Access tokens) stays as a block above the table, as the first row, with the table `space-4` under it. From the toolbar row to the list SHALL be `space-6` (24 px) on every list page (Dashboards, Sources, the Activity tab): at 16 px the search field's border runs into the thumbnails' borders.

Settings SHALL use the top bar and the tab bar of these rows in the same way, with no visible page title and the visually hidden `h1` "Settings" ("Settings tabs"). The content of each Settings tab is as its own requirement says; this requirement gives it no toolbar row for an action (the Activity tab's filters excepted). The dashboard page and View data keep their header (the link to the parent, the name, the meta row and the actions): it is content, not a page title.

#### Scenario: Sources with sources, for an admin

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** no page title is drawn, the page starts 40 px from the left edge and is not centred, `getByRole("heading", { level: 1 })` is "Sources" and is visually hidden, the toolbar row is 32 px under the top bar with "Add source" at its right, at the right edge of the card grid, and the grid of cards starts 24 px under the toolbar row

#### Scenario: Sources for an editor

- **GIVEN** an editor and two sources
- **WHEN** `#/sources` is shown
- **THEN** there is no toolbar row and the grid of cards starts 32 px under the top bar

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with three dashboards
- **THEN** no page title is drawn, the toolbar row is 32 px under the top bar, the first row of cards is 24 px under the toolbar row, and New dashboard is in the top bar only

#### Scenario: An empty Reports tab

- **GIVEN** the caller sees no report
- **WHEN** `#/alerts/reports` is shown
- **THEN** there is no toolbar row, the tab bar shows no action, the empty state is 48 px under the tab bar, and "New report" is on the page exactly once, in the empty state

#### Scenario: Reports with a report

- **GIVEN** the caller sees one report
- **WHEN** `#/alerts/reports` is shown
- **THEN** there is no toolbar row, "New report" is at the right of the tab bar, the table starts 32 px under the tab bar, and "New report" is on the page exactly once

#### Scenario: The Alerts tab has no action

- **GIVEN** the caller sees two alerts
- **WHEN** `#/alerts` is shown
- **THEN** there is no toolbar row, the tab bar shows no action and no button is outside the rows, and the table starts 32 px under the tab bar

#### Scenario: The tab bar

- **WHEN** `#/alerts` is shown in a 1920 px window
- **THEN** the tab bar is directly under the top bar, its bottom line is as wide as the table's block (at most 1200 px) and not 1920 px, and the text of the "Alerts" tab is 40 px from the left edge of the window

#### Scenario: Focus after a navigation

- **WHEN** the person follows the Monitoring item of the top bar
- **THEN** the visually hidden `h1` "Monitoring" has focus

#### Scenario: Settings is unchanged

- **WHEN** an admin opens `#/settings/general`
- **THEN** the content of the tab is as before, with no action in the tab bar; no title "Settings" is drawn, `getByRole("heading", { level: 1 })` is "Settings" and is visually hidden, and the tabs are in the tab bar under the top bar
