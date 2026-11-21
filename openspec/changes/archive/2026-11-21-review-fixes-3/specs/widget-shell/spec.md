## MODIFIED Requirements

### Requirement: Header

The header SHALL be 56 px high and show the `title` on one line that truncates (text style `title`) and the `period` under it (style `axis`, tabular numbers). It SHALL show ShowQuery whenever the widget has a query, always in its label-less form (an icon button with a tooltip, whatever `columns` is, so that the label never cuts the title), and an Edit IconButton (pencil icon, label "Edit") only when `canEdit`. In state `assembling` the title SHALL stay, the period SHALL be a Skeleton bar of 96 x 10 px in a 14 px slot, and there SHALL be no actions.

#### Scenario: Narrow widget

- **WHEN** `columns` is 4 and the widget has a query
- **THEN** ShowQuery is the icon-only form with the accessible name "Show query"

#### Scenario: Any width

- **WHEN** `columns` is 4, 6 and 12 and the widget has a query
- **THEN** ShowQuery is the icon-only form with the accessible name "Show query" and no visible text in each, and a focus or hover shows its tooltip

#### Scenario: Assembling

- **WHEN** the state is `assembling`
- **THEN** the header has the title, a period skeleton and no buttons
