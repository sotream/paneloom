# app-navigation Specification

## Purpose
TBD - created by archiving change app-navigation. Update Purpose after archive.

## Requirements

### Requirement: Top bar

The top bar SHALL show the brand, the links Dashboards and Sources, a primary New dashboard button on the right for roles `editor` and `admin` on every page, a theme toggle and an account menu. It SHALL NOT show links to Build, Settings or Access. The current section's link SHALL carry `aria-current="page"` and a 2 px `accent-fill` line under it (not a filled pill); Settings SHALL have no line.

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** the bar has Dashboards, Sources, the theme toggle and the account menu, and no New dashboard button

#### Scenario: Active section

- **WHEN** the person is on Sources
- **THEN** a 2 px accent line is under Sources only, and on `#/settings/general` no line shows

#### Scenario: An editor

- **WHEN** an `editor` is signed in
- **THEN** the bar also has the New dashboard button, which goes to `#/dashboards/new`

### Requirement: Account menu

The account menu SHALL be a menu button showing the person's name. It SHALL show the name, the role, in token mode the line "Signed in with an access token", then Settings and Sign out as menu items (no framed button). It SHALL NOT use "static token" as a name. It SHALL open with Enter, Space or ArrowDown, move with the arrow keys, Home and End, close with Escape and return focus to its button.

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

The Dashboards page SHALL list dashboards as cards. A card SHALL show a layout thumbnail, the title, the source name, the widget count and the update time, and SHALL link to the dashboard. The thumbnail SHALL show each widget as a rectangle at its position and size on the 12-column grid with an icon of its type, in neutral grey (the whole thumbnail `surface-sunken` with a 1 px `border-default` outline, the rectangles filled `border-strong`), SHALL carry no title, query or data and SHALL be hidden from assistive technology. On hover the card SHALL take the `border-strong` border and `shadow-popover` and lift 2 px (no lift with reduced motion). The card's ⋯ menu button SHALL show on hover and on focus within the card and SHALL be a sibling of the link, not inside it. The list endpoint SHALL return each dashboard's `layout` and `widgetCount`. A page with no dashboards SHALL say so and, for an editor, offer New dashboard; with no sources it SHALL say "Connect data first" and link to Sources.

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a small rectangle above a wide one in the same proportions as the grid

#### Scenario: No sources

- **WHEN** there are no sources
- **THEN** the empty state says "Connect data first" and its link goes to `#/sources`

#### Scenario: Menu on a card

- **WHEN** keyboard focus reaches a card's ⋯ button
- **THEN** the button is visible, and it is not a descendant of the card's link

#### Scenario: Empty

- **WHEN** there are no dashboards and the person is a `viewer`
- **THEN** the page says there are none and offers no button

### Requirement: Dashboard page header

The dashboard page SHALL have a header with a "‹ Dashboards" link back, the title, a metadata row (source name, widget count, update time) and a ⋯ menu button named "Dashboard actions". The menu SHALL hold, in order, Rename, Duplicate, Copy link, Copy for AI, Version history, a divider and Delete dashboard (danger tone, last). Rename, Duplicate and Delete dashboard SHALL be present for `editor` and `admin` only; an action the role may not use SHALL be absent. Rename SHALL save the new title as a new version of the same dashboard. Duplicate SHALL create a new dashboard with the same source and content, titled "<title> (copy)", and open it. Copy link SHALL copy the dashboard's address. Delete SHALL ask for confirmation as the Dashboards page does today.

#### Scenario: A viewer

- **WHEN** a `viewer` opens the menu
- **THEN** it holds Copy link, Copy for AI and Version history and no Rename, Duplicate, divider or Delete

#### Scenario: Duplicate

- **WHEN** an editor chooses Duplicate on "Shop sales"
- **THEN** a new dashboard "Shop sales (copy)" exists on the same source with the same widgets, and the app opens it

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
