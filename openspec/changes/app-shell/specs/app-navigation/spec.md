## MODIFIED Requirements

### Requirement: Top bar

The top bar SHALL be a `banner` 56 px high (its bottom line included) on `surface-default` with a 1 px `border-default` bottom line and `space-6` at its sides. It SHALL show, in this order, the brand (the static P and the text "Paneloom" in `title`), a 32 px gap, the links Dashboards and Sources, then at the right a primary New dashboard button for roles `editor` and `admin` on every page, the theme toggle and the account menu. It SHALL NOT show links to Build, Settings or Access. Each link SHALL be a `NavItem`: 56 px high, `space-3` at its sides, its label in `body-strong` centred on the bar's centre line (the brand's), `text-muted` and `text-default` on hover and when current, the same weight in every state so a link's width does not change. The current section's link SHALL carry `aria-current="page"` and a 2 px `accent-fill` line on the bar's bottom edge as wide as the link (not a filled pill); Settings SHALL have no line.

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** the bar has Dashboards, Sources, the theme toggle and the account menu, and no New dashboard button

#### Scenario: Active section

- **WHEN** the person is on Sources
- **THEN** a 2 px accent line is under Sources only, on the bar's bottom edge, and on `#/settings/general` no line shows

#### Scenario: An editor

- **WHEN** an `editor` is signed in
- **THEN** the bar also has the New dashboard button, which goes to `#/dashboards/new`

#### Scenario: A link does not change width

- **WHEN** the pointer enters a link, and when the link becomes current
- **THEN** the link's width is the same in the default, hover and current states

#### Scenario: One line

- **WHEN** the person goes from Dashboards to Sources
- **THEN** exactly one line shows at any moment, and it moves as "Page transitions" says

### Requirement: Account menu

The account menu SHALL be a menu button that shows the person's initial in a 24 px circle on `surface-sunken` (the first letter of the name, upper case, in `control` and `text-muted`) and a chevron-down, with the accessible name "Account menu" and a tooltip with the name. The menu SHALL show the name, the role, in token mode the line "Signed in with an access token", then Settings and Sign out as menu items (no framed button). It SHALL NOT use "static token" as a name. It SHALL open with Enter, Space or ArrowDown, move with the arrow keys, Home and End, close with Escape and return focus to its button.

#### Scenario: The initial

- **WHEN** the signed-in label is "Ariel"
- **THEN** the button shows "A", is named "Account menu" and its tooltip says "Ariel"

#### Scenario: Sign out

- **WHEN** the person chooses Sign out
- **THEN** they are signed out as the Sign out button does today (a cookie session goes to `/auth/logout`)

#### Scenario: Escape

- **WHEN** the menu is open and the person presses Escape
- **THEN** the menu closes and the button has focus

### Requirement: Dashboards page

The Dashboards page SHALL show a page header (top level, title "Dashboards", no page action) and, `space-6` under it, a grid of dashboard cards (the grid of "Page frame and grid"). A card SHALL be its layout thumbnail with no frame around it, and under it, `space-3` below, a name row 28 px high with the title in `title` (one line, an ellipsis when it is long) and, at the right, the ⋯ menu button, then one meta line in `label` and `text-subtle`: the source's name, the widget count and the update time ("Shop orders · 4 widgets · Updated 1 h ago"); a dashboard with no widget says "No widgets yet" in place of the count. The card SHALL link to the dashboard (the title is the link, stretched over the thumbnail and the text). The thumbnail SHALL be the `LayoutThumbnail` of "Layout thumbnail": 16:10, the layout drawn as a schematic, no title, query or data, hidden from assistive technology. On hover the thumbnail SHALL take the `border-strong` border and `shadow-popover` and the card SHALL lift 2 px (no lift with reduced motion). On keyboard focus (`:focus-visible`) the thumbnail SHALL show `focus-ring-canvas`. The card's ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover) and SHALL be a sibling of the link, not inside it. The list endpoint SHALL return each dashboard's `layout` and `widgetCount`. A page with no dashboards SHALL show the `EmptyState` of "Empty pages": for an editor and an admin "Build your first dashboard" with a primary New dashboard button, or, with no source, "Add your data" with a button to Sources.

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a KPI cell above a wide line-chart cell in the same proportions as the grid, and the card has no border of its own

#### Scenario: The meta line

- **WHEN** a dashboard "Sales pipeline" on the source "Sales CRM" has 4 widgets and was updated an hour ago
- **THEN** the card shows "Sales pipeline" and the one line "Sales CRM · 4 widgets · Updated 1 h ago"

#### Scenario: Hover and focus

- **WHEN** the pointer is over a card, and when a card's link has keyboard focus
- **THEN** the thumbnail has `border-strong` and `shadow-popover` (and the card lifts 2 px) on hover, and `focus-ring-canvas` on focus, and the ⋯ button is visible in both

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

#### Scenario: Empty for a viewer

- **WHEN** there are no dashboards and the person is a `viewer`
- **THEN** the page says there are none and offers no button

### Requirement: Dashboard page header

