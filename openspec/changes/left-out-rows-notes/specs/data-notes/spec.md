## ADDED Requirements

### Requirement: The left-out note

For each `leftOut` entry a widget SHALL show "<count> rows with a negative <label> left out", or with `zeroToo` "<count> rows with <label> of 0 or less left out". The label is the stored one, else `humanColumn` of the field in sentence case (`inSentence`). One row reads "1 row". It is shown as the other data notes are.

#### Scenario: Returns

- **WHEN** 54 rows of `amount` were left out
- **THEN** the note reads "54 rows with a negative amount left out"

### Requirement: Repeat and non-positive notes

A widget SHALL show for each `repeats` entry "<Column> repeats: <rows> rows, <distinct> distinct", and for `nonPositive` "<count> rows have <label> of 0 or less" (`avg`) or "<count> rows have a negative <label>" (`sum`), the label as in 'The left-out note', never the table name. One row reads "1 row has". Nothing is shown for an absent fact.

#### Scenario: A sum with one negative row

- **WHEN** `nonPositive` has count 1 for a `sum` of `amount`
- **THEN** the note reads "1 row has a negative amount"

#### Scenario: A table with a long name

- **WHEN** 54 rows of table `importer_sales_net_gross` have a negative `amount_net`
- **THEN** the note reads "54 rows have a negative amount net"

### Requirement: Order and cap of the data-quality notes

At most 2 data-quality notes SHALL show. Left-out notes come first. Then: non-positive, missing, repeats when `nonPositive` is for an `avg`; otherwise missing, repeats, non-positive. The partial note does not count and stays first. A `KpiCard` shows all of them in its one line.

#### Scenario: Left out and missing

- **WHEN** an average has a left-out fact, a missing fact and a non-positive fact
- **THEN** the left-out note and the non-positive note show

### Requirement: Missing notes for one row and for days

A missing note for one row SHALL read "1 of <total> rows has no <label>". An entry with `days` SHALL read "<missing> rows on <date> have no <label>" for one day, or "<missing> rows on <N> days have no <label>" for several; one row reads "1 row on <date> has no <label>".

#### Scenario: Month end

- **WHEN** `missing` is 2 with `days` `["2026-10-31"]` for `mrr_usd`
- **THEN** the note reads "2 rows on 31 Oct have no MRR, $"

## REMOVED Requirements

### Requirement: Notes for repeated ids and non-positive values, at most two with the missing-values note

**Reason**: the noun was the table name, and there was no left-out note.
**Migration**: replaced by "Repeat and non-positive notes" and "Order and cap of the data-quality notes".
