# icon-catalogue Specification

## Purpose
TBD - created by archiving change icon-catalogue. Update Purpose after archive.

## Requirements

### Requirement: One source for icons

Every icon of the design system, the frontend and the stories SHALL be an export of `packages/design-system/src/icons.tsx`. No other file of `packages/design-system/src`, `packages/frontend/src` or `packages/storybook` SHALL import from `lucide-react`. A test SHALL fail, naming each offending file, on a `from "lucide-react"` import, a `require` or a dynamic `import()` of it anywhere in those folders except `icons.tsx`. Test files MAY import it to compare an icon with the original.

An icon SHALL add its gesture class itself (`pl-gesture--<name>`, through `withGesture`); a caller SHALL NOT spell it. A caller MAY pass `className` and `size`, and the icon SHALL keep the caller's class next to its own.

No file of `packages/design-system/src` or `packages/frontend/src` other than `icons.tsx` SHALL draw an icon as an inline `<svg>`. A test SHALL fail, naming the file, on one, except for the files it lists with a reason (the logo, the layout thumbnail, the two charts, `TableChartIcon` and the sign-in threads), and SHALL fail for a listed file that has none. The Query tab SHALL use `DownloadIcon` and `ChevronDownIcon` for its Export buttons and its "Show full query" button.

#### Scenario: An icon drawn by hand

- **WHEN** a component of `packages/design-system/src` or `packages/frontend/src` outside `icons.tsx` and the list has an inline `<svg>`
- **THEN** the inline-SVG test fails and its message names that file

#### Scenario: A direct import

- **WHEN** a component outside `icons.tsx` has `import { Copy } from "lucide-react"`
- **THEN** the guard test fails and its message names that file

#### Scenario: A test file

- **WHEN** a file under `test/` imports an icon from `lucide-react` to compare it
- **THEN** the guard test passes

#### Scenario: The places that drew Lucide directly

- **WHEN** `CopyButton`, `DataTable`, `Delta`, `Menu`, `ShowQuery`, `ThresholdMeter` and `WidgetShell` are rendered
- **THEN** each icon has the class list and size it had before, drawn from the same Lucide icon, and the icons of `CopyButton`, `Menu`, `ShowQuery` and the Retry of `WidgetShell` still carry their `pl-gesture--copy`, `--ellipsis`, `--code` and `--rotate` class

### Requirement: Kinds of icon

Each icon of `icons.tsx` SHALL be one of three kinds. `action`: the icon of a control; its gesture plays once on hover or keyboard focus of the control around it. `toggle`: the icon of a control with two states (pin, theme, password eye, sort direction); it has a hover gesture like an action. `status`: an icon that marks a state or a kind and is not a control; it stays still and has no `pl-gesture--*` class. An `action` or `toggle` icon SHALL render a `pl-gesture--<name>` class for which `icon-motion.css` has a hover rule and a matching reduced-motion rule. The still status icons for the change of a `Delta`, the sorted column and the hint line of a widget state SHALL be `TrendUpIcon`, `TrendDownIcon`, `TrendFlatIcon`, `SortedAscIcon`, `SortedDescIcon` and `CircleDashedIcon`; they SHALL be drawn from Lucide `arrow-up`, `arrow-down`, `arrow-right`, `arrow-up`, `arrow-down` and `circle-dashed`. `EyeIcon` SHALL be the password eye (Lucide `eye` with a separate slash and mask, class `pl-icon pl-eye pl-gesture--eye`, `data-shown`) with a `shown` prop that draws (true) or erases (false, the default) the slash, and `PasswordField` SHALL use it; there SHALL be no `EyeOffIcon`. `EllipsisIcon` (Lucide `ellipsis`), `CodeIcon` (`code`) and `RotateCwIcon` (`rotate-cw`) SHALL be action icons with the gestures `ellipsis`, `code` and `rotate`.

#### Scenario: The eye

- **WHEN** an `EyeIcon` is inside a hovered `IconButton`, and then with `shown`
- **THEN** the eye blinks once on hover with or without `shown`, and with `shown` the slash is drawn (`data-shown="true"`); `PasswordField`'s button has the same markup as before

#### Scenario: A status icon in a control

- **WHEN** a `TrendUpIcon` is inside a button that is hovered
- **THEN** it does not move

