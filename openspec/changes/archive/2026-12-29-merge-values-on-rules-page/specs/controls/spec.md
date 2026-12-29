## MODIFIED Requirements

### Requirement: Button

`Button` SHALL be a native `button`: `variant` `primary`, `secondary` (default), `ghost` or `danger`; `size` `m` 32 px (default) or `s` 28 px; a leading `icon`; its label. A `ghost` one has an icon unless the designer’s mockup draws none. All looks come from token variables; hover and focus are CSS; disabled is the native attribute, colour only. `primary` is the one main action of a group. Focus: a 2 px gap in `--ring-offset` (canvas by default) then a ring.

#### Scenario: Variants and sizes

- **WHEN** a Button is rendered with each `variant` and `size`
- **THEN** it has the class of that variant and size, a height of `var(--size-control-m)` or `var(--size-control-s)`, and padding `var(--space-3)` for `m` or `var(--space-2)` for `s`

#### Scenario: Disabled

- **WHEN** a Button has `disabled`
- **THEN** the element is a native disabled button, its text colour is `text-subtle` (secondary and ghost) or its background `surface-inverse-disabled` (primary), and no `opacity` is set

#### Scenario: The ring follows the surface

- **WHEN** a Button is focused by keyboard inside an element that sets `--ring-offset: var(--color-surface-default)`
- **THEN** the gap of its ring is that colour; outside such an element the gap is `surface-canvas`, and the outer ring is `accent-fill` in both

#### Scenario: No ring after a click

- **WHEN** a Button is clicked with a pointer
- **THEN** no ring is shown, because the ring is on `:focus-visible` only

#### Scenario: Both themes

- **WHEN** the dark theme is active
- **THEN** no component rule changes; the colours follow the token aliases

#### Scenario: A ghost Button has an icon

- **WHEN** a `ghost` Button is rendered with `icon={<CloseIcon />}` and the label "Clear"
- **THEN** its children are the 16 px icon and then the label, and a `ghost` Button written without `icon` fails the type check

#### Scenario: Other variants stay optional

- **WHEN** a `primary`, `secondary` or `danger` Button is rendered without `icon`
- **THEN** it renders as before and the type check passes
