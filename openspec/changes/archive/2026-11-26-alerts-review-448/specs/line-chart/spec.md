## MODIFIED Requirements

### Requirement: Tooltip and crosshair

On hover of the plot, or when a point is chosen with the keyboard, `LineChart` SHALL draw a 1 px crosshair in `text-subtle` over the plot height at the point nearest to the pointer by x, and on each line that has a value there a point: an 8 px disc in the series colour with a 2 px ring of `surface-default` around it (an SVG `circle` of radius 5 with a 2 px `surface-default` stroke, drawn above the lines). It SHALL show a `ChartTooltip` card with the tokens of the Tooltip container (`surface-popover`, `border-strong`, `radius-control`, `shadow-popover`): a header in `axis` / `text-subtle`, rows in two columns (names left with an 8 px swatch in `radius-mark` and the name in `label` / `text-muted`, values right in `label` / `text-default` with tabular numbers), one row per series in legend order, an optional note at the bottom in `axis` / `text-subtle`, padding `space-3` and `space-2`, rows `space-1` apart, a minimum width of 200 px and otherwise the width of its content. The card SHALL be placed 8 px from the crosshair, never over a hovered point and inside the plot, on the candidate (right or left of the crosshair, at heights stepped by 8 px) that covers the least of the lines, ties going to the right side, then to the top; if no candidate is free of the hovered points it SHALL use the one that covers the least of them. The plot SHALL be one tab stop; `ArrowLeft`, `ArrowRight`, `Home` and `End` SHALL move the crosshair, `Escape` and blur SHALL hide it; the tooltip's text SHALL also be in a polite live region, and a visually hidden table (points as rows, series as columns) SHALL be the text alternative.

The motion of the card, the crosshair and the points:

- **First appearance**: the card and the crosshair fade in over `motion-duration-base` with `motion-ease-enter`, at their place, with no movement.
- **While open**, when the active point changes (by the pointer or the keyboard), the card and the crosshair SHALL move together to the new place over `motion-duration-fast` with `motion-ease-standard` (a `transform` transition). The numbers, the header and the note of the card SHALL change at once, and the points SHALL be drawn at the new point at once.
- **A change of side** (the card goes from the right of the crosshair to the left, or back, near an edge) SHALL be instant for the card: no transition on that change; the crosshair still moves.
- **Leaving**: when the pointer leaves the plot, the card, the crosshair and the points SHALL stay for 100 ms and then fade out over `motion-duration-fast` with `motion-ease-exit`; the pointer coming back within the 100 ms cancels it. `Escape` and blur start the fade out at once.
- **Reduced motion** (`prefers-reduced-motion: reduce`): nothing moves; the card and the crosshair are placed at once at each point, the first appearance is a fade over `motion-duration-fast`, and leaving is the same 100 ms wait and fade.

#### Scenario: Hover on a point

- **WHEN** the pointer is over the plot near the 9th point
- **THEN** a 1 px crosshair is drawn there, each line with a value there has an 8 px point in its colour with a 2 px `surface-default` ring, the card lists one row per series with its value, and the card does not cover the 9th point

#### Scenario: No room on the right

- **WHEN** the hovered point is near the plot's right edge
- **THEN** the card is on the left of the crosshair, 8 px from it, inside the plot

#### Scenario: Keyboard

- **WHEN** the plot has focus and `ArrowRight` is pressed twice
- **THEN** the crosshair is on the third point, the card shows it and the live region says its text; `Escape` hides both

#### Scenario: A partial point

- **WHEN** the tooltip is on the partial last point
- **THEN** its note reads "Partial week · data until 25 Mar"

#### Scenario: The card travels

- **GIVEN** the card is open on the 4th point, on the right of the crosshair
- **WHEN** the pointer moves to the 5th point, where the card stays on the right
- **THEN** the card's values are those of the 5th point at once, and the card and the crosshair reach the 5th point's place with a `transform` transition of `motion-duration-fast` and `motion-ease-standard`

#### Scenario: The card flips

- **WHEN** the active point moves to one where the card goes to the left of the crosshair
- **THEN** the card is on the left at once, with no transition on that change

#### Scenario: The pointer leaves

- **WHEN** the pointer leaves the plot
- **THEN** the card is still shown 50 ms later, and from 100 ms it fades out over `motion-duration-fast` with `motion-ease-exit`

#### Scenario: Reduced motion

- **GIVEN** `prefers-reduced-motion: reduce`
- **WHEN** the pointer moves from the 4th point to the 5th
- **THEN** the card and the crosshair are at the 5th point with no transform transition
