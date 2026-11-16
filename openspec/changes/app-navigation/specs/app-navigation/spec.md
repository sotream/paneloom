## ADDED Requirements

### Requirement: Top bar

The top bar SHALL show the brand, the links Dashboards and Sources, a New dashboard button for roles `editor` and `admin`, a theme toggle and an account menu. It SHALL NOT show links to Build, Settings or Access. The current section's link SHALL carry `aria-current="page"`.

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** the bar has Dashboards, Sources, the theme toggle and the account menu, and no New dashboard button

#### Scenario: An editor

- **WHEN** an `editor` is signed in
- **THEN** the bar also has the New dashboard button, which goes to `#/dashboards/new`

### Requirement: Account menu

The account menu SHALL be a menu button showing the person's label. It SHALL hold Settings and Sign out. It SHALL open with Enter, Space or ArrowDown, move with the arrow keys, Home and End, close with Escape and return focus to its button.

#### Scenario: Sign out

- **WHEN** the person chooses Sign out
- **THEN** they are signed out as the Sign out button does today (a cookie session goes to `/auth/logout`)

#### Scenario: Escape

- **WHEN** the menu is open and the person presses Escape
- **THEN** the menu closes and the button has focus

### Requirement: Theme toggle

The theme toggle SHALL switch between the light and the dark theme, name its action ("Switch to dark theme" or "Switch to light theme") and keep the choice in the browser. With no stored choice the theme SHALL follow `prefers-color-scheme`. A browser that blocks storage SHALL still switch the theme for the page's life.

#### Scenario: First visit

- **WHEN** a browser prefers dark and has no stored choice
- **THEN** the app is dark and the toggle offers "Switch to light theme"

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

The Dashboards page SHALL list dashboards as cards. A card SHALL show a layout thumbnail, the title, the source name and the update time, and SHALL be one link to the dashboard. The thumbnail SHALL show each widget as a rectangle at its grid position and size, SHALL carry no title, query or data and SHALL be hidden from assistive technology. A page with no dashboards SHALL say so and, for an editor, offer New dashboard.

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a small rectangle above a wide one in the same proportions as the grid

#### Scenario: Empty

- **WHEN** there are no dashboards and the person is a `viewer`
- **THEN** the page says there are none and offers no button

### Requirement: Dashboard page header

The dashboard page SHALL have a header with the title, the source name and a ⋯ menu button named "Dashboard actions". The menu SHALL hold Copy for AI, Version history and, for `editor` and `admin`, Delete. An action the role may not use SHALL be absent. Delete SHALL ask for confirmation as the Dashboards page does today.

#### Scenario: A viewer

- **WHEN** a `viewer` opens the menu
- **THEN** it holds Copy for AI and Version history and no Delete

### Requirement: Widget header icon order

The widget header SHALL show the icons that change the view of the widget first, then a divider, then the inspector icons. The divider SHALL be shown only when both groups are present. Keyboard order SHALL follow the visual order.

#### Scenario: A chart

- **WHEN** a line chart's header is shown to an editor
- **THEN** the order is Show as table, a divider, Show query, Edit

#### Scenario: A KPI card

- **WHEN** a KPI card's header is shown
- **THEN** it has Show query and Edit and no divider
