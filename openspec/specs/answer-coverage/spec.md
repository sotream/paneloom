# answer-coverage Specification

## Purpose
What each answer of a clarifying question covers, counted by code before the question is shown.

## Requirements

### Requirement: The rows of each answer are counted before the question shows

When a chat question carries `rows` and at least two of its filter lists differ, code SHALL count, before it stores the question, the rows of the table and the rows each list keeps, with value rules and row rules applied. The stored message SHALL carry `coverage`, one `{ rows, total, mixed?, from?, until? }` per option. `mixed` is true for an option with no filter. Neither `rows` nor `coverage` SHALL be sent to a model.

#### Scenario: Two bases

- **GIVEN** 3,044 rows, 948 of them with VAT
- **WHEN** the question has the lists without VAT, with VAT and none
- **THEN** `coverage` has 2,096, 948 and 3,044 rows of 3,044, and the third is `mixed`

#### Scenario: The same rows

- **WHEN** every list is empty
- **THEN** the message has no `coverage`

### Requirement: The dates of an answer

An entry of `coverage` SHALL carry `from` and `until`, the first and the last day of its rows, when that span is shorter than the span of the whole table. The column is the only `date` or `timestamp` column of the table that is not hidden. With none or several, no entry has dates.

#### Scenario: The first months

- **GIVEN** a table with one date column, from January to December, and VAT from September
- **THEN** the answer without VAT has the dates of January to August, and the answer with all rows has none

#### Scenario: Two date columns

- **WHEN** the table has `issued_on` and `paid_on`
- **THEN** the answers have rows and no dates

### Requirement: All answers are counted or none

If a list names a column that is absent, hidden or of another type, or a count fails, or the counts are not all done within 2.5 seconds, the question SHALL be stored with no `coverage`. The turn SHALL NOT fail, be repaired or ask the model again. The counts are single-row aggregates through the read-only adapter.

#### Scenario: A slow source

- **WHEN** the second count runs out of time
- **THEN** the question shows its plain buttons

#### Scenario: A column that does not exist

- **WHEN** one list filters `vat` and the table has only `vat_included`
- **THEN** no query is sent and the question shows its plain buttons
