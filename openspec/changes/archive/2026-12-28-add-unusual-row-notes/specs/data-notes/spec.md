## ADDED Requirements

### Requirement: Notes for unusual rows

For each `unusual` entry a widget SHALL show a note: "<count> <noun> are dated after today", or "<count> values of <value> raise the averages" (`agg` `avg`) or "… raise the total" (`sum`), digits grouped, singular for 1. The noun is the table name. The note SHALL NOT call the rows errors and SHALL NOT change the widget's confidence. These notes follow the partial-buckets note, do not count toward the limit of two data-quality notes, and stack or join the KPI line as other notes do.

#### Scenario: Future tickets

- **WHEN** the result reports 3 rows of `tickets` after today
- **THEN** a note reads "3 tickets are dated after today"

#### Scenario: Nines in an average

- **WHEN** the result reports 4 rows of 99999 for an `avg`
- **THEN** a note reads "4 values of 99,999 raise the averages"

### Requirement: Repeated ids are noted on totals too

The "<Column> repeats" note SHALL also be produced for a widget with a `sum` or `count_distinct` measure, for the same id-like columns and by the same rule as for a widget that counts rows. It SHALL only state the fact: no row is removed and nothing is offered in the chat.

#### Scenario: A total with a duplicated order

- **GIVEN** 117 order rows with 116 distinct `order_id`
- **WHEN** a KPI sums `amount` and another counts distinct `order_id`
- **THEN** both show "Order id repeats: 117 rows, 116 distinct"
