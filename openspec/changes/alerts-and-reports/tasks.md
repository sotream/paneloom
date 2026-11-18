Nothing here starts until the owner approves this change and the lead has confirmed the mail dependency (`design.md`, decision 12; "Still open" 1). Backend only: the UI waits for the designer (`design.md`, decision 21). Seven pull requests in dependency order, each under about 1.5k lines of changed code; feature code with small tests by the implementer, black-box tests by the separate tester from the specs; a security-relevant rule keeps one reproducing test (marked "repro"). The order is `1 → 2 → (3 and 4 in parallel) → 5 → 6 → 7`. Pull request 1 touches `executeWidget`, which the joins and MySQL work also edit: it goes first and alone, so the others rebase on a small change (design 17).

## 1. The shared run path and the shared number (pull request 1, about 300 lines, no change of behaviour)

- [x] 1.1 `api/execute-widget.ts`: replace `req` and `reply` by one `ExecuteCaller { traceId, actor, onAbort(cb) }`; the run and export routes build it (`reply.raw.once("close", ...)` is their `onAbort`); `ExecuteOptions.kind` gains `"alert" | "report"`; lines `:94-149` are not edited. The existing run, export, run-deadline and cost-guard tests pass unchanged.
- [x] 1.2 `Actor.kind` gains `"job"` (type only); a test that no route returns a `job` actor.
- [x] 1.3 `@paneloom/catalog`: `readingNumber` and `formatReading` next to `displayOrder`, with a test that runs the frontend's `kpiValue` and `formatValue` cases through them (the frontend keeps its own copies; a cleanup is separate). Repro: a card with rows out of order reads the last in time order; a text and a date measure are `not_numeric`; a cut result is `truncated`.

## 2. Store, configuration, audit, roles, metrics plumbing (pull request 2, about 900 lines plus the fixture)

- [x] 2.1 Spike (results in the pull request description): `nodemailer` at the exact version (10.5.0 unless the lead says otherwise): `disableFileAccess` and `disableUrlAccess`, `requireTLS`, verified TLS and the timeouts against an in-process server, `pnpm audit` clean, `pnpm install --frozen-lockfile` with `minimumReleaseAge`, no install script; add it to `packages/backend/package.json` (exact pin). If the lead chooses the own client instead, this task becomes "write `notify/smtp.ts`" and 3.5 changes with it.
- [x] 2.2 Migration `0015_alerts_reports.sql` (check the next free number against `packages/backend/migrations` and the open pull requests first): the tables of `specs/internal-store`, the indexes, the rebuilt `audit_kind_check` with the lock note; the fixture `store-0014-v2.sql` made by the code before this change (the paragraph in `fixtures/upgrade/README.md`), `upgrade-0014.integration.test.ts`; `upgrade-fixture.test.ts` green; the version lists come from `migrationVersions()`.
- [x] 2.3 `config.ts`: every variable of `specs/runtime-configuration` in `ENV_VARS`, parsed with `intInRange` and `secret()`, the CIDR list with the `parseTrustProxy` code (private and loopback only), the allowlist normalisation, the cross-checks; `docs/configuration.md` rows (the test in `repo.test.ts` needs them). Tests: defaults, each problem names its variable, no secret in a message.
- [x] 2.4 `AuditEntry.kind`, `runs.ts` `KINDS` and its message, `audit()` skips `metrics.run` for `notify` and `job`; `metrics.ts` kinds, limit and budget label values, the new series and the gauge at zero (`specs/metrics`).
- [x] 2.5 `PERMISSIONS` rows (`specs/roles`); the "every registered route has a row" test is extended when the routes land (pull request 6).
- [x] 2.6 `limits/index.ts`: the `job_action` window; the three send budget kinds (a helper over `Budgets.reserve`, fail closed). Tests for the window, the bad value and the bounded series.
- [ ] 2.7 `pnpm check` through `heavy.sh`, `pnpm test:integration`.

## 3. Outbound safety and the notice (pull request 3, about 1.4k lines, no scheduler yet)

