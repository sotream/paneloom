# app-navigation Specification

## Purpose
TBD - created by archiving change app-navigation. Update Purpose after archive.

## Requirements

### Requirement: Top bar

The top bar SHALL be a `banner` 56 px high (its bottom line included) on `surface-default` with a 1 px `border-default` bottom line and `space-6` at its sides. It SHALL show, in this order, the brand (the static P and the text "Paneloom" in `title`), a 32 px gap, the links Dashboards and Sources, then at the right a primary New dashboard button for roles `editor` and `admin` on every page, the theme toggle and the account menu. It SHALL NOT show links to Build, Settings or Access. Each link SHALL be a `NavItem`: 56 px high, `space-3` at its sides, its label in `body-strong` centred on the bar's centre line (the brand's), `text-muted` and `text-default` on hover and when current, the same weight in every state so a link's width does not change. The current section's link SHALL carry `aria-current="page"` and a 2 px `accent-fill` line on the bar's bottom edge as wide as the link (not a filled pill); Settings SHALL have no line. From 640 px to 719 px the New dashboard button SHALL be icon-only (the `plus` icon), with "New dashboard" as its `aria-label` and as its Tooltip; from 720 px it SHALL show its text as before. With the Alerts count at "99+", the bar SHALL NOT overflow the viewport at 640 px and wider.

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

#### Scenario: New dashboard between 640 and 719 px

- **GIVEN** an editor with "99+" on the Alerts item
- **WHEN** the window is 640, 680 or 719 px wide
- **THEN** New dashboard shows only the `plus` icon, its name is "New dashboard" (`aria-label`, and a Tooltip on hover and focus), and the page has no horizontal scroll

#### Scenario: New dashboard from 720 px

- **WHEN** the window is 720 px wide
- **THEN** New dashboard shows the text "New dashboard" and the page has no horizontal scroll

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

### Requirement: Theme toggle

The theme toggle SHALL be an icon button between New dashboard and the account menu, showing a moon in the light theme and a sun in the dark theme, with a tooltip and an `aria-label` that name its action ("Switch to dark theme" or "Switch to light theme"). Pressing it SHALL store Light or Dark in the browser. Until it is pressed the theme SHALL follow `prefers-color-scheme`. Settings -> General SHALL offer System, Light and Dark. A browser that blocks storage SHALL still switch the theme for the page's life.

#### Scenario: First visit

- **WHEN** a browser prefers dark and has no stored choice
- **THEN** the app is dark and the toggle offers "Switch to light theme"

#### Scenario: Back to System

- **WHEN** the person chose Dark with the toggle and then selects System in Settings -> General
- **THEN** the stored choice is cleared and the theme follows `prefers-color-scheme` again

#### Scenario: Storage blocked

- **WHEN** reading or writing storage throws
- **THEN** the toggle still works and nothing is shown as an error

### Requirement: Routes and old links

The app SHALL serve `#/dashboards`, `#/dashboards/new`, `#/dashboards/<id>`, `#/sources`, `#/sources/<id>` and `#/settings/<tab>` with the tabs `general`, `data-privacy` and `access-tokens`. `#/build`, `#/build/<id>`, `#/access` and `#/settings` SHALL redirect, replacing the history entry, to `#/dashboards/new`, `#/dashboards/<id>`, `#/settings/access-tokens` and `#/settings/general`.

#### Scenario: An old dashboard link

- **WHEN** the app opens `#/build/abc`
- **THEN** the address becomes `#/dashboards/abc` and that dashboard shows, and Back does not return to `#/build/abc`

#### Scenario: A tab the role may not see

- **WHEN** a non-admin opens `#/settings/access-tokens`
- **THEN** the app shows the not-found screen

### Requirement: Settings tabs

Settings SHALL be one screen with the tabs General, Data & privacy and Access tokens, using the design-system tabs pattern (arrow keys between tabs, one tab stop). The Access tokens tab SHALL be present for `admin` only and hold what the Access screen holds. The active tab SHALL be in the hash.

