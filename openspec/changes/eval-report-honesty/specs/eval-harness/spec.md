## ADDED Requirements

### Requirement: A provider failure is an error

A run whose final result is `failed` with an `error.code` that is one of `modelErrorCodes` of `@paneloom/model` SHALL be an `error` run: `outcome` `"error"`, `error` the result's `{ code, message }`, `result` `"failed"` and `checks` `[]`, whatever its checks would say. Any other failed code is a model failure, judged by the checks as before. Only the final result counts: a run that hit a provider error in an earlier call and still ended with an answer counts normally.

#### Scenario: The codes

- **WHEN** the runner classifies a failed result
- **THEN** exactly these codes make an `error` run: `provider_unreachable`, `provider_timeout`, `provider_cancelled`, `cancelled`, `provider_http_error`, `model_not_found`, `provider_bad_response`, `response_too_large`, `remote_not_allowed`, `invalid_config`, `invalid_input`, `prompt_too_large`
- **AND** `invalid_json`, `not_json`, `answer_cut_off`, `clarification_not_allowed`, `invalid_dashboard`, `no_valid_widgets` and `empty_dashboard` stay `failed`, with the `status` check failed

#### Scenario: A rate limit

- **GIVEN** a provider that rejects every call of `crm-total-leads` with `provider_http_error` (status 429)
- **WHEN** the case runs
- **THEN** it is `"error"` with `error.code` `provider_http_error`, the runner resolves, and `summary.failed` is `0`

#### Scenario: The selection call fails

- **GIVEN** `ent-shipments-by-carrier` and a provider whose first call (the selection) rejects with `provider_http_error`
- **WHEN** it runs
- **THEN** it is `"error"` with `provider_http_error`; a selection call that times out (its own limit, or `provider_timeout` from the provider) falls back to the filter as before, and the run counts normally

#### Scenario: A selection timeout, then an answer

- **WHEN** `ent-fallback-timeout` runs with its scripted answers (the selection call never answers and the filter is used)
- **THEN** it is `"passed"`, as before

#### Scenario: A usable try, then a provider error

- **GIVEN** `generate` option `attempts` 2, a first try with one valid and one invalid widget, and a second try that rejects with `provider_unreachable`
- **WHEN** the case runs
- **THEN** its result is the first try's `partial`, and its outcome follows its checks, never `"error"`

#### Scenario: A model miss, then a provider error

- **GIVEN** `attempts` 2, a first try with no valid widget, and a second try that rejects with `provider_unreachable`
- **WHEN** the case runs
- **THEN** it is `"error"` with `provider_unreachable`

#### Scenario: A failure accepted by a check

- **WHEN** `aw-units-by-category-too-deep` gets a provider that rejects every call, and then an answer that fails with `no_valid_widgets`
- **THEN** the first is `"error"` and the second is `"passed"` (its `status_in` accepts a failed result)

#### Scenario: A script that runs out

- **GIVEN** a scripted provider with one invalid answer, so that the repair call finds no answer (`provider_bad_response`)
- **WHEN** the case runs
- **THEN** it is `"error"`; a test that means a model miss gives two answers

### Requirement: The report shows errored runs

This requirement extends "Reports" and "The command line". When `summary.erroredRuns` is above 0:

- the `Pass rate:` line of `toMarkdown` and of stdout SHALL end in `, <n> errored)` instead of `)`;
- `## Failures` SHALL write an error case as ``- `<id>`: error <code>: <message>``;
- after the issue code table, `## Error codes in errored runs` SHALL follow, with `| Code | Count |` sorted by count, then code.

Otherwise the text SHALL be unchanged.

#### Scenario: One run of one case errored

- **GIVEN** 13 cases, one run each, 11 passed, one failed and one errored with `provider_timeout`
- **WHEN** the report is written
- **THEN** `report.md` and stdout hold `Pass rate: 84.6% (11/13, 1 errored)`, `## Failures` holds ``- `<id>`: error provider_timeout: <message>``, and `## Error codes in errored runs` holds `| provider_timeout | 1 |`

#### Scenario: Repeated runs

- **WHEN** 2 cases run with `--repeat 5` and one run errored
- **THEN** the line reads `Pass rate: <p>% (<passedRuns>/10 runs, 1 errored)`

#### Scenario: Nothing errored

- **WHEN** the scripted run is written
- **THEN** `report.md` and stdout are byte for byte what they were before this change, and the exit code rules are unchanged (`1` if any case failed or errored)

### Requirement: An any_of names the alternative that held

