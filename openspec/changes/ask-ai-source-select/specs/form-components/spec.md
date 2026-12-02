## MODIFIED Requirements

### Requirement: Searchable select props

`SearchableSelect` SHALL be generic, with no time zone knowledge: `options` (`{ value, label, trailing?, description?, title?, terms? }`, in display order), `value`, `onChange`, `valueText` (the trigger text of an option), `suggested` (values shown first, optional), `sectionLabels` (`{ suggested, rest }`), `searchLabel` (placeholder and name of the search field), `noMatch` (the empty text of a query) and `match` (by default: case-insensitively, the label, value or a term contains the query). It SHALL also take, all optional and changing nothing when absent: `actions` (`{ key, label, icon, onSelect }[]`, "Actions under the list of a SelectMenu"), `placeholder` and `truncate` (`"end"`, the default, or `"middle"`, "A trigger cut in the middle, and a placeholder"). An option's `description` is "Options with a description line"; its `title` is the full text shown as the row's and the trigger's `title` (default none).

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

### Requirement: The SelectMenu search and list

The search field SHALL be the `combobox` (named by `searchLabel`, `aria-expanded="true"`, `aria-controls` the list, `aria-autocomplete="list"`, `aria-activedescendant`), empty and focused on each open. The list is a `listbox` named by the field label (a plain region while it holds only a message). With no query: a section `suggested`, then `rest`, no value twice. With a query: one flat list of matches in `options` order. No match: only `MenuMessage` `empty` with `noMatch`, followed by the action block when the select has `actions` ("Actions under the list of a SelectMenu"); the list is then a `listbox` that holds the actions, and no row is active until an arrow key is pressed.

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

#### Scenario: No match with actions

- **GIVEN** a searchable select with two `actions`
- **WHEN** the person types a query that no option matches
- **THEN** the list is a `listbox` that holds the message and, under a `MenuDivider`, the two actions as options; no option is active, Enter does nothing, and ArrowDown makes the first action active

## ADDED Requirements

### Requirement: Options with a description line

A row of a `SelectMenu` (`ComboboxOption`, Figma MenuItem) SHALL take an optional `description`. With it the row SHALL have two lines of text: the label in `body` and `text-default`, which wraps to at most two lines, then the description in `caption` and `text-subtle` on one line, cut at the end if it does not fit; the check slot of "Options with trailing text and a check" stays at the right, centred on the row's height. The label of such a row SHALL break only after `_`, `-`, `.` or a space, and anywhere else only when a part between two such characters does not fit on one line. A label that does not fit in two lines SHALL be cut in the middle: characters in its middle are replaced by "…" so that its start and its end are kept, about as many characters of each; it is cut again when the width changes. The row's `title` SHALL be the option's `title` (the whole text), and its accessible name the whole label followed by the description, never the cut text. A row with `description` is as tall as its text needs, at least `size-control-m`; the list keeps its maximum height and scrolls. A row without `description` SHALL be unchanged: one line, cut at the end, with `trailing` at the right. `description` and `trailing` SHALL NOT be used together in one list.

#### Scenario: Two lines

- **WHEN** a menu shows the rows "orders.csv" with the description "CSV · 30,534 rows" (chosen) and "CRM" with "PostgreSQL"
- **THEN** each row shows its label in `body` / `text-default` and under it the description in `caption` / `text-subtle`, only "orders.csv" shows the check at the right, and the accessible name of the first is "orders.csv CSV · 30,534 rows"

#### Scenario: Wrapping and the middle cut

- **GIVEN** a 280 px menu
- **WHEN** it shows a row whose label is "monthly_sales_by_region-2024.final.csv", and one whose label is "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv"
- **THEN** the first wraps onto two lines at one of `_`, `-` or `.` with no word broken; the second shows two lines with an "…" inside them and ends with "v12.csv", and its `title` is the whole label

#### Scenario: Time zone and currency keep one line

- **WHEN** the Time zone and the currency menus are opened
- **THEN** their rows have one line, the trailing text at the right and no description

#### Scenario: Contrast and checks

- **WHEN** the Storybook stories of a menu with description rows (closed, open, a long label, chosen) are checked in the light and the dark theme
- **THEN** `text-subtle` on `surface-popover` and on `surface-sunken` is at least 4.5:1, the a11y check (axe) passes with no new allowlist entry, and the layout check passes

### Requirement: Actions under the list of a SelectMenu

When `SearchableSelect` has `actions`, its `SelectMenu` SHALL end with them: a `MenuDivider`, then one row per action in the given order, with its 16 px icon before the label in `icon-muted` (the `icon` of `ComboboxOption`), the label in the row's text style, no check slot and no trailing text. The block SHALL be inside the scrolling list after the option rows, and SHALL be shown with no query, with a query and when nothing matches; it is never filtered by the query. In the `listbox` the actions SHALL be `role="option"` rows in one `role="group"` of their own, with `aria-selected="false"`, reached by ArrowDown from the last option and ArrowUp from the first action. Enter on an active action, or a click on it, SHALL close the menu with no change of the value, not call `onChange`, and then call the action's `onSelect`; focus is then the caller's (a dialog it opens takes it). When the menu holds the actions and no option there SHALL still be a search field, the message and the actions; a select with no options at all is the caller's to avoid. Without `actions` the menu SHALL be unchanged.

#### Scenario: The block

- **WHEN** a searchable select with the options "A", "B" and the actions "Upload CSV…" (`file-text`) and "Connect Postgres…" (`database`) is opened
- **THEN** after "B" there is a divider and the two actions with their icons and no check slot, in one `role="group"`, and the last action is the last row of the list

#### Scenario: Keys

- **GIVEN** the menu is open on "B" with no query
- **WHEN** the person presses ArrowDown, and then Enter
- **THEN** "Upload CSV…" was active, the menu closes, the value is still "B", `onChange` was not called, and the action's `onSelect` was called once

#### Scenario: Kept during a search

- **WHEN** the person types "a", and then "zz"
- **THEN** with "a" the list holds "A" and the two actions, with "zz" the message and the two actions

### Requirement: A trigger cut in the middle, and a placeholder

With `truncate="middle"` the trigger of `SearchableSelect` SHALL show its text on one line cut in the middle when it does not fit: characters in its middle are replaced by "…" so that its start and its end are kept, about as many characters of each, cut again when the trigger's width changes; its `title` SHALL be the chosen option's `title` (the whole text). The accessible name stays the label followed by the whole value text. With `placeholder` and no chosen option the trigger SHALL show the placeholder in `text-subtle`, and its accessible name is the label followed by the placeholder; the placeholder is not an option, not in the list, and cannot be chosen. Without these props the trigger is unchanged ("The searchable select trigger").

#### Scenario: The middle cut

- **GIVEN** a 300 px trigger with `truncate="middle"` whose value text is "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv"
- **WHEN** it is rendered, and later the trigger is 200 px wide
- **THEN** each time it shows one line that starts with "quarterly", ends with "v12.csv" and has "…" inside, its `title` is the whole text, and its accessible name ends with the whole text

#### Scenario: The placeholder

- **WHEN** a searchable select "Data source" with `placeholder` "Choose a source" and no value is rendered, and its menu is opened
- **THEN** the trigger reads "Choose a source" in `text-subtle`, its accessible name is "Data source Choose a source", no row of the list is "Choose a source", and no row has the check
