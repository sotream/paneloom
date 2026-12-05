## MODIFIED Requirements

### Requirement: The native select

This requirement refines `select.pl-field-native` of "The connection and token forms use the form components": the select stays a native `<select>`, and besides the class it gets a wrapper that draws its chevron, so it is no longer CSS only. Every `select.pl-field-native` of the app (the `SelectInput` of `src/ui` and the operator select of the alert form) SHALL be rendered inside a `span.pl-select` that holds the select and, after it, the design-system `ChevronDownIcon` (Lucide `chevron-down`, 16 px, `aria-hidden`, `pointer-events: none`).

- **Closed field**: the browser's arrow SHALL be off (`appearance: none`). The chevron SHALL be in `icon-subtle`, vertically centred, `space-3` from the field's right edge, and the select SHALL keep `space-2` between its value and the chevron: its right padding is `space-3` + 16 px + `space-2`. Height, border, radius, fill, focus ring, hover, error and disabled stay those of `pl-field-native`. A disabled select's chevron is `text-subtle`.
- **Open list**, only inside `@supports (appearance: base-select)`: the select and its `::picker(select)` SHALL use `appearance: base-select`, and the list SHALL look like the design-system Menu: `surface-popover`, a 1 px `border-strong` border, `radius-widget`, `shadow-popover`, `space-1` padding top and bottom, at least the width of the field and 4 px (`space-1`) below it. Each `option` SHALL look like a `MenuItem`: `size-control-m` high, `0 space-3` padding, the `control` text style in `text-default`, `surface-hover` on hover and on keyboard focus. The chosen option SHALL be `accent-wash`. The browser's own marks (`::picker-icon` and `option::checkmark`) SHALL be hidden, since the chevron is drawn by the wrapper.
- **Where `appearance: base-select` is not supported** (Firefox, some Safari versions) the open list SHALL be the browser's own, unstyled; the closed field looks the same as above.

The value, the events, the keyboard and the form submission stay those of the native select. The select of the inspector's sort setting (`setting__sort`, not a `pl-field-native`) is not changed here.

#### Scenario: The closed field

- **WHEN** a `SelectInput` "Role" with the value "editor" is rendered
- **THEN** the `select` has `appearance: none`, the chevron after it is 16 px in `icon-subtle` with its right edge `space-3` from the field's right edge, and the select's right padding is `space-3` + 16 px + `space-2`

#### Scenario: The open list where supported

- **GIVEN** a browser where `CSS.supports("appearance", "base-select")` is true
- **WHEN** the "Role" select is opened
- **THEN** its picker has `surface-popover`, `border-strong`, `radius-widget` and `shadow-popover`, each option is `size-control-m` high, and the chosen option is `accent-wash`

#### Scenario: The fallback

- **GIVEN** a browser without `appearance: base-select`
- **WHEN** the "Role" select is opened
- **THEN** the browser's own list opens, and choosing an option sets the value as before

#### Scenario: The chevron does not catch the pointer

- **WHEN** the chevron of a select is clicked
- **THEN** the select receives the click and opens

### Requirement: Options with trailing text and a check

