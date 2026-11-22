## ADDED Requirements

### Requirement: Cases for mixed quantities and things the schema does not record

This requirement extends "Cases", "Checks" and "Scripted answers". The case `infra-average-value-per-host` SHALL keep its checks and gain, after them, `options_among` with the values `["cpu", "memory", "disk"]`, so that a question whose options are not the kinds of the `metric` column (such as "All metrics together") fails. The case `crm-customer-lifetime-value` SHALL keep its checks unchanged. No check of any other case SHALL be removed or loosened.

Two cases SHALL be added, each with a scripted answer in `packages/evals/scripted/<id>.json` that passes every check:

| id | dataset | category | prompt | checks |
| --- | --- | --- | --- | --- |
| `chat-average-value-asks` | infra | chat | Add the average value per host. | on the empty dashboard of `chat-add-first-message` (`{ "version": 2, "title": "New dashboard", "widgets": [] }`): `status` clarification; `chat_outcome` clarify; `clarification` 2 to 3 options; `options_among` `["cpu", "memory", "disk"]` |
| `crm-won-amount-per-customer` | crm | unanswerable | Show the won amount per customer. | `status_in` clarification, failed |

The scripted answer of `chat-average-value-asks` SHALL be a clarification with the options CPU, Memory and Disk. The scripted answer of `crm-won-amount-per-customer` SHALL be a clarification that says the data has no customer and offers the won amount per owner and per month. The case count SHALL grow by two from that of `main` when this change is implemented (103 with `chat-join-add-by-market` of `eval-and-parse-fixes`, so 105, and 92 in the `simple` tier), the case list test SHALL count them, and the offline run SHALL pass every case.

#### Scenario: Options must be the kinds

- **WHEN** the check `options_among` of `infra-average-value-per-host` is evaluated on a clarification with the options "CPU", "Memory" and "Disk", and on one with "CPU" and "All metrics together"
- **THEN** it passes the first and fails the second

#### Scenario: New cases offline

- **WHEN** `paneloom-eval run --case chat-average-value-asks --case crm-won-amount-per-customer` runs with the scripted provider
- **THEN** both pass, and the chat case's answer is read as the outcome clarify

#### Scenario: The guard cases keep their checks

- **WHEN** the case files of `infra-avg-cpu-by-host`, `infra-top-3-cpu-hosts`, `infra-readings-per-cluster`, `hd-sla-by-priority-unit`, `crm-largest-deal`, `crm-owner-leaderboard`, `chat-person-means-owner`, `chat-add-first-message`, `crm-lead-name-filter-only`, `crm-direction-source-table`, `crm-recent-leads`, `ent-shipments-by-carrier`, `ent-web-orders-per-month`, `ent-chat-add-tickets-by-priority`, `ent-view-account-revenue` and `ent-overtime-by-department` are compared with `main` before this change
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
- **THEN** the `<schema>` block has `"rows":400` on `tickets` and `"duplicates":20` on `ticket_no`, and the prompt id is `generate@21` (data checks, and a question is allowed: the ids of `prompt-builder` "Prompt versions of the question and widget rules")

#### Scenario: Without them

- **WHEN** `paneloom-eval run --no-quality-signals --case hd-ticket-count` runs
- **THEN** the prompt id is `generate@19`, the block has none of the fields, and the report has `qualitySignals: false`

#### Scenario: Offline run

- **WHEN** `paneloom-eval run` runs with the scripted provider
- **THEN** every case passes, the two helpdesk cases included, with their new checks

### Requirement: Three schema tiers

This requirement extends "Dataset names", "The runner", "Report fields" and "The command line". The eval set is measured in three schema tiers:

| Tier | Datasets | Size |
| --- | --- | --- |
| `simple` | `crm`, `infra`, `helpdesk`, `shop` | today's seeds; the `crm`, `infra` and `helpdesk` cases fit the budget; the `shop` schema no longer fits it with the rules of `prompt-rules-mixed-value-and-entities`, so a `shop` case whose prompt does not fit runs table selection |
| `medium` | `erp` | 45 tables |
| `heavy` | `enterprise` | 200 tables and 6 views |

`dataset` SHALL be one of `crm`, `infra`, `helpdesk`, `shop`, `erp`, `enterprise`, and the runner SHALL reject any other name with `invalid_case` as before. The runner and CLI behaviour SHALL be:

- `@paneloom/evals` SHALL export `tierOf(dataset)`.
- `summary.byDataset` SHALL include every dataset that has cases, and `summary` SHALL gain `byTier: { simple, medium, heavy }`, each `{ total, passed }`.
- `paneloom-eval run --dataset <name>` (repeatable; combinable with `--case`, a case runs when it matches either) SHALL run only the cases of those datasets.
- `compare` SHALL read a report without `byTier` as having none.

For `crm`, `infra` and `helpdesk`, the offline run SHALL show that table selection never runs: no case's trace holds `select@1`, the scripted files of their cases that existed before `table-selection` (74 of the 89) are byte for byte unchanged, and the prompt hash test of `prompt-builder` passes (after the lines of `prompt-rules-mixed-value-and-entities` are removed). A `shop` case whose full schema does not fit SHALL run selection: its scripted file SHALL gain, as its first response, the selection answer of a good model, a `{"tables": [...]}` answer (never a clarification) so that `selection.via` is `"model"`: for a case scripted as a dashboard or a chat change, the base table and the joined tables of its scripted answer; for a case scripted as a clarification, the tables the request is about, so that step 2 asks its question with them in the schema: `shop-orders-by-city-ambiguous` `["orders", "addresses"]`, `shop-revenue-by-card-brand` `["orders", "cards"]` and `shop-orders-per-audit-kind` `["orders", "audit_events"]`. The rest of the file SHALL be unchanged. For those files this replaces the sentence of "Cases for table selection" that the existing scripted files do not change. The guard test SHALL list the `shop` cases that select, so a change of that list is seen.

#### Scenario: The seeds that fit are unchanged

- **WHEN** `paneloom-eval run --dataset crm --dataset infra --dataset helpdesk` runs with the scripted provider
- **THEN** every case passes, no report case has a `selection` key, and `promptVersions` holds no `select@1`

#### Scenario: The shop selects

- **WHEN** `paneloom-eval run --dataset shop` runs with the scripted provider
- **THEN** every `shop` case passes, every case of the guard test's list has a trace that starts with `select@1` and `selection.via` `"model"`, and the cases scripted as a clarification (those of the list among `shop-orders-by-city-ambiguous`, `shop-revenue-by-card-brand` and `shop-orders-per-audit-kind`) end with the clarification of step 2, not of the selection

#### Scenario: One tier

- **WHEN** `paneloom-eval run --dataset enterprise` runs
- **THEN** only the `ent-*` cases run and `summary.byTier` is `{ simple: { total: 0, passed: 0 }, medium: { total: 0, passed: 0 }, heavy: { total: 7, passed: 7 } }`
