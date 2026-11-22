## ADDED Requirements

### Requirement: Cases for mixed quantities and things the schema does not record

This requirement extends "Cases", "Checks" and "Scripted answers". The case `infra-average-value-per-host` SHALL keep its checks and gain, after them, `options_among` with the values `["cpu", "memory", "disk"]`, so that a question whose options are not the kinds of the `metric` column (such as "All metrics together") fails. The case `crm-customer-lifetime-value` SHALL keep its checks unchanged. No check of any other case SHALL be removed or loosened.

Two cases SHALL be added, each with a scripted answer in `packages/evals/scripted/<id>.json` that passes every check:

| id | dataset | category | prompt | checks |
| --- | --- | --- | --- | --- |
| `chat-average-value-asks` | infra | chat | Add the average value per host. | on the empty dashboard of `chat-add-first-message` (`{ "version": 2, "title": "New dashboard", "widgets": [] }`): `status` clarification; `chat_outcome` clarify; `clarification` 2 to 3 options; `options_among` `["cpu", "memory", "disk"]` |
| `crm-won-amount-per-customer` | crm | unanswerable | Show the won amount per customer. | `status_in` clarification, failed |

The scripted answer of `chat-average-value-asks` SHALL be a clarification with the options CPU, Memory and Disk. The scripted answer of `crm-won-amount-per-customer` SHALL be a clarification that says the data has no customer and offers the won amount per owner and per month. The case count SHALL be 91, the case list test SHALL count them, and the offline run SHALL pass every case.

#### Scenario: Options must be the kinds

- **WHEN** the check `options_among` of `infra-average-value-per-host` is evaluated on a clarification with the options "CPU", "Memory" and "Disk", and on one with "CPU" and "All metrics together"
- **THEN** it passes the first and fails the second

#### Scenario: New cases offline

- **WHEN** `paneloom-eval run --case chat-average-value-asks --case crm-won-amount-per-customer` runs with the scripted provider
- **THEN** both pass, and the chat case's answer is read as the outcome clarify

#### Scenario: The guard cases keep their checks

- **WHEN** the case files of `infra-avg-cpu-by-host`, `infra-top-3-cpu-hosts`, `infra-readings-per-cluster`, `hd-sla-by-priority-unit`, `crm-largest-deal`, `crm-owner-leaderboard`, `chat-person-means-owner` and `chat-add-first-message` are compared with `main` before this change
- **THEN** they are unchanged

## MODIFIED Requirements

### Requirement: Static data checks of the seeds

This requirement extends "Static schemas", "The shop seed, with foreign keys" and "The command line". `@paneloom/evals` SHALL export `seedSignals: Record<DatasetName, { rows: Record<string, number>; columns: Record<string, { unique?: true; duplicates?: number; hasNegative?: true; hasZero?: true }> }>`. It holds the data checks of `quality-signals` exactly as `introspect(conn, { signals: true })` with the default redaction returns them for each loaded seed. `rows` is keyed by table. `columns` is keyed by column name, or by `table.column` for `shop`, as `seedDistinct` is. The seeds are below 100 000 rows, so every `rows` is exact and none has `rowsMore`. For `helpdesk` it SHALL hold `rows` `{ tickets: 400 }`, and in `columns` `id` `{ unique: true }`, `ticket_no` `{ duplicates: 20 }` and `resolution_minutes` `{ hasNegative: true }`. The other seeds hold what their introspection returns. `schemaForCase` SHALL add them to the schema of every case unless the run has `qualitySignals: false`. `paneloom-eval run --no-quality-signals` SHALL run without them, and the report SHALL record `qualitySignals: true | false`, as it records `categoryValues`. `compare` reads a report without the field as `qualitySignals: false`. The seed files SHALL NOT change.

The case `hd-ticket-count` SHALL gain the check `assumptions_include` with the pattern `once|repeat|duplicate|distinct`. The case `hd-avg-resolution-time` SHALL gain the check `assumptions_include` with `negative|below 0|less than 0`, and its `filter_on_any` SHALL also accept `{ "op": "gte", "value": 0 }`, which selects the same rows on the seed (no `resolution_minutes` is 0, so its `result_scalar` is unchanged). Their scripted answers SHALL pass the new checks, and the offline run SHALL pass every case.

#### Scenario: Static equals introspection

- **GIVEN** the four seeds loaded
- **WHEN** `seeds.integration.test.ts` introspects each with `signals: true` and the default redaction
- **THEN** the `rows` of every table and the `unique`, `duplicates`, `hasNegative` and `hasZero` of every column equal `seedSignals`, with no key missing on either side

#### Scenario: A case sends them

- **WHEN** `hd-ticket-count` runs with the scripted provider that records its request
- **THEN** the `<schema>` block has `"rows":400` on `tickets` and `"duplicates":20` on `ticket_no`, and the prompt id is `generate@13` (a question is allowed, so the ids of `prompt-builder` "Prompt versions with the question rules")

#### Scenario: Without them

- **WHEN** `paneloom-eval run --no-quality-signals --case hd-ticket-count` runs
- **THEN** the prompt id is `generate@11`, the block has none of the fields, and the report has `qualitySignals: false`

#### Scenario: Offline run

- **WHEN** `paneloom-eval run` runs with the scripted provider
- **THEN** every case passes, the two helpdesk cases included, with their new checks
