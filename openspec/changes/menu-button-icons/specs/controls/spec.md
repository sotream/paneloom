## ADDED Requirements

### Requirement: A trailing icon on Button

`Button` SHALL take an optional `trailingIcon`, a 16 px icon drawn after the label with `space-2` between them, for a button that opens a menu (the usual icon is `ChevronDownIcon`). It SHALL have the same colour as the leading `icon` of that variant and state (`icon-inverse` on primary and danger, `icon-default` on secondary and on hover or focus of ghost, `icon-muted` on ghost and on disabled primary and danger, `icon-subtle` on disabled secondary and ghost), SHALL be `aria-hidden`, and SHALL not change the height, the padding or the accessible name. Without it a `Button` SHALL render as before.

#### Scenario: Chevron after the label

- **WHEN** a secondary `m` Button "Add source" has `icon={<PlusIcon />}` and `trailingIcon={<ChevronDownIcon />}`
- **THEN** its children are the plus, the label and the chevron in that order, the chevron is `aria-hidden`, and the accessible name is "Add source"

#### Scenario: Colour follows the icon

- **WHEN** the same trailing icon is in a primary, a ghost and a disabled secondary Button
- **THEN** it has the colour of that Button's leading icon

#### Scenario: Off by default

- **WHEN** a Button has no `trailingIcon`
- **THEN** its markup is the same as before this change

### Requirement: The Menu button trigger has a chevron

`Menu` with `trigger="button"` SHALL draw `ChevronDownIcon` after its label, in the colour of its leading icon, `aria-hidden`, so the accessible name stays its label. The other triggers are unchanged.

#### Scenario: Add source

- **WHEN** `Menu trigger="button" text="Add source" icon={<PlusIcon />}` is rendered
- **THEN** the button holds the plus, the label and the chevron in that order, and its name is "Add source"

### Requirement: The menu is placed from the trigger button

The open menu SHALL be placed from the trigger button's box, not from the `Menu` root, so a root stretched by its parent (a flex row) does not move the menu away from the button.

#### Scenario: A stretched root

- **WHEN** a `Menu` sits in a flex row taller than its button and is opened
- **THEN** the menu's top is `space-1` below the button's bottom (or above the button when it does not fit)

