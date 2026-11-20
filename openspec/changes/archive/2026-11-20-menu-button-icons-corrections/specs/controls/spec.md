## ADDED Requirements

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

