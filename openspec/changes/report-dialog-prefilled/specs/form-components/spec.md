## ADDED Requirements

### Requirement: The read-only select

A select of the forms (`SelectInput` of `src/ui`) SHALL have a `readonly` state (Figma: Select `state=readonly`) for a value the person sees but cannot change: a focusable text input with `readonly` holding the chosen value's text, not a `select`, so it opens no list. It keeps the label, hint and error links, height, radius, padding and text style of "The native select", and has no chevron, no border, the `surface-sunken` fill and no hover change.

#### Scenario: The read-only field

- **WHEN** a `SelectInput` "Dashboard" is rendered read-only with the value "Shop sales"
- **THEN** it renders an `input` with `readonly` and the value "Shop sales", no `select` and no chevron, a `surface-sunken` background, a border width of 0 and the height `size-control-m`

#### Scenario: Keyboard and screen reader

- **WHEN** the person tabs to the read-only "Dashboard" field and presses Space, Enter, Alt+Down and a letter
- **THEN** the field has focus with the focus ring, no list opens, the value stays "Shop sales", and its accessible name is "Dashboard" with the read-only state exposed

#### Scenario: Pointer

- **WHEN** the read-only field is clicked or hovered
- **THEN** no list opens and its fill stays `surface-sunken`

#### Scenario: Contrast and focus ring

- **WHEN** the read-only field is shown in the light and the dark theme and focused by keyboard
- **THEN** `text-default` on `surface-sunken` is at least 4.5:1 and the focus ring of `pl-field-native` is drawn