The dashboard page SHALL have the nested page header of "Page header": a link back above the title (the `chevron-left` icon and "Dashboards", `control` and `text-muted`), the title, a ⋯ menu button named "Dashboard actions" at the right of the title, and under it the meta row (source name, widget count, update time) in `label` and `text-subtle`. The menu SHALL hold, in order, Rename, Duplicate, Copy link, Copy for AI, Version history, a divider and Delete dashboard (danger tone, last). Rename, Duplicate and Delete dashboard SHALL be present for `editor` and `admin` only; an action the role may not use SHALL be absent. Rename SHALL save the new title as a new version of the same dashboard. Duplicate SHALL create a new dashboard with the same source and content, titled "<title> (copy)", and open it. Copy link SHALL copy the dashboard's address. Delete SHALL ask for confirmation as the Dashboards page does today.

#### Scenario: A viewer

- **WHEN** a `viewer` opens the menu
- **THEN** it holds Copy link, Copy for AI and Version history and no Rename, Duplicate, divider or Delete

#### Scenario: Duplicate

- **WHEN** an editor chooses Duplicate on "Shop sales"
- **THEN** a new dashboard "Shop sales (copy)" exists on the same source with the same widgets, and the app opens it

#### Scenario: The header's rows

- **WHEN** the dashboard "Sales overview" is open
- **THEN** the header shows, top to bottom, the link "Dashboards" with a chevron, the title with the ⋯ button at its right, and "Sales CRM · 7 widgets · Updated now"

## ADDED Requirements

### Requirement: Page header

Every page SHALL start with a page header whose title is the page's `h1`, set in the `page-title` style (24/32 px, weight 500, letter spacing -1%; the token is pending the token export, see `theme-tokens`). At the top level it SHALL show the title and, at the right on the same line, at most one page action as a secondary button with a leading icon (Sources: "Add source", for an admin; Dashboards and Settings have none). A nested page (the dashboard page and View data) SHALL show a link to its parent above the title (the `chevron-left` icon and the parent's name, 2 px apart, `control` and `text-muted`), the title row with the ⋯ menu button (28 px) at its right, and under the title a meta row in `label` and `text-subtle`, 4 px between the rows. The ⋯ button SHALL be drawn only when the page has actions. After a navigation the `h1` SHALL still take focus and the link to the parent SHALL go to the parent's route.

#### Scenario: A top-level page

- **WHEN** an admin opens Sources with at least one source
- **THEN** the header is the title "Sources" in `page-title` and the button "Add source" at its right

#### Scenario: A nested page

- **WHEN** a person opens View data of a source
- **THEN** the header has the link "Sources" with a chevron, the title (the source's name) and a meta row, and no ⋯ button because the page has no action

#### Scenario: Focus

- **WHEN** the person follows the link "Dashboards" of a dashboard page
- **THEN** the Dashboards page's `h1` has focus

### Requirement: Layout thumbnail

The `LayoutThumbnail` SHALL be a 16:10 frame (384 × 240 at three columns in a 1200 page) on `surface-sunken` with a 1 px `border-default` and `radius-widget`, hidden from assistive technology, with no text and no data. It SHALL draw the dashboard's layout as a schematic: each widget as a cell at its place on the 12-column grid with a 4 px gap, in the glyph of its component: `KpiCard` a label bar and a value bar, `LineChart` a polyline, `BarChart` horizontal bars that shorten downwards, `DataTable` a header bar and row bars; cells SHALL be `surface-default` with `border-default` and `radius-control`, bars and lines `border-strong`. A `Filter` widget SHALL NOT be drawn. The drawing SHALL fill the frame's inner area: its rows are scaled to the height, with a floor of three rows' worth, and a layout taller than that is scaled down to fit. The `empty` variant, for a dashboard with no widget, SHALL draw dashed `border-strong` outlines of a typical layout at 70% opacity and, centred, a label on `surface-default` with a 1 px `border-default` showing the `layout-grid` icon and "No widgets yet" in `label` and `text-subtle`. The thumbnail SHALL use token variables only.

#### Scenario: A mixed layout

- **WHEN** a layout has two KPI cards in the first row, a line chart and a bar chart in the second
- **THEN** the thumbnail shows two KPI glyph cells above a line-chart cell and a bar-chart cell, the cells in the grid's proportions

#### Scenario: One row

- **WHEN** a layout is a single row of three KPI cards
- **THEN** the cells are drawn at the top at the height of one row of a three-row layout, not stretched to the frame

#### Scenario: No widget

- **WHEN** a dashboard has no widget
- **THEN** the thumbnail is the dashed variant with the label "No widgets yet" and nothing else

#### Scenario: A filter

- **WHEN** a layout holds a `Filter` widget
- **THEN** no cell is drawn for it

### Requirement: Empty pages

An empty Dashboards or Sources page SHALL show an `EmptyState` under the page header: a 48 px tile (`surface-sunken`, `radius-widget`, a 24 px `icon-muted` icon: `layout-grid` for Dashboards, `database` for Sources), 16 px below it the heading in `heading` (16/24, weight 500; pending the token export), 4 px under it one line in `body` and `text-muted`, and 16 px below those the action buttons; it SHALL be at most 440 px wide, at the left of the page, `space-8` under the header. For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin; with no source it SHALL read "Add your data" with the Sources text of "The empty Sources page" and a primary "Add your data" button to `#/sources`. A person who cannot act SHALL see the heading and a line and no button.

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows the tile, "Build your first dashboard", the line and a primary "New dashboard" button

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** the heading and a line show and there is no button

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state starts at the page's left edge and is at most 440 px wide
