## MODIFIED Requirements

### Requirement: Grid by canvas width

The rows SHALL follow the canvas width, not the viewport: from 600 px a row is drawn side by side, in one line when every widget fits its minimum width (KPI card 200 px, charts 300 px, table 320 px) and otherwise in two or more lines (`layout-rules` "Lines at a narrow width"); below 600 px every widget is a line of its own, in the reading order, as before. When the inspector opens beside the canvas and the canvas shrinks, the rows SHALL be drawn again for the new width; the stored layout does not change.

#### Scenario: Breakpoints

- **WHEN** the canvas is 1040, 880 and 500 wide
- **THEN** a row of four KPI cards is one line at 1040 and 880, and at 500 every widget is a line of its own

#### Scenario: Panel open at 1440

- **WHEN** the viewport is 1440 and the panel is open
- **THEN** the canvas is 1052 wide (1440 - 340 - 48; 652 with the inspector open beside it), the rows are drawn side by side and there is no horizontal scroll
