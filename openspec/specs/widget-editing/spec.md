# widget-editing Specification

## Purpose
TBD - created by archiving change add-model-layer. Update Purpose after archive.

## Requirements

### Requirement: Input and output

`editWidget(input)` SHALL return a promise of `EditResult`. `input` is `{ dashboard, widgetId, instruction, schema, source, provider, options? }`, `options` as for `generateDashboard` (all of them, with the same defaults). It SHALL reject with a `ModelError` of code `invalid_input`, calling no provider, when: `instruction` is invalid in the sense of `buildPrompt` (1 to 1000 characters after trimming, no forbidden characters); `schema`, `source`, `provider` or an option is invalid as for `generateDashboard`; `dashboard` does not pass `validateDashboard` (without a schema); `widgetId` is not the `id` of a widget of `dashboard`. Otherwise it SHALL resolve. `EditResult` is one of:

- `{ status: "ok", widget, dashboard, trace }`: `widget` is the replacement, `dashboard` is a copy of the input dashboard with the widget at the position of the old one replaced (the input is not modified), and `validateDashboard(dashboard, { schema })` is `ok`;
- `{ status: "clarification", clarification, trace }`;
- `{ status: "failed", error: { code, message, issues? }, trace }`, the input dashboard being unchanged.

The prompt SHALL be `buildPrompt({ kind: "edit", instruction, widget: <the widget>, others: <{ id, component, layout } for every other widget, in order>, schema, source, includeSamples, capabilities, priorClarifications })`; the model sees only that widget and the ids, components and layouts of the others, never their props or queries. The model's answer is a JSON object that is either a clarification (as for generation) or the replacement widget.

#### Scenario: A simple edit

- **GIVEN** a scripted provider with `[json(edited(W0, { props: { title: "Total leads", format: "number" } }))]`
- **WHEN** `editWidget({ dashboard: EXAMPLE_DASHBOARD, widgetId: "leads-total", instruction: "Rename it to Total leads", schema: SCHEMA, source: SOURCE, provider })` is called
- **THEN** the result is `status` `"ok"`, `widget.props.title` is `"Total leads"`, `dashboard.widgets[0]` equals `widget`, the other three widgets equal those of `EXAMPLE_DASHBOARD`, `EXAMPLE_DASHBOARD` itself is unchanged, and the provider was called once

#### Scenario: What the provider receives

- **WHEN** the previous scenario ran
- **THEN** `provider.calls[0].messages` equals `buildPrompt({ kind: "edit", instruction: "Rename it to Total leads", widget: W0, others: [{ id: "leads-per-month", component: "LineChart", layout: W1.layout }, { id: "leads-by-stage", component: "BarChart", layout: W2.layout }, { id: "recent-leads", component: "DataTable", layout: EXAMPLE_DASHBOARD.widgets[3].layout }], schema: SCHEMA, source: SOURCE }).messages`, `format` is `"json"`

#### Scenario: Other widgets stay out of the prompt

- **GIVEN** `EXAMPLE_DASHBOARD` with the title `CANARY-OTHER` in the props of `leads-by-stage` and a query filter value `CANARY-VALUE` in `recent-leads`
- **WHEN** `editWidget` is called for `leads-total`
- **THEN** no message of any call contains `CANARY-OTHER` or `CANARY-VALUE`, and the ids `leads-by-stage` and `recent-leads` and their layouts do appear

#### Scenario: The component may change

- **GIVEN** an answer that is `leads-total` as a `BarChart` with `props` `{ "title": "Leads" }`, the `query` of `W2`, `layout` `{ "col": 0, "row": 8, "w": 4, "h": 3 }` (free cells below the other widgets), and `confidence` `0.7`
- **WHEN** `editWidget` is called
- **THEN** the result is `status` `"ok"` and `widget.component` is `"BarChart"`

#### Scenario: Invalid input

- **WHEN** `editWidget` is called with `widgetId` `"nope"`, with `instruction` `""`, with a `dashboard` of `{}` and with `provider` `{}`
- **THEN** each call rejects with `invalid_input` and no provider was called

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

### Requirement: Repair, clarification and failures

The flow SHALL repair exactly once with `edit-repair@1` (`buildPrompt({ kind: "edit-repair", ..., previousOutput, issues })`), under the same rules as `dashboard-generation` for unusable answers (parser errors become `[{ code, path: "", message }]`, an answer that is not a JSON object and not a clarification is a `not_json` issue, `clarification_not_allowed` for a clarification when `priorClarifications` is 2 or more). If the repaired answer is still invalid the result SHALL be `{ status: "failed", error: { code: "invalid_widget", message, issues } }` (for a parser error: the parser's code, as in generation, e.g. `not_json`). A valid clarification (also on the first answer) ends the flow with `status` `"clarification"`. Provider errors, `cancelled`, the total time limit, `remote_not_allowed` and `prompt_too_large` behave exactly as in `dashboard-generation`. The trace has `flow` `"edit"` and `promptIds` from `edit@1` and `edit-repair@1`, with the same attempt fields and the same ban on data. Events are `attempt_started`, `attempt_finished`, `clarification`, then for an edited widget `{ type: "widget", index: <position>, status: "ok" | "error" }`, and `done`.

#### Scenario: Failing twice

- **GIVEN** a scripted provider with `[json(edited(W1, <unknown column>)), json(edited(W1, <unknown column>))]`
- **WHEN** `editWidget` is called for `leads-per-month`
- **THEN** the provider was called exactly twice, the result is `status` `"failed"` with `error.code` `"invalid_widget"` and `error.issues` containing an `unknown_column` issue, and `trace.promptIds` is `["edit@1", "edit-repair@1"]`

#### Scenario: Prose is repaired

- **GIVEN** a scripted provider with `["Here you go: " + json(W0), json(W0)]`
- **WHEN** `editWidget` is called for `leads-total`
- **THEN** the repair issues are `[{ code: "prose_around_json", path: "", message: <text> }]` and the result is `status` `"ok"`

#### Scenario: A question

- **GIVEN** a scripted provider with `[json({ clarification: { question: "Which stage?", options: ["won", "lost"] } })]`
- **WHEN** `editWidget` is called
- **THEN** the result is `status` `"clarification"` and the provider was called once

#### Scenario: Provider error and the remote opt-in

- **GIVEN** a scripted provider with `[new ModelError("provider_unreachable", "down")]`, and a remote provider without `allowRemote`
- **WHEN** `editWidget` is called with each
- **THEN** the results are `status` `"failed"` with `error.code` `"provider_unreachable"` and `"remote_not_allowed"`

#### Scenario: Trace and events

- **GIVEN** a scripted provider with `[json(edited(W1, <unknown column>)), json(W1)]` and a recording `onEvent`
- **WHEN** `editWidget` is called for `leads-per-month`
- **THEN** `trace.flow` is `"edit"`, the attempts have outcomes `invalid` and `valid`, the events are `attempt_started 1 edit@1`, `attempt_finished 1 invalid`, `attempt_started 2 edit-repair@1`, `attempt_finished 2 valid`, `widget 1 ok`, `done ok`, and `JSON.stringify(trace)` contains none of the instruction, the widget content or the model output
