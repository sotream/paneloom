import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { Metrics, metricsServer } from "../src/metrics.js";

let m: Metrics;
afterEach(() => m?.stop());
const make = () => (m = new Metrics("1.2.3"));
const series = (text: string): string[] => text.split("\n").filter((l) => l !== "" && !l.startsWith("#")).map((l) => l.replace(/ [^ ]+$/, "")).sort();

describe("metrics text", () => {
  it("counts requests, runs, tokens, refusals and queries", () => {
    make();
    m.http("GET", "/api/v1/dashboards/:id", 200, 0.02);
    m.http("GET", "/api/v1/dashboards/:id", 404, 0.01);
    m.run("generate", "ok", 1.5);
    m.run("run", "ok", 0.1);
    m.run("run", "rejected", 0);
    m.run("export", "ok", 0.2);
    m.rateLimited("export");
    m.modelTokens(100, 40);
    m.rateLimited("requests");
    m.budgetRejected("source_queries");
    const t = m.render();
    expect(t).toContain('paneloom_http_requests_total{method="GET",route="/api/v1/dashboards/:id",status_class="2xx"} 1');
    expect(t).toContain('status_class="4xx"} 1');
    expect(t).toContain('paneloom_http_request_duration_seconds_bucket{method="GET",route="/api/v1/dashboards/:id",le="0.025"} 2');
    expect(t).toContain('paneloom_http_request_duration_seconds_count{method="GET",route="/api/v1/dashboards/:id"} 2');
    expect(t).toContain('paneloom_runs_total{kind="generate",status="ok"} 1');
    expect(t).toContain('paneloom_runs_total{kind="export",status="ok"} 1');
    expect(t).toContain('paneloom_rate_limited_total{limit="export"} 1');
    expect(t).toContain('paneloom_source_queries_total{status="ok"} 2'); // a run and an export
    expect(t).toContain('paneloom_source_queries_total{status="rejected"} 1');
    expect(t).toContain('paneloom_model_tokens_total{direction="input"} 100');
    expect(t).toContain('paneloom_model_tokens_total{direction="output"} 40');
    expect(t).toContain('paneloom_rate_limited_total{limit="requests"} 1');
    expect(t).toContain('paneloom_budget_rejected_total{budget="source_queries"} 1');
    expect(t).toContain('paneloom_build_info{version="1.2.3"} 1');
    expect(t).toContain("paneloom_event_loop_lag_seconds");
    expect(t).toContain("paneloom_resident_memory_bytes");
  });

  it("keeps the series set fixed whatever the callers pass", () => {
    make();
    const call = (i: number) => {
      m.http(i % 2 ? "GET" : `WEIRD${i}`, "/api/v1/dashboards/:id", 200 + (i % 300), 0.01);
      m.run(`kind${i}`, `status${i}`, 0.1);
      m.rateLimited(`limit${i}`);
      m.budgetRejected(`budget${i}`);
    };
    for (let i = 0; i < 5; i++) call(i);
    const before = series(m.render());
    for (let i = 5; i < 300; i++) call(i);
    const after = series(m.render());
    // series can appear for fixed sets (status classes, "other"), never one per call
    expect(after.length).toBeLessThanOrEqual(before.length + 6);
    expect(after.some((s) => /WEIRD|kind\d|status\d|limit\d|budget\d/.test(s))).toBe(false);
  });

  it("escapes label values", () => {
    make();
    m.http("GET", 'a"b\\c\nd', 200, 0.01);
    expect(m.render()).toContain('route="a\\"b\\\\c\\nd"');
  });
});

describe("the listener", () => {
  it("serves only GET /metrics", async () => {
    make();
    const server = metricsServer(m, undefined as never);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const call = (method: string, path: string) =>
      new Promise<{ status: number; type: string; body: string }>((resolve) => {
        const req = request({ port, host: "127.0.0.1", method, path }, (res) => {
          let body = "";
          res.on("data", (c) => (body += c));
          res.on("end", () => resolve({ status: res.statusCode ?? 0, type: String(res.headers["content-type"]), body }));
        });
        req.end();
      });
    try {
      const ok = await call("GET", "/metrics");
      expect(ok.status).toBe(200);
      expect(ok.type).toContain("text/plain; version=0.0.4");
      expect(ok.body).toContain("paneloom_build_info");
      expect((await call("GET", "/")).status).toBe(404);
      expect((await call("GET", "/livez")).status).toBe(404);
      expect((await call("POST", "/metrics")).status).toBe(405);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