`ComboboxOption` SHALL take `trailing` and `selected` (Figma MenuItem `trailing`, 253:1829). The label truncates; `trailing` follows in `text-subtle`, tabular figures, never truncated; with `selected` defined a 16 px check slot ends the row, `CheckIcon` drawn only when true. `aria-selected` then follows `selected`; the active row is the one `aria-activedescendant` names, in `surface-hover`, and hover makes a row active. Options without the props are unchanged. The check slot and `trailing` SHALL be used only in lists where a row can be selected; action menus, where no row is ever checked, have neither (decided by the designer on #713).

#### Scenario: Trailing text and the check slot

- **WHEN** the rows "Kyiv" `UTC+2` (chosen), "Kolkata" `UTC+5:30` and a row with a label too long for the menu and `UTC−3` are shown
- **THEN** every trailing text is shown whole in `text-subtle` with `font-variant-numeric: tabular-nums`, the long label ends in an ellipsis, the right edges of the trailing texts are at the same x in every row, only "Kyiv" shows the check mark, "Kyiv" has `aria-selected="true"` and the others `aria-selected="false"`

#### Scenario: One highlight

- **GIVEN** the menu is open with "Kyiv" active
- **WHEN** the pointer hovers "Lisbon"
- **THEN** "Lisbon" is the active option named by `aria-activedescendant` and is the only row in `surface-hover`

#### Scenario: Share is unchanged

- **WHEN** the Share picker's `ComboboxMenu` is open with ArrowDown pressed once
- **THEN** its options have no check slot and no trailing text, and the active option has `aria-selected="true"` as before

#### Scenario: Contrast and checks

- **WHEN** the Storybook stories of the searchable select (closed, open on the default content, results, empty, a long label) are checked in the light and the dark theme
- **THEN** `text-subtle` on `surface-popover` and on `surface-hover` is at least 4.5:1, the a11y check (axe) passes with no new allowlist entry, and the layout check passes

### Requirement: Combobox and ComboboxMenu

The design system SHALL provide `Combobox` `{ label, placeholder, value, onValueChange, open, activeId?, onKeyDown?, children }`, a text field that filters a list shown under it, and `ComboboxMenu`, that list. They follow the ARIA combobox pattern with a listbox popup.

- `Combobox`: a field 32 px high with the look of `TextField` (`border-control`, `radius-control`, `surface-default`, the `control` text style, `text-subtle` placeholder, the same hover, focus and disabled states), the `search` icon (16 px, `icon-muted`, `aria-hidden`) at its left with `space-2` between it and the text. The `input` SHALL have `role="combobox"`, `aria-expanded` (the `open` prop), `aria-controls` naming the `ComboboxMenu`, `aria-autocomplete="list"`, `aria-activedescendant` naming the active option while one is active, and an accessible name (`label`; the visible heading above the field may be that name).
- `ComboboxMenu`: a `role="listbox"` popup under the field, 4 px (`space-1`) below it and as wide as it, with the look of the design-system `Menu` (`surface-popover`, 1 px `border-strong`, `radius-widget`, `shadow-popover`, `space-1` padding top and bottom), in the top layer like an open menu ("An open menu is in the top layer"), at most 320 px high and scrolling past that. Its options SHALL be `role="option"` rows with the look of a `MenuItem` (`size-control-m` high, `0 space-3` padding, the `control` text style, an optional 16 px leading icon in `icon-muted`), `surface-hover` when active; it can hold `MenuSection`s and a `MenuMessage` (`dialog-notice`, "Menu sections and messages").
- Keys, with focus staying in the field: ArrowDown and ArrowUp move the active option (and open the menu when it is closed and has options), skipping section labels and messages; Enter chooses the active option; Escape closes an open menu and, only when it is closed, is left to the dialog; typing changes the value and keeps the menu open. A pointer click on an option chooses it. Choosing SHALL NOT move focus out of the field.

#### Scenario: The field (Figma 509:13853)

- **WHEN** a `Combobox` is rendered empty and filled, at rest and with keyboard focus, in both themes
- **THEN** it is 32 px high with the `search` icon at its left, the placeholder "Search by name, or type a group" in `text-subtle` when empty, and the focus ring of `TextField` when focused

#### Scenario: Results (Figma 510:13807)

- **WHEN** the menu is open with a section "People" holding "Finn Larsen" and "Fiona Chen" and a section "Groups" holding "finance" and "Add group “fin”"
- **THEN** the field has `aria-expanded="true"`, the popup is a `listbox` with four `option`s in two groups, and ArrowDown twice makes "Fiona Chen" active through `aria-activedescendant` while focus stays in the field

#### Scenario: Empty and loading (Figma 510:13861, 510:13881)

- **WHEN** the menu shows a `MenuMessage` `empty` "No people match “xyz”." with the option "Add group “xyz”", and later only a `MenuMessage` `loading` "Searching…"
- **THEN** in the first case ArrowDown makes "Add group “xyz”" active and the message is skipped; in the second there is no option to make active

#### Scenario: Escape

- **GIVEN** a `Combobox` with its menu open inside a dialog
- **WHEN** the person presses Escape once, then again
- **THEN** the first Escape closes the menu and leaves the dialog open, and the second is the dialog's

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
- **THEN** `text-subtle` on `surface-popover` and on `surface-hover` is at least 4.5:1, the a11y check (axe) passes with no new allowlist entry, and the layout check passes
