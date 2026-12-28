## MODIFIED Requirements

### Requirement: Dashboards page

The Dashboards page SHALL follow "List page layout": no visible title, the visually hidden `h1` "Dashboards", the toolbar row of `dashboards-toolbar` (drawn only with at least one dashboard), and `space-6` under it the grid of dashboard cards of "Page frame and grid". Each card SHALL be that of "Dashboard card frame" and SHALL link to its dashboard. The card SHALL NOT lift. With no dashboards the page SHALL show "The Dashboards page with no dashboards".

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a KPI cell above a wide line-chart cell in the same proportions as the grid, inside the card's frame

#### Scenario: The meta line

- **WHEN** a dashboard "Sales pipeline" on the source "Sales CRM" has 4 widgets and was updated an hour ago
- **THEN** the card shows "Sales pipeline" with "1 h ago" at its right, and under it "Sales CRM" with "4 widgets" at its right, and no visible "Updated"

#### Scenario: A restricted dashboard (Figma 593:22146 light, 593:22321 dark)

- **WHEN** the row of "Sales pipeline" has `restricted: true`
- **THEN** a lock follows the name, its tooltip and accessible name are "Restricted", no visible text says "Restricted", and an open dashboard's card has no lock

#### Scenario: Hover and focus

- **WHEN** the pointer is over a card, and when a card's link has keyboard focus
- **THEN** the card has `border-strong` and `shadow-popover` on hover, and `focus-ring-canvas` on focus, and the ⋯ button is visible in both; the card does not move up

#### Scenario: Menu on a card

- **WHEN** keyboard focus reaches a card's ⋯ button
- **THEN** the button is visible, and it is not a descendant of the card's link

#### Scenario: An empty dashboard

- **WHEN** a dashboard has no widget
- **THEN** its thumbnail is the dashed `empty` variant with "No widgets yet" and its second line has the source's name and nothing at the right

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
- **THEN** under the card's second line stands, in `label` and `text-default`, "KPI: Revenue · Line chart: Revenue by month"

### Requirement: Layout thumbnail

The `LayoutThumbnail` SHALL be a 16:10 frame as wide as its container, on `surface-sunken` with a 1 px `border-default` and `radius-widget`, hidden from assistive technology, with no text and no data, using token variables only. It SHALL draw the dashboard's layout as a schematic by "Layout thumbnail glyphs", "Layout thumbnail rows and scale", "Layout thumbnail of a large dashboard" and, with no widget, "Layout thumbnail empty variant".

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

#### Scenario: A Filter row leaves no band

- **WHEN** a layout has a `Filter` alone in row 0, two KPI cards in row 1 and a line chart, a bar chart and a table below
- **THEN** the first drawn cell starts at the top inset, the rows below it are not lower because of the Filter's row, and no empty band is left

#### Scenario: Any empty row closes

- **WHEN** no drawn widget covers row 3 of a layout with widgets above and below it
- **THEN** row 3 is dropped, the cells below it move up and the drawing has no gap there

#### Scenario: A Filter beside a KPI

- **WHEN** a `Filter` and a KPI card are both in row 0
- **THEN** the KPI cell is drawn in row 0 and the row is not dropped

#### Scenario: A KPI in a roomy cell

- **WHEN** a `KpiCard` cell is 40 px high or more
- **THEN** its label bar and value bar are drawn with 10 px paddings and the value bar ends at least 10 px above the cell's bottom edge

#### Scenario: A KPI in a low cell

- **WHEN** a `KpiCard` cell is at least 28 px and less than 40 px high
- **THEN** the paddings shrink (never below 4 px), label and value are both drawn, and the value bar ends at least 4 px above the cell's bottom edge

#### Scenario: A KPI in a very low cell

- **WHEN** a `KpiCard` cell is less than 28 px high
- **THEN** only the value bar is drawn, centred vertically, and it ends at least 4 px above the cell's bottom edge

#### Scenario: Every glyph inside its cell

- **WHEN** a layout has a Filter row, one-row KPI cells and many rows
- **THEN** every bar, line point and row of every glyph lies inside its cell and none ends closer than 4 px to the cell's bottom edge

### Requirement: One hover language for cards

`DashboardCard` and `SourceCard` SHALL share one hover language on the whole card: `border-strong` and `shadow-popover` while the pointer is over it, over `--motion-duration-hover` with `--motion-ease-standard`, and `focus-ring-canvas` when the card's link has `:focus-visible`. The ⋯ button SHALL show on hover and focus within, always where there is no hover. The rim of "Dashboard card tilt" is on a `DashboardCard`'s thumbnail and round a whole `SourceCard`. Only that thumbnail tilts.

#### Scenario: A source card hovers like a dashboard card

- **WHEN** the pointer is over a source card, and over a dashboard card
- **THEN** both cards have `border-strong` and `shadow-popover` and show the ⋯ button, and the metallic rim is on the source card and on the dashboard card's thumbnail

