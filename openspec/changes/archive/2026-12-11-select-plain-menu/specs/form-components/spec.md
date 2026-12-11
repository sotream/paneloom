## ADDED Requirements

### Requirement: The plain select menu

Every select of the app SHALL open the design-system `SelectMenu`; no `<select>` element SHALL remain in `packages/frontend` or `packages/design-system` (a test greps for it). A select without `searchable` (`SelectInput` of `src/ui`, the operator and measure selects of the alert form, the "Event" filter of Activity, the SSL mode, the day of the month, the sort setting of the inspector) SHALL render `SearchableSelect` with `search={false}`, the `SelectMenu` variant `content=plain` (Figma PTD-Components, Forms): the surface of the searchable menu (`surface-popover`, `border-strong`, `radius-widget`, `shadow-popover`), without the search row and its divider; rows of `size-control-m` (32 px), the chosen one with the check on the right, the hovered or active row on `surface-hover`; as wide as the trigger and at least 280 px; no cap of 8 rows (that cap exists to make room for the search row): the menu is as tall as the window allows, opens upward when there is more room above, and otherwise shrinks and its list scrolls in a `ScrollArea` (thin scrollbar and the fade over the bottom edge, as in a table). The `<option>` children of `SelectInput` are read as the options; `onChange` gets the value. The keyboard and the screen reader SHALL be those of a native select: the trigger is a `button` (`aria-haspopup="listbox"`) named by the label and the value; ArrowDown, ArrowUp, Home and End move the active row, typing jumps to the first row whose text starts with what was typed (kept for 700 ms; one letter repeated cycles through the rows that start with it) and never filters, Enter (and a space with nothing typed) chooses, Escape closes and gives focus back to the trigger, Tab closes; the list is a `listbox` named by the label and the chosen row is `aria-selected`.

#### Scenario: Activity filter

- **WHEN** the "Event" filter of Settings → Activity (14 rows) is opened
- **THEN** a custom menu shows all 14 rows with no search row and no scrolling in a tall window, the chosen row has the check on the right, and the menu follows the theme in light and dark

#### Scenario: A short window

- **WHEN** a plain select with 14 rows is opened in a window 320 px high
- **THEN** the menu lies inside the window, its list scrolls, and the fade shows over the bottom edge until the end

#### Scenario: Typeahead

- **WHEN** the menu is open and the person types "ex"
- **THEN** the first row that starts with "ex" is active, no row is hidden, and Enter chooses it

#### Scenario: No native select

- **WHEN** the sources of the frontend and the design system are searched for a `<select` element
- **THEN** there is none

## MODIFIED Requirements

### Requirement: The searchable select

`SelectInput` of `src/ui` SHALL take a `searchable` prop (Figma Select `searchable=true`, 615:24168) for one value from a long list: it then takes options as data and renders the design-system `SearchableSelect` (a trigger and its `SelectMenu`, 615:24257) in the same `FormField`. Without `searchable` it is the same select with the plain menu ("The plain select menu"): there is no native `<select>` in the app; with `readOnly` it is "The read-only select". No shadcn, Radix or cmdk is added; it reuses `Combobox`, `ComboboxOption`, `MenuSection`, `MenuMessage` and `useTopLayer`.

#### Scenario: Without searchable, and read-only

- **WHEN** a `SelectInput` is rendered without `searchable`, and another with `searchable` and `readOnly`
- **THEN** the first is the `SearchableSelect` with `search` false of "The plain select menu", and the second is the read-only input of "The read-only select", which opens no menu

#### Scenario: The field's links

- **WHEN** a searchable `SelectInput` "Time zone" is rendered with a hint, and then with an error
- **THEN** the trigger has the `FormField`'s `id` and `aria-describedby` naming the hint, then the error, and `aria-invalid="true"` with the error

#### Scenario: No new dependency

- **WHEN** the `package.json` files and the lockfile are compared with `main` before this change
- **THEN** no package is added

## REMOVED Requirements

### Requirement: The native select

**Reason**: The designer's issue #1029 decides that every Select uses the custom menu; the native menu ignores the theme (a light popup in the dark theme) and makes the same control look different depending on a prop.

**Migration**: "The plain select menu" replaces it. `SelectInput` without `searchable` renders `SearchableSelect` with `search={false}`; `NativeSelect` is replaced by `PlainSelect` in `src/ui`.
