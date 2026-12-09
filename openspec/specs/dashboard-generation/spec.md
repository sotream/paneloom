# dashboard-generation Specification

## Purpose
TBD - created by archiving change add-model-layer. Update Purpose after archive.

## Requirements

### Requirement: Input, output and options

`generateDashboard(input)` SHALL return a promise of `GenerationResult`. `input` is `{ request, schema, source, provider, options? }`; `options` is `{ allowRemote?, includeSamples?, priorClarifications?, capabilities?, temperature?, maxOutputTokens?, seed?, callTimeoutMs?, totalTimeoutMs?, signal?, now?, onEvent? }` with the defaults `allowRemote` `false`, `includeSamples` `false`, `priorClarifications` `0`, `temperature` `0.1`, `maxOutputTokens` `3072`, `totalTimeoutMs` `300000`, `now` a monotonic clock in milliseconds. The promise SHALL reject with a `ModelError` of code `invalid_input` (and the provider SHALL NOT be called) when the input is not valid in the sense of `buildPrompt` (request, schema, source, `priorClarifications`, `includeSamples`), when `provider` is not a valid `ModelProvider`, when `temperature` is not a number from 0 to 2, `maxOutputTokens` not an integer from 1 to 32768, `callTimeoutMs` or `totalTimeoutMs` not an integer from 1 to 3600000, or `onEvent` is neither absent nor a function. In every other case it SHALL resolve, and SHALL NOT reject because of anything the provider or the model did. `GenerationResult` is one of:

- `{ status: "ok", dashboard, widgets, trace }`: `dashboard` is a valid `Dashboard` (`validateDashboard(dashboard, { schema })` is `ok`), `widgets` has one `WidgetOutcome` per widget of the model's answer, all with `status` `"ok"`;
- `{ status: "partial", dashboard, widgets, trace }`: `dashboard` is valid and holds only the widgets with outcome `"ok"`, in their original order; at least one outcome has `status` `"error"` and at least one `"ok"`;
- `{ status: "clarification", clarification, trace }`;
- `{ status: "failed", error, trace }` with `error` `{ code: string, message: string, issues?: ValidationIssue[] }`.

A `WidgetOutcome` is `{ index, id?, component?, status: "ok" | "error", issues? }`: `index` the position in the model's `widgets` array, `id` present if the model's widget has a string `id` of at most 40 characters, `component` present if it is one of the catalog components, `issues` (for `"error"`) the group 2 issues of that widget. `SourceSchema` for validation SHALL be built from all tables of `schema` (also those left out of the prompt) under the key `source`.

#### Scenario: First answer is valid

- **GIVEN** a scripted provider with `[json(EXAMPLE_DASHBOARD)]`
- **WHEN** `generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider })` is called
- **THEN** the result is `status` `"ok"`, `dashboard` deep-equals `EXAMPLE_DASHBOARD`, `widgets` is `[{ index: 0, id: "leads-total", component: "KpiCard", status: "ok" }, { index: 1, id: "leads-per-month", component: "LineChart", status: "ok" }, { index: 2, id: "leads-by-stage", component: "BarChart", status: "ok" }, { index: 3, id: "recent-leads", component: "DataTable", status: "ok" }]`, and the provider was called once

#### Scenario: What the provider receives

- **WHEN** the previous scenario ran
- **THEN** `provider.calls[0]` has `messages` equal to `buildPrompt({ kind: "generate", request: REQUEST, schema: SCHEMA, source: SOURCE }).messages`, `format` `"json"`, `temperature` `0.1`, `maxOutputTokens` `3072`, and no `seed` key; with `options` `{ temperature: 0.5, maxOutputTokens: 100, seed: 9 }` the request has those three values

#### Scenario: A fenced answer is accepted

- **GIVEN** a scripted provider with `["```json\n" + json(EXAMPLE_DASHBOARD) + "\n```"]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"ok"` and the provider was called once

#### Scenario: Invalid input

- **WHEN** `generateDashboard` is called with `request` `""`, a `schema` with no tables, `source` `""`, `provider` `{}`, `options.temperature` `3`, `options.maxOutputTokens` `0`, `options.totalTimeoutMs` `0`, `options.onEvent` `5`
- **THEN** each call rejects with a `ModelError` of code `invalid_input` and no provider was called

#### Scenario: Pure input

