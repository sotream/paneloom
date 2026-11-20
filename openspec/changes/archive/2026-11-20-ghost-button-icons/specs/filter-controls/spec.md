## MODIFIED Requirements

### Requirement: FilterPopover

`FilterPopover` SHALL be a 280 px non-modal `role="dialog"` on `surface-popover` with a 1 px `border-strong` border, `radius-widget` and `shadow-popover`, holding a list and a footer. For several values the list SHALL start with a "Select all" row (a box that is unchecked with nothing chosen, mixed with some and checked with all) and a 1 px divider; each value SHALL be a 32 px row with a 16 px box (`border-control`, `accent-fill` when checked, `icon-inverse` mark), its text, and `surface-sunken` on hover. For a single value the rows SHALL be `role="radio"` in a `role="radiogroup"` with the same look and at most one chosen. The list SHALL scroll after 8 rows. The footer SHALL show "<n> of <m> selected" ("None selected" when empty), "Clear" (ghost, 28 px, with the `x` icon, `CloseIcon`) and "Apply" (primary, 28 px). Changes SHALL be a draft until "Apply"; "Clear" SHALL empty the draft; Esc, a click outside and Tab leaving the popover SHALL close it and discard the draft.

#### Scenario: Several values

- **WHEN** a person checks "Pro" and "Enterprise" and presses "Apply"
- **THEN** the popover closes and the value is those two

#### Scenario: Select all is mixed

- **WHEN** two of five rows are checked
- **THEN** "Select all" is mixed (`aria-checked="mixed"`) and the footer reads "2 of 5 selected"

#### Scenario: A single value replaces

- **WHEN** one value is chosen and the person chooses another
- **THEN** the first is no longer chosen and the footer reads "1 of 5 selected"

#### Scenario: Discard

- **WHEN** a person toggles a row and presses Esc
- **THEN** the popover closes, focus is on the trigger and the value is unchanged

#### Scenario: Clear

- **WHEN** a person presses "Clear"
- **THEN** every row is unchecked, the footer reads "None selected", and nothing is sent until "Apply"

#### Scenario: Clear has an x

- **WHEN** the popover footer is rendered
- **THEN** "Clear" is a ghost 28 px Button whose children are `CloseIcon` and "Clear"

### Requirement: FilterBar

`FilterBar` SHALL be a row 56 px high (12 px vertical padding) with a 1 px `border-default` line above and below, holding the triggers 8 px apart on the left and, on the right, a text ("Applies to 2 of 3 widgets") and a "Reset" button (ghost, 28 px, with the `rotate-ccw` icon, `RotateCcwIcon`). In both themes it SHALL use only tokens.

#### Scenario: A bar with two filters

- **WHEN** two triggers are given with the text and Reset
- **THEN** the triggers are on the left, 8 px apart, and the text and Reset on the right

#### Scenario: Reset has a rotate-ccw icon

- **WHEN** `FilterBar` is rendered with `onReset`
- **THEN** "Reset" is a ghost 28 px Button whose children are `RotateCcwIcon` and "Reset"
