## MODIFIED Requirements

### Requirement: A bar chart's labels share one format

A bar chart's value labels in the source's currency (no `unit`, no `decimals`) SHALL use the compact format ("Compact format of chart labels"); labels under 1,000 then follow "Bar labels share one number of decimals". The "Show all" measure column SHALL keep full numbers by one decision over every fetched row: no fraction digits when the largest absolute value is 1,000 or more, else the currency's own. A value with a `unit` or no currency keeps its own format there.

#### Scenario: A large value decides

- **WHEN** a chart in EUR has the values 1344500 and 890.4
- **THEN** its labels read "€1.34M" and "€890", and the "Show all" table reads "€1,344,500" and "€890"

#### Scenario: Only small values

- **WHEN** the values are 890.4 and 12
- **THEN** the labels read "€890" and "€12"; the "Show all" table reads "€890.40" and "€12.00"

#### Scenario: The boundary and the sign

- **WHEN** the largest absolute value is exactly 1000, or -1500
- **THEN** the labels read "€1,000" and "-€1,500", and the "Show all" table shows no fraction digits

#### Scenario: Other decides

- **WHEN** the rows folded into "Other" sum to 2400 and each shown row is under 1000
- **THEN** the "Other (n)" label reads "€2,400", each shown label by its own value, and the "Show all" table shows no fraction digits

#### Scenario: Show all

- **WHEN** a person opens "Show all" of that chart
- **THEN** the measure column is formatted by one decision over every fetched row, with full numbers

## ADDED Requirements

### Requirement: Bar labels share one number of decimals

All bar value labels of one chart that are written without K, M or B SHALL show the same number of decimals, 0 by default, for number, percent and currency, rounded half away from zero. The number SHALL be the fewest at which no non-zero value reads as 0 and no two adjacent bars with different compact labels read equal. It never exceeds what the compact label would show. K, M and B labels are unchanged.

#### Scenario: The smallest bar

- **GIVEN** the values 424, 413, 331, 225, 105 and 29.9
- **THEN** the labels read “424”, “413”, “331”, “225”, “105” and “30”

#### Scenario: Neighbours would look equal

- **GIVEN** adjacent values 30 and 29.9
- **THEN** they read “30.0” and “29.9”, and every other label under 1,000 of the chart has one decimal

#### Scenario: A value would read zero

- **GIVEN** the values 12 and 0.4
- **THEN** they read “12.0” and “0.4”

#### Scenario: Equal values

- **GIVEN** two adjacent values of 29.9
- **THEN** they read “30” and “30”

### Requirement: The exact value stays beside a rounded bar label

A bar label rounded by "Bar labels share one number of decimals" SHALL keep the value in its tooltip and accessible name, and the "Show all" table SHALL be unchanged. The note under the bars ("tied at", "all at") SHALL write values with the same number of decimals as the labels.

#### Scenario: Tooltip

- **WHEN** a person hovers a bar labelled “30” whose value is 29.9
- **THEN** the tooltip reads “29.9”
