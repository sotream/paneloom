# number-formats Specification

## Purpose
TBD - created by archiving change source-currency. Update Purpose after archive.

## Requirements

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

### Requirement: Fraction digits of money by size, and one format per table column

A value in the source's currency (no widget `unit`, no explicit `decimals`) on a KPI card or a bar label SHALL show fraction digits only when its absolute value is under 1,000, and otherwise be rounded to a whole number, with no K or M abbreviation ("€12.50", "€999.99", "€1,000", "€1,344,500"). An explicit `decimals` SHALL win, a `unit` SHALL keep its own format, and with neither currency nor unit the plain number SHALL be unchanged. A table column of type `currency` SHALL use one format for all its values: the currency's fraction digits when any value of the column has a non-zero fraction in them, otherwise none. The value axis of a line chart SHALL keep its rule. The exact value SHALL be the currency format with the currency's own fraction digits.

#### Scenario: A KPI

- **WHEN** the value is 1344500 in EUR, and then 12.5
- **THEN** it reads "€1,344,500" and "€12.50"

#### Scenario: Rounding, not truncating

- **WHEN** the value is 1000.6 in EUR
- **THEN** it reads "€1,001"

#### Scenario: decimals wins

- **WHEN** the widget sets `decimals` 2 and the value is 1344500
- **THEN** it reads "€1,344,500.00"

#### Scenario: A table column

- **WHEN** a currency column holds 1200, 890.4 and 5
- **THEN** it reads "€1,200.00", "€890.40" and "€5.00"; when it holds 1200, 890 and 5 it reads "€1,200", "€890" and "€5"

#### Scenario: Bar labels

- **WHEN** a bar chart holds 1344500 and 890.4
- **THEN** its labels read "€1,344,500" and "€890.40"

### Requirement: A bar chart's labels share one format

The value labels of a bar chart in the source's currency (no `unit`, no explicit `decimals`) SHALL share one format for the whole chart, decided by the largest absolute value among the labels the chart shows, the "Other" row included: when it is 1,000 or more no label SHALL show fraction digits (each is rounded to a whole number), otherwise every label SHALL show the currency's own fraction digits. The measure column of the chart's "Show all" table SHALL follow the same rule over every fetched row. An explicit `decimals` SHALL still win, and a value with no currency, a `unit` or a `number` or `percent` format SHALL be unchanged. This replaces the per-label rule for bar charts; the KPI card, the table column and the line axis rules are unchanged.

#### Scenario: A large value decides

- **WHEN** a chart in EUR has the values 1344500 and 890.4
- **THEN** its labels read "€1,344,500" and "€890"

#### Scenario: Only small values

- **WHEN** the values are 890.4 and 12
- **THEN** the labels read "€890.40" and "€12.00"

#### Scenario: The boundary and the sign

- **WHEN** the largest absolute value is exactly 1000, or -1500
- **THEN** no label shows fraction digits

#### Scenario: Other decides

- **WHEN** the rows folded into "Other" sum to 2400 and each shown row is under 1000
- **THEN** no label, "Other" included, shows fraction digits

#### Scenario: Show all

- **WHEN** a person opens "Show all" of that chart
- **THEN** the measure column is formatted by one decision over every fetched row

### Requirement: The KPI exact-value tooltip appears only when the shown number is rounded

The exact-value tooltip of a KPI value SHALL appear only when the shown number is rounded (today only a currency value from 1,000 up, shown without its fraction digits); a value that is not rounded SHALL have no tooltip and no extra tab stop.

#### Scenario: Rounded

- **WHEN** a KPI shows "€1,344,500" for 1344500
- **THEN** its tooltip reads "€1,344,500.00"

#### Scenario: Not rounded

- **WHEN** a KPI shows "€12.50"
- **THEN** it has no tooltip and is not a tab stop
