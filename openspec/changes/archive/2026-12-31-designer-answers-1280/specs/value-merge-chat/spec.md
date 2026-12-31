## ADDED Requirements

### Requirement: The chips of a merge card

Every spelling chip of a `FindingCard` SHALL have its value in the monospace style and a 1 px `border-default` border, whether or not the spelling has an invisible difference; quotes still mark only an invisible one. The card SHALL have the 8 px radius, header and spacing of the row finding card. Step 2 of the merge dialog SHALL draw its chips the same way. This replaces “in the monospace style” for quoted spellings only of “What a finding card shows”.

#### Scenario: Plain spellings

- **GIVEN** the group `free`, `Free`
- **THEN** both chips are monospace with a border and have no quotes

#### Scenario: The same chips in the dialog

- **WHEN** step 2 of “Merge with…” lists `free` with its spellings
- **THEN** its chips look as those of the card in the chat
