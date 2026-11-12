## ADDED Requirements

### Requirement: The run result carries the source's currency

The result of `POST /api/v1/dashboards/:id/widgets/:widgetId/run` SHALL include `currency`, the source's code or `null`.

#### Scenario: A source with a currency

- **WHEN** a widget of a source with currency `UAH` is run
- **THEN** the result has `currency` "UAH"

#### Scenario: A source without one

- **WHEN** the source has none
- **THEN** `currency` is `null`