- **WHEN** `generateDashboard` is called with a deeply frozen `schema` and `options`
- **THEN** it resolves and does not throw

### Requirement: Repair

When an answer cannot be used, the flow SHALL make exactly one more call, with the `repair@1` prompt: `buildPrompt({ kind: "repair", request, schema, source, includeSamples, priorClarifications, capabilities, previousOutput: <the raw text of the answer>, issues })`. An answer cannot be used when: the parser gives an error (the `issues` are then `[{ "code": <parse error code>, "path": "", "message": <parse message> }]`); the answer is a clarification and clarifications are not allowed (`priorClarifications` of 2 or more; the issue code is `clarification_not_allowed`); the dashboard has no widget (the issue is `{ "code": "too_small", "path": "/widgets", "message": <text>, "expected": 1, "received": 0 }`); or `validateDashboard` reports issues (the `issues` are its issues, at most 50). A provider error SHALL end the flow without a repair. There SHALL be no second repair: whatever the answer to the repair call is decides the result.

#### Scenario: Prose is repaired

- **GIVEN** a scripted provider with `["Sure! " + json(EXAMPLE_DASHBOARD), json(EXAMPLE_DASHBOARD)]`
- **WHEN** `generateDashboard` is called
- **THEN** the provider was called twice; `provider.calls[1].messages` equals `buildPrompt({ kind: "repair", request: REQUEST, schema: SCHEMA, source: SOURCE, previousOutput: "Sure! " + json(EXAMPLE_DASHBOARD), issues: [{ code: "prose_around_json", path: "", message: <the parse message> }] }).messages` (the `message` is the one `parseModelOutput` returned); and the result is `status` `"ok"` with `trace.attempts` of length 2

#### Scenario: Validation issues are repaired

- **GIVEN** a scripted provider with `[json(BAD_COLUMN(EXAMPLE_DASHBOARD)), json(EXAMPLE_DASHBOARD)]`
- **WHEN** `generateDashboard` is called with `schema` `SCHEMA`
- **THEN** the repair prompt's `<issues>` block holds exactly the issues of `validateDashboard(BAD_COLUMN(EXAMPLE_DASHBOARD), { schema: toSourceSchema })`, which include `{ code: "unknown_column", path: "/widgets/1/query/dimensions/0/field", allowed: ["id", "name", "stage", "amount", "created_at", "closed"], received: "createdat" }`; and the result is `status` `"ok"` with `dashboard` equal to `EXAMPLE_DASHBOARD`

#### Scenario: Exactly one repair

- **GIVEN** a scripted provider with `["nonsense", "still nonsense", json(EXAMPLE_DASHBOARD)]`
- **WHEN** `generateDashboard` is called
- **THEN** the provider was called exactly twice, and the result is `status` `"failed"` with `error.code` `"not_json"`

#### Scenario: No widgets

- **GIVEN** a scripted provider with `[json({ version: 1, title: "t", widgets: [] }), json(EXAMPLE_DASHBOARD)]`
- **WHEN** `generateDashboard` is called
- **THEN** the repair `issues` are `[{ code: "too_small", path: "/widgets", message: <text>, expected: 1, received: 0 }]` and the result is `status` `"ok"`; and with two empty answers the result is `status` `"failed"`, `error.code` `"empty_dashboard"`

#### Scenario: A truncated answer

- **GIVEN** a scripted provider whose first entry is the response `{ text: '{"version":1,"title":', model: "m", finishReason: "length" }` and whose second is `json(EXAMPLE_DASHBOARD)`
- **WHEN** `generateDashboard` is called
- **THEN** the first attempt has `outcome` `"parse_error"`, `errorCode` `"invalid_json"` and `finishReason` `"length"`, and the result is `status` `"ok"`

#### Scenario: A huge answer

- **GIVEN** a first answer of 1048577 characters
- **WHEN** `generateDashboard` is called
- **THEN** the first attempt has `errorCode` `"json_too_large"` and the flow repairs once

### Requirement: Per-widget outcomes