#### Scenario: A source card does not tilt

- **WHEN** a mouse moves over a source card
- **THEN** the card has no `transform` and no `--pl-tilt-x` or `--pl-tilt-y`; it may carry `--pl-rim-angle`, which only turns the rim

#### Scenario: Keyboard focus

- **WHEN** the link of a dashboard card, and the link of a source card, take focus with the keyboard
- **THEN** the dashboard card and the source card show `focus-ring-canvas`

### Requirement: Relative time

A time shown as "ago" SHALL be written by one function, from the person's local time zone, in the words of "Relative time words": a dashboard's update time, a source's "Uploaded" and "Connected", a version, a History entry and an alert's check time. The full date and time SHALL stay in the `title` of its element, as "4 Dec 2026, 14:30" ("date-formats"), never by the browser's locale. A dashboard card's `title` puts "Updated " before it.

#### Scenario: Minutes and hours

- **GIVEN** it is 14:30 on 18 Nov
- **WHEN** the times are 14:10, 11:45 and 09:00 on 18 Nov
- **THEN** they read "20 min ago", "2 h ago" and "5 h ago"

#### Scenario: Across midnight

- **GIVEN** it is 00:30 on 18 Nov
- **WHEN** the times are 00:05 and 23:50 on 17 Nov and 22:00 on 17 Nov
- **THEN** they read "25 min ago", "40 min ago" and "Yesterday"

#### Scenario: Days and dates

- **GIVEN** it is 18 Nov 2026
- **WHEN** the times are 16 Nov, 11 Nov, 10 Nov 2026 and 10 Nov 2025
- **THEN** they read "2 days ago", "7 days ago", "10 Nov" and "10 Nov 2025"

#### Scenario: Under a minute

- **WHEN** a time is 0 and 59 seconds before the clock
- **THEN** it reads "just now", so the cards say "Uploaded just now", "just now" (a dashboard) and "Connected just now"

#### Scenario: The future

- **WHEN** a time is 3 minutes after the browser's clock
- **THEN** it reads "just now"

#### Scenario: Design-system examples

- **WHEN** the `DashboardCard` story and tests show a card updated under a minute ago
- **THEN** its time reads "just now"

#### Scenario: The tooltip of an update time

- **GIVEN** it is 4 Dec 2026 and a dashboard card says "1 h ago"
- **WHEN** the person hovers the time and the dashboard was updated at 14:30 local time
- **THEN** the `title` of its `time` element reads "Updated 4 Dec 2026, 14:30", `dateTime` holds the ISO instant and a screen reader reads "Updated 1 h ago"

### Requirement: A dashboard card marks widgets that need editing

