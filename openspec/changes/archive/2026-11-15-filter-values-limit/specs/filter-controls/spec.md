## ADDED Requirements

### Requirement: A note when the list is cut

`FilterSelect` and `FilterMultiSelect` SHALL take an optional `note` and, when it is given, show it as the last row of the open menu or popover (above the footer in the popover): a non-interactive row in `text-subtle`, outside the scrolling list, that is not an option, not focusable, not in the arrow-key order and not counted in "n of m selected". The list SHALL be described by it (`aria-describedby`). The trigger and its text SHALL NOT change. The canvas SHALL give the note "First <shown> of <total> values" when the Filter's run carries `valuesTotal` greater than the number of non-null values listed, and none otherwise; the numbers SHALL be digit-grouped.

#### Scenario: A cut list

- **WHEN** a Filter's run returned 50 values and `valuesTotal` is 312, and the menu is open
- **THEN** its last row reads "First 50 of 312 values" and the options are still the 50 values (plus "All")

#### Scenario: Not an option

- **WHEN** the note is shown and a person presses ArrowDown on the last value
- **THEN** the highlight stays on the last value and the note is never highlighted, chosen or focused

#### Scenario: A complete list

- **WHEN** a Filter's run has no `valuesTotal`, or it equals the listed values
- **THEN** no note is shown

#### Scenario: The popover

- **WHEN** a multi-value Filter is cut and its popover is open
- **THEN** the note is above the footer and "n of m selected" counts only the listed values
