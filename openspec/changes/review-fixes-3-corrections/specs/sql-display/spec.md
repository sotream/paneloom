## MODIFIED Requirements

### Requirement: A long line wraps

The SQL in the Query tab SHALL keep the line breaks of the display form and SHALL NOT break a line inside a word (an identifier is never split). A line that is longer than the panel SHALL scroll sideways inside the SQL block, which SHALL show a shadow at the edge that has more to see, SHALL be a `region` named "Query text" with `tabindex="0"` (the pattern of the scroll region of `DataTable`), and SHALL show a visible focus ring. The panel itself SHALL NOT scroll sideways.

#### Scenario: A long line

- **WHEN** the display SQL has a line longer than the inspector is wide
- **THEN** the line stays whole, the SQL block scrolls sideways with an edge shadow, and the panel does not scroll sideways

#### Scenario: Keyboard

- **WHEN** the person tabs into the SQL block
- **THEN** it takes focus, shows the ring, is announced as "Query text", and the arrow keys scroll it
