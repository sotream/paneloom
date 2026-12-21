## MODIFIED Requirements

### Requirement: Widget tables are out of scope

The table inside a widget SHALL follow the rule of this capability for its widths, with one difference: a value past 280 px SHALL be cut with an ellipsis and its full text SHALL be in a tooltip, never wrapped, because a widget table's rows are 32 px high (`data-table` "Column widths", "A canvas table draws only the rows in view"). The widths of a widget table SHALL be computed once per result from the whole result. A widget has a fixed size; its table scrolls inside it. This change SHALL NOT change the page tables above.

#### Scenario: A table widget

- **GIVEN** a `DataTable` widget with three columns in a wide card
- **THEN** each column is as wide as its longest value, header included, within 72 and 280 px, the table is as wide as its columns and does not fill the card, as in `data-table` "Column widths"

#### Scenario: A long value in a widget

- **GIVEN** a widget table with a value of 80 characters
- **THEN** its column is 280 px wide, the value ends with an ellipsis on one line, and the full text is in its tooltip
