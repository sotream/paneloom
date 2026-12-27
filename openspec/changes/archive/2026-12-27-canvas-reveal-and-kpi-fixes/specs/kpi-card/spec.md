## ADDED Requirements

### Requirement: The change is never cut by the note

In the change row the `Delta` with its comparison SHALL never be cut or shrunk. The line of badge and notes SHALL take the width left beside it, at the right. When less than 8.5 times the `caption` font size is left, the whole line SHALL go to its own line under the change, still one line with an ellipsis. This replaces "never wrapped" of "A KPI's low-confidence badge and notes are one line". The card SHALL stay inside its widget at every size.

#### Scenario: Room for both

- **WHEN** a card 360 px wide shows "+14.6%" "vs Sep" and a long note
- **THEN** the change is whole and the note is beside it, cut with an ellipsis

#### Scenario: Not enough room

- **WHEN** the same card is 210 px wide
- **THEN** "+14.6% vs Sep" is whole, and the note is on its own line under it

#### Scenario: A card two rows high

- **GIVEN** a KPI widget 160 px high
- **WHEN** its note is on its own line
- **THEN** the value, the change and the note are all visible, none clipped
