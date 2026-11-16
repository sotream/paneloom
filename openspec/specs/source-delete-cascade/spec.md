# source-delete-cascade Specification

## Purpose
TBD - created by archiving change source-delete-cascade. Update Purpose after archive.

## Requirements

### Requirement: Deleting a source deletes its dashboards

`DELETE /api/v1/sources/{id}?dashboards=<N>` SHALL, when the source has exactly N dashboards, delete those dashboards with their versions and the source in one transaction and answer `204`. When the number of dashboards differs from N it SHALL delete nothing and answer `409` `dashboards_changed` with the current list of `{ id, title }`. Without `dashboards`, a source that has dashboards SHALL still answer `409` `source_in_use`. A source with no dashboards SHALL be deleted whether or not `dashboards=0` is given. A CSV source's dataset SHALL be dropped after the transaction commits.

#### Scenario: The person saw the right list

- **WHEN** a source has 3 dashboards and the call has `dashboards=3`
- **THEN** the source and the 3 dashboards are gone and the answer is `204`

#### Scenario: A dashboard was added meanwhile

- **WHEN** the dialog showed 3 dashboards, one was added, and the call has `dashboards=3`
- **THEN** nothing is deleted and the answer is `409` `dashboards_changed` listing 4 dashboards

#### Scenario: No confirmation

- **WHEN** a source has dashboards and the call has no `dashboards`
- **THEN** the answer is `409` `source_in_use` and nothing is deleted

#### Scenario: Not an admin

- **WHEN** an `editor` calls the route
- **THEN** the answer is `403`

### Requirement: Audit of a deletion

A deletion SHALL write one audit row of kind `delete` for the source and one for each deleted dashboard, with the actor, the ids, the status, and text that names the source or the dashboard title. The rows SHALL hold no data rows and no sample values. `GET /api/v1/runs?kind=delete` SHALL return them.

#### Scenario: The log after a cascade

- **WHEN** a source with 2 dashboards is deleted by an admin
- **THEN** the audit log has 3 rows of kind `delete`, naming the admin

### Requirement: Deletion dialog

The dialog for deleting a source SHALL be an alert dialog titled "Delete <source name>?". When N is above 0 it SHALL say "N dashboards use this source and will be deleted too:" ("1 dashboard uses this source and will be deleted too:" for one) and list their titles after the colon as the dialog list. Its danger button SHALL read "Delete source and N dashboards" (N is the count; "Delete source" when N is 0; "Delete source and 1 dashboard" for one). Focus SHALL start on Cancel. Escape and Cancel SHALL close it without a request.

#### Scenario: Three dashboards

- **WHEN** a source has 3 dashboards and an admin opens the dialog
- **THEN** it says "3 dashboards use this source and will be deleted too:" and lists their 3 titles, the button reads "Delete source and 3 dashboards" and Cancel has focus

#### Scenario: One dashboard

- **WHEN** a source has 1 dashboard
- **THEN** the sentence reads "1 dashboard uses this source and will be deleted too: A" and the button "Delete source and 1 dashboard"

#### Scenario: No dashboards

- **WHEN** a source has none
- **THEN** there is no sentence or list and the button reads "Delete source"

#### Scenario: Changed list

- **WHEN** the server answers `dashboards_changed`
- **THEN** the dialog shows the new list and count and the text "The dashboards changed. Check the list and confirm again.", and nothing is deleted

#### Scenario: Many dashboards

- **WHEN** a source has 130 dashboards
- **THEN** the dialog lists 100 titles, then "and 30 more", and the button says 130

### Requirement: Danger styles

The design system SHALL have a danger `Button` (`status-error` fill, `status-error-hover` on hover, `text-on-accent` text, disabled like the primary button's disabled), used only as the confirm button of a destructive dialog. It SHALL have a `MenuItem` with `tone="danger"` (label and `trash-2` icon in `status-error`) and a `MenuDivider` (1 px `border-default`, `space-1` above and below). In a menu, Delete SHALL be the last item, after a `MenuDivider`, with the `trash-2` icon in the danger tone. The confirm button of the dialog that deletes a dashboard or a source SHALL be the danger Button.

#### Scenario: A danger menu item

- **WHEN** a ⋯ menu shows Delete
- **THEN** it is the last item, after a divider, with a `trash-2` icon, in the danger tone, and keeps a text contrast of at least 4.5:1 in both themes

#### Scenario: Confirm button

- **WHEN** a destructive dialog is open
- **THEN** only its confirm button is the danger Button; hover changes its fill to `status-error-hover`

### Requirement: Source row menu

The source row SHALL have a ⋯ menu, shown to admins only, that holds Delete as its last item.

#### Scenario: Editor

- **WHEN** an editor views the sources
- **THEN** no row has the ⋯ menu
