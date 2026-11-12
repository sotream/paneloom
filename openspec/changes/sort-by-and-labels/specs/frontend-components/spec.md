## ADDED Requirements

### Requirement: Sort icons and a subtle empty-category style

The design system SHALL export `SortDescIcon` (Lucide `arrow-down-wide-narrow`) and `SortAscIcon` (`arrow-up-narrow-wide`), decorative and 16 px. `BarChartRow` SHALL accept `empty?: boolean`, and a row with it SHALL draw its category label in the `text-subtle` token, the bar staying series-1; `CellValue` SHALL accept `{ text, muted: true }`, and a cell with it SHALL draw its text in `text-subtle`. The design system's controls (`SegmentedControl` segments, `Button`, `IconButton`) and the Edit tab's fields SHALL show the ring of `:focus-visible` on an element that has `data-focus-ring`.

#### Scenario: An empty category bar

- **WHEN** a `BarChartRow` has `empty` true
- **THEN** its label uses the `text-subtle` colour and its bar uses series-1

#### Scenario: A muted cell

- **WHEN** a cell value is `{ text: "(No owner)", muted: true }`
- **THEN** the cell text uses the `text-subtle` colour
