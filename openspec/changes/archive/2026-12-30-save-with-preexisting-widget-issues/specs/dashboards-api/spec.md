## MODIFIED Requirements

### Requirement: A save is checked without the hidden columns

`POST /api/v1/dashboards` and `PUT /api/v1/dashboards/:id` SHALL check the document against the live schema without the columns hidden by Settings or the default redaction pattern, so a hidden column is `unknown_column` in `422` `invalid_dashboard`. On `PUT`, a widget equal, `layout` aside, to the one with its id in the current version SHALL NOT be refused for a schema issue. All else SHALL be checked. A run of a broken widget stays refused (`widget-run`).

#### Scenario: A hand save over a hidden column

- **WHEN** a client posts a dashboard with a DataTable over a column that Settings hide
- **THEN** the status is `422` `invalid_dashboard` and `issues` contains `unknown_column` for that field

#### Scenario: Removing one of two broken widgets

- **GIVEN** a stored dashboard with two widgets whose column is gone and one healthy widget
- **WHEN** a `PUT` removes one broken widget, or the healthy one, and leaves the others as they are
- **THEN** the status is `200` and a new version is stored

#### Scenario: A changed broken widget

- **WHEN** a `PUT` changes the title of a broken widget and leaves its query
- **THEN** the status is `422` `invalid_dashboard` and `issues` points at that widget