When the answer to the repair call parses but still has validation issues, the flow SHALL judge the widgets one by one (the issues are those of `validateDashboard` for that answer with `positions: "order"`, `dashboard-validation` "Model answers are checked without positions", as for every check of a model answer). If any issue has no `widgetIndex` (it concerns the dashboard itself: `version`, `title`, the widget count, unknown keys at the top level), the result SHALL be `status` `"failed"` with `error.code` `"invalid_dashboard"` and `error.issues` the issues. Otherwise a widget is an error if any issue has its `widgetIndex`. The widgets that are not errors SHALL be validated again as a dashboard of their own (so that a widget whose partner was dropped, for example a `Filter` that targets a dropped widget, is judged with the partner gone); a widget that gets issues in that round becomes an error too, with those issues (their `widgetIndex` and the index in their `path` mapped back to the original position), and the step repeats until no new error appears. If no widget remains, the result SHALL be `status` `"failed"`, `error.code` `"no_valid_widgets"`, `error.issues` all issues. Otherwise the result is `"partial"` with the surviving widgets. `dashboard.title` and `dashboard.version` are the model's.

#### Scenario: One bad widget

- **GIVEN** a scripted provider with `[json(BAD_COLUMN(EXAMPLE_DASHBOARD)), json(BAD_COLUMN(EXAMPLE_DASHBOARD))]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"partial"`; `dashboard.widgets` has the ids `leads-total`, `leads-by-stage`, `recent-leads`; `widgets` is `[ok 0, error 1 with issues containing { code: "unknown_column", path: "/widgets/1/query/dimensions/0/field", widgetIndex: 1 }, ok 2, ok 3]`; and `validateDashboard(result.dashboard, { schema })` is `ok`

#### Scenario: Overlap blames the later widget

- **GIVEN** the answer `EXAMPLE_DASHBOARD` with `/widgets/2/layout` set to `{ "col": 0, "row": 3, "w": 6, "h": 3 }`, twice
- **WHEN** `generateDashboard` is called
- **THEN** there is no `layout_overlap` issue, no repair is asked for it, the result is `status` `"ok"`, and the layout the server stores (`modelLayout`, `generation-api`) has no overlap
- **WHEN** widget 2 has `h` `9` instead, twice
- **THEN** widget 2 has `status` `"error"` with a `layout_too_large` issue and the other three are `"ok"`

#### Scenario: A filter loses its target

- **GIVEN** the answer `EXAMPLE_DASHBOARD` plus a `Filter` widget `stage-filter` at row 0, column 0, 3 wide, 1 high, with `props.targets` `["leads-per-month"]`, `leads-total` moved to `{ "col": 0, "row": 1, "w": 3, "h": 2 }`, and widget 1 (`leads-per-month`) broken as in `BAD_COLUMN`, given twice
- **WHEN** `generateDashboard` is called
- **THEN** the outcomes of widget 1 and of `stage-filter` (index 4) are `"error"`, the `stage-filter` issues include `invalid_target` with `received` `"leads-per-month"` and `widgetIndex` `4`, and the dashboard holds the three other widgets

#### Scenario: Dashboard-level problems

- **GIVEN** the answer `EXAMPLE_DASHBOARD` with `version` `2`, twice
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"`, `error.code` `"invalid_dashboard"`, `error.issues` contains `{ code: "unsupported_version", path: "/version" }` and there is no `dashboard`

#### Scenario: Nothing survives

- **GIVEN** an answer in which every widget has an unknown column, twice
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"`, `error.code` `"no_valid_widgets"`

#### Scenario: Widget outcome fields

- **GIVEN** an answer in which widget 0 has `id` `"Bad Id"` and widget 1 has `component` `"Gauge"`, twice
- **WHEN** `generateDashboard` is called
- **THEN** the outcomes are `{ index: 0, id: "Bad Id", component: "KpiCard", status: "error", issues: [...] }` and `{ index: 1, id: "leads-per-month", status: "error", issues: [...] }` (no `component` for an unknown one)

### Requirement: Clarification

If the first or the repaired answer is a valid clarification (`parseModelOutput`) and clarifications are allowed, the result SHALL be `{ status: "clarification", clarification, trace }` and no repair is made for it. A clarification when `priorClarifications` is 2 or more is an unusable answer (see repair): after the repair call it is a failure with `error.code` `"clarification_not_allowed"`.

#### Scenario: A question instead of a dashboard

