## MODIFIED Requirements

### Requirement: Tabs

`Tabs` SHALL follow the WAI-ARIA tabs pattern: `tablist`, `tab`, `tabpanel`, a panel labelled by its tab, a roving tabindex. ArrowLeft and ArrowRight SHALL move and activate, wrapping at the ends; Home and End SHALL go to the first and last tab.

The tabs SHALL sit in one row with no gap between them, and the row SHALL have a 1 px `border-default` line along its whole width. Each tab SHALL be 40 px high with `space-3` padding on all sides, square corners (radius 0) in its default, hover and selected states, and the label style `control`; its label SHALL be `text-muted` when unselected and `text-default` when selected or hovered. The selected tab SHALL have a 2 px `accent-fill` indicator across its full width, drawn on top of the row's line (its bottom edge is the line's bottom edge; the bar reaches 1 px up into the tab); the line SHALL still show under the other tabs. A hovered tab SHALL have a `surface-sunken` fill that stops above the row's line, so the line is not interrupted, and a hovered selected tab SHALL keep its indicator. The indicator SHALL fade in and out over `motion-duration-fast`, by colour only, and SHALL stay under reduced motion. A focused tab (keyboard focus) SHALL have all four corners rounded with `radius-control` and the `focus-ring-surface` ring, drawn above its neighbours and outside the indicator. The styles SHALL use tokens only: no literal colour, and no `opacity` outside a keyframe. The keys, the roles and the ARIA attributes SHALL be the same as before.

#### Scenario: Wrap

- **WHEN** focus is on the last tab and ArrowRight is pressed
- **THEN** the first tab is selected and its panel is shown

#### Scenario: Home and End

- **WHEN** Home, then End, is pressed
- **THEN** the first, then the last tab is selected

#### Scenario: No gap and one line

- **WHEN** a `Tabs` with three items is drawn
- **THEN** the tabs touch each other, and one 1 px `border-default` line runs under the whole row

#### Scenario: Selected indicator over the line

- **WHEN** the second tab is selected
- **THEN** a 2 px `accent-fill` bar covers that tab's full width at the bottom of the row, over the line, and the other tabs show only the 1 px line

#### Scenario: Hover

- **WHEN** the pointer is over an unselected tab
- **THEN** the tab has the `surface-sunken` fill, no indicator, and the row's line still shows under it
- **WHEN** it is over the selected tab
- **THEN** the tab has the fill and keeps its indicator, and the line still shows under the rest of the row

#### Scenario: Label colours

- **WHEN** a tab is unselected, hovered or selected
- **THEN** its label is `text-muted`, `text-default` and `text-default` respectively

#### Scenario: Focus rounds the corners

- **WHEN** a tab has keyboard focus
- **THEN** its four corners are rounded with `radius-control` and the focus ring is drawn around it; in every other state the corners are square
