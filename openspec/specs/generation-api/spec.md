# generation-api Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: Generate

`POST /api/v1/generate` with `{ sourceId, request, priorClarifications? }` (no other key; `request` as `generateDashboard` accepts it; `priorClarifications` an integer 0 to 2, default 0) SHALL introspect the source (`redactDefaults: true`, the stored `redactColumns`, `samples` 5 when the stored `includeSamples` is true and 0 otherwise), call `generateDashboard` with the configured provider, `source` the source's `key`, `includeSamples` and `allowRemote` from the stored setting and `MODEL_ALLOW_REMOTE`, and answer `200` with the result: `{ status: "ok" | "partial", dashboardId, version, dashboard, widgets, trace }` (the dashboard being stored as version 1 with the reason `generate`), `{ status: "clarification", clarification, trace }` or `{ status: "failed", error, trace }` (nothing stored for the last two). Errors of the request: `400` `invalid_request`, `404` `source_not_found`, `502` `source_unreachable`. A model failure is never an HTTP error (`failed` inside a `200`). The request closing early SHALL cancel the model call. No call of the model layer SHALL be made with data other than the request text, the schema of the source and (only when the setting allows) sample values.

#### Scenario: Generate

- **WHEN** `POST /api/v1/generate` is sent with `{ sourceId: SRC, request: REQUEST }`
- **THEN** the status is `200`, `status` is `"ok"`, `dashboard` deep-equals `D`, `version` is `1`, `GET /api/v1/dashboards/<dashboardId>` returns the same document, and `fake.requests` has length 1

#### Scenario: No samples by default

- **GIVEN** `leads.name` contains the value `CANARY-SAMPLE`
- **WHEN** the generation above ran
- **THEN** no text sent to the fake contains `CANARY-SAMPLE`; and after `PUT /api/v1/settings` with `includeSamples` `true`, a new generation sends a request that contains it, and with `redactColumns` `["name"]` too it does not

#### Scenario: Partial

- **GIVEN** the fake answers twice with `D` whose `/widgets/1/query/dimensions/0/field` is `"createdat"`
- **WHEN** a generation is made
- **THEN** `status` is `"partial"`, the stored dashboard has no widget `leads-per-month`, `widgets[1].status` is `"error"`, and `fake.requests` has length 2 (one repair)

#### Scenario: Clarification

- **GIVEN** the fake answers `{"clarification":{"question":"Which period?","options":["Week","Month"]}}`
- **WHEN** a generation is made
- **THEN** the body is `status` `"clarification"` with that clarification, and `GET /api/v1/dashboards` is empty

#### Scenario: Model down

- **GIVEN** `OLLAMA_HOST` points to a closed port
- **WHEN** a generation is made
- **THEN** the status is `200`, `status` is `"failed"`, `error.code` is `"provider_unreachable"`, nothing is stored

#### Scenario: Remote needs the switch

- **GIVEN** a service started with `OLLAMA_HOST` `https://models.example.com` and no `MODEL_ALLOW_REMOTE`
- **WHEN** a generation is made
- **THEN** `status` is `"failed"`, `error.code` is `"remote_not_allowed"`, and no connection to that host was attempted

#### Scenario: Invalid request

- **WHEN** the bodies `{ sourceId: SRC }`, `{ sourceId: SRC, request: "" }` and `{ sourceId: SRC, request: REQUEST, priorClarifications: 3 }` are sent, and then `{ sourceId: "00000000-0000-4000-8000-000000000000", request: REQUEST }`
- **THEN** the first three are `400` `invalid_request`, the last is `404` `source_not_found`, and the fake received no request

#### Scenario: Cancel

- **GIVEN** the fake holds the answer for 10 seconds
- **WHEN** the client destroys the socket after 200 ms
- **THEN** the fake sees its connection closed within 2 seconds

### Requirement: Point edit

`POST /api/v1/dashboards/:id/widgets/:widgetId/edit` with `{ instruction, priorClarifications? }` SHALL load the stored dashboard and call `editWidget` with the same schema, source key and options as generation. On `ok` it SHALL store the returned dashboard as a new version (current plus 1, reason `edit`) and answer `200` `{ status: "ok", widget, version, dashboard, trace }`; on `clarification` and `failed` it answers `200` with the result and stores nothing. Errors: `404` `dashboard_not_found`, `widget_not_found`, `400` `invalid_request`, `502` `source_unreachable`. Edits SHALL NOT change any widget but the one named.

