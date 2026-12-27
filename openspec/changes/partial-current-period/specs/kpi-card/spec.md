## MODIFIED Requirements

### Requirement: A KPI compares complete periods

A KpiCard with a time bucket of week to year SHALL skip every trailing partial bucket: it shows the last complete one and its delta to the one before, and the Sparkline draws the partial end dashed with a hollow dot. With no complete bucket it shows the earliest partial one. A range with both ends is unchanged.

#### Scenario: November is partial

- **GIVEN** monthly values September 32, October 38, November 44 and data until 16 Nov
- **THEN** the card shows 38 with "+18.8%" vs Sep, not November, and the sparkline has three points, the last hollow

#### Scenario: One complete bucket

- **GIVEN** only August complete and September partial
- **THEN** the card shows August with "No comparison"

#### Scenario: Only a partial bucket

- **WHEN** the only bucket is November, partial
- **THEN** the card shows its value, "No comparison" and the note "Partial month · data until 16 Nov"

#### Scenario: No partial bucket

- **WHEN** the last bucket is complete
- **THEN** the card is as before

#### Scenario: Two partial buckets

- **GIVEN** October and November complete, December and January partial
- **THEN** the card shows November against October