With `needsEditing` above 0 (the row's `brokenWidgets`, see `dashboards-api`) `DashboardCard` SHALL show, in place of the widget count, `triangle-alert` at 12 px (`aria-hidden`) and "<needsEditing> of <widgetCount> need editing", icon and text in `status-warning`; a dashboard with one widget says "1 widget needs editing". With 0 or absent the count stays. The warning is text, not a button.

#### Scenario: Two widgets

- **WHEN** a card has `needsEditing` `2` and `widgetCount` `4`
- **THEN** the right of its second line reads "2 of 4 need editing" with the warning icon, and no "4 widgets"

#### Scenario: One widget

- **WHEN** `needsEditing` is `1` with `widgetCount` `31`, and with `widgetCount` `1`
- **THEN** the lines read "1 of 31 needs editing" and "1 widget needs editing"

#### Scenario: Nothing to fix, or not an editor

- **WHEN** `needsEditing` is `0` or absent
- **THEN** the second line has the widget count and no warning

#### Scenario: With a search match

- **WHEN** the card has `needsEditing` `2` and a search match line
- **THEN** the warning is on the second line and the match line is under it

#### Scenario: It goes away

- **WHEN** the widgets are edited to fit or removed and the Dashboards page is shown again
- **THEN** the card has no warning

## ADDED Requirements

### Requirement: Dashboard card frame

A `DashboardCard` SHALL be `surface-default` with a 1 px `border-default`, `radius-widget` and `space-3` padding, holding the `LayoutThumbnail` and, `space-3` below, the text. The grid does not change. The title is the link, stretched over the whole card. Cards of one grid row SHALL be equally high. The frame and the text SHALL NOT move when the thumbnail tilts.

#### Scenario: A match in one card of a row

- **WHEN** a search gives one card of a grid row a match line
- **THEN** every card of that row is as high as that card

### Requirement: Dashboard card text

The text SHALL be two lines, `space-1` apart. Line 1: the name (`title`, one line, ellipsis), the lock if restricted (12 px, `text-subtle`), and at the right the relative update time (`label`, `text-subtle`), never cut. Line 2: the source's name (`label`, `text-muted`), cut in the middle, its full name in a tooltip, and at the right the widget count (`label`, `text-subtle`) or the warning; a dashboard with no widget has nothing there. A match line is a third line.

#### Scenario: A long name and source on a narrow card

- **GIVEN** a card 320 px wide, restricted, with a long name, a source name of 60 characters and 2 of 4 widgets to fix
- **WHEN** it is shown
- **THEN** it has two lines: the lock, the whole time and the whole warning show, the name ends with an ellipsis and the source keeps its start and end

#### Scenario: A click on the time, the lock or the source

- **WHEN** a person clicks the time, the lock or the source name of a card
- **THEN** the dashboard opens, in a new tab with Ctrl, Cmd or the middle button

### Requirement: Dashboard card menu and rename

The ⋯ button SHALL sit at the top right of the thumbnail, `space-2` from its edges, outside the tilting layer: 28 px, `surface-default`, 1 px `border-default`, shown on hover and focus within the card, always on touch, and a sibling of the link. During rename the input SHALL take line 1, with the time and lock hidden, and the card's height SHALL NOT change.

#### Scenario: The menu while the thumbnail tilts

- **WHEN** a mouse moves over a card
- **THEN** the thumbnail leans and the ⋯ button does not move

#### Scenario: Rename keeps the height

- **WHEN** an editor chooses Rename on a restricted card
- **THEN** line 1 is the input alone and the card is as high as before

### Requirement: The Dashboards page with no dashboards

A page with no dashboards SHALL show the `EmptyState` of "Empty pages": for an editor and an admin "Build your first dashboard" with a primary New dashboard button, or, with no source, "Add your data" with a button to Sources.

#### Scenario: An admin with no source

- **WHEN** an admin with no source and no dashboard opens the page
- **THEN** it shows "Add your data" with a button to Sources

### Requirement: Dashboard card data and actions

`GET /api/v1/dashboards` SHALL give each dashboard's `layout` and `widgetCount`. Rename and Delete dashboard in a card's ⋯ menu SHALL be there only for `editor` and `admin` and, when the row has `level`, only with `edit` or `manage`. Duplicate follows the role alone: it makes the person's own dashboard from data they can already see.

#### Scenario: A row without a level

- **WHEN** an editor opens the menu of a card whose row has no `level`
- **THEN** it has Rename and Delete dashboard

### Requirement: Relative time words

The function of "Relative time" SHALL write "just now" under 1 minute and for a time in the future; "<n> min ago" under 1 hour; "<n> h ago" for the same calendar day; "Yesterday" for the day before (the boundary is local midnight); "<n> days ago" for 2 to 7 calendar days; earlier "12 Nov", with the year when it is not this one ("date-formats"). Design-system examples SHALL use these words, never "now" or "2 d ago".

#### Scenario: Two hours across midnight

- **WHEN** it is 00:30 and the time is 22:30
- **THEN** it reads "Yesterday"

### Requirement: Layout thumbnail glyphs

Each widget SHALL be a cell at its place on the 12-column grid, 4 px gaps: `KpiCard` label and value bars, `LineChart` a polyline, `BarChart` bars shortening downwards, `DataTable` header and row bars. Cells are `surface-default`, `border-default`, `radius-control`; bars and lines `border-strong`. Glyphs stay inside their cell, 4 px off its bottom. A low KPI cell first shrinks its paddings (not below 4 px), then keeps only the value bar.

#### Scenario: A table

- **WHEN** a layout holds a `DataTable`
- **THEN** its cell has a header bar and row bars

### Requirement: Layout thumbnail rows and scale

A `Filter` SHALL NOT be drawn. A row that no drawn widget covers closes up: the cells below move up. Up to 12 rows counted after that, the rows are scaled to fill the frame's height inside its inset, with a floor of three rows' height.

#### Scenario: Eleven and twelve rows

- **WHEN** a layout has 11 or 12 covered rows
- **THEN** every cell is whole inside the frame

### Requirement: Layout thumbnail of a large dashboard

With more than 12 covered rows the rows SHALL have the height they have in a 12-row layout, drawn from the top. The drawing runs to the frame's bottom edge with no inset there. A cell the edge crosses is cut, not shortened; a cell wholly below is not drawn. No fade and no count label.

#### Scenario: Twenty-one widgets

- **WHEN** a dashboard with 21 widgets covers more than 12 rows
- **THEN** its top rows are drawn at the 12-row height, the last visible cells are cut by the frame's bottom edge and no cell lies wholly below it

### Requirement: Layout thumbnail empty variant

With no widget the thumbnail SHALL draw dashed `border-strong` outlines of a typical layout at 70% and, centred, a label on `surface-default` with a 1 px `border-default`: the `layout-grid` icon and "No widgets yet" in `label` and `text-subtle`.

#### Scenario: The empty drawing

- **WHEN** a dashboard has no widget
- **THEN** five dashed outlines stand behind the label