An `any_of` check result SHALL carry `alternative` when it is `passed` or `skipped`: the 1-based index of the first alternative with no failed check. On failure it SHALL carry `alternatives`: for each alternative, in order, `{ type, detail }` of its first failed check. Its `detail` is unchanged. In `## Failures`, a failed `any_of` SHALL read ``- `<id>`: any_of failed: [1] <type>: <detail>; [2] <type>: <detail>``, with each detail cut to 60 characters.

#### Scenario: The second path holds

- **WHEN** `ent-shipments-by-carrier` gets an answer on the curated view `rpt_shipment_carrier`
- **THEN** its path `any_of` (the fourth check) is `passed` with `alternative` `2`

#### Scenario: Skipped in static mode

- **WHEN** an `any_of` whose first alternative holds only a `result_values` check runs in static mode
- **THEN** it is `skipped` with `alternative` `1`

#### Scenario: No path holds

- **WHEN** `aw-units-by-category-too-deep` gets an answer on `workorder.orderqty`
- **THEN** its `any_of` is `failed`, `alternatives` has three entries (`status_in`, then the first failed check of each of the two dashboard paths), and the failure line starts with ``- `aw-units-by-category-too-deep`: any_of failed: [1] status_in: ``

#### Scenario: Nested

- **WHEN** an alternative's first failed check is itself an `any_of`
- **THEN** its entry is `{ type: "any_of", detail }` with that check's `detail`

### Requirement: Paths over the runs

A case with an `any_of` among its own checks (not inside another check) SHALL carry `anyOf`: one `{ check, held, none }` per such check, in check order.

- `check` is its 1-based position in the case's checks.
- `held[k-1]` is the number of runs whose result names alternative `k`.
- `none` is the number of runs where it failed.

Errored runs count in neither, and `anyOf` is absent when no run was judged. No answer, table name or prompt text goes into it.

#### Scenario: Five runs

- **WHEN** `aw-headcount-by-department` runs 5 times, three on the view and two on the base tables, all passing
- **THEN** its `anyOf` has two entries (checks 3 and 4), the first `{ check: 3, held: [3, 2, 0], none: 0 }`

#### Scenario: Deterministic

- **WHEN** the scripted run is done twice
- **THEN** both `report.json` files are byte-identical, and they differ from the ones before this change only by `alternative` on `any_of` results and `anyOf` on cases

### Requirement: --debug-raw writes every call of every run

With `onRaw`, the runner SHALL write a record for every model call of every run of every case, in the order the calls start. This includes a run that passed at its first attempt and an `error` run. `promptId`, `attemptOutcome`, `errorCode` and `issueCount` come from the trace entry of the call (the selection first, then the attempts). A call with no trace entry has them `null`. `runOutcome` is `passed`, `failed` or `error`. A run that made no call writes nothing.

#### Scenario: A run that passed at once

- **WHEN** `chat-propose-remove` runs with its scripted answer and `onRaw`
- **THEN** there is one record: `run` 0, `attempt` 1, its `chat@` prompt id, `runOutcome` `"passed"`, `attemptOutcome` `"valid"` and the answer as `text`

#### Scenario: An errored run

- **WHEN** `crm-total-leads` runs with a provider that rejects with `provider_http_error`
- **THEN** there is one record with `attempt` 1, a `generate@` prompt id, `runOutcome` `"error"`, `attemptOutcome` `"provider_error"`, `errorCode` `"provider_http_error"` and `text` `null`

#### Scenario: Every run of a repeat

- **WHEN** `crm-total-leads` runs with `repeat` 3 and its scripted answer
- **THEN** there are three records, with `run` 0, 1 and 2

#### Scenario: Nothing else changes

- **WHEN** the scripted run is done with and without `onRaw`
- **THEN** the two reports are byte-identical, the provider is called once per call, and no record text is in a report

## MODIFIED Requirements

### Requirement: The runner