#### Scenario: Switching tabs

- **WHEN** an admin selects Access tokens
- **THEN** the address is `#/settings/access-tokens` and a reload shows the same tab

### Requirement: Dashboards page

The Dashboards page SHALL show a page header (top level, title "Dashboards", no page action) and, `space-6` under it, a grid of dashboard cards (the grid of "Page frame and grid"). A card SHALL be its layout thumbnail with no frame around it, and under it, `space-3` below, a name row 28 px high with the title in `title` (one line, an ellipsis when it is long) and, at the right, the ⋯ menu button, then one meta line in `label` and `text-subtle`: the source's name, the widget count and the update time ("Shop orders · 4 widgets · Updated 1 h ago"); a dashboard with no widget says "No widgets yet" in place of the count. The card SHALL link to the dashboard (the title is the link, stretched over the thumbnail and the text). The thumbnail SHALL be the `LayoutThumbnail` of "Layout thumbnail": 16:10, the layout drawn as a schematic, no title, query or data, hidden from assistive technology. On hover and on keyboard focus the card SHALL behave as "One hover language for cards" says, and with a mouse its thumbnail SHALL tilt as "Dashboard card tilt" says; the card SHALL NOT lift. The card's ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover) and SHALL be a sibling of the link, not inside it. The list endpoint SHALL return each dashboard's `layout` and `widgetCount`. Rename and Delete dashboard in a card's ⋯ menu SHALL be present only for the roles that may use them (`editor`, `admin`) and, when the row carries `level`, only when it is `edit` or `manage`; a row with no `level` (an older server) follows the role alone. Duplicate follows the role alone: a person who has `use` on the source and the editor role may duplicate a dashboard they only `view`, which creates their own new dashboard from data they can already see. A page with no dashboards SHALL show the `EmptyState` of "Empty pages": for an editor and an admin "Build your first dashboard" with a primary New dashboard button, or, with no source, "Add your data" with a button to Sources.

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a KPI cell above a wide line-chart cell in the same proportions as the grid, and the card has no border of its own

#### Scenario: The meta line

- **WHEN** a dashboard "Sales pipeline" on the source "Sales CRM" has 4 widgets and was updated an hour ago
- **THEN** the card shows "Sales pipeline" and the one line "Sales CRM · 4 widgets · Updated 1 h ago"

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

### Requirement: Widget header icon order

The widget header SHALL show the icons that change the view in place first (Show as table), then a divider, then the icons that open the inspector (Show query, Edit). The divider SHALL be shown only when both groups are present. Keyboard order SHALL follow the visual order.

#### Scenario: A chart

- **WHEN** a line chart's header is shown to an editor
- **THEN** the order is Show as table, a divider, Show query, Edit

#### Scenario: A KPI card

- **WHEN** a KPI card's header is shown
- **THEN** it has Show query and Edit and no divider

### Requirement: Page transitions

On a route change the top bar and the page header SHALL NOT animate. The old content SHALL fade out over `--motion-duration-fast`, the new content SHALL fade in over `--motion-duration-base` with a 4 px rise, and the active-section line SHALL move over `--motion-duration-fast`. A theme switch SHALL cross-fade the page over `--motion-duration-base` using View Transitions where the browser has them, and switch plainly where it does not. With reduced motion the content change SHALL be opacity only over `--motion-duration-fast` (no rise), the line SHALL appear in place and the theme switch SHALL be plain.

#### Scenario: Navigating

- **WHEN** the person goes from Dashboards to Sources
- **THEN** the bar stays mounted, the old list fades out, the Sources content fades in with a 4 px rise and the line moves under Sources

#### Scenario: Reduced motion

- **WHEN** the person prefers reduced motion and navigates
- **THEN** no element moves; the content fades over fast

### Requirement: The dashboard card's menu

