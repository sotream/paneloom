## ADDED Requirements

### Requirement: A removal proposal carries its widget types

Each widget of a `propose_remove` answer SHALL carry `type`: the `component` of the widget on the dashboard when the answer is stored, one of the catalog component names. The chat route SHALL store it with each entry of the assistant message's `detail.widgets` (next to `id` and `title`) and SHALL return it in `GET /api/v1/dashboards/{id}/chat` and in `POST` `assistant.detail.widgets`. It SHALL be kept after the removal is applied. In the API `type` is optional: a proposal stored before this change has none, and the route SHALL return its `detail` as stored. The model's history SHALL NOT include `type`. The removal proposal UI is out of scope.

#### Scenario: A proposed removal

- **WHEN** a turn proposes removing the `BarChart` "Sales by category"
- **THEN** `detail.widgets` of the answer is `[{ id, title: "Sales by category", type: "BarChart" }]` in `POST` and in `GET`

#### Scenario: Kept after the removal

- **GIVEN** a removal proposal that was applied, so its widgets are not on the dashboard
- **WHEN** the page is reloaded
- **THEN** `GET` still returns `type` for each widget of the proposal

#### Scenario: An older proposal

- **WHEN** `GET` returns a removal proposal stored before this change
- **THEN** its widgets have no `type`, and the rest of its `detail` is as stored

## MODIFIED Requirements

### Requirement: The panel reads the widget type and the repair

`ChatChangeRow` of the design system SHALL gain the optional `type` (a catalog component name). The panel SHALL fill it for each change row of an answer and for each widget of a removal proposal: with the stored `type` when it is a catalog component name, otherwise with the `component` of the widget of that id on the dashboard the panel shows, otherwise not at all, so that the redesigned row leaves its 16 px icon slot empty. The panel SHALL keep the message's `repaired` with the answer; a message without it has no repair line. `repaired` stays stored for every outcome, but the repair line ("Fixed an invalid answer before saving") is for an answer with changes only: the chat redesign SHALL NOT draw it on a clarifying question, a plain message or a removal proposal, whose repair fixes only the shape of the answer. This change SHALL NOT draw anything new: the icon and the repair line come with the chat redesign, and until then the summary rows look as before.

#### Scenario: A stored type

- **WHEN** the panel shows a change with `type` `LineChart`
- **THEN** its row has `type` `LineChart`, whatever the dashboard holds

#### Scenario: An older row whose widget is there

- **GIVEN** a change stored without `type` whose widget id is a `BarChart` on the shown dashboard
- **WHEN** the panel shows the answer
- **THEN** the row has `type` `BarChart`

#### Scenario: An older row whose widget is gone

- **GIVEN** a change stored without `type` whose widget is no longer on the dashboard
- **WHEN** the panel shows the answer
- **THEN** the row has no `type`

#### Scenario: Rows look as before

- **WHEN** the panel shows an answer with `repaired: true` and changes with `type`
- **THEN** the summary shows the same action words and titles as before, with no icon and no repair line

#### Scenario: The repair line is for changes only

- **GIVEN** answers with `repaired: true` of outcome `changes`, `clarify`, `message` and `propose_remove`
- **WHEN** the redesigned panel draws them
- **THEN** only the answer with changes shows the repair line

#### Scenario: A removal row with a stored type

- **WHEN** the panel shows a removal proposal whose widget has the stored `type` `KpiCard`
- **THEN** its row has `type` `KpiCard`, whether or not the widget is still on the dashboard

#### Scenario: An older removal row

- **GIVEN** a removal proposal stored without `type`
- **WHEN** the panel shows it
- **THEN** a row whose widget is on the shown dashboard takes its `component`, and a row whose widget is gone has no `type`
