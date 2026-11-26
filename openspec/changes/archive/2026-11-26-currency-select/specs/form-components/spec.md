## ADDED Requirements

### Requirement: A first option outside the sections

`SearchableSelect` SHALL take an optional `leading` option (`{ value, label }`, Figma 617:24376). With no query it is the first row, above the first section and in none. It is an option like the others: check slot, `aria-selected`, `valueText`, reached by ArrowUp from the first row of the first section, active and in view on opening when it is the value, chosen by Enter or a click. With a query it is never listed, whatever `match` returns. Without `leading` nothing changes.

#### Scenario: First, outside the sections

- **GIVEN** a searchable select with `leading` "None — show plain numbers", `suggested` `["UAH"]` and the value `UAH`
- **WHEN** the menu opens and the person presses ArrowUp once
- **THEN** the first row of the listbox is "None — show plain numbers", it is in no `role="group"`, the group "Suggested" follows it, and after ArrowUp it is the active option

#### Scenario: Not a result

- **WHEN** the person types a query that the label of `leading` contains
- **THEN** the flat results do not include it

#### Scenario: Chosen

- **WHEN** the person opens the menu on another value and presses Enter on the leading row
- **THEN** `onChange` is called once with its value, the trigger shows its `valueText`, and on the next opening it has the check and `aria-selected="true"`

#### Scenario: Time zone unchanged

- **WHEN** the report dialog's Time zone is opened
- **THEN** it has no row before "Your time zone"
