## ADDED Requirements

### Requirement: An unknown author reads "Set manually"

The badge of a person's choice SHALL read "You" for the caller's own pin, "Set by <name>" for another known person and "Set manually" when no author is known or the request for them failed; "Set by a person" SHALL NOT be used.

#### Scenario: No known author

- **WHEN** the choices route answers `by: null` for a pinned title
- **THEN** the badge reads "Set manually"

### Requirement: The Result row says "1 row" and gives a currency KPI's exact value

The "Result" row of Query details SHALL read "1 row" for one row (it read "1 rows") and "<n> rows" otherwise, with the truncation text unchanged. For a widget that is a currency KPI whose value is shown with its fraction digits cut, it SHALL read `1 row · <exact value>`, the exact value being the currency format with the currency's own fraction digits ("1 row · €1,344,500.00").

#### Scenario: A KPI

- **WHEN** a KPI card shows "€1,344,500" for the value 1344500
- **THEN** the Result row reads "1 row · €1,344,500.00"

#### Scenario: Other widgets

- **WHEN** a bar chart returns 7 rows, or a KPI shows "€12.50"
- **THEN** the Result row reads "7 rows", or "1 row"
