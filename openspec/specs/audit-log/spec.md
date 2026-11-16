# audit-log Specification

## Purpose
TBD - created by archiving change add-app-backend. Update Purpose after archive.

## Requirements

### Requirement: What is recorded

Every call that reaches the model layer or runs a query SHALL write exactly one audit entry, after the call ends, whatever its result: `POST /api/v1/generate` (kind `generate`), the edit endpoint (kind `edit`), the run endpoint (kind `run`). An entry is `{ id, at, kind, status, durationMs, sourceId, dashboardId, widgetId?, text?, sql?, params?, model?, promptIds? }`: `id` a UUID, `at` the ISO 8601 UTC time the call ended, `status` the result status (`ok`, `partial`, `clarification`, `failed` for the model flows, `ok`, `rejected`, `timeout`, `unreachable` for runs), `dashboardId` `null` when no dashboard exists (a generation that stored none), `text` the request or instruction (model flows only), `sql` and `params` the executed query (run only), `model` and `promptIds` from the trace (model flows only). An entry SHALL NOT contain sample values, result rows, secrets, model output or prompt text. A call rejected before work starts (`400`, `401`, `404`) writes no entry. If writing the entry fails, the call's answer SHALL NOT change and the failure is logged without any entry content.

#### Scenario: Generation is recorded

- **WHEN** a successful generation with `REQUEST` ran
- **THEN** `GET /api/v1/runs` lists one entry with `kind` `"generate"`, `status` `"ok"`, `text` `REQUEST`, `sourceId` the source, `dashboardId` the new dashboard, `model` the model name of the trace and `promptIds` `["generate@1"]`

#### Scenario: Run is recorded with its SQL

- **WHEN** the widget `leads-total` was run
- **THEN** an entry has `kind` `"run"`, `status` `"ok"`, `widgetId` `"leads-total"`, and `sql` and `params` equal those of the run's answer

#### Scenario: Nothing sensitive

- **GIVEN** samples enabled, a result row containing `CANARY-ROW`, and a model answer containing `CANARY-ANSWER`
- **WHEN** the entries are read
- **THEN** their serialisation contains neither of the two canaries nor `SECRET_KEY` nor `T`

#### Scenario: Rejected calls

- **WHEN** a generation with an invalid body and a run for an unknown widget were sent
- **THEN** `GET /api/v1/runs` has no entry for them

#### Scenario: Failures count

- **WHEN** a generation fails with `provider_unreachable` and a run times out
- **THEN** the entries have `status` `"failed"` and `"timeout"`

### Requirement: Reading the log

`GET /api/v1/runs?limit=<n>&before=<id>&dashboardId=<uuid>&kind=<kind>` SHALL answer `200` `{ runs: [entry...], next: <id> | null }`, newest first (by `at`, then `id`), at most `limit` entries (1 to 200, default 50; another value is `400` `invalid_request`), those older than the entry `before` if given (an unknown `before` is `400`), filtered by `dashboardId` and `kind` if given; `next` is the id to pass as `before` when more entries exist. Entries SHALL stay after their dashboard or source is deleted. There is no way to change or delete an entry through the API.

#### Scenario: Paging

- **GIVEN** 5 entries
- **WHEN** `GET /api/v1/runs?limit=2` is sent, then with `before` set to `next`, then again
- **THEN** the three pages have 2, 2 and 1 entries, all 5 distinct and newest first, and the last `next` is `null`

#### Scenario: Filters

- **WHEN** `GET /api/v1/runs?kind=run` and `?dashboardId=<id>` are sent
- **THEN** only matching entries are returned

#### Scenario: Survives deletion

- **WHEN** the dashboard of an entry was deleted
- **THEN** the entry is still listed with its `dashboardId`

#### Scenario: Read-only

- **WHEN** `DELETE /api/v1/runs`, `PUT /api/v1/runs` and `DELETE /api/v1/runs/<id>` are sent
- **THEN** the answers are `405` or `404`, and the entries are unchanged
