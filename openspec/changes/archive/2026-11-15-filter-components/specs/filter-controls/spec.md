## ADDED Requirements

### Requirement: FilterTrigger

The design system SHALL provide `FilterTrigger` `{ label, value, applied, open, disabled, ... }`: a 32 px (`size-control-m`) field of `radius-control` with a 1 px `border-control` border on `surface-default`, showing the label in `text-subtle`, the value, and a chevron. Nothing chosen it SHALL show "All" in `text-subtle`; applied it SHALL show the value in `text-default`. Hover SHALL set `surface-sunken`; focus SHALL show the canvas focus ring; open SHALL set a 1 px `accent-fill` border and a 2 px `accent-wash` ring; disabled SHALL use `border-default`, no chevron, subtle text, and not take focus. The value SHALL be cut with an ellipsis and the full text SHALL be its tooltip. It SHALL be a `button` with `aria-haspopup="dialog"`, `aria-expanded` and the accessible name "<label>: <value>".

#### Scenario: Applied

- **WHEN** two values "Pro" and "Enterprise" are chosen
- **THEN** the trigger reads "Plan  Pro, Enterprise" and the value is in `text-default`

#### Scenario: Many values

- **WHEN** three values are chosen of seven
- **THEN** the value reads "3 of 7"

#### Scenario: Open

- **WHEN** the popover is open
- **THEN** the trigger has `aria-expanded="true"` and the accent border and ring

#### Scenario: Disabled

- **WHEN** the filter has no values to offer
- **THEN** the trigger is disabled, reads "No values" and has no chevron

### Requirement: FilterPopover

`FilterPopover` SHALL be a 280 px non-modal `role="dialog"` on `surface-popover` with a 1 px `border-strong` border, `radius-widget` and `shadow-popover`, holding a list and a footer. For several values the list SHALL start with a "Select all" row (a box that is unchecked with nothing chosen, mixed with some and checked with all) and a 1 px divider; each value SHALL be a 32 px row with a 16 px box (`border-control`, `accent-fill` when checked, `icon-inverse` mark), its text, and `surface-sunken` on hover. For a single value the rows SHALL be `role="radio"` in a `role="radiogroup"` with the same look and at most one chosen. The list SHALL scroll after 8 rows. The footer SHALL show "<n> of <m> selected" ("None selected" when empty), "Clear" (ghost, 28 px) and "Apply" (primary, 28 px). Changes SHALL be a draft until "Apply"; "Clear" SHALL empty the draft; Esc, a click outside and Tab leaving the popover SHALL close it and discard the draft.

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

### Requirement: Keyboard behaviour

Enter, Space or ArrowDown on a `FilterTrigger` SHALL open its popover and move focus to the first chosen row, else the first row. In the popover ArrowDown and ArrowUp SHALL move between rows without wrapping, Home and End SHALL go to the first and last, Space SHALL toggle the row, Enter SHALL apply, and Esc SHALL close it and return focus to the trigger. The rows SHALL be one tab stop; Tab SHALL go on to "Clear", "Apply" and then out of the popover, closing it. Only one popover SHALL be open at a time.

#### Scenario: Open and choose by keyboard

- **WHEN** focus is on a trigger and a person presses ArrowDown, ArrowDown, Space and Enter
- **THEN** the second row is chosen, applied and the popover is closed

#### Scenario: Tab leaves

- **WHEN** focus is on "Apply" and a person presses Tab
- **THEN** the popover closes and focus is on the next control after the trigger

### Requirement: FilterBar

`FilterBar` SHALL be a row 56 px high (12 px vertical padding) with a 1 px `border-default` line above and below, holding the triggers 8 px apart on the left and, on the right, a text ("Applies to 2 of 3 widgets") and a "Reset" button (ghost, 28 px). In both themes it SHALL use only tokens.

#### Scenario: A bar with two filters

- **WHEN** two triggers are given with the text and Reset
- **THEN** the triggers are on the left, 8 px apart, and the text and Reset on the right

## Tokens

The components SHALL use `border-control` (not in the export yet: the implementation waits for the designer's export and SHALL NOT edit the export by hand) and SHALL NOT use `surface-scrim`.
