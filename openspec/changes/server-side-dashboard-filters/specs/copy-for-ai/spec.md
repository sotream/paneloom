## ADDED Requirements

### Requirement: Copy for AI can carry the dashboard filters

`POST /api/v1/dashboards/:id/widgets/:widgetId/copy` SHALL accept the same optional `filters`, validate and apply them as the run does, and when at least one is applied SHALL add the line "Dashboard filter (chosen by the person viewing the dashboard, not part of the widget): <text>" under "What it shows" and SHALL show the SQL with the condition. A skipped filter SHALL add nothing. A hidden column SHALL never be filtered, so never appear. The frontend SHALL send the filters only when "Copy for AI" is used on a widget; the model flows (`generate`, `edit`) SHALL NOT take filters and no filter SHALL reach a model.

#### Scenario: Copy on a filtered KPI

- **WHEN** the plan filter is "Pro" and Copy for AI is used on the KPI
- **THEN** the text has the line "Dashboard filter (chosen by the person viewing the dashboard, not part of the widget): Plan is Pro" and the SQL with `plan`

#### Scenario: The edit flow

- **WHEN** a widget is edited with the plan filter chosen
- **THEN** the request to the model has no filter
