## ADDED Requirements

### Requirement: A new KPI card shares its row

This is an exception to "A size asked for" of "A widget added or changed later". When a new `KpiCard` joins a row that holds only KPI cards, `mergeLayout` SHALL ignore the card's answered `w`: the row SHALL take the default widths, so its cards share it equally. A new card's `h` and the sizes of replaced widgets are unchanged.

#### Scenario: A second KPI card asked 12 wide

- **GIVEN** a row of one KPI card, `w` 12
- **WHEN** a chat turn adds a KPI card with `w` 12
- **THEN** the row holds both at `w` `[6, 6]` and is drawn as one line

#### Scenario: A third card

- **GIVEN** a row of two KPI cards at `w` `[6, 6]`
- **WHEN** a chat turn adds a KPI card with `w` 6
- **THEN** the row is `[4, 4, 4]`

#### Scenario: Not a KPI row

- **GIVEN** a row with a bar chart
- **WHEN** a chat turn adds a KPI card beside it with `w` 4
- **THEN** the card's `w` is 4, as a size asked for
