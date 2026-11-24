## MODIFIED Requirements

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
