## ADDED Requirements

### Requirement: A row title names the widget

The title of a change row and of a removal row SHALL be the widget's name, by one rule: the `title` prop when it is a non-empty string; otherwise, for a `Filter` (which has no `title`), its `label` when it is a non-empty string; otherwise the component type name ("KPI card", "Line chart", "Bar chart", "Data table", "Filter" as the catalog names them in the canvas). The widget id SHALL NOT be a title. The same rule SHALL hold in `chatTurn` (`ChatChange.title`), in the chat route's `detail.widgets[].title` of a `propose_remove` answer, and in the panel's lines for restored fields. The rule is the one the canvas already uses for a card's name.

A row stored before this change keeps the title it was stored with, even when that is a widget id: the route returns `detail` as stored, and the panel does not rewrite a stored title. The title is display text only; it is not part of the model's history, so no prompt text changes.

#### Scenario: A filter added by chat

- **WHEN** a turn adds a `Filter` with `label` "Channel" and the widget id `filter_channel`
- **THEN** the change is `{ id: "filter_channel", action: "added", title: "Channel", type: "Filter" }`

#### Scenario: A filter removal

- **WHEN** a turn proposes removing the `Filter` with `label` "Category"
- **THEN** `detail.widgets` of the answer is `[{ id: "filter_category", title: "Category", type: "Filter" }]`

#### Scenario: No title and no label

- **WHEN** a turn adds a `KpiCard` without `title`, and a `Filter` without `label`
- **THEN** their change titles are the type names, never their ids

#### Scenario: An older row

- **GIVEN** a change row stored with the title "filter_channel"
- **WHEN** the panel shows it
- **THEN** it shows "filter_channel", as stored
