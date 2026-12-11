## ADDED Requirements

### Requirement: ScrollArea

The design system SHALL export `ScrollArea`, the one scroll box of tables, the SQL block and long lists. The scrolling element SHALL be a `div` (or a `pre` with `as="pre"`) that keeps the `role`, `tabIndex`, `aria-label` and `className` given to it, so it can be a focusable named region. It SHALL have a thin scrollbar (`scrollbar-width: thin`, `scrollbar-color` of `border-strong` on a transparent track) in a track of its own (`scrollbar-gutter: stable`), so the scrollbar never covers a cell. A soft fade over the bottom edge (a gradient from transparent to the surface colour of the place, `--scroll-fade`) SHALL show only while more content follows below, SHALL be gone at the end of the content, SHALL NOT be shown when the content fits, SHALL end before the scrollbar track (it never covers the scrollbar), SHALL be `aria-hidden` and SHALL take no pointer event (`pointer-events: none`). It SHALL read its state before the first paint (no flash of a missing or wrong fade), again on every scroll and whenever its size or its content's size changes, and SHALL call `onState({ more, el })` with it. It SHALL need no dependency and SHALL use no opacity (`display`).

#### Scenario: More below

- **WHEN** a `ScrollArea` holds content taller than itself and is at the top
- **THEN** the fade shows over the bottom edge, a click on the fade reaches the content under it, and the scrollbar is thin and in its own track

#### Scenario: The end

- **WHEN** the person scrolls to the end
- **THEN** the fade is gone

#### Scenario: Content that fits

- **WHEN** the content is not taller than the box
- **THEN** there is no fade

### Requirement: A table that scrolls shows that it does

A `DataTable` with `scrollLabel` SHALL draw its rows in a `ScrollArea` that is a focusable region named by `scrollLabel` with the sticky header, so the scroll is visible in a fixed-height widget. With `moreSummary`, the note SHALL read `moreSummary(k)`, k being the number of whole body rows in view at the top, while more rows follow below, and `summary` once the end is in view or when everything fits (the hidden-columns suffix is kept in both). The number is at least 1 and SHALL NOT change while the person scrolls. The note and the fade SHALL switch in the same frame.

#### Scenario: A note that is true

- **WHEN** a table of 13 rows shows 6 of them, with `summary` "All 13 rows" and `moreSummary` "{k} of 13 rows"
- **THEN** the note reads "6 of 13 rows" until the last row is in view, then "All 13 rows"

#### Scenario: A table that fits

- **WHEN** all rows are in view
- **THEN** the note reads `summary`, and there is no scrollbar and no fade
