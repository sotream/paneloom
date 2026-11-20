## MODIFIED Requirements

### Requirement: Button

`Button` SHALL render a native `button` with `variant` (`primary`, `secondary`, `ghost`, default `secondary`), `size` (`m` 32 px high, `s` 28 px high, default `m`), a leading `icon` and its label as children. A `ghost` Button SHALL always have a leading `icon` (the type requires it), because its quiet look without a frame leaves the icon as the only mark of an action; `primary`, `secondary` and `danger` take an icon only when their own rule asks for one. It SHALL take every colour, size, radius, space and text style from the exported variables, apply hover and focus with `:hover` and `:focus-visible`, and show the disabled look with colour only, never with opacity. Disabled SHALL be the native `disabled` attribute and SHALL NOT react to hover. `primary` is the one main action of a group, `ghost` is neutral and never accent. The focus ring SHALL be a 2 px gap in `var(--ring-offset, var(--color-surface-canvas))` followed by a 4 px `accent-fill` ring; a `ghost` Button in focus also SHALL have the hover background.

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

## ADDED Requirements

### Requirement: PlugZapIcon and RotateCcwIcon

The design system SHALL export `PlugZapIcon` (the Lucide `plug-zap` icon, for "Test connection") and `RotateCcwIcon` (the Lucide `rotate-ccw` icon, for "Reset"), each in the icon wrapper of the other icons: 16 px by default, `size` and `className` props, the class `pl-icon`, `aria-hidden="true"`. `RotateCcwIcon` SHALL carry the class `pl-gesture--rotate-ccw`, which keeps the gesture when a caller gives its own `className`; `PlugZapIcon` has no gesture. The two icons SHALL be in the Figma icon set (the designer added `plug-zap` and `rotate-ccw` on 20 Nov 2026).

#### Scenario: The exports

- **WHEN** `PlugZapIcon` and `RotateCcwIcon` are imported from `@paneloom/design-system` and rendered
- **THEN** each is a 16 px `svg` with class `pl-icon` and `aria-hidden="true"`, and the second also has the class `pl-gesture--rotate-ccw`

#### Scenario: A custom class keeps the gesture

- **WHEN** `<RotateCcwIcon className="x" />` is rendered
- **THEN** its class contains `x` and `pl-gesture--rotate-ccw`

### Requirement: The rotate-ccw gesture

`rotate-ccw` SHALL have an icon gesture in `styles/icon-motion.css`: one turn of the icon about its centre, counter-clockwise, the reverse of the retry's turn (`pl-gesture-spin`), in a new keyframe `pl-gesture-spin-back` (`transform: none` to `rotate(-360deg)`). It SHALL follow the rules of the other icon gestures: it plays once, with `var(--motion-duration-gesture)` and `var(--motion-ease-standard)`, when the `IconButton`, `Button` or `MenuItem` around the icon is hovered or takes keyboard focus; never on load, never in a loop; not when the control is disabled or `aria-disabled`; none without hover (inside `@media (hover: hover)`); none under reduced motion (a matching `animation: none` rule in `@media (prefers-reduced-motion: reduce)`). Only the icon's own `path` parts move, about `12px 12px`, with `transform-box: view-box` and `overflow: visible` on the SVG.

#### Scenario: Plays on hover or focus

- **WHEN** a Button holds `RotateCcwIcon` and is hovered or takes keyboard focus on a device with hover
- **THEN** the icon's paths run `pl-gesture-spin-back` once

#### Scenario: Still when disabled and under reduced motion

- **WHEN** the Button is disabled, or the person prefers reduced motion
- **THEN** the icon does not move

#### Scenario: Both directions exist

- **WHEN** `icon-motion.css` is read
- **THEN** it has `pl-gesture-spin` (clockwise, `.pl-gesture--rotate`) and `pl-gesture-spin-back` (counter-clockwise, `.pl-gesture--rotate-ccw`), each with a hover rule and a reduced-motion rule
