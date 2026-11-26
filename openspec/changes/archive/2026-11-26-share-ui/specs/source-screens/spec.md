## MODIFIED Requirements

### Requirement: A source card

Each source SHALL be a card with `surface-default`, a 1 px `border-default`, `radius-widget`, `space-5` padding and `space-4` between its rows, at least 200 px high. Its top row SHALL show a 32 px type tile (`surface-sunken`, `radius-control`, a 16 px `icon-muted` icon of the source's type: `file-text` for a CSV, `database` for PostgreSQL) in place of a text badge, and at the right the ⋯ menu button, visible on hover and on focus within the card (always where there is no hover). The tile's icon and the type's label ("CSV", "PostgreSQL") SHALL come from one map from the source type, so that a new type is one entry. Under the row it SHALL show the name in `title` (one line, an ellipsis) and two lines in `label` and `text-subtle`: for a CSV "CSV · <rows> rows · <columns> columns · <currency>" (thousands separated by a comma; the currency segment only when one is set) and for a database "<type> · <currency>" with no table count; then "Uploaded <time>" for a CSV or "Connected <time>" for a database, followed by " · Used in <n> dashboards" ("Used in 1 dashboard"; "Not used yet" for none), the count being the source's `dashboardCount` from `GET /api/v1/sources` (the number of dashboards whose `sourceId` is the source's, however many there are); the page makes no request to `GET /api/v1/dashboards`. On hover and on keyboard focus the card SHALL behave as "One hover language for cards" of `app-navigation` says (`border-strong` and `shadow-popover` on hover, `focus-ring-canvas` on focus), and it SHALL NOT tilt. The name SHALL be a link to `#/sources/<id>` with the accessible name "View data of <name>", stretched over the card so that a click anywhere that is not a control opens View data; there SHALL be no separate "View data" link. The ⋯ menu SHALL be present for an admin only, named "Actions for <name>", and hold, in order, "Currency…", "Replace file" (a CSV only), "Access…" (only for a person's session, `GET /session` `actor.kind` `user`: the access screens do not appear in `token` mode), a divider and "Delete source" (danger tone). "Access…" SHALL open the source access dialog of `access-screens`. <time> SHALL be written as "Relative time" of `app-navigation` says. A warning of the connection (`role_can_create`) SHALL stay in the card as a `warning` Notice under the meta lines. The card SHALL carry no Create dashboard button of its own except as "Create dashboard from a source" says.

#### Scenario: A CSV card

- **GIVEN** a CSV source "Shop orders" with 3808 rows, 15 columns, currency UAH, uploaded today, used by 2 dashboards
- **THEN** the card shows the file tile, "Shop orders", "CSV · 3,808 rows · 15 columns · UAH" and "Uploaded now · Used in 2 dashboards"

#### Scenario: A database card

- **GIVEN** a PostgreSQL source "Sales CRM", currency USD, connected 3 days ago, used by 1 dashboard
- **THEN** the card shows the database tile, "PostgreSQL · USD" and "Connected 3 days ago · Used in 1 dashboard", and no table count

#### Scenario: More than a page of dashboards

- **GIVEN** a source whose `dashboardCount` is 201
- **THEN** its second line ends with "Used in 201 dashboards"

#### Scenario: Not used

- **GIVEN** a source no dashboard uses
- **THEN** its second line ends with "Not used yet"

#### Scenario: A click

- **WHEN** the person clicks the card outside its buttons
- **THEN** the app goes to `#/sources/<id>`; clicking the ⋯ or Create dashboard does not

#### Scenario: The menu

- **WHEN** an admin signed in with OIDC opens "Actions for Shop orders" of a CSV source
- **THEN** it holds Currency…, Replace file, Access…, a divider and Delete source; for a PostgreSQL source it holds Currency…, Access…, a divider and Delete source (Figma 589:21670 light, 589:21841 dark); a non-admin has no ⋯

#### Scenario: Token mode

- **WHEN** the static token (`admin`) opens the menu of a PostgreSQL source
- **THEN** it holds Currency…, a divider and Delete source, and no Access…

#### Scenario: A new type

- **WHEN** the type map gets one more entry
- **THEN** a source of that type shows its tile and label without another change to the card

#### Scenario: Hover

- **WHEN** the pointer is over a source card
- **THEN** the card has `border-strong` and `shadow-popover`, and no transform