#### Scenario: Edit

- **GIVEN** a dashboard of `D` at version 1 and the fake answering with the widget `leads-total` whose `props.title` is `"Total leads"`
- **WHEN** the edit is sent with `{ instruction: "Rename it to Total leads" }`
- **THEN** `status` is `"ok"`, `version` is `2`, `dashboard.widgets[0].props.title` is `"Total leads"`, the other widgets equal those of `D`, and `GET .../versions` lists `edit` first

#### Scenario: Revert the AI change

- **WHEN** `POST .../revert` with `{ toVersion: 1 }` follows
- **THEN** the dashboard equals `D` again at version 3

#### Scenario: Other widgets stay out of the prompt

- **GIVEN** `D` with the title `CANARY-OTHER` in the props of `leads-by-stage`, stored through `POST /api/v1/dashboards`
- **WHEN** an edit of `leads-total` is made
- **THEN** no text sent to the fake contains `CANARY-OTHER`

#### Scenario: Edit failure leaves the version

- **GIVEN** the fake answers twice with a widget with another `id`
- **WHEN** the edit is sent
- **THEN** `status` is `"failed"` and the dashboard is still at the same version

#### Scenario: Unknown ids and bad body

- **WHEN** an edit is sent for an unknown dashboard, for widget `nope`, and with `{ instruction: "" }`
- **THEN** the statuses are `404` `dashboard_not_found`, `404` `widget_not_found`, `400` `invalid_request`

### Requirement: A hidden column never reaches the model and cannot come back in its answer

The generate, edit and chat routes SHALL introspect with the Settings list of hidden columns and the default redaction pattern, and SHALL give the model and the validator a schema without any hidden (`redacted`) column. The prompt SHALL hold no name of a hidden column (see `prompt-builder`), and a model answer whose query reads one (a measure, a dimension or a filter field, in a DataTable or any other widget) SHALL fail the schema check as `unknown_column`, in the first answer and in the repair, so that it is never kept, saved or shown. This holds whatever the answer says, including a `limit` of 10000. A `partial` generation keeps only the widgets that validate. The text of the prompt (and so the prompt versions) is unchanged: only the data block shrinks.

#### Scenario: The scripted answer of the audit

- **GIVEN** `email` hidden by Settings and `ssn` hidden by the default pattern
- **WHEN** a scripted model answers a generate, an edit and a chat turn with a DataTable over `email` and `ssn` and `limit` 10000
- **THEN** none of the three results holds that widget, no version is saved by the edit and the chat, and no request to the model contains the column names

#### Scenario: The flag is the only difference

- **WHEN** the same schema has no `redacted` flag and the same scripted answer comes
- **THEN** the generation is `ok` (the schema the validator gets decides, so the flag must always be set: see `schema-introspection`)

### Requirement: The tables considered are in the answer

This requirement extends "Generate" and "Point edit". When the model layer's result carries `selection` (`table-selection`), the `200` body of `POST /api/v1/generate` and of the point edit route SHALL carry it unchanged as `selection: { via, tables, total }` for every status. Without it the key SHALL be absent, and the body is as before. The model calls of a generation with selection are the selection call and the calls of step 2. The rule that no call carries data other than the request text, the schema of the source and (only when the setting allows) sample values SHALL hold for both.

#### Scenario: A large source

- **GIVEN** a source of 120 tables and a fake model whose first answer is `{"tables":["t_097"]}` and whose second is a valid dashboard on `t_097`
- **WHEN** `POST /api/v1/generate` is sent
- **THEN** the body has `status` `"ok"` and `selection` `{ via: "model", tables: [...], total: 120 }` whose `tables` starts with `"t_097"`, and the fake received 2 requests

#### Scenario: A small source

- **WHEN** the generation of the scenario "Generate" runs
- **THEN** the body has no `selection` and the fake received 1 request

### Requirement: The API answer carries the HTTP status