- **GIVEN** a scripted provider with `[json({ clarification: { question: "Which period?", options: ["Last 30 days", "This year"] } })]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `{ status: "clarification", clarification: { question: "Which period?", options: ["Last 30 days", "This year"] }, trace }`, the provider was called once and `trace.attempts[0].outcome` is `"clarification"`

#### Scenario: An invalid question is repaired

- **GIVEN** a scripted provider with `[json({ clarification: { question: "Which?", options: ["only one"] } }), json(EXAMPLE_DASHBOARD)]`
- **WHEN** `generateDashboard` is called
- **THEN** the repair issues are `[{ code: "invalid_clarification", path: "", message: <text> }]` and the result is `status` `"ok"`

#### Scenario: No more questions

- **GIVEN** `priorClarifications` `2` and a scripted provider with two valid clarification answers
- **WHEN** `generateDashboard` is called
- **THEN** the provider was called twice, the repair issues are `[{ code: "clarification_not_allowed", path: "", message: <text> }]`, and the result is `status` `"failed"` with `error.code` `"clarification_not_allowed"`; and with `[clarification, json(EXAMPLE_DASHBOARD)]` the result is `status` `"ok"`

### Requirement: Provider errors, cancel and time limits

A `ModelError` from the provider SHALL end the flow with `{ status: "failed", error: { code: <the error code>, message } }` after the attempt that raised it (no repair), except that `provider_cancelled` becomes `cancelled`. `options.signal` aborting (before or during a call) SHALL end the flow with `error.code` `"cancelled"`, and an aborted signal at the start SHALL end it without calling the provider. When `totalTimeoutMs` passes the flow SHALL abort the pending call and end with `error.code` `"provider_timeout"` and a message saying that the total time limit was reached. `options.callTimeoutMs`, when given, SHALL be passed to every provider call as `CallOptions.timeoutMs`; the provider call also receives a `signal` that aborts on the caller's signal or the total limit. A provider that is not local SHALL be refused unless `options.allowRemote` is `true`: `error.code` `"remote_not_allowed"`, the provider not called. A prompt that is too large gives `error.code` `"prompt_too_large"`.

#### Scenario: Unreachable

- **GIVEN** a scripted provider with `[new ModelError("provider_unreachable", "down")]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"`, `error.code` `"provider_unreachable"`, the provider was called once, and `trace.attempts` is `[{ n: 1, promptId: "generate@1", outcome: "provider_error", errorCode: "provider_unreachable", ... }]`

#### Scenario: A failure during repair

- **GIVEN** a scripted provider with `["nonsense", new ModelError("provider_timeout", "slow")]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"`, `error.code` `"provider_timeout"`, and the attempts are `[parse_error, provider_error]`

#### Scenario: Cancel at the start

- **GIVEN** an aborted `signal`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"`, `error.code` `"cancelled"`, `trace.attempts` is `[]` and the provider was not called

#### Scenario: Cancel during a call

- **GIVEN** a scripted provider whose first entry is a function that waits until `options.signal` aborts, and an `AbortController` aborted 100 ms after the start
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"` with `error.code` `"cancelled"` within 1000 ms of the abort

#### Scenario: Total time limit

- **GIVEN** the same provider and `totalTimeoutMs` `200`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"` with `error.code` `"provider_timeout"` between 150 and 2000 ms after the call

#### Scenario: Call time limit is passed on

- **GIVEN** a scripted provider whose entry is a function recording its second argument, and `callTimeoutMs` `4000`
- **WHEN** `generateDashboard` is called
- **THEN** the recorded `CallOptions` has `timeoutMs` `4000` and a `signal`; without `callTimeoutMs` it has no `timeoutMs`

#### Scenario: Remote providers need an opt-in

- **GIVEN** a provider whose `egress` is `{ location: "remote", target: "api.example.com:443" }` that records calls
- **WHEN** `generateDashboard` is called without `allowRemote`, and with `allowRemote: true`
- **THEN** the first result is `status` `"failed"`, `error.code` `"remote_not_allowed"` and the provider was not called; the second calls the provider

#### Scenario: Prompt too large

- **GIVEN** an input for which `buildPrompt` throws `prompt_too_large`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"`, `error.code` `"prompt_too_large"`, and the provider was not called

### Requirement: The trace

