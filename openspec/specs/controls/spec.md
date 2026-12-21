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

`IconButton` SHALL render a native `button` of 28 x 28 px with one icon and SHALL require an `aria-label`. With `pressed` it SHALL set `aria-pressed` and use the `accent-wash` background: `pressed` is for real toggles (a pin, the eye) and for nothing that opens a panel. A button that opens a panel (Show query, Edit, the bell) is a disclosure, not a toggle: it SHALL pass `aria-expanded` and `aria-controls` (native attributes, which `IconButton` passes through) and SHALL have the same `accent-wash` background and `icon-default` colour while `aria-expanded` is `true`: the rule SHALL key on `[aria-expanded="true"]` as it does on `[aria-pressed="true"]`. Its focus ring SHALL be the same ring as the Button's, with the hover background. It SHALL NOT be used for a primary action or an action that needs a visible label.

#### Scenario: Required label

- **WHEN** an IconButton is rendered without `aria-label`
- **THEN** the type check fails, and at runtime in development it throws an error naming the component

#### Scenario: Pressed

- **WHEN** `pressed` is true
- **THEN** the button has `aria-pressed="true"` and the `accent-wash` background; with `pressed` false (not omitted) `aria-pressed="false"`; with `pressed` undefined no `aria-pressed`

#### Scenario: Expanded

- **WHEN** an `IconButton` has `aria-expanded` true and `aria-controls` "pl-inspector"
- **THEN** the button has `aria-expanded="true"`, `aria-controls="pl-inspector"`, the `accent-wash` background and no `aria-pressed`; with `aria-expanded` false no wash

### Requirement: ShowQuery

`ShowQuery` SHALL open the widget's query and source. With `label` true it SHALL render a ghost Button with the code icon and the text "Show query" (size `s` in a widget header, `m` next to Retry or Cancel in a widget body); with `label` false it SHALL render an IconButton with `aria-label` "Show query". It SHALL take `ariaLabel`, which replaces the accessible name in both forms (the visible text of the labelled form stays "Show query"), `expanded`, which sets `aria-expanded`, `controls`, which sets `aria-controls` (the id of the panel it opens), and `disabled`, which sets the native `disabled` attribute. While `aria-expanded` is `true` both forms SHALL have the `accent-wash` background (the ghost Button already has it; the icon form has it from the `IconButton` rule).

#### Scenario: A distinct name

- **WHEN** `ariaLabel` is "Show query of Leads" in the labelled form
- **THEN** the button's accessible name is "Show query of Leads" and its visible text is "Show query"

#### Scenario: Disabled and expanded

- **WHEN** `disabled` is true and `expanded` is false
- **THEN** the button is disabled and has `aria-expanded="false"`

#### Scenario: The icon form while open

- **WHEN** `label` is false, `expanded` is true and `controls` is "pl-inspector"
- **THEN** the button has `aria-expanded="true"`, `aria-controls="pl-inspector"` and the `accent-wash` background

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

### Requirement: Icon gestures, third set

Every icon inside a control (an `IconButton`, a `Button`, a `MenuItem`) that sets 1 and 2 left without a gesture SHALL have one, with the rules of sets 1 and 2: it plays once when the control around the icon is hovered or takes keyboard focus, with `var(--motion-duration-gesture)` and `var(--motion-ease-standard)`, inside `@media (hover: hover)`; never on load, never in a loop; not when the control is `:disabled` or `aria-disabled="true"`; none under reduced motion (a matching `animation: none` rule in `@media (prefers-reduced-motion: reduce)`); only the icon's own parts move, found by their place in the Lucide 1.72.0 SVG, with `overflow: visible` on the SVG and `transform-box: view-box` on the parts that leave the box. The gestures SHALL be: `plug-zap` the plug pushes in and the bolt flashes once; `play` nudges forward; `pause` the two bars close in; `upload` the arrow rises (the mirror of `download`); `link` the two links pull apart and snap back; `x` a quarter turn (like `plus`); `chevron-left` and `chevron-right` nudge in their direction; `arrow-up` lifts and returns; `arrow-up-narrow-wide` and `arrow-down-wide-narrow` the arrow steps in its direction; `table-2` the grid lines redraw one after another, the header line (`M3 9h18`) first and then the vertical line (`M9 3v18`), `var(--motion-stagger)` apart, never "rows appear"; `database` the middle disk hops; `file-text` the text lines appear one after another; `layout-grid` the cells pulse one after another; `mail` the flap opens slightly; `webhook` the nodes light one after another; `check` inside a button (the Copied state of `CopyButton`) the tick redraws; `pin-filled` the pin pulls up and returns, the pair of the pin's press; `chart-column` the bars grow one after another; `chart-line` the line draws itself from left to right. The gestures that draw a line (`table-2`, `check`, `chart-line`, the bars of `chart-column`) SHALL use the same rule: a dash a hair longer than the path, a long gap, and a hidden offset that puts the whole dash and its round caps outside the path, so that the first frame draws nothing; nothing is scaled to zero. Status icons that are not controls (a check in a list or a menu, a notice tone, a done step, `JobState`, the loader, pause as a state) SHALL NOT move.

