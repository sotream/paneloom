## ADDED Requirements

### Requirement: The order of a KPI's notes

A `KpiCard` SHALL order its notes: rows left out (the left-out notes and the excluded unusual rows), low confidence, partial period, unusual rows, missing values, repeated records. The note of rows that are 0 or less SHALL come before missing for an `avg` and last otherwise. Notes about rows left out SHALL show together, joined with " · ", and count as shown. Each SHALL start with its number of rows or values. Other widgets keep their order.

#### Scenario: Rows left out first

- **GIVEN** a KPI with low confidence, 52 missing values and 3 future tickets excluded
- **THEN** the order is "3 tickets dated after today excluded", low confidence, missing values

#### Scenario: Two notes about rows left out

- **GIVEN** a KPI with "54 rows with a negative amount excluded", "4 values of 99,999 excluded" and a partial period
- **THEN** the card shows the first two joined with " · ", and the button is "+1 note"

#### Scenario: Unusual rows before a decision

- **GIVEN** a KPI with a partial period and 3 future tickets with no decision
- **THEN** the partial note comes before "3 tickets are dated after today"

## MODIFIED Requirements

### Requirement: Order and cap of the data-quality notes

On a chart or a table at most 2 data-quality notes SHALL show. Left-out notes come first. Then: non-positive, missing, repeats when `nonPositive` is for an `avg`; otherwise missing, repeats, non-positive. The partial note does not count and stays first. A `KpiCard` has no such limit: it lists all of them, in "The order of a KPI's notes".

#### Scenario: Left out and missing

- **WHEN** an average on a chart has a left-out fact, a missing fact and a non-positive fact
- **THEN** the left-out note and the non-positive note show

#### Scenario: The same facts on a KPI

- **WHEN** a `KpiCard` has the same three facts
- **THEN** the left-out note shows, the button is "+2 notes", and the popover lists all three

### Requirement: Notes for unusual rows

For each `unusual` entry a widget SHALL show a note: "<count> <noun> are dated after today", or "<count> values of <value> raise the averages" (`agg` `avg`) or "… raise the total" (`sum`), digits grouped, singular for 1. The noun is the table name. It SHALL NOT call the rows errors or change the widget's confidence. These notes follow the partial-buckets note and are outside the limit of two data-quality notes. On a KPI card they are notes like the others (`kpi-card`).

#### Scenario: Future tickets

- **WHEN** the result reports 3 rows of `tickets` after today
- **THEN** a note reads "3 tickets are dated after today"

#### Scenario: Nines in an average

- **WHEN** the result reports 4 rows of 99999 for an `avg`
- **THEN** a note reads "4 values of 99,999 raise the averages"

#### Scenario: A KPI before a decision

- **GIVEN** a KPI card 3 columns wide whose only note is about 3 future tickets with no decision
- **THEN** "3 tickets are dated after today" is whole under the change, with no button

### Requirement: Notes for left-out rows

A widget whose query had rows left out SHALL show "<n> <noun> dated after today excluded" or "<n> values of <value> excluded", with `n` counted under the widget's own filters, in place of that finding's unusual-row note. With `n` 0 there is no note. It does not count toward the limit of two data-quality notes. On a KPI card it is one of the notes about rows left out, which come first.

#### Scenario: After Exclude

- **WHEN** 3 future tickets are excluded from a count
- **THEN** its note reads "3 tickets dated after today excluded"

#### Scenario: A range without them

- **WHEN** a date filter already drops those tickets
- **THEN** no note shows

#### Scenario: After Keep

- **WHEN** an editor presses `Keep`
- **THEN** the note "3 tickets are dated after today" stays
