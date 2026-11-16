## ADDED Requirements

### Requirement: Button

`Button` SHALL render a native `button` with `variant` (`primary`, `secondary`, `ghost`, default `secondary`), `size` (`m` 32 px high, `s` 28 px high, default `m`), an optional leading `icon` and its label as children. It SHALL take every colour, size, radius, space and text style from the exported variables, apply hover and focus with `:hover` and `:focus-visible`, and show the disabled look with colour only, never with opacity. Disabled SHALL be the native `disabled` attribute. `primary` is the one main action of a group, `ghost` is neutral and never accent. The focus ring SHALL be `var(--focus-ring, var(--effect-focus-ring-canvas))`.

#### Scenario: Variants and sizes

- **WHEN** a Button is rendered with each `variant` and `size`
- **THEN** it has the class of that variant and size, a height of `var(--size-control-m)` or `var(--size-control-s)`, and padding `var(--space-3)` for `m` or `var(--space-2)` for `s`

#### Scenario: Disabled

- **WHEN** a Button has `disabled`
- **THEN** the element is a native disabled button, its text colour is `text-subtle` (secondary and ghost) or its background `surface-inverse-disabled` (primary), and no `opacity` is set

#### Scenario: Focus ring follows the context

- **WHEN** a Button is focused by keyboard inside an element that sets `--focus-ring: var(--effect-focus-ring-surface)`
- **THEN** its box shadow is the surface ring; outside such an element it is the canvas ring (2 px `surface-canvas`, then 4 px `accent-fill`)

#### Scenario: Both themes

- **WHEN** the dark theme is active
- **THEN** no component rule changes; the colours follow the token aliases

### Requirement: IconButton

`IconButton` SHALL render a native `button` of 28 x 28 px with one icon and SHALL require an `aria-label`. With `pressed` it SHALL set `aria-pressed` and use the `accent-wash` background. Its focus ring SHALL be `var(--focus-ring, var(--effect-focus-ring-surface))`, because it lives on widget surfaces and popovers. It SHALL NOT be used for a primary action or an action that needs a visible label.

#### Scenario: Required label

- **WHEN** an IconButton is rendered without `aria-label`
- **THEN** the type check fails, and at runtime in development it throws an error naming the component

#### Scenario: Pressed

- **WHEN** `pressed` is true
- **THEN** the button has `aria-pressed="true"` and the `accent-wash` background; with `pressed` false (not omitted) `aria-pressed="false"`; with `pressed` undefined no `aria-pressed`

### Requirement: ShowQuery

`ShowQuery` SHALL open the widget's query and source. With `label` true it SHALL render a ghost Button with the code icon and the text "Show query" (size `s` in a widget header, `m` next to Retry or Cancel in a widget body); with `label` false it SHALL render an IconButton with `aria-label` "Show query".

#### Scenario: Two forms

- **WHEN** ShowQuery is rendered with `label` true and then false
- **THEN** the first has the visible text "Show query", the second has the accessible name "Show query" and no visible text
