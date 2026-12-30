# filter-controls Specification

## Purpose
TBD - created by archiving change filter-components. Update Purpose after archive.

## Requirements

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

### Requirement: Keyboard behaviour

Enter, Space or ArrowDown on a `FilterTrigger` SHALL open its popover and move focus to the first chosen row, else the first row. In the popover ArrowDown and ArrowUp SHALL move between rows without wrapping, Home and End SHALL go to the first and last, Space SHALL toggle the row, Enter SHALL apply, and Esc SHALL close it and return focus to the trigger. The rows SHALL be one tab stop; Tab SHALL go on to "Clear", "Apply" and then out of the popover, closing it. Only one popover SHALL be open at a time.

#### Scenario: Open and choose by keyboard

- **WHEN** focus is on a trigger and a person presses ArrowDown, ArrowDown, Space and Enter
- **THEN** the second row is chosen, applied and the popover is closed

#### Scenario: Tab leaves

- **WHEN** focus is on "Apply" and a person presses Tab
- **THEN** the popover closes and focus is on the next control after the trigger

### Requirement: FilterBar

`FilterBar` SHALL be a row 56 px high (12 px vertical padding) with a 1 px `border-default` line above and below, holding the triggers 8 px apart on the left and, on the right, a text ("Applies to 2 of 3 widgets") and a "Reset" button (ghost, 28 px, with the `rotate-ccw` icon, `RotateCcwIcon`). In both themes it SHALL use only tokens.

#### Scenario: A bar with two filters

- **WHEN** two triggers are given with the text and Reset
- **THEN** the triggers are on the left, 8 px apart, and the text and Reset on the right

#### Scenario: Reset has a rotate-ccw icon

- **WHEN** `FilterBar` is rendered with `onReset`
- **THEN** "Reset" is a ghost 28 px Button whose children are `RotateCcwIcon` and "Reset"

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

### Requirement: No counts and the order of values

`FilterOption` SHALL take `showCount` and draw the count column only when it is true; the `Filter` widget SHALL pass false. The values of a menu or a popover SHALL be sorted alphabetically (numeric-aware, case-insensitive comparison), with "All" first and "(No <label>)" last, because no column in the data layer, the catalog or the schema carries a natural order.

#### Scenario: Order

- **WHEN** the values are "Pro", "enterprise", "Free" and "10", "9"
- **THEN** they are listed "9", "10", "enterprise", "Free", "Pro"

#### Scenario: No count

- **WHEN** a filter's options are drawn
- **THEN** no row shows a count and the right column is absent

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

### Requirement: The date filter components

The design system SHALL provide `CalendarDay` (40 x 32; kinds `default`, `today`, `outsideData`, `inRange`, `rangeStart`, `rangeEnd`, `rangeSingle`, `blank`; hover and focus), `Calendar` (a month, `Monday` first, always six rows of seven days, the month title and two `IconButton`s "Previous month" and "Next month", the weekday row), `DateFilterPopover` and `DateRangeFilter`. `DateFilterPopover` SHALL be a non-modal dialog on `surface-popover` with a 1 px `border-strong` border and `shadow-popover`: on the left a 168 px list of the presets Per widget, Last 7 days, Last 30 days, Last 90 days, This month, Last month, This quarter, Year to date (32 px rows, a check on the applied one), on the right the calendar and under it "Data covers <first> – <last>" in `text-subtle`, and across the bottom a footer with a summary, "Cancel" (secondary, 28 px) and "Apply" (primary, 28 px). A preset SHALL apply at once and close the popover. A custom range SHALL need two clicks and "Apply"; after the first click the summary SHALL read "Pick an end date" and "Apply" SHALL be disabled; a second click before the start SHALL swap the ends; "Cancel", Esc and a click outside SHALL leave the value unchanged. No preset SHALL be checked for a custom range. Days outside the data's bounds SHALL be `outsideData` and SHALL stay selectable. The calendar SHALL open on the month of the chosen range's start, else on the month of the data's last day, else on today's.

#### Scenario: A preset

- **WHEN** a person opens the filter and chooses "Last 30 days" on 26 Mar 2026
- **THEN** the popover closes, the value is 25 Feb to 26 Mar 2026 and the trigger reads "Last 30 days"

#### Scenario: A custom range

- **WHEN** a person clicks 2 Mar and then 22 Mar
- **THEN** the summary reads "2 – 22 Mar 2026 · 21 days", "Apply" is enabled and no preset is checked; after "Apply" the trigger reads "2 – 22 Mar 2026"

#### Scenario: The first click only

- **WHEN** a person has clicked one day
- **THEN** the summary reads "Pick an end date" and "Apply" is disabled

#### Scenario: Swapped ends

- **WHEN** a person clicks 22 Mar and then 2 Mar
- **THEN** the range is 2 to 22 Mar

#### Scenario: Cancel

- **WHEN** a person picks a range and presses "Cancel" or Esc
- **THEN** the popover closes and the value is as it was

#### Scenario: The month it opens on

- **WHEN** nothing is chosen and the data's last day is 25 Mar 2026
- **THEN** the calendar shows March 2026 with six rows, and 26 to 31 Mar are `outsideData`

### Requirement: The date picker keyboard and ARIA pattern

The trigger SHALL be a `button` with `aria-haspopup="dialog"`. The popover SHALL be a `role="dialog"` named by the filter's label. The calendar SHALL be a `role="grid"` named by its month title (announced when it changes) with `role="row"` weeks and `role="gridcell"` days holding a `button` named "<weekday> <day> <month> <year>"; the days of the range SHALL have `aria-selected` and today `aria-current="date"`. The grid SHALL be one tab stop: ArrowLeft and ArrowRight SHALL move one day, ArrowUp and ArrowDown one week, Home and End the start and end of the week, PageUp and PageDown one month (clamped), and Enter or Space SHALL choose the day; moving past the visible month SHALL change it. The presets SHALL be a `role="listbox"` with a roving tab stop. Esc SHALL close the popover and return the focus to the trigger; Tab out of it SHALL close it and discard a half-made range. A `blank` cell SHALL be neither focusable nor announced.

#### Scenario: Month by keyboard

- **WHEN** focus is on 15 Mar and a person presses PageDown
- **THEN** the calendar shows April and focus is on 15 Apr

#### Scenario: Past the edge of the month

- **WHEN** focus is on 31 Mar and a person presses ArrowRight
- **THEN** the calendar shows April and focus is on 1 Apr

#### Scenario: The range by keyboard

- **WHEN** a person presses Enter on 2 Mar, moves to 22 Mar and presses Enter
- **THEN** the range is 2 to 22 Mar

#### Scenario: Roles

- **WHEN** the popover is open
- **THEN** it has a `dialog`, a `grid` with 42 cells of which the leading and trailing blanks are not buttons, and a `listbox` of eight options

### Requirement: The quiet menu is at least 240 px

A `FilterMenu` SHALL be as wide as its trigger. The menu of a `quiet` trigger SHALL be at least 240 px wide and MAY grow to its content up to 280 px.

#### Scenario: A short trigger

- **WHEN** the Source menu of the Dashboards toolbar opens
- **THEN** it is at least 240 px wide
