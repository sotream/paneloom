## MODIFIED Requirements

### Requirement: Inspector overlay

The inspector SHALL be at the right and have no Refine field; the widget's History stays. It SHALL sit beside the canvas while the canvas keeps 600 px with it: window, minus the Ask AI panel (340 px, 48 collapsed, 0 under 1024), minus 48 px padding, minus 400 is 600 or more (from 1388 px open, 1096 collapsed). The canvas then gives up only what is covered (`canvas`). Narrower, from 640 px, it floats over the canvas with `shadow-popover`, not modal.

#### Scenario: A narrow desktop

- **WHEN** the window is 1280 px wide with the panel open and the person opens the inspector
- **THEN** the inspector floats over the canvas and the canvas keeps its width (1280 - 340 - 48 - 400 is 492, under 600)

#### Scenario: A desktop that has the room

- **WHEN** the window is 1440 px wide with the panel open and the person opens the inspector
- **THEN** the inspector sits beside the canvas, which is 652 px wide, a row of four KPI cards is drawn in two lines of two, and the panel stays open

#### Scenario: The edge

- **WHEN** the person opens the inspector at the edge widths
- **THEN** at 1388 px with the panel open, and at 1096 px with it collapsed, the inspector sits beside the canvas; one pixel less and it floats

#### Scenario: The widget stays in view

- **WHEN** the inspector opens beside the canvas for a widget that the redrawn rows have pushed below the fold
- **THEN** once the layout has settled the widget is scrolled into view

## ADDED Requirements

### Requirement: Beside the inspector

When the inspector sits beside the canvas, the rows SHALL be drawn again for the canvas width (`widget-inspector` "Grid by canvas width"), and once they have settled the selected widget SHALL be scrolled into view (`block: "nearest"`). The Ask AI panel SHALL NOT collapse by itself when the inspector opens.

#### Scenario: The panel stays

- **WHEN** the inspector opens beside the canvas
- **THEN** the Ask AI panel is as open as before
