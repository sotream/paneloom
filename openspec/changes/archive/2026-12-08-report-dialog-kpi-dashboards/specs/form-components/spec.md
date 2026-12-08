## MODIFIED Requirements

### Requirement: Searchable select props

`SearchableSelect` SHALL be generic, with no time zone knowledge: `options` (`{ value, label, trailing?, description?, title?, terms? }`, in display order), `value`, `onChange`, `valueText` (the trigger text of an option), `suggested` (values shown first, optional), `sectionLabels` (`{ suggested, rest }`), `searchLabel` (placeholder and name of the search field), `noMatch` (the empty text of a query) and `match` (by default: case-insensitively, the label, value or a term contains the query). It SHALL also take, all optional and changing nothing when absent: `actions` (`{ key, label, icon, onSelect }[]`, "Actions under the list of a SelectMenu"), `note` (a string, one line pinned under the search field, "The pinned note and pinned actions"), `placeholder` and `truncate` (`"end"`, the default, or `"middle"`, "A trigger cut in the middle, and a placeholder"). An option's `description` is "Options with a description line"; its `title` is the full text shown as the row's and the trigger's `title` (default none).

#### Scenario: The default match

- **GIVEN** options "Lisbon" (value `Europe/Lisbon`) and "Kyiv" (value `Europe/Kyiv`, terms `["Europe/Kiev"]`) and no `match`
- **WHEN** the person types "KIEV", then "lisb", then "europe/"
- **THEN** "KIEV" lists Kyiv, "lisb" lists Lisbon, and "europe/" lists both in `options` order

#### Scenario: A caller's match

- **GIVEN** a `match` that accepts every option whose `trailing` is "UTC+2"
- **WHEN** the person types "+2"
- **THEN** only the options with the trailing text "UTC+2" are listed

#### Scenario: The new props are optional

- **WHEN** the report dialog's Time zone and the currency select of Sources are opened
- **THEN** they show no description line, no action block and no placeholder, their trigger is cut at the end, and their rows and keys are as before this change

### Requirement: The SelectMenu popup

The `SelectMenu` SHALL be in the top layer, 4 px below the trigger (above it when there is more room there), as wide as the trigger but at least 280 px and at most the viewport less `space-4` per side, with the surface and motion of `ComboboxMenu`. From the top: a search row, a `MenuDivider`, the `note` when the select has one, then the list, at most 256 px high (8 rows of `size-control-m`), scrolling under the fixed search row and note, and, when the select has `actions`, the pinned action block. The 256 px is the height of the scrolling list only; the note and the actions come on top of it. 280 and 256 px are named custom properties.

#### Scenario: The popup (Figma 615:24169)

- **WHEN** the menu of a 240 px trigger opens with room below it
- **THEN** it is in the top layer 4 px below the trigger, 280 px wide, with `surface-popover`, a 1 px `border-strong` border, `radius-widget`, `shadow-popover` and `space-1` padding top and bottom, and the search row (`size-control-m` high, `SearchIcon` 16 px in `icon-subtle`, the placeholder in `text-subtle`) above a `MenuDivider`

#### Scenario: Eight rows, then scroll

- **GIVEN** the menu holds more than 8 rows
- **WHEN** it opens in a window with room below the trigger
- **THEN** the list is 256 px high and scrolls, the search row and the divider stay at the top while it scrolls, and ArrowDown past the last visible row scrolls the active option into view

#### Scenario: A narrow window

- **WHEN** a dialog with a searchable select is shown 375 px wide and the menu is opened
- **THEN** the menu lies inside the viewport with at least `space-4` on each side, the page has no horizontal scroll, and the trailing texts of its rows are not cut

### Requirement: Actions under the list of a SelectMenu

When `SearchableSelect` has `actions`, its `SelectMenu` SHALL end with them: a `MenuDivider`, then one row per action in the given order, with its 16 px icon before the label in `icon-muted` (the `icon` of `ComboboxOption`), the label in the row's text style, no check slot and no trailing text. The block SHALL be pinned at the bottom of the menu, outside the scrolling list, after it and below its divider, so that it stays in view however many options there are. It SHALL be shown with no query, with a query and when nothing matches; it is never filtered by the query. In the `listbox` the actions SHALL be `role="option"` rows in one `role="group"` of their own, with `aria-selected="false"`, reached by ArrowDown from the last option and ArrowUp from the first action. Enter on an active action, or a click on it, SHALL close the menu with no change of the value, not call `onChange`, and then call the action's `onSelect`; focus is then the caller's (a dialog it opens takes it). When the menu holds the actions and no option there SHALL still be a search field, the message and the actions; a select with no options at all is the caller's to avoid. Without `actions` the menu SHALL be unchanged.

#### Scenario: The block

- **WHEN** a searchable select with the options "A", "B" and the actions "Upload CSV…" (`file-text`) and "Connect database…" (`database`) is opened
- **THEN** after "B" there is a divider and the two actions with their icons and no check slot, in one `role="group"`, and the last action is the last row of the list

#### Scenario: Keys

- **GIVEN** the menu is open on "B" with no query
- **WHEN** the person presses ArrowDown, and then Enter
- **THEN** "Upload CSV…" was active, the menu closes, the value is still "B", `onChange` was not called, and the action's `onSelect` was called once

#### Scenario: Kept during a search

- **WHEN** the person types "a", and then "zz"
- **THEN** with "a" the list holds "A" and the two actions, with "zz" the message and the two actions


## ADDED Requirements

### Requirement: The pinned note and pinned actions

A `SearchableSelect` with `note` SHALL show it as one line pinned directly under the search row and its divider, outside the scrolling list, in `caption` and `text-subtle`, with `space-3` at the left and right (the same inset as the option rows), and no more than one line (cut at the end, with the full text as `title`). It SHALL be shown with no query, with a query and when nothing matches, and it is never filtered. It is not an option: it takes no focus, is not in the key order and is not a `role="option"`; the combobox is described by it (`aria-describedby`). Without `note` the menu is unchanged. The action block ("Actions under the list of a SelectMenu") is pinned in the same way at the bottom: the options scroll between the note and the divider above the actions, and the actions never scroll. The keys, the `listbox` and the `role="group"` of the actions are unchanged: ArrowDown from the last option reaches the first action and the list scrolls the active option into view under the pinned parts. The pinned parts SHALL have stories in light and dark: a note with a short and with a long list, and actions with a long list.

#### Scenario: The note does not scroll

- **GIVEN** a select with the `note` "Dashboards without KPI cards aren't listed." and 20 options
- **WHEN** the menu opens and the list is scrolled to its end
- **THEN** the note is still directly under the search row, `caption` in `text-subtle`, `space-3` from the left edge, and is not a row of the list

#### Scenario: The note with no match

- **WHEN** the person types a query that matches nothing
- **THEN** the note is shown above the empty message

#### Scenario: The note is not an option

- **WHEN** the person presses ArrowDown and ArrowUp through the menu
- **THEN** the note is never active and is not counted as a row

#### Scenario: Actions stay in view

- **GIVEN** a source picker with 30 sources and the actions "Upload CSV…" and "Connect database…"
- **WHEN** the menu opens and the list is scrolled to its middle
- **THEN** the divider and the two actions are at the bottom of the menu, not scrolled, and the list is at most 256 px high above them

#### Scenario: Keys reach pinned actions

- **GIVEN** the menu is open on the last option of a long list
- **WHEN** the person presses ArrowDown
- **THEN** "Upload CSV…" is active though it lies outside the scrolling list, and Enter calls its `onSelect` as before