#### Scenario: An action icon

- **WHEN** an `EllipsisIcon` is rendered with no props
- **THEN** it is a 16 px `svg` with `pl-icon pl-gesture--ellipsis` and `aria-hidden="true"`, and the three dots wave when the `Menu` button around it is hovered

### Requirement: The icon catalogue

The design system SHALL export `ICON_CATALOGUE`, a record from the export name of an icon to `{ lucide, kind, gesture }`: the Lucide name, the kind and the gesture in one line, and SHALL export the exports of `icons.tsx` as the namespace `icons`. A test SHALL fail, naming the icon, when an export of `icons.tsx` has no entry, when an entry has no export, when `lucide` or `gesture` is empty, when `kind` is not `action`, `toggle` or `status`, when a `status` icon renders a gesture class, and when an `action` or `toggle` icon renders none or one with no hover rule in `icon-motion.css`.

#### Scenario: A new icon without an entry

- **WHEN** `icons.tsx` exports `FooIcon` and the catalogue has no entry for it
- **THEN** the catalogue test fails and its message names `FooIcon`

#### Scenario: A wrong kind

- **WHEN** an icon with the kind `status` renders `pl-gesture--pin`
- **THEN** the catalogue test fails and names the icon

### Requirement: The Foundations / Icons page

Storybook SHALL have a page `Foundations / Icons`, built from the exports of `icons.tsx` and `ICON_CATALOGUE`, not from a list written by hand. It SHALL show every icon in a grid, each with its component name, its Lucide name, its kind and its gesture in one line, and the icon SHALL be inside a real `IconButton` for an `action` and a `toggle` so the gesture plays on hover and on keyboard focus; a `status` icon SHALL be shown still. A toggle SHALL be shown as a card that is the real control and switches on click: `SunIcon` and `MoonIcon` with the turn-in, `EyeIcon` shown and hidden with the slash drawn and erased, `PinIcon` and `PinFilledIcon`, `SortAscIcon` and `SortDescIcon`, built from the same components and props as the app (`IconButton`, `pressed`, `quietAfterPress`, `turn`, `shown`), with `aria-pressed` or `aria-label` saying the state. Hover and focus SHALL play the hover gesture of the icon shown now, and after a press it SHALL NOT replay while the pointer or focus stays. It SHALL be readable in the light and the dark theme (the theme toolbar, and a story with both side by side), SHALL use only tokens, and SHALL pass the accessibility check in both themes.

#### Scenario: Every icon is there

- **WHEN** the page is rendered
- **THEN** it has one card for each export of `icons.tsx` whose name ends in `Icon`, each with the four texts

#### Scenario: The sort-direction button

- **WHEN** the direction button of the Edit tab's "Sort by" is pressed
- **THEN** it has `data-quiet` until the pointer leaves or enters again or it loses focus, so its gesture does not replay

#### Scenario: A toggle is pressed

- **WHEN** the Sun and Moon card is pressed
- **THEN** its name changes between "Switch to dark theme" and "Switch to light theme", the new icon turns in, and no hover gesture plays until the pointer or focus leaves and returns; the eye card draws and erases its slash and has `aria-pressed`

#### Scenario: A gesture on hover and focus

- **WHEN** the pointer is over the button of the `TrashIcon` card, or it takes keyboard focus
- **THEN** the lid of the bin lifts once; the card of a `status` icon has no button and nothing moves

### Requirement: SquareIcon

`icons.tsx` SHALL export `SquareIcon`, drawn from Lucide `square`, an `action` icon with the gesture class `pl-gesture--square`: on hover and keyboard focus of its control it shrinks to 0.8 and returns. `icon-motion.css` SHALL have its hover rule and its reduced-motion rule, and `ICON_CATALOGUE` an entry for it. The Stop button draws it at 8 by 8 px with a 1.5 px radius in `icon-default`.

#### Scenario: The square

- **WHEN** a `SquareIcon` is inside a hovered `IconButton`
- **THEN** it shrinks to 0.8 and returns once, and under reduced motion it does not move

#### Scenario: The catalogue test

- **WHEN** the catalogue test runs
- **THEN** it passes with `SquareIcon` exported, catalogued, with its gesture class and its rules

### Requirement: Retry and error icons are not redrawn