This requirement extends the generate and chat routes. When a failed answer has `error.code` `provider_http_error`, `error.status` SHALL be the integer HTTP status of the provider's answer and, when the provider recorded one, `error.providerCode` SHALL be its short error code (a string matching `^[a-z0-9_.-]{1,64}$`); nothing else of the provider's response SHALL be in the answer. For any other code both fields SHALL be absent. The chat panel SHALL choose the text of a failed turn by `error.status` ("Model failure texts by cause" of `chat-panel`); the API itself is unchanged.

#### Scenario: Generate with a quota

- **GIVEN** a fake model server that answers 429
- **WHEN** `POST /api/v1/generate` runs
- **THEN** the status is `200`, `status` is `"failed"`, `error` is `{ code: "provider_http_error", message, status: 429 }`, and the answer holds no response body, header or key

#### Scenario: Generate with a token limit

- **GIVEN** a fake OpenAI-compatible server that answers 400 with `{"error":{"message":"secret-body","code":"json_validate_failed","failed_generation":"secret-gen"}}`
- **WHEN** `POST /api/v1/generate` runs
- **THEN** `error` is `{ code: "provider_http_error", message, status: 400, providerCode: "json_validate_failed" }` and the answer holds neither `secret-body` nor `secret-gen`

#### Scenario: Chat with a refused key

- **GIVEN** a fake model server that answers 401
- **WHEN** a chat turn runs
- **THEN** the failed answer has `error.status` `401` and no `providerCode`

#### Scenario: Another code

- **WHEN** the provider is unreachable
- **THEN** `error` has neither a `status` nor a `providerCode` key

### Requirement: A version saved from a model answer has no empty row

Whenever a version is saved from a model answer, the server SHALL compute its layout by the row rules before it stores it, once, after the answer is validated: `modelLayout` for the first dashboard of `POST /api/v1/generate` and for a chat turn with outcome `changes` (`POST /api/v1/dashboards/:id/chat`) on a dashboard that has no widget other than a `Filter`; `mergeLayout` with the stored layout for any other chat turn with outcome `changes` and for a model edit of one widget (`POST /api/v1/dashboards/:id/widgets/:widgetId/edit`) (`layout-rules` "A layout from the model" and "A widget added or changed later"). Both write the layout with `toLayout`, so the stored version has no empty row, the rows the answer did not touch included, and the order of the widgets is kept. This replaces the pass `closeEmptyRows` on model answers. The `dashboard` in the response SHALL be the document that is stored. A save that is not from a model answer (`POST /api/v1/dashboards`, `PUT /api/v1/dashboards/:id`, `PUT /api/v1/dashboards/:id/layout`, revert) SHALL store the layout it is given and the rule SHALL NOT run on it. Stored versions SHALL NOT be rewritten by this rule and a read SHALL NOT change a layout.

#### Scenario: A generation with a gap

- **WHEN** the model's dashboard has widgets at rows 0 and 3 and nothing in rows 1 and 2
- **THEN** the stored version 1 has the second row right after the first and the response `dashboard` equals it

#### Scenario: A chat change with a gap

- **WHEN** a chat turn with outcome `changes` returns a document whose rows 4 and 5 are empty
- **THEN** the new version has no empty row, with the order of the widgets unchanged

#### Scenario: A point edit closes a gap elsewhere

- **GIVEN** a stored dashboard with an empty row 2 and a widget at row 5
- **WHEN** a model edit of another widget is saved
- **THEN** the new version has no empty row, and the widget that was at row 5 keeps its place in the order

#### Scenario: A document with no empty row

- **WHEN** a chat answer changes only the title of a widget of a dashboard stored in rows
- **THEN** the stored layouts equal the stored layouts of the version before

#### Scenario: A turn that stores nothing

- **WHEN** a chat turn answers with a question, a text or a removal proposal
- **THEN** no version is stored and no layout is changed

#### Scenario: A manual save is stored as sent

- **WHEN** `PUT /api/v1/dashboards/:id` receives a valid document with an empty row
- **THEN** the version is stored with that layout

#### Scenario: An old dashboard is not rewritten

- **GIVEN** a stored dashboard whose version has an empty row
- **WHEN** it is read
- **THEN** the stored `row` values are returned as stored, and the layout is written in rows by the next version saved from a model answer or by the first layout save
