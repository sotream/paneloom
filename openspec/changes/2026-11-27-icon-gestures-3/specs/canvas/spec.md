## ADDED Requirements

### Requirement: What the canvas gives the widget header

For a `LineChart` or a `BarChart` with a result the canvas SHALL pass `tableToggle` with `table` (the widget's view state) and `chart` (the widget's component), so the header button names the action and shows the chart icon of the widget. It SHALL pass `inspectorId` (the id of the inspector panel, `INSPECTOR_PANEL_ID`) to the shell, and `editExpanded` and the bell's `expanded` true only while the inspector is open on that widget's Edit and Alerts tab, and `queryOpen` only on its Query tab. The inspector panel SHALL carry that id.

#### Scenario: A line chart

- **WHEN** a line chart's header is shown with the chart view
- **THEN** the button is named "Show as table" with the table icon; after it is pressed, "Show as chart" with the line icon

#### Scenario: The open tab

- **WHEN** the inspector is open on Query, then on Edit, then on Alerts for one widget
- **THEN** in turn only Show query, only Edit and only the bell have `aria-expanded="true"`, each with `aria-controls` equal to the panel's id, and the panel has that id
