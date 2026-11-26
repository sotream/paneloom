## ADDED Requirements

### Requirement: The searchable select

`SelectInput` of `src/ui` SHALL take a `searchable` prop (Figma Select `searchable=true`, 615:24168) for one value from a long list: it then takes options as data and renders the design-system `SearchableSelect` (a trigger and its `SelectMenu`, 615:24257) in the same `FormField`. Without `searchable` it stays "The native select"; with `readOnly` it is "The read-only select". No shadcn, Radix or cmdk is added; it reuses `Combobox`, `ComboboxOption`, `MenuSection`, `MenuMessage` and `useTopLayer`.

#### Scenario: Without searchable, and read-only

- **WHEN** a `SelectInput` is rendered without `searchable`, and another with `searchable` and `readOnly`
- **THEN** the first is the native `select` of "The native select", unchanged, and the second is the read-only input of "The read-only select", which opens no menu

#### Scenario: The field's links

- **WHEN** a searchable `SelectInput` "Time zone" is rendered with a hint, and then with an error
- **THEN** the trigger has the `FormField`'s `id` and `aria-describedby` naming the hint, then the error, and `aria-invalid="true"` with the error

#### Scenario: No new dependency

- **WHEN** the `package.json` files and the lockfile are compared with `main` before this change
- **THEN** no package is added

### Requirement: Searchable select props

`SearchableSelect` SHALL be generic, with no time zone knowledge: `options` (`{ value, label, trailing?, terms? }`, in display order), `value`, `onChange`, `valueText` (the trigger text of an option), `suggested` (values shown first, optional), `sectionLabels` (`{ suggested, rest }`), `searchLabel` (placeholder and name of the search field), `noMatch` (the empty text of a query) and `match` (by default: case-insensitively, the label, value or a term contains the query).

#### Scenario: The default match

- **GIVEN** options "Lisbon" (value `Europe/Lisbon`) and "Kyiv" (value `Europe/Kyiv`, terms `["Europe/Kiev"]`) and no `match`
- **WHEN** the person types "KIEV", then "lisb", then "europe/"
- **THEN** "KIEV" lists Kyiv, "lisb" lists Lisbon, and "europe/" lists both in `options` order

#### Scenario: A caller's match

- **GIVEN** a `match` that accepts every option whose `trailing` is "UTC+2"
- **WHEN** the person types "+2"
- **THEN** only the options with the trailing text "UTC+2" are listed

### Requirement: The searchable select trigger

The trigger SHALL be a `button` that looks like the closed native select in every state (size, frame, text, chevron, hover, focus, error, disabled) and shows `valueText` of the chosen option with an ellipsis. While open its border is `accent-fill` with the `open-ring`. It SHALL have `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` while open, and the name of the label followed by the value. A click, Enter, Space, ArrowDown and ArrowUp open it; disabled, nothing opens.

#### Scenario: The closed trigger looks like the native select

- **WHEN** a searchable "Time zone" showing "Kyiv · UTC+2" and a native "Day of month" are rendered side by side, at rest, hovered, keyboard-focused, with an error and disabled, in the light and the dark theme
- **THEN** in each state the two fields have the same height, border, radius, fill, padding, text style and chevron, and the searchable one is a `button` with `aria-haspopup="listbox"`, `aria-expanded="false"` and the accessible name "Time zone Kyiv · UTC+2"

#### Scenario: Open keys

- **WHEN** the person focuses the trigger and presses, on separate openings, Enter, Space, ArrowDown and ArrowUp, and clicks it once
- **THEN** each opens the menu, the trigger has `aria-expanded="true"`, the `accent-fill` border and the open ring, and `aria-controls` names the listbox

#### Scenario: Disabled

- **WHEN** a disabled searchable select is clicked and, focused by script, gets Enter
- **THEN** no menu opens and `onChange` is not called

### Requirement: The SelectMenu popup

The `SelectMenu` SHALL be in the top layer, 4 px below the trigger (above it when there is more room there), as wide as the trigger but at least 280 px and at most the viewport less `space-4` per side, with the surface and motion of `ComboboxMenu`. From the top: a search row, a `MenuDivider`, then the list, at most 256 px high (8 rows of `size-control-m`), scrolling under the fixed search row. 280 and 256 px are named custom properties.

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

### Requirement: The SelectMenu search and list

The search field SHALL be the `combobox` (named by `searchLabel`, `aria-expanded="true"`, `aria-controls` the list, `aria-autocomplete="list"`, `aria-activedescendant`), empty and focused on each open. The list is a `listbox` named by the field label (a plain region while it holds only a message). With no query: a section `suggested`, then `rest`, no value twice. With a query: one flat list of matches in `options` order. No match: only `MenuMessage` `empty` with `noMatch`.

