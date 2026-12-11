## MODIFIED Requirements

### Requirement: A long line wraps

The SQL in the Query tab SHALL keep the line breaks of the display form and SHALL NOT break a line inside a word (an identifier is never split). The SQL block SHALL have a 1 px `border-default` frame and no edge shadow or gradient. A line that is longer than the panel SHALL soft-wrap at spaces; only a single token longer than the panel SHALL scroll sideways inside the SQL block, with a thin scrollbar shown only when there is something to scroll. The block SHALL be drawn by the design-system `ScrollArea` (see `data-table` "ScrollArea"), which adds no scrollbar track and no fade while nothing scrolls vertically; the SQL block has no height bound, so it never scrolls vertically and never shows a fade (no gradient, #1023). The block SHALL be a `region` named "Query text" with `tabindex="0"` (the pattern of the scroll region of `DataTable`), and SHALL show a visible focus ring. The panel itself SHALL NOT scroll sideways.

#### Scenario: A long line

- **WHEN** the display SQL has a line longer than the inspector is wide
- **THEN** the line wraps at a space so its end is visible without scrolling, no identifier is split, the block has a `border-default` frame and no edge shadow, and the panel does not scroll sideways

#### Scenario: Keyboard

- **WHEN** the person tabs into the SQL block
- **THEN** it takes focus, shows the ring, is announced as "Query text", and the arrow keys scroll it
