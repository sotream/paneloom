## ADDED Requirements

### Requirement: A save is checked without the hidden columns

`POST /api/v1/dashboards` and `PUT /api/v1/dashboards/:id` SHALL check the document against the live schema with the Settings list of hidden columns and the default redaction pattern applied, so that a hidden column is an `unknown_column` in `422` `invalid_dashboard`, as it is for the model. A dashboard that already holds such a widget cannot be saved again until the widget is changed or the column is shown; it can still be read, and its run is refused (see `widget-run`).

#### Scenario: A hand save over a hidden column

- **WHEN** a client posts a dashboard with a DataTable over a column that Settings hide
- **THEN** the status is `422` `invalid_dashboard` and `issues` contains `unknown_column` for that field
