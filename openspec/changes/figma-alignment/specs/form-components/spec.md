## ADDED Requirements

### Requirement: ComboboxMenu rows keep control text

A `ComboboxMenu` option SHALL have the box of a `MenuItem` (`size-control-m` high, `0 space-3` padding) with its text in `control`, whatever text style `MenuItem` uses.

#### Scenario: An option

- **WHEN** a `ComboboxMenu` is open
- **THEN** its rows are 32 px high with `control` text

### Requirement: FileDrop while uploading

While uploading, `FileDrop` SHALL have a solid 1 px `border-default` border, and its Cancel SHALL be a ghost button with the `x` icon.

#### Scenario: Uploading

- **WHEN** a file is being uploaded
- **THEN** the border is solid and Cancel is ghost with an x

### Requirement: RadioOption type

The label of a `RadioOption` SHALL be in `body-strong` and its description in `body`.

#### Scenario: A described option

- **WHEN** a `RadioOption` with a description is rendered
- **THEN** the label is `body-strong` and the description `body`
