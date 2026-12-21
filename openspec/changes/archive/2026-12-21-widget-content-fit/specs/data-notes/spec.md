## MODIFIED Requirements

### Requirement: Notes for repeated ids and non-positive values, at most two with the missing-values note

A widget whose run result has `repeats` SHALL show, for each entry, "<Column as a name> repeats: <rows> rows, <distinct> distinct" (the column named as `humanField` does, digits grouped), and a widget whose result has `nonPositive` SHALL show "<count> <noun> have <field> of 0 or less" (an `avg`, with no article) or "<count> <noun> have a negative <field>" (a `sum`), the noun being the table name and the field written with spaces. Together with the missing-values note a widget SHALL show at most 2 of these data-quality notes. The order SHALL be non-positive, missing, repeats when `nonPositive` is for an `avg` field (`negativeOnly` false), and missing, repeats, non-positive otherwise; the partial-buckets note SHALL NOT count toward the two; a `KpiCard` SHALL show every note, the partial-buckets note and these at most two, in this order, in its one line ("A KPI's low-confidence badge and notes are one line" of `kpi-card`), not only the first. Nothing SHALL be shown when a fact is absent.

#### Scenario: The ticket count

- **WHEN** a KPI counts tickets and the result has `repeats` for `ticket_no` with 400 rows and 380 distinct
- **THEN** its note reads "Ticket no repeats: 400 rows, 380 distinct"

#### Scenario: The average resolution

- **WHEN** a KPI averages `resolution_minutes` and the result has `nonPositive` with count 23 and 16 missing values
- **THEN** its note reads "23 tickets have resolution minutes of 0 or less", not the missing-values note

#### Scenario: The order for an average

- **WHEN** a bar chart's result has a non-positive count for an `avg` field, a missing-values fact and a repeat
- **THEN** it shows the non-positive note and then the missing-values note

#### Scenario: The order for a sum or a count

- **WHEN** a bar chart's result has a missing-values fact for two fields, a repeat and a non-positive count for a `sum` field
- **THEN** it shows the two missing-values notes only; with one missing-values fact it shows that note and then the repeats note

#### Scenario: Clean data

- **WHEN** the result has none of the facts
- **THEN** no note is added
