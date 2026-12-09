## ADDED Requirements

### Requirement: The thumbnail draws rows

This extends "Layout thumbnail". The `LayoutThumbnail` SHALL draw the rows the canvas draws on a wide canvas: the layout of `GET /api/v1/dashboards` read with `layoutRows` (`layout-rules` "Rows of a layout"), each row in one line, its cells in the proportions of their widths and the row's height, the rows one under the other with the 4 px gap. It does not split rows into lines, and the rest of "Layout thumbnail" (glyphs, scaling, no `Filter`, the empty variant) stays.

#### Scenario: A row the model sized

- **WHEN** a stored layout has a KPI card of `h` 2 beside a line chart of `h` 3 in row 0
- **THEN** the thumbnail draws one row of the KPI cell and the line-chart cell at 3 to 9, both as high as four rows

#### Scenario: Canvas and thumbnail agree

- **WHEN** a dashboard is arranged by hand and the Dashboards page is opened
- **THEN** the thumbnail shows the same rows, in the same order and proportions, as the canvas at 1040 px
