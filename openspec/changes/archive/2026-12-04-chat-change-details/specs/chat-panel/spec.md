## ADDED Requirements

### Requirement: A change carries its widget type

Each change of a chat turn (`ChatChange` of `@paneloom/model`) SHALL carry `type`: the `component` of the widget as validated, one of the catalog component names (`KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`). A replaced widget SHALL carry the type it has after the turn. The chat route SHALL store `type` with each change in the assistant message's `detail.changes` and SHALL return it in `GET /api/v1/dashboards/{id}/chat` and in `POST`, both in `assistant.detail.changes` and in the top-level `changes`. In the API `type` is optional: a message stored before this change has no `type`, and the route SHALL return its `detail` as stored, without filling one in. The model's history SHALL NOT include `type`.

#### Scenario: An added widget

- **WHEN** a chat turn adds the widget "Revenue", a `KpiCard`
- **THEN** the answer of `POST` has `changes` `[{ id, action: "added", title: "Revenue", type: "KpiCard" }]`, and `GET` returns the same change in `detail.changes` of the assistant message

#### Scenario: A replaced widget changes type

- **WHEN** a chat turn replaces the `BarChart` "Sales by category" with a `LineChart` under the same id
- **THEN** its change has `action` `replaced` and `type` `LineChart`

#### Scenario: Kept after Undo

- **GIVEN** a turn that added the `DataTable` "Orders"
- **WHEN** the turn is undone and the page is reloaded
- **THEN** `GET` still returns `type` `DataTable` for that change, although the widget is not on the dashboard

#### Scenario: An older message

- **WHEN** `GET` returns a message stored before this change
- **THEN** its changes have no `type`, and the rest of its `detail` is as stored

### Requirement: An answer fixed by the repair is marked

When the answer of a chat turn that is stored came from the repair attempt (its last trace attempt used a `chat-repair` prompt), the chat route SHALL store `repaired: true` in the assistant message's `detail` and SHALL return it in `GET` and in `POST` `assistant.detail`. This SHALL hold for every stored outcome: `changes`, `clarify`, `message` (whose `detail` is then `{ repaired: true }`) and `propose_remove`. An answer valid at the first attempt SHALL have no `repaired`; `repaired` SHALL never be stored as `false`. A turn whose repair also fails stores nothing, as before. The model's history SHALL NOT include `repaired`, and the trace is still not stored with the message.

#### Scenario: Repaired changes

- **WHEN** the first answer of a turn is not valid and the repair adds the widget "Revenue"
- **THEN** the assistant message's `detail` has `repaired: true` next to `changes`, and after a reload `GET` returns it

#### Scenario: Valid at once

- **WHEN** the first answer of a turn is valid
- **THEN** the assistant message's `detail` has no `repaired`

#### Scenario: A repaired message outcome

- **WHEN** the first answer is not valid and the repair answers with words only (`message`)
- **THEN** the assistant message has `detail` `{ repaired: true }`

#### Scenario: The repair fails too

- **WHEN** the first answer and the repair are both not valid
- **THEN** the answer is `failed` and no message is stored

### Requirement: The panel reads the widget type and the repair

`ChatChangeRow` of the design system SHALL gain the optional `type` (a catalog component name). The panel SHALL fill it for each change row of an answer: with the change's stored `type` when it is a catalog component name, otherwise with the `component` of the widget of that id on the dashboard the panel shows, otherwise not at all, so that the redesigned row leaves its 16 px icon slot empty. The panel SHALL keep the message's `repaired` with the answer; a message without it has no repair line. This change SHALL NOT draw anything new: the icon and the repair line come with the chat redesign, and until then the summary rows look as before.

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
