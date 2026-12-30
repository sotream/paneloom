## MODIFIED Requirements

### Requirement: Runs, copies and document checks use the relations of the source

This requirement extends "Run a widget", "Create and read" and "Save a new version" of the living `dashboards-api`. When `QUERY_MAX_JOINS` is above 0, every path that introspects a source in order to validate or compile a query (the run route and the export route, the copy route, a dashboard create and save through `checkDocument`, generation, edit and chat) SHALL ask for `relations: true`, and SHALL pass `schema.relations` to the validator (through `toSourceSchema`) and to `compile` (through the schema) so that the two see the same relations of one introspection. When `QUERY_MAX_JOINS` is 0 they SHALL ask for none, and a spec with `joins` SHALL be `join_disabled`. A stored widget whose relation no longer exists (the constraint was dropped, a key column was hidden since) SHALL fail to run as `422 query_rejected` with the existing fixed message, whose only variable part is the fixed word of the code (`The query was rejected (join_no_relation).`), and no key, constraint or table name; no other word about a relation appears; a save that adds or changes such a widget SHALL be `422 invalid_dashboard` with the issues of `dashboard-validation`; an unchanged one does not refuse a save ("A save is checked without the hidden columns"), and the same holds for `join_disabled`. The schema of one run SHALL be read once, so that the compile, the extras and the hints of that run use one snapshot.

The hidden-column checks of a run SHALL use the real table of each reference (`query-joins`): a hidden column of a joined table is `column_hidden` (surfaced as `422 query_rejected`), the date-range Filter's and the comparison's columns are tested against the base table, and the extras copy the joins (`query-joins`, "Every place that matches a field by name knows its table"). The dashboard filters match by the widget's base table only. The Copy for AI schema lines SHALL NOT list a relation.

#### Scenario: A joined widget runs

- **GIVEN** a source with `orders`, `customers` and the foreign key, and a saved widget "revenue by region" with a join
- **WHEN** it is run
- **THEN** the answer is `200` with the grouped rows, `sql` has the `LEFT JOIN`, and the introspection of the run asked for relations once

#### Scenario: A dropped foreign key

- **GIVEN** the saved widget and the constraint dropped in the source
- **WHEN** the widget is run
- **THEN** the answer is `422 query_rejected` with the fixed message `The query was rejected (join_no_relation).`, no key, constraint or table name, and the other widgets of the dashboard still run

#### Scenario: A hidden key since the widget was saved

- **GIVEN** `orders.customer_id` is added to Settings `redactColumns` after the save
- **WHEN** the widget is run, and when the dashboard is saved again with that widget changed
- **THEN** the run is `422 query_rejected` and the save is `422 invalid_dashboard` with `join_no_relation`, and neither answer, log nor audit row names `customer_id`

#### Scenario: Joins off

- **GIVEN** `QUERY_MAX_JOINS=0`
- **WHEN** a widget with a join is run, or saved new or changed
- **THEN** the run is `422 query_rejected` and the save is `422 invalid_dashboard` with `join_disabled`, and the introspection asked for no relations

#### Scenario: A hidden column of a joined table

- **GIVEN** `customers.tax_id` hidden and a saved widget that groups by it
- **WHEN** it is run
- **THEN** the answer is `422 query_rejected`, the source received no statement, and the body does not contain `tax_id`

#### Scenario: Extras read the right column

- **GIVEN** `orders.created_at` and `customers.created_at`, a KpiCard measuring `customers.created_at` through a join, and a date-range dashboard filter on `created_at`
- **WHEN** the widget is run with the range
- **THEN** the filter condition is on `orders.created_at` only and the comparison's statements read `customers.created_at` with the join

#### Scenario: Copy for AI

- **WHEN** the copy route is called for a joined widget
- **THEN** `sql` has the join, the "What it shows" lines have the Joins line, and the schema lines list tables and columns without any relation or key column, and no hidden column

#### Scenario: Old widgets are untouched

- **WHEN** the existing run, copy, export and save tests run
- **THEN** they pass unchanged and the statements the source receives are the same
