## ADDED Requirements

### Requirement: The export follows the run's access

This requirement extends "Exporting a widget's data needs viewer" of the living `roles` and the export routes of `widget-export`. The export SHALL need `view` on the dashboard and nothing more, so that anyone who can run a widget can export it. The access lookup SHALL precede the run slot, the source budget and the query: a caller with no level gets the `404` of an unknown dashboard with no query run and no budget unit taken. An export SHALL still return no row that a run of the same widget by the same caller does not return; a change that lets it return more SHALL raise its level in the same change.

#### Scenario: No grant, no query

- **GIVEN** a restricted dashboard and a caller with no grant
- **WHEN** the caller posts the export with `format=csv`
- **THEN** the answer is `404` `dashboard_not_found`, the source received no statement and the budget is unchanged

#### Scenario: A view grant exports

- **GIVEN** a `view` grant on the dashboard and none on its source
- **WHEN** the caller exports a DataTable
- **THEN** the answer is `200` with a file
