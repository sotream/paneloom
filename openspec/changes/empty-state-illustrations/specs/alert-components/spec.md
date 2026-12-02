## MODIFIED Requirements

### Requirement: EmptyState for alerts

`EmptyState` SHALL get `page=alerts`: the illustration `paneloom-05` (no tile), the heading "No alerts yet", the body "Alerts start from a widget: open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab.", and the action "Open dashboards" (secondary). It follows the anatomy of `app-navigation` "Empty pages" (centred, 24 px from the illustration to the heading).

#### Scenario: The texts

- **WHEN** the story of `EmptyState` `page=alerts` is rendered
- **THEN** it shows exactly the heading, the body and the button above
