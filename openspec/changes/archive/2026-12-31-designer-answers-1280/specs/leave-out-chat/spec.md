## MODIFIED Requirements

### Requirement: A row finding is made by code after a turn

After a chat turn that may make a finding (`value-merge-chat`) the server SHALL first store at most one assistant message of outcome `propose_rows` for the first unusual-row finding (`unusual-rows`, over the whole table) on a column the dashboard's widgets read that has no row rule. Only when it stored none SHALL it look for a spelling finding. It SHALL NOT be repeated while the latest one of the dashboard is undecided for the same finding. A failed or slow read makes none.

#### Scenario: Future tickets

- **WHEN** an editor's turn ends as `changes` and 3 tickets are after today
- **THEN** a message "3 tickets are dated 5–7 Jan 2027. Exclude them?" follows

#### Scenario: A viewer

- **WHEN** the turn is a viewer's
- **THEN** no finding is stored

#### Scenario: Rows before spellings

- **GIVEN** 3 future tickets and a column with undecided spellings, both read by the widgets
- **WHEN** an editor's turn ends as `changes`
- **THEN** the finding stored is the question about the 3 tickets, and no spelling card is stored in that turn

#### Scenario: The next turn

- **GIVEN** the question about the tickets is stored, decided or not, and there are no other unusual rows
- **WHEN** the next turn ends as `changes` or `message`
- **THEN** the spelling finding is stored
