## MODIFIED Requirements

### Requirement: Tabs

`Tabs` SHALL follow the WAI-ARIA tabs pattern: `tablist`, `tab`, `tabpanel`, a panel labelled by its tab, a roving tabindex. ArrowLeft and ArrowRight SHALL move and activate, wrapping at the ends; Home and End SHALL go to the first and last tab.

The tabs SHALL sit in one row with no gap between them, and the row SHALL have a 1 px `border-default` line along its whole width. Each tab SHALL be 40 px high with `space-3` padding on all sides, square corners (radius 0) in its default, hover and selected states, and the label style `control`; its label SHALL be `text-muted` when unselected and `text-default` when selected or hovered. The row SHALL have one 2 px `accent-fill` indicator, drawn on top of the row's line (its bottom edge is the line's bottom edge; the bar reaches 1 px up into the tab), spanning the full width of the selected tab; the line SHALL still show under the other tabs. When the selection changes, the indicator SHALL slide to the new tab and take its width, position and width animating together over `motion-duration-base` with `motion-ease-standard` (no new token). A change of selection while it moves, including repeated ArrowLeft or ArrowRight presses, SHALL retarget it from its current position. It SHALL NOT animate on the first render. Under `prefers-reduced-motion` it SHALL NOT slide: it SHALL jump to the new tab and keep its colour fade over `motion-duration-fast`. A hovered tab SHALL have a `surface-hover` fill over its full height, with no radius, and a 2 px `border-strong` line on its bottom edge, drawn over the row's line (its bottom edge is the line's bottom edge, the place of the indicator); the label colour change stays. The hover line is for tabs that are not selected: a hovered selected tab SHALL show its fill and its accent indicator only, with no hover line. The hover line SHALL use the same transition as the colour (`motion-duration-hover`, `motion-ease-standard`, on its colour only) and SHALL NOT move or change size, so it is the same under `prefers-reduced-motion`. No new token.  In the inspector, the fill and the line follow each tab's own box. On a page, only the transient hover of the FIRST page tab (the tab that has no left padding and whose text starts on the page inset line) SHALL stick out to the left: its hover fill and, when it is not selected, its 2 px hover line start `space-3` (12 px) to the left of the inset line (28 px from the left edge at 1024 px and wider, 12 px from 640 to 1023 px) and end at the tab's right edge. This SHALL be an outset of the hover layer (a pseudo-element on the tab), not a negative margin and not a move of the tab: the first tab's box, its label, the row's 1 px line and the selected indicator stay on the inset line, and nothing else on the page moves. Below 640 px the tab list is a scroll box that clips what lies outside it, so there the first tab's hover keeps its own box and starts on the inset line (no outset). A focused tab (keyboard focus) SHALL have all four corners rounded with `radius-control` and the `focus-ring-surface` ring, drawn above its neighbours and outside the indicator. The styles SHALL use tokens only: no literal colour, and no `opacity` outside a keyframe. The keys, the roles and the ARIA attributes SHALL be the same as before.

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
- **THEN** the tab has the fill and its 2 px `accent-fill` indicator, with no hover line (no `border-strong` pixel shows on it), and the row's line still shows under the other tabs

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

#### Scenario: The first page tab hover sticks out

- **WHEN** the pointer is over the first page tab, which is not selected, in a 1440 px window
- **THEN** its `surface-hover` fill and its 2 px `border-strong` line start 28 px from the left edge (12 px before the inset line) and end at the tab's right edge; its label is still 40 px from the left edge and does not move; the row's 1 px line still starts at 40 px and the other tabs do not move

#### Scenario: The first page tab hover at 640 to 1023 px

- **WHEN** the pointer is over the first page tab, which is not selected, in an 800 px window
- **THEN** the fill and the line start 12 px from the left edge (`space-3` before the 24 px inset line) and the label is 24 px from the left edge

#### Scenario: The first page tab hover below 640 px

- **WHEN** the pointer is over the first page tab, which is not selected, in a 400 px window, where the tab list scrolls
- **THEN** the fill and the line start on the inset line (16 px from the left edge), nothing is clipped half-way, and the label does not move

#### Scenario: The selected first page tab hovered

- **WHEN** the pointer is over the first page tab while it is selected, in a 1440 px window
- **THEN** it has the fill starting at 28 px, no `border-strong` hover line anywhere on it, the 2 px `accent-fill` indicator from 40 px to the tab's right edge, and the label, the row's line and the indicator are where they are without hover

#### Scenario: Other tabs and inspector tabs do not stick out

- **WHEN** the pointer is over the second page tab, or over the first inspector tab
- **THEN** the fill and the line follow the tab's own box, with no outset
