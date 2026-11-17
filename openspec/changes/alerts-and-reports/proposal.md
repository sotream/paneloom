## Why

Roadmap items 5 and 6 (owner-approved 2026-11-17, one shared change because both ride one scheduler): "alerts and scheduled reports, sent by SMTP email and by a generic outbound webhook with SSRF protection". Today every number is pulled by a person who opens a dashboard. Nobody is told when a KPI crosses a line, and nobody receives the weekly numbers without opening the app.

This is the first feature in which the service makes outbound calls to addresses a person chose and sends data to people who may not be users. That changes the threat model: an SSRF surface, a mail relay, secrets to store, and a timer that runs queries with nobody watching. This change is a specification only. It decides the scheduler (multi-replica safe, misfire, retry, time zones), what an alert and a report are, the two channels and their hardening, who may do what, what is audited, limited and measured, the REST API and the tables, and how the work is split into pull requests.

Read first: `design.md`. Nothing here starts until the owner approves this change.

## What Changes

- **Scheduler (new):** every replica runs the same loop; a job is claimed with a lease row (`FOR UPDATE SKIP LOCKED`, expiry, heartbeat, fenced commit), so one runner works a due job and a crashed runner's job is taken over when its lease ends. Time comes from the store's clock. Schedules are presets, not cron. Reports have an IANA time zone and a fixed rule for a nonexistent or repeated local time. Missed runs, retries, the `error` state, limits and graceful shutdown are fixed.
- **Alerts (new):** a condition on a `KpiCard` or `LineChart` widget (six comparison operators and a number), a check period, "for N checks", a cooldown, an optional reminder, and the states `ok`, `triggered`, `error` with the transitions that notify. "No data" is never a value.
- **Reports (new):** a dashboard's KPI cards as numbers, a link, sent on a daily, weekly or monthly schedule. No chart is rendered. The widgets are run as stored, with no dashboard filters (they are a viewer's own choice and are not stored).
- **Everything that leaves goes through one typed "notice" built from the widget run through `executeWidget`** (cost guard, deadline, budgets, hidden columns). A notice holds finite numbers, time-bucket dates, titles and fixed sentences, never a row, a category value or a column that is hidden. A table, bar chart or filter widget cannot be an alert source.
- **Email (new):** SMTP by environment (host, port, TLS mode, a password from a secret file, a fixed From), plain text with a link, one message per recipient, header-injection proof, an optional domain allowlist, per-recipient and global limits.
- **Webhook (new, the SSRF-sensitive part):** admin-created destinations; an environment host allowlist; https only; every resolved address vetted and the connection pinned to a vetted address, at send time as well as at save time; no redirects; a time and a size limit; a body signed with HMAC-SHA256 under a per-destination secret that is stored encrypted, shown once and rotated with an overlap.
- **Delivery:** an outbox with a stable delivery id and a retry schedule: at least once. A crash between "sent" and "marked sent" re-sends the same message with the same id; the receiver deduplicates.
- **API (new):** `/api/v1/alerts`, `/api/v1/reports` and `/api/v1/webhooks` with state, history, "run now" and "test send". `editor` for alerts and reports, `admin` for webhook destinations.
- **Audit and migration:** four new kinds (`alert`, `report`, `notify`, `job`); one migration (`0015_alerts_reports.sql` if `0015` is free) with five tables and the rebuilt `audit_kind_check`, and the upgrade fixture of the store before it.
- **Limits, metrics, logs:** new variables (below), new `paneloom_*` series, two Prometheus rules; logs hold ids and classes, never an address, a URL, a payload or a secret.
- **UI:** pending the designer; the screens are listed in `design.md`, no UI task is in `tasks.md`.
- **Docs and tasks:** `docs/api.md`, `docs/configuration.md`, `docs/operations.md`, `docs/security.md`, `docs/threat-model.md`, `docs/support.md`, `docs/upgrade.md` (the migration), `deploy/k8s/networkpolicy.yaml` (an egress example), `deploy/monitoring/paneloom.rules.yaml`, `CHANGELOG.md`, written with the implementation; `tasks.md` splits the work into seven backend pull requests.

