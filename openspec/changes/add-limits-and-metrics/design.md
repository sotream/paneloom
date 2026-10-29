## Context

The service is stateless and runs as any number of replicas. Requests are authenticated before routing. Every query and model call writes an audit entry; the model layer already reports token counts (`usage.inputTokens`, `usage.outputTokens`) when the provider does.

## Goals / Non-Goals

**Goals:** a stuck or hostile client cannot take the service or a source down, a person cannot spend unbounded model tokens or source time, an operator can see what the service is doing, and every default is safe without any configuration.

**Non-Goals:** see `proposal.md`, "Out of scope".

## Decisions

1. **Per-replica request limit, shared budgets.** The request limit is an in-memory sliding window per actor key, cheap and with no store round trip on every request. With N replicas the effective limit is up to N times the setting; the documentation says so and recommends a proxy limit for exact numbers. Budgets are accounted in PostgreSQL (`usage` table, one row per `(kind, key, window start)`) with an atomic increment, so replicas cannot overspend by racing.
2. **Keys.** Actor key: the actor id (`static`, a token id, a user id when `add-access-control` lands; before it, `static`). Address key: the client address, which is the socket address unless `TRUST_PROXY` is set, in which case it is the rightmost address of `x-forwarded-for` that is not in `TRUST_PROXY` (a comma list of CIDRs or `loopback`, `private`). An untrusted `x-forwarded-for` is ignored, so a client cannot choose its own key.
3. **Defaults.** `RATE_LIMIT_REQUESTS` 600 per minute per actor; `RATE_LIMIT_MODEL` 20 per minute per actor for `POST /generate` and widget `edit`; `RATE_LIMIT_AUTH_FAILURES` 10 per minute per address. `0` turns a limit off. Exceeding answers `429` `{"error":"rate_limited"}` with `retry-after` in whole seconds, before body parsing. `/livez`, `/readyz`, `/startupz`, the static app and the metrics port are not limited.
4. **Failed-authentication limit counts only failures** and runs before the credential comparison, so a client at the limit gets `429` even with a correct credential until the window passes. That is the point: guessing slows to 10 attempts a minute per address, and the documentation notes a shared address (a proxy without `TRUST_PROXY`) makes the limit shared.
5. **Budgets are windows, not calendars.** `SOURCE_QUERY_BUDGET` (queries per source per rolling hour, default 0 meaning off, because a sensible number depends on the dataset) and `MODEL_TOKEN_BUDGET` (input plus output tokens per actor per rolling 24 hours, default 0). A query counts when it starts; tokens count when the model call ends, from `usage` (a provider that reports no usage counts the call as 0 tokens and a log line says so once per model name). A call is refused before it starts when the budget is already spent, so the last call may overshoot by one call's tokens; the documentation says so. Refusal is `429` `{"error":"budget_exceeded","budget":"source_queries"|"model_tokens"}` with `retry-after` until the oldest counted unit leaves the window, and writes an audit entry with `status` `rejected`.
6. **Budget storage and cleanup.** Windows are hour buckets (24 buckets for the day) so "rolling" is a sum over buckets, accurate to the hour and cheap. Buckets older than 48 hours are deleted by the writer that creates a new bucket. No background timer.
7. **Metrics without a client library.** The endpoint formats the Prometheus text exposition by hand (counters, gauges, histograms with fixed buckets); this is about 150 lines and a library would add a dependency for them. `METRICS_PORT` (unset means off) starts a second listener on `0.0.0.0` that serves only `GET /metrics`; the main port never serves it. No authentication on that port is a documented decision: it is meant to be reachable only inside the network, and the manifests keep it off the Ingress. Series: `paneloom_http_requests_total{method,route,status_class}`, `paneloom_http_request_duration_seconds{method,route}`, `paneloom_runs_total{kind,status}`, `paneloom_run_duration_seconds{kind}`, `paneloom_model_tokens_total{direction}`, `paneloom_source_queries_total{status}`, `paneloom_rate_limited_total{limit}`, `paneloom_budget_rejected_total{budget}`, `paneloom_store_pool{state}`, `paneloom_build_info{version}`, plus Node's event loop lag and memory as gauges.
8. **Labels are bounded.** `route` is the route template (`/api/v1/dashboards/{id}`), never the URL; no actor, source, dashboard, model name from the user or request text is a label (the model name is fixed per deployment and goes to `build_info`-style info metric only). A test sends hostile paths and ids and asserts the series set does not grow.
9. **Trace context, no SDK.** A valid `traceparent` (W3C format, version `00`) is accepted; otherwise a new trace id is generated. The trace id goes into every log line of the request (`traceId`), the audit entry (`traceId`) and the response header `traceparent` echoing the id with a new span id. The header is forwarded to the model host on model calls (a new span id) and not to a data source (a source URL is the person's own database). `tracestate` is ignored.
10. **Audit and logs stay clean.** None of this writes request text, SQL or tokens into logs or metrics. Rate-limit and budget log lines carry the limit name and the actor id only.

## Risks / Trade-offs

- A per-replica limiter is easy to evade with many replicas; mitigated by documenting it and by budgets being shared. It still stops a single client's flood and token guessing at each replica.
- `TRUST_PROXY` wrongly set lets a client pick its address and escape the failed-authentication limit. Mitigation: it is off by default, takes explicit networks, and the documentation shows the load balancer case.
- Token budgets rely on provider `usage`; a provider that reports none is unmetered. The log line makes that visible.
- The metrics port has no authentication; exposing it publicly leaks request volume, not data. The documentation and manifests keep it internal.

## Open questions

Each has a default; it changes on the owner's word.

1. Ship the limits on by default (600 per minute, 20 for the model, 10 failures) or off until configured? Answer: on, with these numbers; `0` turns one off.
2. Hand-written metrics or `prom-client`? Answer: hand-written (decision 7).
3. A `traceparent` echo and forward only, or an OpenTelemetry SDK later? Answer: echo and forward only; an SDK is a separate change if anyone asks.
