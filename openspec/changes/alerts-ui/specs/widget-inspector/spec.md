## ADDED Requirements

### Requirement: The Alerts tab of the inspector

This requirement extends "Tabs" and "Selection and modes". For `editor` and `admin`, the inspector of a `KpiCard` or a `LineChart` SHALL have a third tab, "Alerts" (`showAlertsTab`), after Query and Edit, holding the AlertsPanel that `alerts-screens` describes. It SHALL NOT be shown for a bar chart, a table or a filter, and SHALL NOT be shown to a `viewer`. The tab SHALL open from the widget's AlertBell, from the AlertRow link on the Alerts page (`#/dashboards/<id>/alerts/<widgetId>/<alertId>`, which also opens that alert's form), and by selecting it in the tab row. Clicking another widget while the tab is open SHALL keep the tab if that widget has one, and show its Query tab otherwise. Close or Esc SHALL close the inspector and return focus to the control that opened it (the bell when the bell opened it). A form with unsaved changes SHALL be discarded on close; there is no draft.

#### Scenario: A KPI card

- **WHEN** an editor selects a KPI card
- **THEN** the inspector's tabs are Query, Edit and Alerts, and ArrowRight from Edit selects Alerts

#### Scenario: A bar chart

- **WHEN** an editor selects a bar chart while the Alerts tab of a KPI card is open
- **THEN** the inspector shows the bar chart's Query tab and has no Alerts tab

#### Scenario: Closing returns focus

- **WHEN** the tab was opened from the bell and Esc is pressed
- **THEN** the inspector closes, the bell is not pressed and has focus
