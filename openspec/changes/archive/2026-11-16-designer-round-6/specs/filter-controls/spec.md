## MODIFIED Requirements

### Requirement: A note when the list is cut

`FilterSelect` and `FilterMultiSelect` SHALL take an optional `note` and, when it is given, show it as the last row of the open menu or popover (above the footer in the popover), under a 1 px `border-default` divider: a non-interactive row in the `caption` style and `text-subtle`, outside the scrolling list, that is not an option, not focusable, not in the arrow-key order and not counted in "n of m selected". The list SHALL be described by it (`aria-describedby`). The trigger and its text SHALL NOT change. The canvas SHALL give the note "Showing first <n> values, A–Z", where `<n>` is the number of values listed, exactly when the Filter's run says `truncated`, and none otherwise; the number SHALL be digit-grouped.

#### Scenario: A cut list

- **WHEN** a Filter's run returned 50 values and `truncated`, and the menu is open
- **THEN** its last row, under a divider, reads "Showing first 50 values, A–Z" and the options are still the 50 values (plus "All")

#### Scenario: A complete list

- **WHEN** a Filter's run is not `truncated`
- **THEN** no note is shown

#### Scenario: Not an option

- **WHEN** the note is shown and a person presses ArrowDown on the last value
- **THEN** the highlight stays on the last value and the note is never highlighted, chosen or focused

#### Scenario: The popover

- **WHEN** a multi-value Filter is cut and its popover is open
- **THEN** the note is above the footer and "n of m selected" counts only the listed values

## ADDED Requirements

### Requirement: Values are in their natural order

The values of a menu or a popover SHALL be sorted by the natural order of their column: for an enum column its enum order; numbers by size; dates and timestamps chronologically; booleans false then true; any other text alphabetically, with numbers by size and case ignored. "(No <label>)" SHALL be last and "All" first. This replaces the alphabetical order of `designer-round-5` for every column that is not plain text.

#### Scenario: An enum

- **WHEN** the column is an enum declared as new, qualified, won, lost
- **THEN** the options read All, new, qualified, won, lost

#### Scenario: Numbers and dates

- **WHEN** the values are 10, 9 and 2026-01-02, 2025-12-31 in two filters
- **THEN** they read 9, 10 and 2025-12-31, 2026-01-02

#### Scenario: Text

- **WHEN** the values are "Pro", "enterprise", "Free"
- **THEN** they read enterprise, Free, Pro