#### Scenario: Plays on hover or focus

- **WHEN** a Button holds `PlayIcon` and is hovered or takes keyboard focus on a device with hover
- **THEN** the icon's parts run their keyframe once over `var(--motion-duration-gesture)`

#### Scenario: The table grid redraws

- **WHEN** a Button holds `table-2` and is hovered
- **THEN** the header line starts first, the vertical line starts `var(--motion-stagger)` later, and the frame does not move

#### Scenario: Still when disabled, aria-disabled or under reduced motion

- **WHEN** the control is disabled or `aria-disabled`, or the person prefers reduced motion
- **THEN** no set 3 icon moves

#### Scenario: Status icons stay still

- **WHEN** `CheckIcon` is rendered without `gesture` in a menu row, a list or a notice
- **THEN** it has no gesture class

#### Scenario: Every hover rule has its reduced rule

- **WHEN** `icon-motion.css` is read
- **THEN** each set 3 hover rule has a matching `animation: none` rule under `prefers-reduced-motion: reduce`, and every hover rule excludes `:disabled`, `[aria-disabled="true"]` and `[data-quiet]`

### Requirement: A toggle has a hover gesture and a press animation

A control that toggles a state (the theme toggle, the password eye, the table toggle of a widget header, a pin) SHALL have a hover gesture for the icon it shows now, and the change animation on press. The hover gesture SHALL NOT preview the press animation. After a press, the icon that the press brought in SHALL NOT play its hover gesture while the pointer or the focus is still on the button: the next gesture comes on the next hover or focus. `IconButton` SHALL implement this with `quietAfterPress` (default: true when `pressed` is defined): a click sets `data-quiet` on the button, every hover gesture rule excludes `[data-quiet]`, and the attribute is removed on `pointerenter`, `pointerleave` and `blur`. A gesture in progress at the press is cut. A control without `quietAfterPress` SHALL keep a gesture that is in progress when it is clicked.

#### Scenario: No replay after a press

- **WHEN** the pointer is on the theme toggle and the button is clicked
- **THEN** the button has `data-quiet`, and the icon that replaced the old one runs no hover gesture; after the pointer leaves and enters again, `data-quiet` is gone and the gesture plays on that hover

#### Scenario: Keyboard

- **WHEN** a toggle is pressed with Enter while it has focus
- **THEN** `data-quiet` is set, and it is removed on blur

#### Scenario: A plain button

- **WHEN** a button without `pressed` and without `quietAfterPress` is clicked
- **THEN** it has no `data-quiet`

### Requirement: The theme toggle's gestures

The hover gesture of the theme toggle SHALL be: with the sun, the rays turn slightly (the eight ray paths rotate about the centre and back); with the moon, it rocks a little (a rotation about the centre and back). The press SHALL keep its turn (`turn`: the incoming icon turns in). The comment at the top of `icon-motion.css` SHALL say that the toggles have both.

#### Scenario: Sun and moon

- **WHEN** the theme toggle shows the sun and is hovered, and again showing the moon
- **THEN** the rays turn, and the moon rocks, each once

### Requirement: TableChartIcon

