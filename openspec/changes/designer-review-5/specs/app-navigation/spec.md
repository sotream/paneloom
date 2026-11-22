## MODIFIED Requirements

### Requirement: Empty pages

An empty Dashboards or Sources page SHALL show an `EmptyState` under the page header. It SHALL have:

- a 48 px tile (`surface-sunken`, `radius-widget`) holding a 24 px `icon-muted` icon: `layout-grid` for Dashboards, and `database` for the Dashboards page of an editor with no source. The admin's first-run Sources page has no tile, see "The empty Sources page";
- 16 px below the tile, the heading in `heading` (16/24, weight 500; pending the token export);
- 4 px under the heading, one line in `body` and `text-muted`;
- 16 px below those, the action buttons.

The state SHALL be at most 440 px wide, at the left of the page, `space-8` under the header.

For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin. With no source:

- an admin SHALL read "Add your data", with the Sources text of "The empty Sources page" ("Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database.") and a primary "Add your data" button to `#/sources`;
- an editor who is not an admin SHALL see the `database` tile, "No data yet" and "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." with no button, because only an admin can add a source.

A person who cannot act SHALL see the heading and a line and no button. On Dashboards a viewer sees the `layout-grid` tile, "No dashboards yet" and "Dashboards your team creates will appear here.". On Sources a person who is not an admin sees the `database` tile, "No sources yet" and only the first sentence, "Ask an admin to connect a database or upload a CSV file." ("The empty Sources page").

The design-system `EmptyState` SHALL keep one shape (an optional `icon`, `heading`, the line, optional `actions`), with no `page` prop. Each drawn variant SHALL be a story in light and dark: `Dashboards no data`, `Dashboards viewer`, `Sources no access`.

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows the `layout-grid` tile, "Build your first dashboard", the line and a primary "New dashboard" button

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** the `layout-grid` tile, the heading "No dashboards yet", the line "Dashboards your team creates will appear here." and no button show

#### Scenario: An admin with no source

- **WHEN** an admin opens an empty Dashboards page and there is no source
- **THEN** the heading "Add your data", the line "Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database." and a primary "Add your data" button to `#/sources` show

#### Scenario: An editor with no source

- **WHEN** an editor who is not an admin opens an empty Dashboards page and there is no source
- **THEN** the `database` tile, the heading "No data yet", the line "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." and no button show

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state starts at the page's left edge and is at most 440 px wide

### Requirement: Account menu

The account menu SHALL be a menu button 28 px high (`size-control-s`). It SHALL have `space-1` padding at its sides and `space-1` between its parts, and it SHALL show:

- the person's initial in a 24 px circle on `surface-sunken`: the first letter of the name, upper case, in `control` and `text-muted`;
- a 16 px chevron-down.

The button's accessible name SHALL be "Account menu", with a tooltip that gives the name. The menu SHALL show the name, the role, in token mode the line "Signed in with an access token", then Settings and Sign out as menu items (no framed button). With a cookie session, Sign out SHALL send `POST /auth/logout` with the session's CSRF value in `x-paneloom-csrf` and then load `/`; it SHALL NOT navigate to or link to `/auth/logout`. In token mode it SHALL remove the stored token and make no request. It SHALL NOT use "static token" as a name. It SHALL open with Enter, Space or ArrowDown, move with the arrow keys, Home and End, close with Escape and return focus to its button.

#### Scenario: The initial

- **WHEN** the signed-in label is "Ariel"
- **THEN** the button shows "A", is named "Account menu" and its tooltip says "Ariel"

#### Scenario: The size

- **WHEN** the bar is measured in light and dark at 1440 and 320 px
- **THEN** the account button is 28 px high and its circle is 24 px

#### Scenario: Sign out

- **WHEN** the person chooses Sign out
- **THEN** they are signed out: with a cookie session the app sends one `POST /auth/logout` carrying `x-paneloom-csrf` (see `oidc-login`, "Sign-out is POST only"), sends no `GET` to `/auth/logout`, then loads `/` and shows the sign-in screen; in token mode the stored token is removed, the sign-in screen shows, and no request goes to `/auth/logout`

#### Scenario: Escape

- **WHEN** the menu is open and the person presses Escape
- **THEN** the menu closes and the button has focus

### Requirement: Relative time

A time shown as "ago" SHALL be written by one function, from the person's local time zone. This covers:

- a dashboard's update time;
- a source's "Uploaded" and "Connected";
- a version;
- a History entry;
- an alert's check time ("checked 4 min ago").

The function SHALL write:

- under 1 minute: "just now";
- under 1 hour: "<n> min ago" (n whole minutes, 1 to 59);
- at least 1 hour and on the same calendar day: "<n> h ago" (n whole hours);
- on the day before: "Yesterday". The boundary is midnight in the person's zone, not 24 hours: 2 hours before can already be "Yesterday";
- 2 to 7 calendar days before: "<n> days ago";
- earlier: a date as "Nov 12" (the English month abbreviation and the day, without a leading zero). The year is added, "Nov 12, 2025", when it is not the current year.

A time in the future (a clock that differs from the server's) SHALL read "just now". The full date and time SHALL stay in the `title` of the element where it already is.

The design system's examples of such a time (doc comments, stories and tests) SHALL use these words: "Updated just now" and "2 days ago", never "Updated now" or "2 d ago".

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

#### Scenario: Design-system examples

- **WHEN** the `DashboardCard` story and tests show a card updated under a minute ago
- **THEN** its meta line reads "… · Updated just now"