The Retry of a stopped or failed Ask AI turn SHALL use the existing `RotateCcwIcon` (`rotate-ccw`) and its error line the existing `CircleAlertIcon` (`circle-alert`).

#### Scenario: Existing icons

- **WHEN** a stopped turn and a failed turn are drawn
- **THEN** they use `RotateCcwIcon` and `CircleAlertIcon` from `icons.tsx`, and no inline `<svg>`

### Requirement: FunnelIcon

`icons.tsx` SHALL export `FunnelIcon`, drawn from Lucide `funnel`, a `status` icon (it marks a kind, stays still and has no `pl-gesture--*` class), with an `ICON_CATALOGUE` entry.

#### Scenario: The funnel

- **WHEN** `FunnelIcon` is rendered with no props
- **THEN** it is a 16 px `svg` with `pl-icon` and `aria-hidden="true"` and no `pl-gesture--*` class, and the catalogue test passes with `{ lucide: "funnel", kind: "status" }`

### Requirement: The type icons of a change row

A change row SHALL draw its type icon from `HashIcon`, `ChartLineIcon`, `ChartBarIcon`, `Table2Icon`, `FunnelIcon` and `LayoutGridIcon`, at 16 px in `icon-muted`. They stay still when the row is hovered.

#### Scenario: A hovered row

- **WHEN** a change row with a type icon is hovered
- **THEN** the icon does not move

### Requirement: The info icon

`packages/design-system/src/icons.tsx` SHALL export `InfoIcon` (Lucide `info`, a circle with a lowercase i), self-hosted with the other icons through the one import of `lucide-react`, with its gesture class by `withGesture` as every icon. It SHALL be in the icon catalogue and its story. It is used by the marker of `merged-value-marker`.

#### Scenario: One import

- **WHEN** the guard test of "One source for icons" runs
- **THEN** it passes, and `InfoIcon` is an export of `icons.tsx` and renders the Lucide `info` paths

### Requirement: HashIcon and ChartBarIcon are action icons

`HashIcon` (Lucide `hash`) and `ChartBarIcon` (Lucide `chart-bar`) SHALL be `action` icons in `icons.tsx` and `ICON_CATALOGUE`, with the classes `pl-gesture--hash` and `pl-gesture--chart-bar`.

#### Scenario: The catalogue

- **WHEN** the catalogue test runs
- **THEN** both icons are `action`, render their gesture class, and `icon-motion.css` has a hover rule and a reduced-motion rule for each; neither is `status`

#### Scenario: Geometry unchanged

- **WHEN** either icon is rendered at 16 px
- **THEN** its shapes are those of the Lucide icon, at `pl-icon` with `aria-hidden="true"`

#### Scenario: Chat rows stay still

- **WHEN** a change row of the chat summary shows its type icon (`hash`, `chart-bar` and the rest) and the row is hovered
- **THEN** the icon does not move, because a row is not a control that starts anything

### Requirement: LightbulbIcon is an action icon (1 of 2)

`LightbulbIcon` (Lucide `lightbulb`, ISC, Lucide 1.72.0) SHALL be an `action` icon in `icons.tsx` and `ICON_CATALOGUE`, with the class `pl-gesture--lightbulb`, 16 px, `aria-hidden="true"`.

Its geometry SHALL be the Lucide icon's (the glass `M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5` and the two base strokes `M9 18h6` and `M10 22h4`).

#### Scenario: The catalogue

- **WHEN** the catalogue test runs
- **THEN** `LightbulbIcon` is `action` with the gesture `lightbulb`, renders `pl-gesture--lightbulb`, and `icon-motion.css` has a hover rule and a reduced-motion rule for it

### Requirement: LightbulbIcon is an action icon (2 of 2)

It SHALL appear on the Storybook page `Foundations / Icons` (it is in Figma, Foundations, Icons).

`layout-grid` keeps its meaning "widgets" in the chat summary rows and SHALL NOT be replaced.

#### Scenario: Geometry unchanged

- **WHEN** it is rendered at 16 px
- **THEN** its shapes are those of the Lucide icon, at `pl-icon`

#### Scenario: Chat rows keep layout-grid

- **WHEN** a chat row says "6 widgets"
- **THEN** its icon is `layout-grid`
