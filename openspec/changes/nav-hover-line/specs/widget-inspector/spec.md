## MODIFIED Requirements

### Requirement: Tabs

`Tabs` SHALL follow the WAI-ARIA tabs pattern: `tablist`, `tab`, `tabpanel`, a panel labelled by its tab, a roving tabindex. ArrowLeft and ArrowRight SHALL move and activate, wrapping at the ends; Home and End SHALL go to the first and last tab.

The tabs SHALL sit in one row with no gap between them, and the row SHALL have a 1 px `border-default` line along its whole width. Each tab SHALL be 40 px high with `space-3` padding on all sides, square corners (radius 0) in its default, hover and selected states, and the label style `control`; its label SHALL be `text-muted` when unselected and `text-default` when selected or hovered. The row SHALL have one 2 px `accent-fill` indicator, drawn on top of the row's line (its bottom edge is the line's bottom edge; the bar reaches 1 px up into the tab), spanning the full width of the selected tab; the line SHALL still show under the other tabs. When the selection changes, the indicator SHALL slide to the new tab and take its width, position and width animating together over `motion-duration-base` with `motion-ease-standard` (no new token). A change of selection while it moves, including repeated ArrowLeft or ArrowRight presses, SHALL retarget it from its current position. It SHALL NOT animate on the first render. Under `prefers-reduced-motion` it SHALL NOT slide: it SHALL jump to the new tab and keep its colour fade over `motion-duration-fast`. A hovered tab SHALL have a `surface-hover` fill over its full height, with no radius, and a 2 px `border-strong` line on its bottom edge, drawn over the row's line (its bottom edge is the line's bottom edge, the place of the indicator); the label colour change stays. A hovered selected tab SHALL keep its indicator, which covers the hover line, and its fill. The hover line SHALL use the same transition as the colour (`motion-duration-hover`, `motion-ease-standard`, on its colour only) and SHALL NOT move or change size, so it is the same under `prefers-reduced-motion`. No new token. This holds with the first page tab's 12 px padding and the tab list's -12 px margin of #1205: the fill and the line of the first tab then start 12 px left of its text, and the fill is as wide as the tab's box, whatever its padding. A focused tab (keyboard focus) SHALL have all four corners rounded with `radius-control` and the `focus-ring-surface` ring, drawn above its neighbours and outside the indicator. The styles SHALL use tokens only: no literal colour, and no `opacity` outside a keyframe. The keys, the roles and the ARIA attributes SHALL be the same as before.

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
- **THEN** the tab has the `surface-hover` fill over its full height (`#f0e7dc` in the light theme, `#2D2E32` in the dark theme), no radius, no indicator, and a 2 px `border-strong` line (`#beb0a2`, `#4A4B50`) on its bottom edge over the row's 1 px line, as wide as the tab
- **WHEN** it is over the selected tab
- **THEN** the tab has the fill and keeps its 2 px `accent-fill` indicator, which covers the hover line (no `border-strong` pixel shows), and the row's line still shows under the other tabs

#### Scenario: Label colours

- **WHEN** a tab is unselected, hovered or selected
- **THEN** its label is `text-muted`, `text-default` and `text-default` respectively

#### Scenario: Focus rounds the corners

- **WHEN** a tab has keyboard focus
- **THEN** its four corners are rounded with `radius-control` and the focus ring is drawn around it; in every other state the corners are square

#### Scenario: Switching tabs

- **WHEN** the first tab is selected and the second is clicked
- **THEN** the one indicator slides from under the first tab to under the second over 200 ms (`motion-duration-base`, `motion-ease-standard`)

#### Scenario: Tabs of different widths

- **WHEN** the selection moves from a narrow tab to a wide one
- **THEN** the indicator's position and width animate together and end exactly under the wide tab's full width

#### Scenario: Rapid arrow presses retarget

- **WHEN** ArrowRight is pressed twice while the indicator is still moving
- **THEN** each press activates its tab at once, and the indicator retargets from where it is to the latest tab, without a jump back

#### Scenario: First render

- **WHEN** `Tabs` is first drawn with a tab selected
- **THEN** the indicator is already under that tab and nothing animates

#### Scenario: Reduced motion

- **WHEN** `prefers-reduced-motion` is set and the selection changes
- **THEN** the indicator does not slide: it appears under the new tab and its colour fades over `motion-duration-fast`

#### Scenario: Hover line, reduced motion and contrast

- **WHEN** the pointer enters a tab, with and without a `prefers-reduced-motion` preference
- **THEN** the line is drawn in place by the colour transition of `motion-duration-hover` only, with no slide, growth or transform; on the page tab bar's `surface-canvas` it is 1.84:1 in the light theme and 2.10:1 in the dark theme (1.96:1 and 1.89:1 on `surface-default` in the inspector), and the fill alone is 1.06:1 and 1.35:1 on `surface-canvas`

#### Scenario: The first page tab keeps its padding

- **GIVEN** the first page tab has 12 px of left padding and the list a -12 px margin (#1205), so its text starts on the page inset line
- **WHEN** the pointer is over it
- **THEN** its fill and its 2 px line start 12 px left of the text and end at the tab's right edge, and its label does not move