The ⋯ menu of a card on the Dashboards page SHALL hold, in order, Rename and Duplicate (for `editor` and `admin` only), Copy link, and for them a divider and Delete dashboard (danger tone, last). Rename SHALL edit the title in place on the card (Enter saves, Escape or leaving the field cancels, focus returns to the title's link) and save a new version with `PUT /api/v1/dashboards/:id` on the version just read; Duplicate SHALL store a copy with `POST /api/v1/dashboards` on the same source, titled "<title> (copy)" (cut to the title limit), and open it. No new route is used; they are the calls of the dashboard page's menu.

#### Scenario: Rename on the card

- **WHEN** an editor chooses Rename on a card, types "Sales" and presses Enter
- **THEN** one `PUT` carries the dashboard with the title "Sales" and the card shows "Sales"

#### Scenario: Duplicate on the card

- **WHEN** an editor chooses Duplicate on the card "CRM overview"
- **THEN** one `POST` stores "CRM overview (copy)" and the new dashboard opens

#### Scenario: A viewer

- **WHEN** a viewer opens the menu of a card
- **THEN** it holds Copy link only

### Requirement: New dashboard is created once

From the click on a New dashboard button (the top bar's, the one of an empty Dashboards page, or a source card's "Create dashboard") until the new dashboard is on screen, the buttons SHALL be disabled with a spinner and `aria-busy="true"`, so that a second click cannot make a second dashboard. The state SHALL end when the dashboard is shown, when its creation failed, or when there is nothing to create (no source, a viewer), and SHALL NOT outlast the page that began it. The spinner SHALL be drawn by the app with design tokens, still with reduced motion, and SHALL NOT be a design-system change.

#### Scenario: A double click

- **WHEN** an editor presses New dashboard twice in quick succession
- **THEN** exactly one `POST /api/v1/dashboards` is sent and the second press finds a disabled button

#### Scenario: The create fails

- **WHEN** the create is refused
- **THEN** the button is enabled again and the page shows the error with "Try again"

### Requirement: The MySQL source type tile

`SOURCE_TYPES` SHALL have a `mysql` entry with the `DatabaseIcon` and the label "MySQL", so that a `SourceCard` of type `mysql` shows the database icon in its tile and `sourceTypeLabel("mysql")` is "MySQL". A type that is not in `SOURCE_TYPES` keeps the database icon and its own name.

#### Scenario: A MySQL card

- **WHEN** a `SourceCard` is rendered with `type="mysql"`
- **THEN** its tile holds the database icon and `sourceTypeLabel("mysql")` returns "MySQL"

#### Scenario: An unknown type

- **WHEN** a `SourceCard` is rendered with a type that is not in `SOURCE_TYPES`
- **THEN** it shows the database icon and the type's own name

### Requirement: The Alerts item and tabs count what needs attention

For an `editor` or an `admin`, the app SHALL read three counts of the jobs the person can see: enabled alerts in `triggered`, enabled alerts in `error`, and enabled reports in `error`, each with the list filters (`enabled=true`, `state`) and `limit=100`. The Alerts item of the top bar and of the narrow menu SHALL carry their sum as its `NavItem` count; on the Alerts page the Alerts tab SHALL carry the two alert counts and the Reports tab the report count. Each `countLabel` SHALL be "1 needs attention" or "<n> need attention". The counts SHALL be read when the app opens, every 60 seconds while the document is visible, when the document becomes visible again, and after the person pauses, resumes, deletes or runs a job on the Alerts page; nothing SHALL be requested while the document is hidden. A failed read SHALL keep the last counts. A `viewer` has no Alerts item and the app SHALL NOT request the counts. This replaces the sentence "The nav item's count badge is out of scope and waits for the designer." of `alerts-ui`.

#### Scenario: Alerts and a report

- **WHEN** an editor can see two `triggered` alerts, one `error` alert, one `triggered` alert with `enabled: false`, and one `error` report
- **THEN** the Alerts item shows 4 and its name is "Alerts, 4 need attention"; on the Alerts page the Alerts tab shows 3 and the Reports tab 1

#### Scenario: All OK

- **WHEN** every job the person can see is `ok`, paused, or a report whose last run was partial or skipped
- **THEN** the Alerts item and both tabs have no badge

#### Scenario: Refresh

- **WHEN** the tab is visible for 60 seconds, then hidden for 5 minutes, then visible again
- **THEN** the counts were read at the minute, not while hidden, and again on becoming visible

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** there is no Alerts item and no request for the counts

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

An empty Dashboards or Sources page SHALL show an `EmptyState` under the page header: a 48 px tile (`surface-sunken`, `radius-widget`, a 24 px `icon-muted` icon: `layout-grid` for Dashboards; the Sources page has no tile, see "The empty Sources page"), 16 px below it the heading in `heading` (16/24, weight 500; pending the token export), 4 px under it one line in `body` and `text-muted`, and 16 px below those the action buttons; it SHALL be at most 440 px wide, at the left of the page, `space-8` under the header. For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin; with no source an admin SHALL read "Add your data" with the Sources text of "The empty Sources page" and a primary "Add your data" button to `#/sources`, and an editor who is not an admin SHALL read "No data yet" and "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." with no button (only an admin can add a source). A person who cannot act SHALL see the heading and a line and no button: on Dashboards a viewer reads "No dashboards yet" and "Dashboards your team creates will appear here."; on Sources a person who is not an admin reads "No sources yet" and only the first sentence, "Ask an admin to connect a database or upload a CSV file." ("The empty Sources page").

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows the tile, "Build your first dashboard", the line and a primary "New dashboard" button

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** the heading "No dashboards yet", the line "Dashboards your team creates will appear here." and no button show

#### Scenario: An editor with no source

- **WHEN** an editor who is not an admin opens an empty Dashboards page and there is no source
- **THEN** the heading "No data yet", the line "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." and no button show

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state starts at the page's left edge and is at most 440 px wide

### Requirement: The Menu button shows the attention count

Below 640 px, when the attention count (the sum the Alerts item carries) is above 0, the Menu button SHALL show a dot with no number, drawn as the chat strip's unread dot (8 px circle, `accent-fill`, 2 px `surface-default` ring) centred on the button's top-right corner, `aria-hidden`, and its accessible name SHALL be "Menu, " and the `countLabel` of the Alerts item ("Menu, 3 need attention", "Menu, 1 needs attention"). With a count of 0, or for a role without the Alerts item, the Menu button SHALL be named "Menu" and SHALL have no dot. The Alerts item inside the open menu SHALL keep its `CountBadge`.

#### Scenario: Attention below 640 px

- **WHEN** an editor with a count of 3 uses a 639 px window
- **THEN** the Menu button has the dot, its name is "Menu, 3 need attention", and the open menu's Alerts item shows the badge "3"

#### Scenario: One

- **WHEN** the count is 1
- **THEN** the Menu button's name is "Menu, 1 needs attention"

#### Scenario: Nothing needs attention or a viewer

- **WHEN** the count is 0, or a `viewer` is signed in
- **THEN** the Menu button is named "Menu" and has no dot

### Requirement: Relative time

A time shown as "ago" (a dashboard's update time, a source's "Uploaded" and "Connected", a version and a History entry) SHALL be written by one function, from the person's local time zone: under 1 minute "just now"; under 1 hour "<n> min ago" (n whole minutes, 1 to 59); at least 1 hour and on the same calendar day "<n> h ago" (n whole hours); on the day before "Yesterday" (the boundary is midnight in the person's zone, not 24 hours: 2 hours before can already be "Yesterday"); 2 to 7 calendar days before "<n> days ago"; earlier a date as "Nov 12" (the English month abbreviation and the day, without a leading zero; the year is added, "Nov 12, 2025", when it is not the current year). A time in the future (a clock that differs from the server's) SHALL read "just now". The full date and time SHALL stay in the `title` of the element where it already is.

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
- **THEN** they read "2 days ago", "7 days ago", "Nov 10" and "Nov 10, 2025"

#### Scenario: Under a minute

- **WHEN** a time is 0 and 59 seconds before the clock
- **THEN** it reads "just now", so a card says "Uploaded just now", "Updated just now" and "Connected just now"

#### Scenario: The future

- **WHEN** a time is 3 minutes after the browser's clock
- **THEN** it reads "just now"

### Requirement: One hover language for cards

`DashboardCard` and `SourceCard` SHALL share one hover language. The framed part of the card (the thumbnail of a `DashboardCard`, the whole card of a `SourceCard`) SHALL take the `border-strong` border and `shadow-popover` while the pointer is over the card (the name row and meta line of a `DashboardCard` included), changing over `--motion-duration-hover` with `--motion-ease-standard`; the ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover); and on keyboard focus (`:focus-visible` on the card's link) the framed part SHALL show `focus-ring-canvas`. Only the thumbnail of a `DashboardCard` SHALL tilt; a `SourceCard` SHALL NOT tilt.

#### Scenario: A source card hovers like a dashboard card

- **WHEN** the pointer is over a source card, and over a dashboard card
- **THEN** the source card has `border-strong` and `shadow-popover`, the dashboard card's thumbnail has the same two, and the ⋯ button is visible on both

#### Scenario: A source card does not tilt

- **WHEN** a mouse moves over a source card
- **THEN** the card has no `transform` and no `--pl-tilt-x`, `--pl-tilt-y` or `--pl-rim-angle`

#### Scenario: Keyboard focus

- **WHEN** the link of a dashboard card, and the link of a source card, take focus with the keyboard
- **THEN** the dashboard card's thumbnail and the source card show `focus-ring-canvas`

### Requirement: Dashboard card tilt

With a mouse (a `pointerType` of `mouse`, on a device with `hover: hover`) and without a reduced-motion preference, the thumbnail of a `DashboardCard` SHALL lean toward the pointer by up to 7 degrees at its edge (`rotateX` from the vertical and `rotateY` from the horizontal position of the pointer against the thumbnail, held at the thumbnail's edge when the pointer is on the name row or the meta line) and SHALL grow by 2 % while it leans; the text under the thumbnail SHALL stay still. A metallic rim, a 1.5 px ring that runs round the thumbnail's edge, SHALL fade in on hover and out on leave and SHALL follow the pointer's angle; there SHALL be no glare on the thumbnail's surface, so nothing shines over the data. The rim SHALL be drawn from existing colour tokens only (`text-default` and `surface-default`, mixed; the light end in the dark theme is `text-default`). The tilt SHALL move over `--motion-duration-fast` while the pointer moves and return over `--motion-duration-slow`, the rim SHALL fade over `--motion-duration-base`, all with `--motion-ease-standard`. On touch, and with a reduced-motion preference, the thumbnail SHALL NOT tilt, scale or show the rim and the hover SHALL be the border and shadow of "One hover language for cards" only.

#### Scenario: Leaning toward the pointer

- **WHEN** a mouse is at the top right corner of a card's thumbnail
- **THEN** the lean reaches 7 degrees on both axes, and with the pointer at the centre of the thumbnail the thumbnail does not lean

#### Scenario: The pointer leaves

- **WHEN** the pointer leaves the card
- **THEN** the thumbnail returns to flat and the rim fades out

#### Scenario: The text stays

- **WHEN** the thumbnail leans
- **THEN** the name row and the meta line have no transform

#### Scenario: Touch and reduced motion

- **WHEN** the person uses a touch screen, or has a reduced-motion preference
- **THEN** the thumbnail has no transform and no rim, and the hover shows `border-strong` and `shadow-popover`