- [x] 3.1 `notify/address.ts`: the deny list as data (IANA special-purpose ranges, the transition prefixes, the metadata addresses), `classify(address)` with IPv4-mapped handling, the opt-in networks. Table-driven test: every range and its edge addresses (repro: the sixteen addresses of `specs/webhook-channel`, and `::ffff:10.0.0.1`, `::ffff:a00:1`).
- [x] 3.2 `notify/url.ts`: the URL rules of `specs/webhook-channel` with reasons (repro: every URL of its scenario, plus `https://exa%6dple.test/`, a trailing dot, an uppercase host, a 2049-character URL).
- [x] 3.3 `notify/webhook.ts`: the sender on `node:https`: one resolution per attempt through an injectable resolver, every address vetted, a `lookup` that returns only the vetted set, `servername` and `Host` of the allowlisted name, no agent reuse, no redirect, the total timeout, the 16 KiB cap, the result class. Repro tests with in-process servers and stubs: the rebinding resolver (first public, second loopback), a bad address among good ones, a `302` to the metadata address, a slow and an endless response, a certificate for another name, the response canaries.
- [x] 3.4 `notify/sign.ts` and the secret sealing of destinations (`<id>:webhook-url`, `<id>:webhook-secret`, `-prev`), the `whsec_` generator, rotation with the 24-hour overlap, the headers and the body. Repro: a receiver verifies the signature; a changed byte fails; a retry keeps the id and body; a moved ciphertext is `secret_unreadable`.
- [x] 3.5 `notify/notice.ts` and the two renderers (`render-text.ts`, `render-json.ts`), `notify/email.ts` (recipient syntax, the domain list, the message through `nodemailer`, one message per recipient, `Auto-Submitted`, `Message-ID`, the control-character check, no file or URL access). Repro: the header-injection name, the recipient forms of `specs/email-channel`, the canaries (`CANARY-ROW`, `CANARY-HIDDEN` never in any rendered output because the type has no field for them), a raw message with no HTML and no `http://`; an in-process SMTP server for STARTTLS, implicit TLS, AUTH and a refused recipient.
- [x] 3.6 `pnpm check` through `heavy.sh`.

## 4. The scheduler core (pull request 4, about 1.2k lines)

- [x] 4.1 `jobs/schedule.ts`: the interval slots and the calendar slots with the "compatible" rule, from `Intl` (no dependency); the next slot after an instant. Fixed vectors: `America/New_York` 2026-03-08 and 2026-11-01, `Europe/Kyiv` 2026-03-29 and 2026-10-25, a zone with a 30-minute offset (`Asia/Kolkata`) and `UTC`; weekly with two days, monthly `"last"` in February and a leap year; validation of every bad value of `specs/job-scheduler`. (repro: the daily 02:30 that does not exist.)
- [x] 4.2 `jobs/lease.ts`: the claim statement (`FOR UPDATE SKIP LOCKED`), the heartbeat, the fenced commit, the release; replica id; the store's `now()` returned by the claim. Integration tests with two pools and a stalled runner: one claim for two ticks, a takeover after expiry, a lost lease writes nothing (repro), skew (a replica whose local clock is shifted by `setSystemTime`).
- [x] 4.3 `jobs/runner.ts`: the loop with tick and jitter, the concurrency, the retry of a slot (3 attempts, 30 s and 2 min), the misfire rules for both kinds, the pause for a revoked creator token, a handler interface that the next pull request fills; start in `lifecycle.ts` after `started`, stop on SIGTERM as in `specs/service-lifecycle` (stop claiming, drain, abort, release, count in the in-flight test); `SCHEDULER_ENABLED`. Tests with a fake handler: misfire (alert one catch-up, report within grace and beyond it), retry classes, graceful and forced stop.
- [x] 4.4 The `paneloom_scheduler_*` series and the lag gauge wired.
- [ ] 4.5 `pnpm check` through `heavy.sh`, `pnpm test:integration`.

## 5. Alerts, reports and the outbox (pull request 5, about 1.4k lines)

