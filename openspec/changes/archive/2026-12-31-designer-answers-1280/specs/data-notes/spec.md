## MODIFIED Requirements

### Requirement: Notes for unusual rows

For each `unusual` entry a widget SHALL show a note: "<count> <noun> are dated after today", or "<count> values of <value> raise the averages" (`agg` `avg`) or "… raise the total" (`sum`), digits grouped, singular for 1. The noun is the table name. It SHALL NOT call the rows errors or change the widget's confidence. These notes follow the partial-buckets note and are outside the limit of two data-quality notes. A KPI card shows them whole on their own line under the change, never cut.

#### Scenario: Future tickets

- **WHEN** the result reports 3 rows of `tickets` after today
- **THEN** a note reads "3 tickets are dated after today"

#### Scenario: Nines in an average

- **WHEN** the result reports 4 rows of 99999 for an `avg`
- **THEN** a note reads "4 values of 99,999 raise the averages"

#### Scenario: A KPI before a decision

- **GIVEN** a KPI card 3 columns wide and 3 future tickets with no decision
- **THEN** "3 tickets are dated after today" is whole on its own line under the change, where the note after Exclude stands, with no ellipsis and no tooltip
