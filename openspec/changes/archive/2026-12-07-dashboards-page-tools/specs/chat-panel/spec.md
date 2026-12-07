## MODIFIED Requirements

### Requirement: A row title names the widget

The title of a change row and of a removal row SHALL be the widget's name, by one rule: the `title` prop when it is a non-empty string; otherwise, for a `Filter` (which has no `title`), its `label` when it is a non-empty string; otherwise the component type name (the names of the canvas `titleOf`, "Table" for a `DataTable`; this change renames "Data table" to "Table" in the canvas, the chat and `widgetTitle`: `KpiCard` "KPI", `LineChart` "Line chart", `BarChart` "Bar chart", `DataTable` "Table", `Filter` "Filter"). The widget id SHALL NOT be a title. The same rule SHALL hold in `chatTurn` (`ChatChange.title`), in the chat route's `detail.widgets[].title` of a `propose_remove` answer, and in the panel's lines for restored fields. The rule is the one the canvas already uses for a card's name.

A row stored before this change is not migrated (the route returns `detail` as stored), but the panel SHALL NOT show an id as a title: when a stored row title equals its widget id, the panel shows the title or label (by the rule above) of the live widget from the shown dashboard if that widget is there, else the type name of the row's stored `type` if it has one, else the stored text. The title is display text only; it is not part of the model's history, so no prompt text changes.

#### Scenario: A filter added by chat

- **WHEN** a turn adds a `Filter` with `label` "Channel" and the widget id `filter_channel`
- **THEN** the change is `{ id: "filter_channel", action: "added", title: "Channel", type: "Filter" }`

#### Scenario: A filter removal

- **WHEN** a turn proposes removing the `Filter` with `label` "Category"
- **THEN** `detail.widgets` of the answer is `[{ id: "filter_category", title: "Category", type: "Filter" }]`

#### Scenario: No title and no label

- **WHEN** a turn adds a `KpiCard` without `title`, and a `Filter` without `label`
- **THEN** their change titles are the type names, never their ids

#### Scenario: An older row whose widget is on the dashboard

- **GIVEN** a change row stored with the title "filter_channel" and the widget `filter_channel` on the shown dashboard with `label` "Channel"
- **WHEN** the panel shows it
- **THEN** it shows "Channel"

#### Scenario: An older row whose widget is gone

- **GIVEN** a removal row stored with the title "filter_category" and `type` "Filter", and no such widget on the shown dashboard
- **WHEN** the panel shows it
- **THEN** it shows "Filter"

#### Scenario: An older row without type and without widget

- **GIVEN** a row stored with the title "w_1", no `type`, and no such widget on the dashboard
- **WHEN** the panel shows it
- **THEN** it shows "w_1", as stored