#### Scenario: Opening

- **WHEN** the menu opens on the value "Europe/Kyiv" with `suggested` `["Europe/Kyiv"]`
- **THEN** focus is in the empty search field "Search time zones" (`role="combobox"`), the list shows the section "Your time zone" with "Kyiv" and then "All time zones" without "Kyiv", and "Kyiv" is active through `aria-activedescendant` and scrolled into view

#### Scenario: Typing filters and changes nothing (Figma 615:24232)

- **GIVEN** the menu is open on the value "Europe/Kyiv"
- **WHEN** the person types "lon"
- **THEN** the list is one flat list of the matching options with no section label, the first match is active, the trigger still shows "Kyiv · UTC+2", and `onChange` has not been called

#### Scenario: No match (Figma 615:24247)

- **WHEN** the person types "xyz" and no option matches
- **THEN** the list shows only "No time zones match “xyz”." (`MenuMessage` `empty`), the list region has no `listbox` role and no option, ArrowDown and Enter change nothing, and the value is unchanged

#### Scenario: A fresh query on each open

- **GIVEN** the person typed "par" and closed the menu with Escape
- **WHEN** the menu is opened again
- **THEN** the search field is empty and the sections are shown

### Requirement: Options with trailing text and a check

`ComboboxOption` SHALL take `trailing` and `selected` (Figma MenuItem `trailing`, 253:1829). The label truncates; `trailing` follows in `text-subtle`, tabular figures, never truncated; with `selected` defined a 16 px check slot ends the row, `CheckIcon` drawn only when true. `aria-selected` then follows `selected`; the active row is the one `aria-activedescendant` names, in `surface-sunken`, and hover makes a row active. Options without the props are unchanged.

#### Scenario: Trailing text and the check slot

- **WHEN** the rows "Kyiv" `UTC+2` (chosen), "Kolkata" `UTC+5:30` and a row with a label too long for the menu and `UTC−3` are shown
- **THEN** every trailing text is shown whole in `text-subtle` with `font-variant-numeric: tabular-nums`, the long label ends in an ellipsis, the right edges of the trailing texts are at the same x in every row, only "Kyiv" shows the check mark, "Kyiv" has `aria-selected="true"` and the others `aria-selected="false"`

#### Scenario: One highlight

- **GIVEN** the menu is open with "Kyiv" active
- **WHEN** the pointer hovers "Lisbon"
- **THEN** "Lisbon" is the active option named by `aria-activedescendant` and is the only row in `surface-sunken`

#### Scenario: Share is unchanged

- **WHEN** the Share picker's `ComboboxMenu` is open with ArrowDown pressed once
- **THEN** its options have no check slot and no trailing text, and the active option has `aria-selected="true"` as before

#### Scenario: Contrast and checks

- **WHEN** the Storybook stories of the searchable select (closed, open on the default content, results, empty, a long label) are checked in the light and the dark theme
- **THEN** `text-subtle` on `surface-popover` and on `surface-sunken` is at least 4.5:1, the a11y check (axe) passes with no new allowlist entry, and the layout check passes

### Requirement: Keys and pointer of the searchable select

Focus SHALL stay in the search field while the menu is open. ArrowDown and ArrowUp move the active option as in `Combobox` and keep it in view; Enter chooses it, closes the menu and returns focus to the trigger; Escape closes with no change, returns focus to the trigger and does not reach a dialog; Tab closes with no change. A click on an option chooses it like Enter; a click outside closes with no change. Typing never changes the value. `onChange` is called once, and not for the current value.

#### Scenario: Choosing with the keyboard

- **GIVEN** the menu is open with the flat results of a query
- **WHEN** the person presses ArrowDown and then Enter
- **THEN** the second result was active and is chosen, `onChange` was called once with its value, the menu is closed and focus is on the trigger

#### Scenario: Escape inside a dialog

- **GIVEN** the menu is open inside a `Dialog` and the person has typed "par" and moved the highlight
- **WHEN** the person presses Escape
- **THEN** the menu closes, the value is unchanged, `onChange` was not called, focus is on the trigger and the dialog is still open; a second Escape is the dialog's

#### Scenario: Tab and a click outside

- **WHEN** the menu is open and the person presses Tab, and later opens it again and clicks outside it
- **THEN** each time the menu closes with no change and `onChange` is not called

#### Scenario: Choosing with the pointer

- **WHEN** the person clicks a row
- **THEN** it is chosen, `onChange` is called once with its value, the menu closes and focus is on the trigger

#### Scenario: Choosing the current value

- **WHEN** the person opens the menu and presses Enter on the chosen row
- **THEN** the menu closes and `onChange` is not called
