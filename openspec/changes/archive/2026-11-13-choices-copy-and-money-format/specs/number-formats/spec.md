## ADDED Requirements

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
