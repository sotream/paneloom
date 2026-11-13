## ADDED Requirements

### Requirement: Notes for repeated ids and non-positive values, at most two with the missing-values note

A widget whose run result has `repeats` SHALL show, for each entry, "<Column as a name> repeats: <rows> rows, <distinct> distinct" (the column named as `humanField` does, digits grouped), and a widget whose result has `nonPositive` SHALL show "<count> <noun> have a <field> of 0 or less" (an `avg`) or "<count> <noun> have a negative <field>" (a `sum`), the noun being the table name and the field written with spaces. Together with the missing-values note a widget SHALL show at most 2 of these data-quality notes, in the order missing, repeats, non-positive; the partial-buckets note SHALL NOT count toward the two; a `KpiCard` SHALL still show one note line, the first. Nothing SHALL be shown when a fact is absent.

#### Scenario: The ticket count

- **WHEN** a KPI counts tickets and the result has `repeats` for `ticket_no` with 400 rows and 380 distinct
- **THEN** its note reads "Ticket no repeats: 400 rows, 380 distinct"

#### Scenario: The average resolution

- **WHEN** a KPI averages `resolution_minutes` and the result has `nonPositive` with count 12
- **THEN** its note reads "12 tickets have a resolution minutes of 0 or less"

#### Scenario: The cap and the order

- **WHEN** a bar chart's result has a missing-values fact for two fields, a repeat and a non-positive count
- **THEN** it shows the two missing-values notes only; with one missing-values fact it shows that note and then the repeats note

#### Scenario: Clean data

- **WHEN** the result has none of the facts
- **THEN** no note is added