The design system SHALL export `TableChartIcon`, one custom SVG of `viewBox` `0 0 24 24`, `stroke-width` 2, round caps and joins, `fill="none"`, `currentColor`, `aria-hidden="true"`, 16 px by default (`size`, `className`), with the props `glyph` (`"table"` or `"chart"`: the state it shows) and `chart` (`"BarChart"` or `"LineChart"`). Every animated part SHALL be one path with `pathLength="1"`, drawn or hidden by `stroke-dashoffset`: a part that is hidden SHALL draw nothing: its dash SHALL be 1.02 (a hair longer than the path) and its gap 4, and its offset SHALL be 1.02 plus the cap of that part (a round cap is 1 unit, which is 1 over the path's length in `pathLength` units), so that the whole dash, round caps included, lies outside the path (a zero-length dash would still leave a dot, and opacity is not used); and a part that is drawn SHALL be the plain solid path (a dashed stroke is rasterised a little differently from a solid one, so the dash is used only while a part is hidden or moving, and each rest state matches its Lucide icon). The parts SHALL be: the axis `M3 5v14a2 2 0 0 0 2 2h14`, always drawn; two 2 px stubs `M3 5V3` and `M19 21h2`, drawn only in the chart state; the frame cap `M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2` and the grid `M3 9h18` and `M9 21V3` (the Lucide line `M9 3v18` drawn from the baseline up: the grid lines retract into the axis that stays, the vertical one downwards into the baseline and the horizontal one left into the left axis, and draw back out of it), drawn only in the table state; the bars `M8 17v-3`, `M13 17V5`, `M18 17V9` (`BarChart`), drawn from the baseline up, or the line `M7 13l3-3 4 4 5-5` (`LineChart`), drawn left to right, drawn only in the chart state. At rest the table state SHALL match the Lucide `table-2` icon and the chart state the Lucide `chart-column` or `chart-line` icon: the same geometry at any size, and at 16 px the same pixels apart from a few anti-aliased edge pixels where separate paths meet (measured in Chrome: at most 73 of 255 on at most 176 pixels per state at 1x to 3x); in particular the table state's bottom-right corner SHALL have no axis end past the arc.

The first render SHALL be at rest; when `glyph` changes after it the component SHALL set `data-morph` (`to-chart` or `to-table`) and the parts SHALL morph. Table to chart: the stubs and the bars or the line wait; the cap erases and the grid retracts, then the stubs draw and the bars grow one `var(--motion-stagger)` apart (or the line draws). Chart to table: the bars or the line and the stubs go first, then the cap and the grid draw back. Every duration and delay SHALL be a motion token, the first leg starting from `var(--motion-duration-gesture)`, with `var(--motion-ease-standard)`; no literal `ms`, `s` or `cubic-bezier(` in the stylesheet. The first render SHALL be at rest. Under reduced motion the icon SHALL swap with no morph.

#### Scenario: Rest states

- **WHEN** `TableChartIcon` is rendered with `glyph` "table", and with `glyph` "chart" for each chart type
- **THEN** the drawn parts of each are those listed for that state and the others are hidden (nothing of them is drawn, not even a dot), and the icon has the geometry of the Lucide icon of that state

#### Scenario: The morph

- **WHEN** `glyph` changes from "chart" to "table"
- **THEN** the bars and the stubs are hidden before the cap and the grid draw back; and from "table" to "chart" the cap and the grid retract before the stubs draw and the bars grow

#### Scenario: Reduced motion

- **WHEN** the person prefers reduced motion and `glyph` changes
- **THEN** the parts change at once and nothing is animated

### Requirement: Gestures of hash and chart-bar

`hash` SHALL draw its four strokes one after another, the two upright strokes first and then the two crossbars; `chart-bar` SHALL draw its three bars out from the axis one after another, top bar first.

#### Scenario: Hash is written

- **WHEN** a control holds `HashIcon` and is hovered
- **THEN** the upright strokes start first, then the crossbars, each `var(--motion-stagger)` after the one before, and the first frame draws nothing

#### Scenario: Bars draw from the axis

- **WHEN** a control holds `ChartBarIcon` and is hovered
- **THEN** the top bar (`M7 6h3`) starts first, then the middle (`M7 11h12`), then the bottom (`M7 16h8`), each growing from the axis; the axis does not move

#### Scenario: Same rules as the other gestures

- **WHEN** the control is disabled or `aria-disabled`, has `data-quiet`, or the person prefers reduced motion
- **THEN** neither icon moves

### Requirement: Cards are controls for icon gestures

The hover and focus rules of icon gestures SHALL cover `IdeaCard` and `SourceChoiceCard` as they cover `IconButton`, `Button` and `MenuItem`, with the same exclusions.

#### Scenario: A card icon plays

- **WHEN** an `IdeaCard` is hovered
- **THEN** its glyph plays its gesture once, and a disabled or `data-quiet` card plays none

### Requirement: The lightbulb gesture (1 of 3)

`lightbulb` SHALL have an icon gesture in `styles/icon-motion.css`, under the rules of "Icon gestures, third set": the glass of the bulb (the first path) redraws from the base upwards, by its dash (`pathLength="1"`, from a dash offset of 1 to 0, starting at the base), while the two short base strokes stay still.

#### Scenario: Plays on hover

- **WHEN** the Ideas `IconButton` is hovered on a device with hover
- **THEN** the glass path draws once from the base up over `motion-duration-gesture`, and the two base strokes do not move

### Requirement: The lightbulb gesture (2 of 3)

It plays once, over `var(--motion-duration-gesture)` with `var(--motion-ease-standard)`, when the control around the icon is hovered or takes keyboard focus, inside `@media (hover: hover)`; never on load, never in a loop; not when the control is `:disabled` or `aria-disabled="true"`; none under reduced motion (a matching `animation: none` rule).

It SHALL play on both the Ideas `IconButton` and the "More ideas" `Button`.

A halo, a scale pulse and an opacity flicker are not used.

#### Scenario: More ideas

- **WHEN** the "More ideas" `Button` takes keyboard focus
- **THEN** the same gesture plays once

### Requirement: The lightbulb gesture (3 of 3)

The motion table of `docs/design-system.md` and the Storybook story `Motion / Icon gestures` SHALL get the row for `lightbulb`.

#### Scenario: Nothing when disabled, on touch or under reduced motion

- **WHEN** the control is `aria-disabled="true"`, or the device has no hover, or `prefers-reduced-motion: reduce` is set
- **THEN** no animation runs on `lightbulb`

#### Scenario: Documented

- **WHEN** the docs test runs
- **THEN** `docs/design-system.md` and the `Motion / Icon gestures` story list `lightbulb`
