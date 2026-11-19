import { createServer, type Server } from "node:http";
import { monitorEventLoopDelay } from "node:perf_hooks";
import type pg from "pg";

/** Prometheus text format, written by hand. Every label value comes from a fixed set. */

const METHODS = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"];
const KINDS = ["generate", "edit", "chat", "run", "export", "alert", "report"];
const STATUSES = ["ok", "partial", "clarification", "failed", "rejected", "timeout", "unreachable", "conflict", "refused"];
const QUERY_STATUSES = ["ok", "rejected", "timeout", "unreachable", "refused"];
const GUARD_RESULTS = ["passed", "refused", "refused_extra", "unavailable"];
const HINT_KINDS = ["index", "view"];
const LIMITS = ["requests", "model", "source_test", "source_test_global", "auth_failures", "run_actor", "run_source", "export", "job_action"];
const BUDGETS = ["source_queries", "model_tokens", "notify_email", "notify_email_recipient", "notify_webhook"];
const JOB_KINDS = ["alert", "report"];
const JOB_RUN_STATUSES = ["ok", "no_data", "partial", "error", "skipped"];
const ALERT_STATES = ["triggered", "ok", "error"];
const CHANNELS = ["email", "webhook"];
const NOTIFY_STATUSES = ["sent", "retry", "failed", "blocked", "dropped", "suppressed"];
const CLAIMS = ["claimed", "takeover", "lost"];
const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30];

const pick = (value: string, allowed: readonly string[]): string => (allowed.includes(value) ? value : "other");
const esc = (v: string): string => v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');
const labels = (l: Record<string, string>): string => {
  const parts = Object.entries(l).map(([k, v]) => `${k}="${esc(v)}"`);
  return parts.length ? `{${parts.join(",")}}` : "";
};

class Counter {
  private values = new Map<string, { l: Record<string, string>; v: number }>();
  constructor(readonly name: string, readonly help: string) {}
  inc(l: Record<string, string>, by = 1): void {
    const k = JSON.stringify(l);
    const e = this.values.get(k);
    if (e) e.v += by;
    else this.values.set(k, { l, v: by });
  }
  render(): string[] {
    return [`# HELP ${this.name} ${this.help}`, `# TYPE ${this.name} counter`, ...[...this.values.values()].map((e) => `${this.name}${labels(e.l)} ${e.v}`)];
  }
}

class Histogram {
  private values = new Map<string, { l: Record<string, string>; counts: number[]; sum: number; n: number }>();
  constructor(readonly name: string, readonly help: string) {}
  observe(l: Record<string, string>, v: number): void {
    const k = JSON.stringify(l);
    let e = this.values.get(k);
    if (!e) {
      e = { l, counts: BUCKETS.map(() => 0), sum: 0, n: 0 };
      this.values.set(k, e);
    }
    BUCKETS.forEach((b, i) => {
      if (v <= b) e.counts[i]!++;
    });
    e.sum += v;
    e.n++;
  }
  render(): string[] {
    const out = [`# HELP ${this.name} ${this.help}`, `# TYPE ${this.name} histogram`];
    for (const e of this.values.values()) {
      BUCKETS.forEach((b, i) => out.push(`${this.name}_bucket${labels({ ...e.l, le: String(b) })} ${e.counts[i]}`));
      out.push(`${this.name}_bucket${labels({ ...e.l, le: "+Inf" })} ${e.n}`, `${this.name}_sum${labels(e.l)} ${e.sum}`, `${this.name}_count${labels(e.l)} ${e.n}`);
    }
    return out;
  }
}

export class Metrics {
  private requests = new Counter("paneloom_http_requests_total", "HTTP requests by method, route template and status class.");
  private duration = new Histogram("paneloom_http_request_duration_seconds", "HTTP request duration by method and route template.");
  private runs = new Counter("paneloom_runs_total", "Generations, edits and widget runs by kind and status.");
  private runDuration = new Histogram("paneloom_run_duration_seconds", "Duration of generations, edits and widget runs by kind.");
  private tokens = new Counter("paneloom_model_tokens_total", "Model tokens reported by the provider.");
  private queries = new Counter("paneloom_source_queries_total", "Widget queries sent to data sources by status.");
  private limited = new Counter("paneloom_rate_limited_total", "Requests refused by a rate limit.");
  private refused = new Counter("paneloom_budget_rejected_total", "Calls refused because a budget is spent.");
  private guarded = new Counter("paneloom_query_guard_total", "Widget statements checked by the query cost guard, by result.");
  private hints = new Counter("paneloom_join_hints_total", "Runs and refusals of joined widgets that carried an index hint or a view suggestion, by kind.");
  private jobRuns = new Counter("paneloom_job_runs_total", "Finished scheduled runs of alerts and reports by kind and status.");
  private transitions = new Counter("paneloom_alert_transitions_total", "Alert state changes by the state entered.");
  private notifications = new Counter("paneloom_notifications_total", "Notification attempts by channel and outcome.");
  private denied = new Counter("paneloom_access_denied_total", "Requests refused because the caller has no access to a dashboard or a source (a 404 or 403 by grant).");
  private claims = new Counter("paneloom_scheduler_claims_total", "Job claims by the scheduler by result.");
  private lagSeconds = 0;
  private loop = monitorEventLoopDelay({ resolution: 20 });

