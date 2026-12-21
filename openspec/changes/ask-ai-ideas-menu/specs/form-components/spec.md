## ADDED Requirements

### Requirement: The ideas menu popup (1 of 4)

The design system SHALL provide `IdeasMenu` `{ anchor, open, activeId, onActiveChange, onPick, sections, query, status, id }`: the surface of the `SelectMenu` popup without its search row, for a menu whose search is a field outside it.

#### Scenario: The popup

- **WHEN** the menu opens above a 308 px field in the 340 px panel
- **THEN** it is in the top layer 4 px above the field, 308 px wide, with `surface-popover`, a 1 px `border-strong` border, `radius-widget` and `shadow-popover`, and has no search row and no divider

### Requirement: The ideas menu popup (2 of 4)

It is built from `ComboboxMenu`, `MenuSection` and `MenuMessage` and has the look of "The SelectMenu popup": the top layer, `surface-popover`, a 1 px `border-strong` border, `radius-widget`, `shadow-popover`, `space-1` padding top and bottom.

It SHALL be as wide as its anchor (the field), with no minimum of 280 px, and above it, 4 px (`space-1`) from its top edge, flipping below under the rule of `chat-panel` "Accessibility, themes and widths of the ideas menu".

#### Scenario: More than eight rows

- **GIVEN** the menu holds 30 rows
- **THEN** the list is 256 px high and scrolls, and ArrowDown past the last visible row scrolls the active row into view

### Requirement: The ideas menu popup (3 of 4)

Its list is at most 256 px high (the same named custom property as the `SelectMenu` list, 8 rows of `size-control-m`) and at most the room on its side of the field less `space-4`, and scrolls past that; the sections have no sticky label.

A row SHALL be a `ComboboxMenu` option with a 16 px leading icon in `icon-muted` (`aria-hidden`), `surface-hover` when active, and its text on one line with an ellipsis.

#### Scenario: Little room above

- **GIVEN** the field is 120 px from the top of the viewport
- **THEN** the menu flips below the field and still lies inside the viewport

### Requirement: The ideas menu popup (4 of 4)

It SHALL have no focus of its own: the field keeps focus and names the active row with `aria-activedescendant`; a `mousedown` on it is prevented.

`status` is `rows`, `loading` (a `MenuMessage` `loading`) or an `empty` message text (a `MenuMessage` `empty`). The message of `empty` and `loading` is in a polite live region; a menu that holds only a message has no `listbox` role.

#### Scenario: Stories

- **WHEN** Storybook is built
- **THEN** `IdeasMenu` has stories in light and dark: with sections, with a flat list of matches, with "No ideas match", with "Loading ideas…", with a long row, with 30 rows, and in a 340 px and a 320 px container
