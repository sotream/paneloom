## MODIFIED Requirements

### Requirement: Nothing is fixed for the person

A replacement SHALL NOT change any dashboard: no widget is edited, removed or re-pointed, no dashboard version is written and `updated_at` of a dashboard does not change. A widget whose column is missing or has another type SHALL show its normal error state: a run of it fails in the compile with `unknown_column` or in the database, the answer is `422` `query_rejected`, the widget shows what "A widget says which column is the problem" of `canvas` says (the general sentence "This query can't be run on the source as it is. Try editing the widget." with the code `E_QUERY_REJECTED` stays for every other cause), and the run is audited as `rejected` as any such run is. Dashboard filters that name a column the table no longer has SHALL be skipped as `column_not_in_table` for the widgets they target, which keep running. The person can then ask AI to fix the widget ("Ask AI to fix"), edit it, remove it, or replace the file again.

#### Scenario: Dashboards untouched

- **GIVEN** a dashboard at version 4 with an affected widget
- **WHEN** the file is replaced
- **THEN** the dashboard is still at version 4 with the same `updated_at` and the same document, and `GET /api/v1/dashboards/{id}/versions` lists the same versions

#### Scenario: The widget shows its error

- **WHEN** the affected widget is run after the replacement
- **THEN** the answer is `422` `query_rejected`, and the screen shows the title "This column is missing" or "This column changed" of `canvas`, "Ask AI to fix" and no code line; the other widgets of the dashboard show their data

#### Scenario: The widget can be fixed

- **WHEN** the person edits the affected widget with AI against the new schema, or removes it
- **THEN** the edit validates against the new columns and is stored as a new version, and `PUT` of the dashboard without the widget is accepted

