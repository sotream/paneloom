# controls Specification

## Purpose
TBD - created by archiving change add-design-system-foundations. Update Purpose after archive.

## Requirements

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
