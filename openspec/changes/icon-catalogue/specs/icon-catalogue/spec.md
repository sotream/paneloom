## ADDED Requirements

### Requirement: One source for icons

Every icon of the design system, the frontend and the stories SHALL be an export of `packages/design-system/src/icons.tsx`. No other file of `packages/design-system/src`, `packages/frontend/src` or `packages/storybook` SHALL import from `lucide-react`. A test SHALL fail, naming each offending file, on a `from "lucide-react"` import, a `require` or a dynamic `import()` of it anywhere in those folders except `icons.tsx`. Test files MAY import it to compare an icon with the original.

An icon SHALL add its gesture class itself (`pl-gesture--<name>`, through `withGesture`); a caller SHALL NOT spell it. A caller MAY pass `className` and `size`, and the icon SHALL keep the caller's class next to its own.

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

Each icon of `icons.tsx` SHALL be one of three kinds. `action`: the icon of a control; its gesture plays once on hover or keyboard focus of the control around it. `toggle`: the icon of a control with two states (pin, theme, password eye, sort direction); it has a hover gesture like an action. `status`: an icon that marks a state or a kind and is not a control; it stays still and has no `pl-gesture--*` class. An `action` or `toggle` icon SHALL render a `pl-gesture--<name>` class for which `icon-motion.css` has a hover rule and a matching reduced-motion rule. The still status icons for the change of a `Delta`, the sorted column and the hint line of a widget state SHALL be `TrendUpIcon`, `TrendDownIcon`, `TrendFlatIcon`, `SortedAscIcon`, `SortedDescIcon` and `CircleDashedIcon`; they SHALL be drawn from Lucide `arrow-up`, `arrow-down`, `arrow-right`, `arrow-up`, `arrow-down` and `circle-dashed`. `EllipsisIcon` (Lucide `ellipsis`), `CodeIcon` (`code`) and `RotateCwIcon` (`rotate-cw`) SHALL be action icons with the gestures `ellipsis`, `code` and `rotate`.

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

Storybook SHALL have a page `Foundations / Icons`, built from the exports of `icons.tsx` and `ICON_CATALOGUE`, not from a list written by hand. It SHALL show every icon in a grid, each with its component name, its Lucide name, its kind and its gesture in one line, and the icon SHALL be inside a real `IconButton` for an `action` and a `toggle` so the gesture plays on hover and on keyboard focus; a `status` icon SHALL be shown still. It SHALL be readable in the light and the dark theme (the theme toolbar, and a story with both side by side), SHALL use only tokens, and SHALL pass the accessibility check in both themes.

#### Scenario: Every icon is there

- **WHEN** the page is rendered
- **THEN** it has one card for each export of `icons.tsx` whose name ends in `Icon`, each with the four texts

#### Scenario: A gesture on hover and focus

- **WHEN** the pointer is over the button of the `TrashIcon` card, or it takes keyboard focus
- **THEN** the lid of the bin lifts once; the card of a `status` icon has no button and nothing moves
