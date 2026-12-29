## ADDED Requirements

### Requirement: List row type

In `AlertRow`, `ReportRow` and `WebhookRow` the name SHALL be in `body-strong` and the other cell lines in `body`. The header row stays `label`.

#### Scenario: A row

- **WHEN** a body row is rendered
- **THEN** its name is `body-strong` and its condition `body`

### Requirement: The empty Alerts text

The body of `EmptyState` `page=alerts` SHALL read "Alerts start from a widget: open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab.".

#### Scenario: No alerts

- **WHEN** the Alerts tab has no row
- **THEN** the body reads as above