Every result SHALL carry `trace`: `{ flow: "generate", provider: <provider.id>, model: <model name of the last response, or "unknown" when no response came>, promptIds: <ids of the prompts used, in order>, attempts, totalMs, promptTruncated, selection? }`. Each attempt SHALL be `{ n, promptId, durationMs, promptChars, outcome, errorCode?, issueCount?, finishReason?, usage? }` with `outcome` `"valid"` (the answer was a dashboard without issues), `"invalid"` (parsed, with issues; `issueCount` is the number of issues), `"parse_error"` (`errorCode` is the parser's code, or `clarification_not_allowed`), `"clarification"`, `"provider_error"` (`errorCode` is the error code); `promptChars` is `stats.chars`; `finishReason` and `usage` are those of the response when there was one. `promptTruncated` is `true` if any prompt had `stats.truncated`. `durationMs` and `totalMs` come from `options.now` (differences of two calls) and are non-negative numbers. The trace SHALL NOT contain prompt text, model output, sample values, schema names, request text or widget content: only ids, codes, counts, numbers and the provider and model names.

When table selection ran (`table-selection`), and only then, `promptIds` SHALL start with `select@2` and the trace SHALL carry `selection`:

```
{ promptId: "select@2", via: "model" | "filter" | "order",
  outcome: "tables" | "clarification" | "invalid" | "empty" | "timeout" | "provider_error",
  durationMs, promptChars, catalogTables, catalogOmitted, chosen, sent, total,
  errorCode?, finishReason?, usage? }
```

- `catalogTables` and `catalogOmitted` are the selection prompt's `stats.tablesIncluded` and `stats.tablesOmitted`.
- `chosen` is the number of valid names the model gave (`0` when it gave none).
- `sent` is the number of tables `buildPrompt` included in step 2.
- `total` is the number of tables of the schema.

The selection call SHALL NOT be an entry of `attempts`: attempts are numbered from 1 for the dashboard calls as before. A selection prompt with `stats.truncated` does not set `promptTruncated`. The same `selection` key and `select@2` rule SHALL apply to the traces of `editWidget` (`flow: "edit"`) and `chatTurn` (`flow: "chat"`). When `generateDashboard` makes several attempts, the merged trace SHALL hold the one `selection` and `select@2` once.

#### Scenario: Attempts

- **GIVEN** a scripted provider with `[json(BAD_COLUMN(EXAMPLE_DASHBOARD)), json(EXAMPLE_DASHBOARD)]` whose responses carry `usage` `{ inputTokens: 100, outputTokens: 50 }`, and `options.now` returning 0, 10, 10, 30, 30, 70... (any sequence of increasing numbers)
- **WHEN** `generateDashboard` is called
- **THEN** `trace.flow` is `"generate"`, `trace.provider` `"scripted"`, `trace.model` `"scripted-model"`, `trace.promptIds` `["generate@1", "repair@1"]`, `trace.attempts` has two entries `{ n: 1, promptId: "generate@1", outcome: "invalid", issueCount: <the number of issues>, finishReason: "stop", usage: {...}, promptChars: <number>, durationMs: <number> }` and `{ n: 2, promptId: "repair@1", outcome: "valid", ... }`, `trace.promptTruncated` is `false`, and `trace.totalMs` is a non-negative number

#### Scenario: A deterministic clock

- **GIVEN** `options.now` that returns 0 on its first call, then 5 on every later call, and one valid answer
- **WHEN** `generateDashboard` is called
- **THEN** every `durationMs` and `totalMs` equals what the differences of those values give, and two runs give equal traces

#### Scenario: No data in the trace

- **GIVEN** the canary `CANARY-c4d` in the request, in a table name, a column name, a sample value (with `includeSamples` `true`) and in the model's answer (a widget title)
- **WHEN** `generateDashboard` is called
- **THEN** `JSON.stringify(result.trace)` does not contain the canary, and its keys are only those listed above

#### Scenario: A trace with selection

- **GIVEN** a schema of 120 tables that does not fit, one named `CANARY-t9`, and the answers `{"tables":["CANARY-t9"]}` and a valid dashboard
- **WHEN** `generateDashboard` is called
- **THEN** `trace.promptIds` is `["select@2", <the step-2 id>]`, `trace.attempts` has one entry with `n` `1`, `trace.selection` has `via` `"model"`, `outcome` `"tables"`, `chosen` `1`, `total` `120`, and `JSON.stringify(result.trace)` does not contain `CANARY-t9`

#### Scenario: No selection, no key

- **WHEN** the schema fits
- **THEN** the trace has no `selection` key and no `select@2`

### Requirement: Samples

Sample values SHALL reach the prompt only with `options.includeSamples` `true`, and `describeEgress(provider, { includeSamples })` states it.

#### Scenario: Off by default

- **GIVEN** a `schema` whose columns carry samples and a scripted provider
- **WHEN** `generateDashboard` is called without `includeSamples`
- **THEN** no message of any call contains a sample value; with `includeSamples` `true` the first call's user message contains the samples of the non-redacted columns

### Requirement: Events

If `options.onEvent` is a function it SHALL be called synchronously with: `{ type: "attempt_started", n, promptId }` before each provider call; `{ type: "attempt_finished", n, outcome }` after it (`outcome` as in the trace); `{ type: "clarification", clarification }` for a clarification result; `{ type: "widget", index, status }` for every widget of a produced dashboard, in order, after the final judgement; and finally `{ type: "done", status }` with the result status. An exception thrown by the callback SHALL be ignored.

#### Scenario: Order of events

- **GIVEN** a scripted provider with `[json(BAD_COLUMN(EXAMPLE_DASHBOARD)), json(EXAMPLE_DASHBOARD)]`
- **WHEN** `generateDashboard` is called with a recording `onEvent`
- **THEN** the events are `attempt_started 1 generate@1`, `attempt_finished 1 invalid`, `attempt_started 2 repair@1`, `attempt_finished 2 valid`, `widget 0 ok`, `widget 1 ok`, `widget 2 ok`, `widget 3 ok`, `done ok`

#### Scenario: Partial and failed

- **WHEN** a partial result is produced, and a failed one
- **THEN** the `widget` events carry `"error"` for the dropped widgets, and a failed result without a dashboard has no `widget` events and ends with `done failed`

#### Scenario: A throwing callback

- **WHEN** `onEvent` throws on every call
- **THEN** the result is the same as without a callback

### Requirement: Output is never executed

The flow SHALL treat the model's answer only as text for the parser and data for the validator. It SHALL NOT evaluate it, load a URL from it, or pass it to anything but `parseModelOutput`, `validateDashboard`, `validateWidget` and the repair prompt. Text fields of the dashboard (titles, labels) SHALL be returned unchanged.

#### Scenario: Hostile text stays text

- **GIVEN** an answer that is `EXAMPLE_DASHBOARD` with the title `<script>alert(1)</script> "x" & y`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"ok"` and `dashboard.title` equals that text exactly

#### Scenario: Validation uses the full schema

- **GIVEN** a `schema` of 80 tables, of which the prompt leaves out some, and an answer that queries a table that was left out (it exists in `schema`)
- **WHEN** `generateDashboard` is called
- **THEN** the answer is accepted as valid

### Requirement: A failed result carries the HTTP status

This requirement extends "Provider errors, cancel and time limits". `FailureError` SHALL gain the optional `status` (an integer) and the optional `providerCode` (a string). When a flow ends with a `provider_http_error` (in a generate, chat or edit attempt, or in the selection call), `error.status` SHALL be the error's `details.status`, and `error.providerCode` SHALL be its `details.providerCode` when that is a string matching `^[a-z0-9_.-]{1,64}$`; otherwise the field SHALL be absent. For any other code both fields SHALL be absent. A `provider_http_error` ends the flow without a repair, whatever its `providerCode`.

#### Scenario: A 429

- **GIVEN** a scripted provider with `[new ModelError("provider_http_error", "x", { status: 429 })]`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"failed"` with `error` `{ code: "provider_http_error", message: "x", status: 429 }`

#### Scenario: A provider code

- **GIVEN** a scripted provider with `[new ModelError("provider_http_error", "x", { status: 400, providerCode: "json_validate_failed" })]`
- **WHEN** `generateDashboard` is called
- **THEN** the provider was called once and the result is `status` `"failed"` with `error` `{ code: "provider_http_error", message: "x", status: 400, providerCode: "json_validate_failed" }`

#### Scenario: The selection call

- **GIVEN** table selection runs and its call rejects with `provider_http_error` and status 401
- **WHEN** `generateDashboard` is called
- **THEN** `error.status` is `401` and `error` has no `providerCode` key

#### Scenario: Other codes

- **WHEN** a flow fails with `provider_unreachable` or `invalid_json`
- **THEN** `error` has neither a `status` nor a `providerCode` key

#### Scenario: Nothing else leaks

- **WHEN** a failed result of a `provider_http_error` with a provider code is serialized
- **THEN** its `error` has exactly the keys `code`, `message`, `status`, `providerCode`; without a provider code exactly `code`, `message`, `status`