`runEvals(options)` SHALL return a promise of `EvalReport`. `options` is `{ cases, provider, mode?, databaseUrl?, deterministic?, model?, generate?, signal?, now? }`: `provider` is a `ModelProvider` or a function from a case to one; `mode` is `"static"` (default) or `"execute"` (then `databaseUrl` is required and both seeds are loaded with `loadSeed`); `deterministic` defaults to `true` when the provider's `id` is `scripted` and to `false` otherwise; `generate` holds `generateDashboard` options (`includeSamples`, `temperature`, ...). Cases run one after the other in the given order. For each case it SHALL call `generateDashboard({ request: case.prompt, schema: seedSchemas[case.dataset], source: case.dataset, provider, options })` and evaluate the checks in order. A case is `"passed"` if no check failed, `"failed"` if one did, `"error"` if running it threw or a provider failed ("A provider failure is an error"; the case has `error` `{ code, message }`). It SHALL NOT throw because of a provider or model failure (a model failure makes the `status` check fail), and SHALL stop early with the cases so far when `signal` aborts (the report then has `aborted: true`). An unknown `dataset` or a case without checks throws `EvalError` `invalid_case`. `EvalReport` is `{ reportVersion: 1, provider, model, mode, deterministic, summary, cases }`; `provider` is the provider id; `model` is `options.model` or the model name of the first trace; `summary` is `{ total, passed, failed, errored, skippedChecks, passRate, byDataset: { crm: { total, passed }, infra: { total, passed } } }` with `passRate` `passed / total` rounded to 4 decimals (`0` for no cases); each case is `{ id, dataset, outcome, result, attempts, checks, error?, durationMs? }` with `result` the generation status (`null` for a case that threw), `attempts` the number of attempts in the trace, `durationMs` present only when not deterministic. In deterministic mode the report has no timings anywhere and the same input gives byte-identical JSON.

#### Scenario: All cases pass with scripted answers

- **GIVEN** the 13 scripted answer files of `packages/evals/scripted` and `scriptedProviderForCase(case)` (a scripted provider that answers with the `responses` of `scripted/<id>.json`)
- **WHEN** `runEvals({ cases: evalCases, provider: scriptedProviderForCase })` is called
- **THEN** the report has `summary` `{ total: 13, passed: 13, failed: 0, errored: 0, skippedChecks: 9, passRate: 1, byDataset: { crm: { total: 7, passed: 7 }, infra: { total: 6, passed: 6 } } }`, `deterministic` `true`, `mode` `"static"`, `provider` `"scripted"`, and every case has `outcome` `"passed"`, `attempts` `1` and no `durationMs`

#### Scenario: A wrong answer fails the right check

- **GIVEN** the scripted answer of `crm-total-leads` changed so that its query has the table `other` (not in the schema), for both entries of a two-entry script
- **WHEN** the case runs
- **THEN** the generation status is `failed` (`no_valid_widgets`) and the case is `"failed"` with its `status` check failed; and with the answer changed to a valid `KpiCard` that uses `sum` of `amount` instead of `count`, the check `uses_aggregation` fails while the other static checks are still evaluated and reported

#### Scenario: Provider failures are results

- **GIVEN** a provider that always rejects with `provider_unreachable`
- **WHEN** `runEvals` runs every case
- **THEN** it resolves; every case is `"error"` with `result` `"failed"`, `checks` `[]` and `error.code` `provider_unreachable`; `summary.errored` equals `summary.total`, `summary.failed` is `0` and `passRate` is `0`; and `aw-units-by-category-too-deep`, whose check accepts a failed status, is `"error"` too

#### Scenario: Selection and order

- **WHEN** `runEvals` is called with `cases` `[evalCases[3], evalCases[0]]`
- **THEN** the report lists `crm-won-amount` then `crm-total-leads`

#### Scenario: Invalid cases

- **WHEN** a case has `dataset` `"x"` or an empty `checks`
- **THEN** `runEvals` rejects with an `EvalError` of code `invalid_case`

#### Scenario: Abort

- **GIVEN** a provider that waits and a signal aborted after the third case started
- **WHEN** `runEvals` is called
- **THEN** the report has `aborted` `true` and no more than 3 cases

#### Scenario: Deterministic reports

- **WHEN** the scripted run is done twice
- **THEN** `JSON.stringify(report1)` equals `JSON.stringify(report2)`, and with `deterministic: false` every case has a numeric `durationMs`

#### Scenario: Execute mode

- **GIVEN** a PostgreSQL database, `mode` `"execute"`, `databaseUrl` of a writer role, and the scripted provider
- **WHEN** `runEvals` is called for the 13 cases
- **THEN** all 13 are `"passed"` and `summary.skippedChecks` is `0`; with `mode` `"execute"` and no `databaseUrl` it rejects with an `EvalError` of code `invalid_options`

### Requirement: The command line

`@paneloom/evals` SHALL provide the executable `paneloom-eval` (`bin`, compiled to `dist/cli.js`) with `paneloom-eval run [--provider scripted|ollama] [--out <dir>] [--case <id>]... [--execute]`. The default provider is `scripted`, the default `--out` is `eval-report`. `--case` (repeatable) selects cases by id. `--provider ollama` creates the provider from the environment with `loadModelConfig`. `--execute` runs in execute mode with the database `PANELOOM_EVAL_DATABASE_URL`. The command SHALL write `<out>/report.json` and `<out>/report.md` (creating the directory), print one line `Pass rate: <p>% (<passed>/<total>)` to stdout (with the errored count of "The report shows errored runs"), and exit `0` if every selected case passed, `1` if any failed or errored, `2` for a usage or configuration error (unknown command, flag, provider or case id; invalid model configuration, printed with `formatConfigErrors` to stderr; `--execute` without the variable, naming it). With the scripted provider it SHALL make no network connection.

