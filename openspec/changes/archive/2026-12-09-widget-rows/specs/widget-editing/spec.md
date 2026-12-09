## MODIFIED Requirements

### Requirement: Validation of the replacement

The replacement SHALL be accepted only if all of these hold, and the issues of everything that fails are collected (at most 50): `candidate.id` equals `widgetId` (otherwise the issue `{ code: "invalid_value", path: "/id", message, expected: <widgetId>, received: <candidate id> }`); `validateWidget(candidate, { schema: <SourceSchema of schema under source>, others: <the other widgets of the dashboard, complete>, positions: "order" })` is `ok` (its issues have paths relative to the widget, as in group 2, for example `/layout`); and, when nothing failed so far, `validateDashboard(<dashboard with the replacement>, { schema, positions: "order" })` is `ok` (its issues, which can concern other widgets, for example a `pairing` issue at the path of a `Filter` that targets the edited widget, are used as they are). An overlap with another widget or a position outside the grid is not an issue (`dashboard-validation` "Model answers are checked without positions"): the stored layout is computed by `mergeLayout`.

#### Scenario: The id must stay

- **GIVEN** a scripted provider with `[json(edited(W0, { id: "other-id" })), json(W0)]`
- **WHEN** `editWidget` is called for `leads-total`
- **THEN** the repair prompt's `<issues>` block holds `{ code: "invalid_value", path: "/id", expected: "leads-total", received: "other-id" }`, and the result is `status` `"ok"` with `widget` equal to `W0`

#### Scenario: Layout is checked against the dashboard

- **GIVEN** a scripted provider with `[json(edited(W2, { layout: { col: 0, row: 3, w: 6, h: 9 } })), json(W2)]`
- **WHEN** `editWidget` is called for `leads-by-stage`
- **THEN** the first issue list contains `{ code: "layout_too_large", path: "/layout" }` and no `layout_overlap` (the layout overlaps `leads-per-month`, which is not an issue in a model answer), and the result is `status` `"ok"` after one repair

#### Scenario: Schema is checked

- **GIVEN** a scripted provider with `[json(edited(W1, <unknown column>)), json(W1)]`, where the edit sets `/query/dimensions/0/field` to `"createdat"`
- **WHEN** `editWidget` is called for `leads-per-month`
- **THEN** the first issue list contains `{ code: "unknown_column", path: "/query/dimensions/0/field", allowed: [...], received: "createdat" }` and the result is `status` `"ok"`

#### Scenario: Effects on other widgets are caught

- **GIVEN** a dashboard of two widgets: a `Filter` `f` (props `{ "label": "Stage", "control": "select", "targets": ["b"] }`, query on `leads.stage`, layout `{ "col": 0, "row": 2, "w": 3, "h": 1 }`) and the `BarChart` `b` (the query of `W2`, layout `{ "col": 0, "row": 3, "w": 6, "h": 3 }`), and a scripted provider that answers `b` moved to `{ "col": 6, "row": 0, "w": 6, "h": 3 }` twice
- **WHEN** `editWidget` is called for `b`
- **THEN** the result is `status` `"failed"`, `error.code` `"invalid_widget"`, and `error.issues` contains `{ code: "pairing", path: "/widgets/0/layout/row" }`
