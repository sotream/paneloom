## Why

`docs/threat-model.md` names two gaps that matter once the service is reachable by more than one person: nothing throttles a client (including one guessing the token), and nothing bounds what a person can spend on a source or on a model. `docs/spec.md` section 11 requires rate limits, per-source query budgets, model token budgets, metrics and tracing hooks, and section 12 asks for metrics on a separate port or path and propagated trace headers.

## What Changes

- Rate limits: a request limit per actor, a stricter one for the model endpoints, and a failed-authentication limit per client address. Exceeding answers `429` with `retry-after`.
- Budgets kept in the internal store so replicas share them: queries per source per hour, model tokens per actor per day. Exceeding answers `429` with the budget named, and is audited.
- A Prometheus text endpoint on a separate port (off by default), no new dependency, with metrics that carry no user input, id or text as a label.
- Trace context: an incoming `traceparent` is accepted, its trace id goes into log lines and the audit log, and the header is forwarded to the model host. No tracing SDK.
- A setting for the trusted proxy so client addresses are right behind a load balancer.

## Capabilities

### New Capabilities

- `rate-limits`: request limits, failed-authentication limit, client address.
- `budgets`: source query budget and model token budget.
- `metrics`: the endpoint, the series, the privacy rules.
- `tracing`: `traceparent` handling.

### Modified Capabilities

- `audit-log` (add-app-backend): entries gain `traceId`, and `status` `rejected` also covers a budget refusal (kind `run`, `generate`, `edit`). Additions only.
- `auth` (add-app-backend): the `401` answer is unchanged; repeated failures from one address become `429`.

## Impact

- `packages/backend`: `src/limits/*` and `src/metrics.ts` (new), a hook in `src/api/index.ts`, migration `0004_usage.sql`, config variables, tests.
- `packages/frontend`: a fixed sentence for `429`, no other change.
- `docs/`: configuration, operations (metrics, budgets), security, threat model rows, release checklist.
- `deploy/`: the Kubernetes manifests and Compose expose the metrics port only inside the cluster or network. No new dependency.

## Out of scope

- Per-role or per-person custom limits, billing, quotas that reset on a calendar other than a rolling window.
- A distributed rate limiter: the request limit is per replica (documented); only budgets are shared, because they are money and source load.
- An OpenTelemetry SDK or exporter, log shipping, dashboards for Grafana (a sample alert rule file is documented, not shipped).
- Roles and sign-in: `add-access-control`. This change works in `token` mode too, with the static token as one actor.
