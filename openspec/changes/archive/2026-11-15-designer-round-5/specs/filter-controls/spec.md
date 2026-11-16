## ADDED Requirements

### Requirement: A single choice is a Select with a Menu

For a single value the `FilterTrigger` SHALL open a `FilterMenu` and not a `FilterPopover`; this replaces the radio rows, the footer and "Apply" of a single choice in `filter-components`, and a `FilterPopover` is for several values only. `FilterMenu` SHALL be `surface-popover` with a 1 px `border-strong` border, `radius-widget`, `shadow-popover` and 4 px vertical padding, as wide as its trigger and 4 px below it, and SHALL scroll after 8 items. A `FilterMenuItem` SHALL be 32 px high with `space-3` side padding, `space-2` gap and its label in `text-default`, cut with an ellipsis; the current item SHALL show a 16 px check in `icon-default` on the right; the highlighted item SHALL be `surface-sunken`. The first item SHALL be "All" and SHALL clear the filter. The menu SHALL have no footer and no "Apply": choosing an item applies it and closes the menu.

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

A `FilterTrigger` of a single choice SHALL be a `button` with `role="combobox"`, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` the menu and, while open, `aria-activedescendant` the highlighted item; it SHALL be named by its label. The menu SHALL be `role="listbox"` named by the label and each item `role="option"` with `aria-selected` true on the current one. DOM focus SHALL stay on the trigger. The highlight SHALL be one state: pointer movement over an item and ArrowUp or ArrowDown SHALL both set it and draw `surface-sunken`. Enter, Space, ArrowDown or ArrowUp on the trigger SHALL open the menu with the current item highlighted ("All" when none); ArrowDown and ArrowUp SHALL move the highlight without wrapping; Home and End SHALL go to the first and last; Enter or Space SHALL choose the highlighted item and close the menu; Esc SHALL close it with no change; Tab and a click outside SHALL close it with no change; a letter SHALL move the highlight to the next item that starts with it. Only one popover or menu SHALL be open at a time.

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

### Requirement: No counts and the order of values

`FilterOption` SHALL take `showCount` and draw the count column only when it is true; the `Filter` widget SHALL pass false. The values of a menu or a popover SHALL be sorted alphabetically (numeric-aware, case-insensitive comparison), with "All" first and "(No <label>)" last, because no column in the data layer, the catalog or the schema carries a natural order.

#### Scenario: Order

- **WHEN** the values are "Pro", "enterprise", "Free" and "10", "9"
- **THEN** they are listed "9", "10", "enterprise", "Free", "Pro"

#### Scenario: No count

- **WHEN** a filter's options are drawn
- **THEN** no row shows a count and the right column is absent
