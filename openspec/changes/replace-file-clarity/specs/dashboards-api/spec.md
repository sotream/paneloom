## ADDED Requirements

### Requirement: The list says how many widgets no longer fit the source

`GET /api/v1/dashboards` SHALL add `brokenWidgets` (an integer) to a row, for a row whose `level` is `edit` or `manage` and for no other (a `view` row has no such key). It SHALL be the number of widgets of the dashboard's current version that no longer fit the columns of its source: those for which `validateWidget(widget, { schema, others })` of `@paneloom/catalog` has an issue with the code `unknown_column` or `type_mismatch`, the same check as "The comparison of a replacement" of `source-replace`. The schema SHALL be the stored columns of the source (`source.dataset.columns`, one table named `source.dataset.table`) for a CSV source; for a source of another type no schema is read and `brokenWidgets` SHALL be `0` (see the design's open question). Runs are not made: a slow or failed query never counts. A document that no longer reads counts `0`. The number SHALL fall to `0` as soon as the widgets are edited to fit or removed (it is computed from the current version on every list request, not stored). It is a count only: no column name, no widget title.

#### Scenario: Widgets that do not fit

- **GIVEN** a CSV source replaced by a file without `delivery_days`, and a dashboard with 2 widgets that use it and 3 that do not
- **WHEN** an editor calls `GET /api/v1/dashboards`
- **THEN** the row has `brokenWidgets` `2`

#### Scenario: Fixed

- **WHEN** one of the two is removed and the other edited to use another column
- **THEN** the row has `brokenWidgets` `0`

#### Scenario: A viewer

- **WHEN** a person with `view` level on the dashboard lists it
- **THEN** the row has no `brokenWidgets`

#### Scenario: Slow does not count

- **GIVEN** a widget whose last run timed out and whose columns exist
- **THEN** it is not counted
