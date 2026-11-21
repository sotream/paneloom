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
