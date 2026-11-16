## ADDED Requirements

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
