## MODIFIED Requirements

### Requirement: A source card

Each source SHALL be a card with `surface-default`, a 1 px `border-default`, `radius-widget`, `space-5` padding and `space-4` between its rows, at least 200 px high. Its top row SHALL show a 32 px type tile (`surface-sunken`, `radius-control`, a 16 px `icon-muted` icon of the source's type: `file-text` for a CSV, `database` for PostgreSQL) in place of a text badge, and at the right the ⋯ menu button, visible on hover and on focus within the card (always where there is no hover). The tile's icon and the type's label ("CSV", "PostgreSQL") SHALL come from one map from the source type, so that a new type is one entry. Under the row it SHALL show the name in `title` (one line, an ellipsis) and two lines in `label` and `text-subtle`: for a CSV "CSV · <rows> rows · <columns> columns · <currency>" (thousands separated by a comma; the currency segment only when one is set) and for a database "<type> · <currency>" with no table count; then "Uploaded <time>" for a CSV or "Connected <time>" for a database, followed by " · Used in <n> dashboards" ("Used in 1 dashboard"; "Not used yet" for none), the count being the source's `dashboardCount` from `GET /api/v1/sources` (the number of dashboards whose `sourceId` is the source's, however many there are); the page makes no request to `GET /api/v1/dashboards`. While the name is being edited the ⋯ menu button stays visible, as on hover. On hover and on keyboard focus the card SHALL behave as "One hover language for cards" of `app-navigation` says (`border-strong` and `shadow-popover` on hover, `focus-ring-canvas` on focus), and it SHALL NOT tilt. The name SHALL be a link to `#/sources/<id>` with the accessible name "View data of <name>", stretched over the card so that a click anywhere that is not a control opens View data; there SHALL be no separate "View data" link. The ⋯ menu SHALL be present for an admin only, named "Actions for <name>", and hold, in order, "Rename", "Currency…", "Replace file" (a CSV only), "Access…" (only for a person's session, `GET /session` `actor.kind` `user`: the access screens do not appear in `token` mode), a divider and "Delete source" (danger tone). "Rename" SHALL edit the name in place as "Renaming a source in place" says. "Access…" SHALL open the source access dialog of `access-screens`. <time> SHALL be written as "Relative time" of `app-navigation` says. A warning of the connection (`role_can_create`) SHALL stay in the card as a `warning` Notice under the meta lines. The card SHALL carry no Create dashboard button of its own except as "Create dashboard from a source" says.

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
- **THEN** it holds Rename, Currency…, Replace file, Access…, a divider and Delete source; for a PostgreSQL source it holds Rename, Currency…, Access…, a divider and Delete source (Figma 589:21670 light, 589:21841 dark); a non-admin has no ⋯

#### Scenario: Token mode

- **WHEN** the static token (`admin`) opens the menu of a PostgreSQL source
- **THEN** it holds Rename, Currency…, a divider and Delete source, and no Access…

#### Scenario: A new type

- **WHEN** the type map gets one more entry
- **THEN** a source of that type shows its tile and label without another change to the card

#### Scenario: Hover

- **WHEN** the pointer is over a source card
- **THEN** the card has `border-strong` and `shadow-popover`, and no transform

## ADDED Requirements

### Requirement: Renaming a source in place

"Rename" in a source card's ⋯ menu (issue #1080; Figma `SourceCard` `state=renaming`) SHALL turn the name into a text input, as the Rename of a dashboard card does: focused, with the current name selected, the accessible name "Source name", `maxLength` 80, in the place of the name link, so a click in it does not open View data. The ⋯ SHALL stay visible while it has focus.

#### Scenario: Open the input

- **WHEN** an admin chooses "Rename" in the ⋯ menu of the card "sales_Q3"
- **THEN** the name is an input holding "sales_Q3" with all of it selected and focused, the ⋯ is visible, and the card does not open View data on a click in the input

#### Scenario: Not an admin

- **WHEN** an editor or a viewer looks at a source card
- **THEN** it has no ⋯ menu and no Rename

### Requirement: The source name input

The input SHALL be `size-control-s` high with `space-2` padding, a 1 px `border-control`, `radius-control`, `surface-default`, the `title` text style and `focus-ring-surface` when focused, the look of the dashboard card's rename input.

#### Scenario: The input's look

- **WHEN** the input is shown and focused
- **THEN** it is `size-control-s` high with `space-2` padding, a 1 px `border-control`, `radius-control`, `surface-default`, the `title` text style and `focus-ring-surface`, and the card's ⋯ button is visible

### Requirement: Keys of the source name input

Enter SHALL save, and so SHALL leaving the field, once; Escape SHALL cancel and restore the previous name; focus SHALL return to the name link after either. An Enter or Escape that ends an IME composition is neither. An empty, blank or unchanged name (after trimming) SHALL send nothing.

#### Scenario: Enter saves

- **WHEN** the admin types "Sales Q4" and presses Enter
- **THEN** one `PATCH` with `{ name: "Sales Q4" }` is sent, the card shows "Sales Q4" and focus is on its name link

#### Scenario: Leaving the field saves

- **WHEN** the admin changes the text and clicks elsewhere
- **THEN** one `PATCH` is sent (not two) and the card shows the new name

#### Scenario: Escape cancels

- **WHEN** the admin types a new text and presses Escape
- **THEN** no request is sent, the card shows "sales_Q3" and focus is on the name link

#### Scenario: Empty or unchanged

- **WHEN** the admin clears the field, or types spaces, or leaves the same name, and presses Enter
- **THEN** no request is sent and the previous name stays

### Requirement: Saving a source's name

A changed name SHALL be sent as one `PATCH /api/v1/sources/:id` with `{ name }` (trimmed); the input is disabled meanwhile and the card shows the answer's name. A failure keeps the previous name and shows "The name could not be saved. It is unchanged." in an `error` Notice. Names need not be unique; the card never says a name is taken.

#### Scenario: A failed save

- **GIVEN** `PATCH /api/v1/sources/:id` answers 500
- **WHEN** the admin renames the card and presses Enter
- **THEN** the card shows the previous name and the Notice "The name could not be saved. It is unchanged."

#### Scenario: Same name twice

- **GIVEN** a source "Shop orders"
- **WHEN** another is renamed to "Shop orders"
- **THEN** the save succeeds and both cards read "Shop orders"

### Requirement: A new source name shows everywhere

The new name SHALL show wherever the source's name is shown, without a reload: the card and its "View data of <name>" and "Actions for <name>" names, the meta line of a dashboard card, the Source filter of Dashboards, the source select of Ask AI and the text of Copy for AI (`copy-for-ai`). A screen that cached the list of sources SHALL read it again when it is shown.

#### Scenario: Everywhere the name shows

- **GIVEN** a source "sales_Q3" used by a dashboard
- **WHEN** it is renamed to "Sales Q4"
- **THEN** the Sources card, the dashboard's meta line, the Source filter and the Ask AI source select show "Sales Q4", and Copy for AI names the source "Sales Q4"
