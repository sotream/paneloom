## MODIFIED Requirements

### Requirement: FilterTrigger

The design system SHALL provide `FilterTrigger` `{ label, value, applied, open, disabled, ... }`: a 32 px (`size-control-m`) field of `radius-control` with a 1 px `border-control` border on `surface-default`, showing the label in `text-subtle`, the value, and a chevron. Nothing chosen it SHALL show "All" in `text-subtle`; applied it SHALL show the value in `text-default`. Hover SHALL set `surface-hover`; focus SHALL show the canvas focus ring; open SHALL set a 1 px `accent-fill` border and a 2 px `accent-wash` ring; disabled SHALL use `border-default`, no chevron, subtle text, and not take focus. The value SHALL be cut with an ellipsis and the full text SHALL be its tooltip. It SHALL be a `button` with `aria-haspopup="dialog"`, `aria-expanded` and the accessible name "<label>: <value>".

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

`FilterPopover` SHALL be a 280 px non-modal `role="dialog"` on `surface-popover` with a 1 px `border-strong` border, `radius-widget` and `shadow-popover`, holding a list and a footer. For several values the list SHALL start with a "Select all" row (a box that is unchecked with nothing chosen, mixed with some and checked with all) and a 1 px divider; each value SHALL be a 32 px row with a 16 px box (`border-control`, `accent-fill` when checked, `icon-inverse` mark), its text, and `surface-hover` on hover. For a single value the rows SHALL be `role="radio"` in a `role="radiogroup"` with the same look and at most one chosen. The list SHALL scroll after 8 rows. The footer SHALL show "<n> of <m> selected" ("None selected" when empty), "Clear" (ghost, 28 px, with the `x` icon, `CloseIcon`) and "Apply" (primary, 28 px). Changes SHALL be a draft until "Apply"; "Clear" SHALL empty the draft; Esc, a click outside and Tab leaving the popover SHALL close it and discard the draft.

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

### Requirement: A single choice is a Select with a Menu

For a single value the `FilterTrigger` SHALL open a `FilterMenu` and not a `FilterPopover`; this replaces the radio rows, the footer and "Apply" of a single choice in `filter-components`, and a `FilterPopover` is for several values only. `FilterMenu` SHALL be `surface-popover` with a 1 px `border-strong` border, `radius-widget`, `shadow-popover` and 4 px vertical padding, as wide as its trigger and 4 px below it, and SHALL scroll after 8 items. A `FilterMenuItem` SHALL be 32 px high with `space-3` side padding, `space-2` gap and its label in `text-default`, cut with an ellipsis; the current item SHALL show a 16 px check in `icon-default` on the right; the highlighted item SHALL be `surface-hover`. The first item SHALL be "All" and SHALL clear the filter. The menu SHALL have no footer and no "Apply": choosing an item applies it and closes the menu.

#### Scenario: Choose

- **WHEN** a person opens the Owner filter and clicks "ann"
- **THEN** the menu closes, the trigger reads "Owner  ann" and the filter is applied

#### Scenario: All clears

- **WHEN** "ann" is chosen and the person opens the menu and chooses "All"
- **THEN** the filter has no value and the trigger reads "All"

#### Scenario: The current item

- **WHEN** the menu is open with "ann" chosen
- **THEN** "ann" has the check on the right and is highlighted first

#### Scenario: No footer

- **WHEN** the menu of a single choice is open
- **THEN** it has no "Clear", no "Apply" and no count

#### Scenario: Long list

- **WHEN** the menu has 12 items
- **THEN** it is 264 px high and scrolls

### Requirement: Select-only combobox semantics

A `FilterTrigger` of a single choice SHALL be a `button` with `role="combobox"`, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` the menu and, while open, `aria-activedescendant` the highlighted item; it SHALL be named by its label. The menu SHALL be `role="listbox"` named by the label and each item `role="option"` with `aria-selected` true on the current one. DOM focus SHALL stay on the trigger. The highlight SHALL be one state: pointer movement over an item and ArrowUp or ArrowDown SHALL both set it and draw `surface-hover`. Enter, Space, ArrowDown or ArrowUp on the trigger SHALL open the menu with the current item highlighted ("All" when none); ArrowDown and ArrowUp SHALL move the highlight without wrapping; Home and End SHALL go to the first and last; Enter or Space SHALL choose the highlighted item and close the menu; Esc SHALL close it with no change; Tab and a click outside SHALL close it with no change; a letter SHALL move the highlight to the next item that starts with it. Only one popover or menu SHALL be open at a time.

#### Scenario: Keyboard

- **WHEN** focus is on a closed trigger with nothing chosen and a person presses ArrowDown, ArrowDown, Enter
- **THEN** the first value (after "All") is chosen, the menu is closed and focus is on the trigger

#### Scenario: Hover and keys share the highlight

- **WHEN** the pointer moves over the third item and the person presses ArrowDown
- **THEN** the fourth item is highlighted and the third is not

#### Scenario: Esc

- **WHEN** the menu is open and the person presses Esc
- **THEN** it closes, the value is unchanged and focus is on the trigger

#### Scenario: Roles

- **WHEN** the menu is open
- **THEN** the trigger has `aria-expanded="true"` and an `aria-activedescendant` that names an `option` in a `listbox`
