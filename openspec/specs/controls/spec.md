# controls Specification

## Purpose
TBD - created by archiving change add-design-system-foundations. Update Purpose after archive.

## Requirements

### Requirement: Button

`Button` SHALL render a native `button` with `variant` (`primary`, `secondary`, `ghost`, default `secondary`), `size` (`m` 32 px high, `s` 28 px high, default `m`), an optional leading `icon` and its label as children. It SHALL take every colour, size, radius, space and text style from the exported variables, apply hover and focus with `:hover` and `:focus-visible`, and show the disabled look with colour only, never with opacity. Disabled SHALL be the native `disabled` attribute and SHALL NOT react to hover. `primary` is the one main action of a group, `ghost` is neutral and never accent. The focus ring SHALL be a 2 px gap in `var(--ring-offset, var(--color-surface-canvas))` followed by a 4 px `accent-fill` ring; a `ghost` Button in focus also SHALL have the hover background.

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

### Requirement: IconButton

`IconButton` SHALL render a native `button` of 28 x 28 px with one icon and SHALL require an `aria-label`. With `pressed` it SHALL set `aria-pressed` and use the `accent-wash` background. Its focus ring SHALL be the same ring as the Button's, with the hover background. It SHALL NOT be used for a primary action or an action that needs a visible label.

#### Scenario: Required label

- **WHEN** an IconButton is rendered without `aria-label`
- **THEN** the type check fails, and at runtime in development it throws an error naming the component

#### Scenario: Pressed

- **WHEN** `pressed` is true
- **THEN** the button has `aria-pressed="true"` and the `accent-wash` background; with `pressed` false (not omitted) `aria-pressed="false"`; with `pressed` undefined no `aria-pressed`

### Requirement: ShowQuery

`ShowQuery` SHALL open the widget's query and source. With `label` true it SHALL render a ghost Button with the code icon and the text "Show query" (size `s` in a widget header, `m` next to Retry or Cancel in a widget body); with `label` false it SHALL render an IconButton with `aria-label` "Show query". It SHALL take `ariaLabel`, which replaces the accessible name in both forms (the visible text of the labelled form stays "Show query"), `expanded`, which sets `aria-expanded`, and `disabled`, which sets the native `disabled` attribute.

#### Scenario: A distinct name

- **WHEN** `ariaLabel` is "Show query of Leads" in the labelled form
- **THEN** the button's accessible name is "Show query of Leads" and its visible text is "Show query"

#### Scenario: Disabled and expanded

- **WHEN** `disabled` is true and `expanded` is false
- **THEN** the button is disabled and has `aria-expanded="false"`

### Requirement: Pressed state

`Button` and `IconButton` SHALL scale to 0.98 while pressed (`:active`), over `--motion-duration-fast` with `--motion-ease-standard`, and SHALL NOT change any colour, background, border or shadow for it. A disabled one SHALL NOT scale. Menu items and dashboard cards SHALL have no pressed state.

#### Scenario: A press

- **WHEN** the pointer is pressed on an enabled `Button`
- **THEN** it is scaled to 0.98 for as long as it is pressed and its colours are those it had before

#### Scenario: A disabled button

- **WHEN** the pointer is pressed on a disabled `IconButton`
- **THEN** it does not scale