New variables (all optional, all with a safe default; details in `specs/runtime-configuration`): `SCHEDULER_ENABLED`, `SCHEDULER_CONCURRENCY`, `JOBS_MAX`, `JOBS_MIN_PERIOD`, `JOBS_MISFIRE_GRACE`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_TLS`, `SMTP_USER`, `SMTP_PASSWORD` (or `_FILE`), `SMTP_FROM`, `SMTP_ALLOWED_DOMAINS`, `SMTP_TIMEOUT`, `WEBHOOK_ALLOWED_HOSTS`, `WEBHOOK_ALLOWED_NETWORKS`, `WEBHOOK_TIMEOUT`, `NOTIFY_EMAIL_PER_HOUR`, `NOTIFY_EMAIL_PER_RECIPIENT_DAY`, `NOTIFY_WEBHOOK_PER_HOUR`, `RATE_LIMIT_JOB_ACTIONS`. With none set, alerts and reports can be created only for no channel, which the API refuses: the feature is off until an operator configures a channel.

## Capabilities

### New Capabilities

- `job-scheduler`: lease, claim, clock, schedule format, time zones and DST, misfire, retry, limits, shutdown.
- `alerts`: the condition, the value read, hysteresis, cooldown, states and transitions, no data.
- `scheduled-reports`: what a report holds and how its numbers are taken.
- `notification-delivery`: the notice, the no-data rule, the outbox, at-least-once and the dedupe key, retries, send limits, logs.
- `email-channel`: SMTP configuration, addresses, the message, header safety, domain allowlist.
- `webhook-channel`: destinations, the allowlist, the SSRF controls, no redirects, limits, the signed body, secret handling.
- `jobs-api`: routes, bodies, errors, pagination, state and history, "run now", "test send", OpenAPI.

### Modified Capabilities

All as ADDED requirements, so this change does not collide with open changes that MODIFY the same documents: `roles` (rows), `audit-log` (four kinds), `rate-limits` (`RATE_LIMIT_JOB_ACTIONS`, the send budgets), `metrics` (series and labels), `runtime-configuration` (the variables), `internal-store` (the migration), `secrets` (webhook URL and secret sealed), `widget-run` (`executeWidget` serves jobs), `service-lifecycle` (shutdown), `dashboards-api` and `source-delete-cascade` (what a deletion takes with it), `threat-model`, `support-policy`, `deploy-examples`.

## Impact

- Backend (when built): new `src/jobs/` (schedule, lease, runner, alert and report evaluators, outbox), `src/notify/` (notice, email, webhook, address vetting, signing), `src/api/alerts.ts`, `reports.ts`, `webhooks.ts`; `api/execute-widget.ts` (the caller parameter only, see design 17), `api/access.ts` (`AuditEntry.kind`), `api/runs.ts` (`KINDS`), `auth/roles.ts` (rows and `Actor.kind`), `config.ts`, `limits/index.ts`, `api/index.ts` (the job-action window), `metrics.ts`, `lifecycle.ts` (start and stop), `api/openapi.ts`, `api/dashboards.ts` (the delete text), one migration and one fixture.
- `@paneloom/catalog`: two pure functions next to `displayOrder`: `readingNumber` (the number a KPI card or a line chart shows) and `formatReading` (the rules of the frontend's `formatValue`); the frontend keeps its own copies until a separate cleanup, and a test pins the two to the same strings.
- Dependencies: one runtime dependency of the backend, `nodemailer` at an exact version, **to be confirmed with the lead** (`design.md` decision 12). Nothing else: the webhook client is `node:https`, signing is `node:crypto`.
- Frontend: none until the designer's screens exist.

## Out of scope

- Server-side chart or image rendering, PDF, HTML mail, attachments, CSV or Excel attached to a report.
- Per-job dashboard filters, comparisons between checks ("down 20 %"), anomaly detection, several conditions on one alert, alerts on a bar chart, table or filter.
- Cron expressions (decision 3), a report more than once a day, second-level periods.
- Bounce, complaint and unsubscribe handling, SPF, DKIM and DMARC (the SMTP relay owns them), delivery receipts.
- Slack, Teams, SMS, push or any channel other than SMTP and the generic webhook; webhook receiving; an egress proxy for webhooks (`NODE_USE_ENV_PROXY` is unsupported).
- Per-dashboard or per-source access rules and share links (roadmap, later): `design.md` decision 10 says what the jobs do until then and what must change when they arrive.
- The designer's screens.