#### Scenario: A scripted run

- **WHEN** `paneloom-eval run --provider scripted --out <dir>` is run
- **THEN** it exits `0`, stdout is `Pass rate: 100.0% (13/13)\n`, `<dir>/report.json` parses as an `EvalReport` with 13 passed cases and `<dir>/report.md` starts with `# Paneloom eval report`

#### Scenario: Repeatable output

- **WHEN** the same command is run twice into two directories
- **THEN** the two `report.json` files and the two `report.md` files are byte-identical

#### Scenario: Selection

- **WHEN** `paneloom-eval run --case crm-total-leads --case infra-max-memory --out <dir>` is run
- **THEN** the report has 2 cases in the order of `evalCases`, and the pass rate line is `Pass rate: 100.0% (2/2)`

#### Scenario: Usage errors

- **WHEN** `paneloom-eval frobnicate`, `paneloom-eval run --provider openai`, `paneloom-eval run --case nope`, `paneloom-eval run --execute` (without `PANELOOM_EVAL_DATABASE_URL`), `paneloom-eval run --bogus` and `OLLAMA_TIMEOUT=0 paneloom-eval run --provider ollama` are run
- **THEN** each exits `2`, writes a message to stderr and nothing to stdout; the message of the `--execute` case names `PANELOOM_EVAL_DATABASE_URL`, and the last one prints `paneloom: invalid configuration` followed by a line starting with `  OLLAMA_TIMEOUT: `

#### Scenario: No network with the scripted provider

- **GIVEN** `OLLAMA_HOST` pointing to a fake server that records connections, and a proxy variable `HTTP_PROXY` pointing to the same
- **WHEN** `paneloom-eval run --provider scripted` is run
- **THEN** the fake server saw no connection

#### Scenario: A real provider that is down

- **GIVEN** `OLLAMA_HOST` pointing to a closed port
- **WHEN** `paneloom-eval run --provider ollama --case crm-total-leads --out <dir>` is run
- **THEN** it exits `1`, stdout is `Pass rate: 0.0% (0/1, 1 errored)\n`, the report has one case with `outcome` `"error"`, `result` `"failed"` and `error.code` `"provider_unreachable"`, and `deterministic` is `false`

#### Scenario: Ollama through the fake server

- **GIVEN** a fake Ollama server that answers every chat with the scripted answer of the selected case
- **WHEN** `paneloom-eval run --provider ollama --case crm-total-leads` is run with `OLLAMA_HOST` set to it and `OLLAMA_MODEL` `m`
- **THEN** it exits `0`, the fake saw `POST /api/chat` with `"model":"m"` and `"format":"json"`, and the report has `provider` `"ollama"`

### Requirement: The raw answers of a run with table selection

When table selection ran, `--debug-raw` (the runner's `onRaw`) SHALL write the selection call as its own record before the attempts: `attempt` 0, `promptId` `select@2`, `attemptOutcome` the selection outcome, `text` its answer. Attempt `n` SHALL carry the answer of the `n`-th call after it. A run without selection starts at `attempt` 1. Calls are recorded in the order they start, so a call that never answers holds its place with `null`. Which runs are written: "--debug-raw writes every call of every run".

#### Scenario: Selection outcomes

- **WHEN** the selection outcome is `tables`, `clarification`, `invalid`, `empty`, `timeout` or `provider_error`
- **THEN** that is the `attemptOutcome` of record 0

#### Scenario: A run that fails as a whole

- **WHEN** a run of the `medium` or `heavy` tier, where selection always runs, fails as a whole (`run_failed`, no trace)
- **THEN** its first call is still written as `attempt` 0 with `select@2`

#### Scenario: No shift

- **GIVEN** `ent-shipments-by-carrier` with the answers selection, an answer that does not parse, then a valid dashboard
- **WHEN** it runs with `onRaw`
- **THEN** the records are `[0, "select@2", "tables", <selection>]`, `[1, generate, "parse_error", <bad answer>]` and `[2, repair, "valid", <dashboard>]`

#### Scenario: A selection timeout, then an answer

- **GIVEN** `ent-fallback-timeout` with its scripted answers (the selection call never answers)
- **WHEN** it runs with `onRaw`
- **THEN** the records are `[0, "select@2", "timeout", null]` and `[1, generate, "valid", <dashboard>]`, with `runOutcome` `"passed"`