  constructor(private readonly version: string) {
    this.loop.enable();
    for (const r of GUARD_RESULTS) this.guarded.inc({ result: r }, 0);
    for (const k of HINT_KINDS) this.hints.inc({ kind: k }, 0);
    for (const k of JOB_KINDS) for (const st of JOB_RUN_STATUSES) this.jobRuns.inc({ kind: k, status: st }, 0);
    for (const t of ALERT_STATES) this.transitions.inc({ to: t }, 0);
    for (const c of CHANNELS) for (const st of NOTIFY_STATUSES) this.notifications.inc({ channel: c, status: st }, 0);
    for (const r of CLAIMS) this.claims.inc({ result: r }, 0);
    for (const r of ["dashboard", "source"]) for (const v of ["read", "write"]) this.denied.inc({ resource: r, verb: v }, 0);
  }

  http(method: string, route: string, status: number, seconds: number): void {
    const m = pick(method, METHODS);
    this.requests.inc({ method: m, route, status_class: `${Math.min(5, Math.max(1, Math.floor(status / 100)))}xx` });
    this.duration.observe({ method: m, route }, seconds);
  }
  run(kind: string, status: string, seconds: number): void {
    this.runs.inc({ kind: pick(kind, KINDS), status: pick(status, STATUSES) });
    this.runDuration.observe({ kind: pick(kind, KINDS) }, seconds);
    if (kind === "run" || kind === "export" || kind === "alert" || kind === "report") this.queries.inc({ status: pick(status, QUERY_STATUSES) });
  }
  modelTokens(input: number, output: number): void {
    if (input > 0) this.tokens.inc({ direction: "input" }, input);
    if (output > 0) this.tokens.inc({ direction: "output" }, output);
  }
  rateLimited(limit: string): void {
    this.limited.inc({ limit: pick(limit, LIMITS) });
  }
  queryGuard(result: string): void {
    this.guarded.inc({ result: pick(result, GUARD_RESULTS) });
  }
  joinHint(kind: string): void {
    this.hints.inc({ kind: pick(kind, HINT_KINDS) });
  }
  jobRun(kind: string, status: string): void {
    this.jobRuns.inc({ kind: pick(kind, JOB_KINDS), status: pick(status, JOB_RUN_STATUSES) });
  }
  alertTransition(to: string): void {
    this.transitions.inc({ to: pick(to, ALERT_STATES) });
  }
  notification(channel: string, status: string): void {
    this.notifications.inc({ channel: pick(channel, CHANNELS), status: pick(status, NOTIFY_STATUSES) });
  }
  schedulerClaim(result: string): void {
    this.claims.inc({ result: pick(result, CLAIMS) });
  }
  /** How late the most overdue due job was at the last tick; 0 when none is due. */
  schedulerLag(seconds: number): void {
    this.lagSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  }
  accessDenied(resource: string, verb: string): void {
    this.denied.inc({ resource: pick(resource, ["dashboard", "source"]), verb: pick(verb, ["read", "write"]) });
  }
  budgetRejected(budget: string): void {
    this.refused.inc({ budget: pick(budget, BUDGETS) });
  }

  render(pool?: pg.Pool): string {
    const out = [
      ...this.requests.render(), ...this.duration.render(), ...this.runs.render(), ...this.runDuration.render(),
      ...this.tokens.render(), ...this.queries.render(), ...this.limited.render(), ...this.refused.render(), ...this.guarded.render(), ...this.hints.render(),
      ...this.jobRuns.render(), ...this.transitions.render(), ...this.notifications.render(), ...this.claims.render(), ...this.denied.render(),
      "# HELP paneloom_scheduler_lag_seconds How late the most overdue due job was at the last tick.", "# TYPE paneloom_scheduler_lag_seconds gauge", `paneloom_scheduler_lag_seconds ${this.lagSeconds}`,
      "# HELP paneloom_store_pool Connections of the internal store pool.", "# TYPE paneloom_store_pool gauge",
    ];
    if (pool) {
      out.push(`paneloom_store_pool{state="total"} ${pool.totalCount}`, `paneloom_store_pool{state="idle"} ${pool.idleCount}`, `paneloom_store_pool{state="waiting"} ${pool.waitingCount}`);
    }
    out.push(
      "# HELP paneloom_build_info Version of the running service.", "# TYPE paneloom_build_info gauge", `paneloom_build_info${labels({ version: this.version })} 1`,
      "# HELP paneloom_event_loop_lag_seconds Mean event loop delay since the last scrape.", "# TYPE paneloom_event_loop_lag_seconds gauge",
      `paneloom_event_loop_lag_seconds ${Number.isFinite(this.loop.mean) ? this.loop.mean / 1e9 : 0}`,
      "# HELP paneloom_resident_memory_bytes Resident memory of the process.", "# TYPE paneloom_resident_memory_bytes gauge",
      `paneloom_resident_memory_bytes ${process.memoryUsage().rss}`,
    );
    this.loop.reset();
    return out.join("\n") + "\n";
  }

  stop(): void {
    this.loop.disable();
  }
}

/** A listener of its own that serves `GET /metrics` and nothing else. */
export function metricsServer(metrics: Metrics, pool: pg.Pool): Server {
  return createServer((req, res) => {
    const path = (req.url ?? "").split("?")[0];
    if (path !== "/metrics") {
      res.writeHead(404, { "content-type": "application/json" }).end('{"error":"not_found"}');
      return;
    }
    if (req.method !== "GET") {
      res.writeHead(405, { "content-type": "application/json", allow: "GET" }).end('{"error":"method_not_allowed"}');
      return;
    }
    res.writeHead(200, { "content-type": "text/plain; version=0.0.4; charset=utf-8", "cache-control": "no-store" }).end(metrics.render(pool));
  });
}
