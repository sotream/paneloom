## ADDED Requirements

### Requirement: Currency values use the source's currency

A value whose format is `currency` (a KPI card `format`, a chart `yFormat`, a table column of type `currency`) SHALL be formatted by precedence: the widget's `unit`, when it has one, as `<unit> <number>` as today; otherwise the run result's `currency` through `Intl.NumberFormat("en-US", { style: "currency", currency })` with that currency's own number of fraction digits, or exactly `decimals` digits when the widget sets it; otherwise the plain number as today. A line chart's value axis SHALL use the same format with no fraction digits when its values are 1,000 or more. A `number` or `percent` format and a `delta` cell SHALL be unchanged, and a currency code `Intl` does not know SHALL fall back to the plain number.

#### Scenario: A currency and no unit

- **WHEN** the format is `currency`, the value 1344500 and the source currency `USD`
- **THEN** a KPI reads "$1,344,500.00"; with `EUR` "€1,344,500.00"; with `JPY` "¥1,344,500"

#### Scenario: The unit wins

- **WHEN** the widget has the unit "UAH" and the source currency is `USD`
- **THEN** the value reads "UAH 1,344,500", as before

#### Scenario: Neither

- **WHEN** there is no unit and no currency
- **THEN** the value reads "1,344,500", as before

#### Scenario: Decimals

- **WHEN** the widget sets `decimals` 0 and the currency is `USD`
- **THEN** the value reads "$1,344,500"

#### Scenario: A chart axis

- **WHEN** a line chart's values are in the millions and the currency is `USD`
- **THEN** its axis labels read "$1,000,000" and not "$1,000,000.00", while its tooltip and table view keep the two digits