- [x] 5.1 `jobs/alert.ts`: the run through `executeWidget` (kind `alert`, no extras, the service actor), `readingNumber`, the condition, no data, the state machine with `forChecks`, cooldown, reminder, error after three failed fires, the reset on change; the fenced transaction writes the state, the run and the outbox rows. Repro tests: the scenarios of `specs/alerts` one by one (for two checks, recovery, flapping, suppressed trigger with no recovery, error and back, reminder, the three no-data cases, a hidden column, a text measure, a cut result).
- [x] 5.2 `jobs/report.ts`: the selection, the sequential runs under the 300 s deadline, the lines, `ok` / `partial` / `error`, nothing sent for an error or a skip. Tests: default selection and layout order, a failing card among good ones, all failing, an empty table, a percent and a currency.
- [ ] 5.3 `jobs/deliver.ts`: the delivery claim, the send through the two senders with the budgets (fail closed), the retry schedule, permanent and transient classes, the stale and dropped cases, the `notify` audit entry, the metrics, the log lines without content. Repro: the crash after the send re-sends with the same id and body (kill the claimer between the response and the update); a spent budget is `blocked` and retried; the log canaries; the audit canaries.
- [ ] 5.4 The `alert` and `report` audit entries come from the run path; the job-state `job` entries are written by the API (pull request 6).
- [ ] 5.5 `pnpm check` through `heavy.sh`, `pnpm test:integration`.

## 6. The API (pull request 6, about 1.4k lines)

- [ ] 6.1 `api/webhooks.ts`: create (URL rules, allowlist, sealing, the secret once), list, get, patch, rotate, delete (`409 webhook_in_use`), test; `admin` and `editor` rows.
- [ ] 6.2 `api/alerts.ts` and `api/reports.ts` over shared helpers: bodies and `issues` paths, `not_alertable`, `not_reportable`, `channel_unavailable`, `recipient_not_allowed`, `jobs_limit`, `next_run_at` computation, the state reset, `PATCH`, `DELETE` with the cascade, list filters and paging, the runs history with its 100-run pruning by the writer of a run (`limits/budget.ts:87` is the pattern).
- [ ] 6.3 `run` and `test` routes: the dry run that changes nothing and records a manual run, the test send with results per channel, the `RATE_LIMIT_JOB_ACTIONS` window in the `onRequest` hook before the body is read (`api/index.ts:88-89` is the pattern), the `429` pass-through.
- [ ] 6.4 `api/dashboards.ts`: the delete text with the number of jobs; the source-delete cascade test.
- [ ] 6.5 OpenAPI entries for every route, the route-to-document test, the permission-table test (`specs/roles`).
- [ ] 6.6 Tests: the scenarios of `specs/jobs-api` (create, validation, roles per route, CSRF, paging, filters, no secrets in any field).
- [ ] 6.7 `pnpm check` through `heavy.sh`, `pnpm build`, `pnpm test:integration`.

## 7. Documents, operations, deploy (pull request 7, about 500 lines)

- [ ] 7.1 `docs/api.md` (the routes, bodies, errors, the `429` list), `docs/configuration.md` (checked in 2.3), `docs/security.md` ("What a notice holds", the roles decision, the webhook controls, at-least-once), `docs/operations.md` (a "Jobs" section: replicas, the lease and the takeover time, the send limits, setting `SOURCE_QUERY_BUDGET` before enabling jobs, shutdown, rotating `SECRET_KEY` and webhook secrets, the new series and rules, runbook entries for the two rules), `docs/threat-model.md` (the rows of `specs/threat-model`, with evidence paths that exist), `docs/support.md`, `docs/upgrade.md` (the additive migration), `CHANGELOG.md` (the migration, the dependency, the variables, the routes).
- [ ] 7.2 `deploy/monitoring/paneloom.rules.yaml` (two rules, `promtool` image from the existing CI step), `deploy/k8s/networkpolicy.yaml` (the commented block), the compose and ECS examples left unchanged (a note in `deploy/README.md` on the optional variables).
- [ ] 7.3 Spec progress paragraph and the archive of this change after it is merged and done (the owner's usual step).
- [ ] 7.4 `pnpm check` through `heavy.sh`.

## Not in these tasks

The UI (job list, alert editor, report editor, webhook settings, history) waits for the designer; the change that adds it reads this change's API. The tester's black-box suites (areas: scheduler and clock, alert states, webhook SSRF, signing, email, notice leak, API) are written separately from the specs; a bug they find is committed as `it.fails("BUG: ...")` and switched on by the fix.
