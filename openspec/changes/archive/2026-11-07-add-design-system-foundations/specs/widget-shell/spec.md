## ADDED Requirements

### Requirement: Shell frame

`WidgetShell` SHALL render one widget as a frame with fill `surface-default`, a 1 px inside border `border-default`, radius `radius-widget`, content clipped, a header, a body and, in some states, a footer. The body SHALL have `layout-widget-padding` on the sides and bottom and `space-2` on top. The shell SHALL set `--focus-ring: var(--effect-focus-ring-surface)` for the controls inside it. Its size SHALL come from its container, not from a prop.

#### Scenario: Frame

- **WHEN** a shell is rendered in state `ready` with a body
- **THEN** the root uses only the variables above, contains the header and exactly the given body, and has no footer

### Requirement: Header

The header SHALL be 56 px high and show the `title` on one line that truncates (text style `title`) and the `period` under it (style `axis`, tabular numbers). It SHALL show ShowQuery whenever the widget has a query, in its label-less form when `columns` is 4 or fewer, and an Edit IconButton (pencil icon, label "Edit") only when `canEdit`. In state `assembling` the title SHALL stay, the period SHALL be a Skeleton bar of 96 x 10 px in a 14 px slot, and there SHALL be no actions.

#### Scenario: Narrow widget

- **WHEN** `columns` is 4 and the widget has a query
- **THEN** ShowQuery is the icon-only form with the accessible name "Show query"

#### Scenario: Assembling

- **WHEN** the state is `assembling`
- **THEN** the header has the title, a period skeleton and no buttons

### Requirement: States

The shell SHALL support the states `ready`, `loading`, `assembling`, `error`, `slow`, `empty` and `low_confidence`, taken as given. `ready` SHALL show exactly one body. `loading` SHALL show a ProgressBar on top and a centred StateMessage. `slow` SHALL be as `loading` with the elapsed time and a footer action "Cancel query". `assembling` SHALL show the header skeleton, a Skeleton block as the body and a footer with the progress status and step count. `error` and `empty` SHALL show a start-aligned StateMessage and one footer action each: "Retry" for `error`, "Widen to last 90 days" for `empty`. `low_confidence` SHALL show the body, a dashed `border-strong` frame and a footer Hint with the assumption text. Every footer action SHALL be at the right and be the only primary action of its footer. `ready` and `loading` SHALL have no footer. Show query SHALL never be in the footer.

#### Scenario: One scenario per state

- **WHEN** a shell is rendered once in each of the seven states
- **THEN** each has exactly the parts listed above and no others, checked by role and text

#### Scenario: Error content

- **WHEN** the state is `error` with an `errorCode`
- **THEN** the message row shows a circle-alert icon in `status-error`, the title "Query failed" (style `body-strong`) and the given code in a code line (style `code`, `surface-sunken`); nothing is derived from the error beyond the given strings

#### Scenario: Slow

- **WHEN** the state is `slow` with `elapsed` "14.2 s"
- **THEN** the body shows "Still running" and the elapsed time, and the footer has one "Cancel query" button

### Requirement: Selection

`selected` SHALL be a boolean prop that combines with every state: the border becomes `accent-fill` (dashed is kept in `low_confidence`), the `open-ring` effect is added, the Edit IconButton is `pressed`, and an 8 px resize handle with a 1 px `accent-fill` border and `radius-mark` appears at the bottom right. In `assembling` the header SHALL stay the skeleton header without actions, selected or not, because there is nothing to show or edit before the query is done.

#### Scenario: Selected

- **WHEN** `selected` is true in state `ready`
- **THEN** the border colour is `accent-fill`, `box-shadow` is the `open-ring`, Edit has `aria-pressed="true"` and the handle is present; with `selected` false none of these is present

### Requirement: Motion

The ProgressBar SHALL be 2 px high with a `border-default` track and an `accent-fill` indicator of about 30 % width that slides left to right in 1.2 s, ease-in-out, infinitely. A Skeleton SHALL be filled with `surface-skeleton` and a band of `surface-skeleton-strong` of about 40 % width, fading to transparent, that moves left to right in 1.5 s, linearly, infinitely, synchronised across skeletons. Under `prefers-reduced-motion: reduce` the indicator SHALL be static and the shimmer off.

#### Scenario: Reduced motion

- **WHEN** the stylesheet is read for `prefers-reduced-motion: reduce`
- **THEN** it sets `animation: none` for the indicator and the shimmer

### Requirement: Token use and drift

The package stylesheets SHALL reference colours, sizes, radii, spaces, text styles and effects only through the exported variables. Every `var(--name)` they use SHALL exist in the CSS the converter generates, otherwise the test fails and names the variable and the file.

#### Scenario: A renamed token

- **WHEN** a stylesheet uses `--color-surface-sunkn`
- **THEN** the drift test fails naming `--color-surface-sunkn` and the file

### Requirement: Catalog state list

`widgetStates` in `@paneloom/catalog` SHALL list the seven states with a meaning and the shell props of each, and `docs/catalog.md` SHALL show them. Adding states SHALL NOT change the dashboard description or its version.

#### Scenario: The list

- **WHEN** `Object.keys(widgetStates)` is read
- **THEN** it is `ready`, `loading`, `assembling`, `error`, `slow`, `empty`, `low_confidence`
