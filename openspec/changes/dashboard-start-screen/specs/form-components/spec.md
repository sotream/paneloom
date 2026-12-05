## MODIFIED Requirements

### Requirement: Actions under the list of a SelectMenu

When `SearchableSelect` has `actions`, its `SelectMenu` SHALL end with them: a `MenuDivider`, then one row per action in the given order, with its 16 px icon before the label in `icon-muted` (the `icon` of `ComboboxOption`), the label in the row's text style, no check slot and no trailing text. The block SHALL be inside the scrolling list after the option rows, and SHALL be shown with no query, with a query and when nothing matches; it is never filtered by the query. In the `listbox` the actions SHALL be `role="option"` rows in one `role="group"` of their own, with `aria-selected="false"`, reached by ArrowDown from the last option and ArrowUp from the first action. Enter on an active action, or a click on it, SHALL close the menu with no change of the value, not call `onChange`, and then call the action's `onSelect`; focus is then the caller's (a dialog it opens takes it). When the menu holds the actions and no option there SHALL still be a search field, the message and the actions; a select with no options at all is the caller's to avoid. Without `actions` the menu SHALL be unchanged.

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

### Requirement: A ghost trigger for the searchable select

The searchable `SelectInput` SHALL take an optional `trigger="ghost"` with an optional `leadingIcon`. A ghost trigger SHALL look like a ghost `Button` of size `s` (`size-control-s` high, no border, no fill at rest, `surface-hover` on hover, the focus ring of a button on keyboard focus) and hold, in one line, the leading icon, the value text (`valueText` of the chosen option, cut as `truncate` says) and `chevron-down`. It SHALL have no visible label; its accessible name SHALL be the `label` followed by the value, as for the framed trigger. Everything else (the keys that open it, `aria-haspopup`, `aria-expanded`, `aria-controls`, the `SelectMenu` popup and its placement, the search, the actions) SHALL be those of the framed trigger. Without `trigger` the framed trigger is unchanged. It SHALL have stories in light and dark: at rest, hovered, keyboard-focused, open, and with a long name cut in the middle.

#### Scenario: A ghost trigger

- **WHEN** a searchable select with `trigger="ghost"`, `label="Data source"`, `leadingIcon` the `database` icon and the value "CRM" is rendered
- **THEN** it is a `button` with no border, the icon, "CRM" and a chevron, named "Data source CRM", with `aria-haspopup="listbox"`; it is `size-control-s` high and its fill is `surface-hover` while hovered

#### Scenario: The framed trigger is unchanged

- **WHEN** the "Time zone" searchable select is rendered with no `trigger`
- **THEN** it looks and behaves as before this change
