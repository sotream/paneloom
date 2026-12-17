## ADDED Requirements

### Requirement: The prompt tells the model about snapshot measures

The shared widget rules of all eight tables SHALL carry one new line, after the value-rules lines and before the signal rules, and no wording SHALL be cut. The line SHALL first name the two kinds of number column in daily rows: what happens on a day stays `sum`; what stands on a day is a level, a `sum_last` measure with `dateField`.

#### Scenario: Snapshot

- **WHEN** a table has daily rows and the request is "MRR by month"
- **THEN** the answer uses `sum_last` of the MRR column with the date column, and one assumption says "MRR is the value on the last day of each month, summed over ..."

#### Scenario: Flow

- **WHEN** the request is "signups by month" on the same table
- **THEN** the answer uses `sum`, and no assumption says "last day"

### Requirement: The line has no prohibition of sum and asks for one assumption

The line SHALL NOT forbid `sum` (the first wording did, and it moved Sonnet to `count_distinct` in count cases). It SHALL ask for one assumption that names the measure, the last day of each bucket and what it was summed over.

#### Scenario: Text of the line

- **WHEN** the prompt is built
- **THEN** the line uses an example from a domain no eval case uses, no seed table or column, and the text is tested word for word as the other lines (the owner reviews it)
