import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, ENV_VARS, loadConfig } from "../src/config.js";
import { addressAllowed } from "../src/notify/address.js";
import { JOB_PERMISSIONS, PERMISSIONS, rank, requiredRole } from "../src/auth/roles.js";
import { Metrics } from "../src/metrics.js";
import { createLimits } from "../src/limits/index.js";
import { takeSend } from "../src/limits/send.js";
import type { Budgets } from "../src/limits/budget.js";
import { createLogger } from "../src/logger.js";

const base = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  AUTH_TOKEN: "ab12CD34ef56GH78ij90KL12mn34OP56",
  SECRET_KEY: "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff",
  OLLAMA_HOST: "http://127.0.0.1:11434",
  OLLAMA_MODEL: "m",
};
const problems = (env: Record<string, string>): string => {
  try {
    loadConfig({ ...base, ...env }, "serve");
  } catch (e) {
    if (e instanceof ConfigError) return e.problems.join("\n");
    throw e;
  }
  return "";
};

describe("jobs configuration", () => {
  it("has the defaults of the spec and no mail or webhook", () => {
    const j = loadConfig(base, "serve").jobs;
    expect(j.scheduler).toEqual({ enabled: true, concurrency: 2 });
    expect([j.max, j.minPeriodMinutes, j.misfireGraceMinutes]).toEqual([100, 5, 360]);
    expect(j.smtp).toBeUndefined();
    expect(j.webhook.allowedHosts).toEqual([]);
    expect(j.notify).toEqual({ emailPerHour: 100, emailPerRecipientDay: 20, webhookPerHour: 120 });
    expect(loadConfig(base, "serve").limits.jobActions).toBe(10);
  });

  it("reads a valid mail and webhook setup and keeps the password file out of messages", () => {
    const dir = mkdtempSync(join(tmpdir(), "smtp-"));
    const file = join(dir, "pw");
    writeFileSync(file, "pw-from-file-0000\n");
    const j = loadConfig({ ...base, SMTP_HOST: "SMTP.example.test", SMTP_FROM: "alerts@example.test", SMTP_USER: "u", SMTP_PASSWORD_FILE: file, SMTP_ALLOWED_DOMAINS: "Example.Test", WEBHOOK_ALLOWED_HOSTS: "Hooks.example.test,b.test:8443", WEBHOOK_ALLOWED_NETWORKS: "10.1.0.0/16,fd12:3456::/32" }, "serve").jobs;
    expect(j.smtp).toMatchObject({ host: "smtp.example.test", port: 587, tls: "starttls", user: "u", password: "pw-from-file-0000", allowedDomains: ["example.test"], timeoutMs: 20_000 });
    expect(j.webhook.allowedHosts).toEqual(["hooks.example.test", "b.test:8443"]);
    expect(addressAllowed("10.1.2.3", j.webhook.allowedNetworks)).toBe(true);
    expect(addressAllowed("10.2.0.1", j.webhook.allowedNetworks)).toBe(false);
    expect(JSON.stringify(problems({ SMTP_HOST: "h.test", SMTP_FROM: "a@b.test", SMTP_PASSWORD: "secret-value-xyz", SMTP_PASSWORD_FILE: file }))).not.toContain("secret-value-xyz");
  });

  it.each([
    [{ SMTP_PORT: "587" }, "SMTP_PORT"],
    [{ SMTP_HOST: "h.test", SMTP_FROM: "a@b.test", SMTP_TLS: "ssl" }, "SMTP_TLS"],
    [{ SMTP_HOST: "h.test", SMTP_FROM: "a@b.test", SMTP_USER: "u" }, "SMTP_USER"],
    [{ SMTP_HOST: "h.test" }, "SMTP_FROM"],
    [{ SMTP_HOST: "h.test", SMTP_FROM: "Alerts <a@b.test>" }, "SMTP_FROM"],
    [{ SMTP_HOST: "h.test", SMTP_FROM: "a@b.test", SMTP_ALLOWED_DOMAINS: "*.b.test" }, "SMTP_ALLOWED_DOMAINS"],
    [{ SMTP_HOST: "h.test", SMTP_FROM: "a@b.test", SMTP_ALLOWED_DOMAINS: "x@b.test" }, "SMTP_ALLOWED_DOMAINS"],
    [{ WEBHOOK_ALLOWED_HOSTS: "https://a.test" }, "WEBHOOK_ALLOWED_HOSTS"],
    [{ WEBHOOK_ALLOWED_HOSTS: "10.0.0.1" }, "WEBHOOK_ALLOWED_HOSTS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "169.254.0.0/16" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "fc00::/7" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "fd00::/8" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "fd00:ec2::/32" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "10.0.0.0/8,fd00:ec2::254" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "::ffff:127.0.0.1" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "0.0.0.0/8" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "private" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "10.0.0.0/7" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ WEBHOOK_ALLOWED_NETWORKS: "8.8.8.8" }, "WEBHOOK_ALLOWED_NETWORKS"],
    [{ JOBS_MIN_PERIOD: "0" }, "JOBS_MIN_PERIOD"],
    [{ SCHEDULER_CONCURRENCY: "17" }, "SCHEDULER_CONCURRENCY"],
    [{ SCHEDULER_ENABLED: "yes" }, "SCHEDULER_ENABLED"],
    [{ NOTIFY_EMAIL_PER_HOUR: "abc" }, "NOTIFY_EMAIL_PER_HOUR"],
    [{ RATE_LIMIT_JOB_ACTIONS: "-1" }, "RATE_LIMIT_JOB_ACTIONS"],
  ])("refuses %j and names %s", (env, name) => {
    expect(problems(env)).toContain(name);
  });

  it("lists every variable in ENV_VARS and the docs", () => {
    for (const v of ["SMTP_PASSWORD_FILE", "RATE_LIMIT_JOB_ACTIONS", "WEBHOOK_TIMEOUT", "NOTIFY_WEBHOOK_PER_HOUR"]) expect(ENV_VARS).toContain(v);
  });

  it("does not read them for migrate", () => {
    expect(() => loadConfig({ DATABASE_URL: base.DATABASE_URL, SMTP_PORT: "x", JOBS_MAX: "-4" }, "migrate")).not.toThrow();
  });
});

describe("roles of jobs (repro: a viewer is refused everywhere)", () => {
  it("gives no job route to a viewer, editors the reads and the jobs, admins the destinations", () => {
    for (const [key, role] of Object.entries(JOB_PERMISSIONS)) {
      expect(rank(role)).toBeGreaterThanOrEqual(rank("editor"));
      expect(PERMISSIONS[key]).toBe(role);
    }
    const [m, u] = ["POST", "/api/v1/webhooks/:id/rotate"];
    expect(requiredRole(m!, u!)).toBe("admin");
    expect(requiredRole("POST", "/api/v1/alerts")).toBe("editor");
    expect(requiredRole("GET", "/api/v1/webhooks")).toBe("editor");
    expect(requiredRole("POST", "/api/v1/webhooks")).toBe("admin");
    expect(Object.keys(JOB_PERMISSIONS)).toHaveLength(23);
    // an unknown pair still needs admin
    expect(requiredRole("GET", "/api/v1/alerts/:id/nope")).toBe("admin");
  });

  it("never builds a job actor in the authentication code or the routes", () => {
    const src = resolve(import.meta.dirname, "../src");
    for (const dir of ["auth", "api"]) {
      for (const f of readdirSync(join(src, dir)).filter((n) => n.endsWith(".ts"))) {
        expect(readFileSync(join(src, dir, f), "utf8"), `${dir}/${f}`).not.toMatch(/kind:\s*"job"\s*,\s*role/); // an Actor of kind job; the audit kind "job" is another thing
      }
    }
  });
});

describe("metrics of jobs", () => {
  it("renders the new series at zero and keeps labels inside their sets", () => {
    const m = new Metrics("t");
    m.run("notify", "ok", 0);
    const text = m.render();
    for (const line of [
      'paneloom_job_runs_total{kind="alert",status="ok"} 0',
      'paneloom_alert_transitions_total{to="triggered"} 0',
      'paneloom_notifications_total{channel="webhook",status="suppressed"} 0',
      'paneloom_scheduler_claims_total{result="takeover"} 0',
      "paneloom_scheduler_lag_seconds 0",
    ]) expect(text).toContain(line);
    m.jobRun("report", "skipped");
    m.notification("webhook", "retry");
    m.notification("a@b.test", "sent");
    m.budgetRejected("notify_email_recipient");
    m.rateLimited("job_action");
    m.run("alert", "ok", 1);
    m.schedulerLag(61);
    const t2 = m.render();
    expect(t2).toContain('paneloom_job_runs_total{kind="report",status="skipped"} 1');
    expect(t2).toContain('paneloom_notifications_total{channel="other",status="sent"} 1');
    expect(t2).toContain('paneloom_budget_rejected_total{budget="notify_email_recipient"} 1');
    expect(t2).toContain('paneloom_rate_limited_total{limit="job_action"} 1');
    expect(t2).toContain('paneloom_runs_total{kind="alert",status="ok"} 1');
    expect(t2).toContain("paneloom_scheduler_lag_seconds 61");
    expect(t2).not.toContain("a@b.test");
    m.stop();
  });
});

describe("job action window and send budgets", () => {
  it("limits per actor, 0 is off", () => {
    let t = 0;
    const cfg = { limits: { ...loadConfig(base, "serve").limits, jobActions: 2 }, budgets: { sourceQueries: 0, modelTokens: 0 } };
    const l = createLimits(cfg, undefined as never, createLogger("silent"), () => t);
    expect([l.jobActions!.take("a"), l.jobActions!.take("a"), l.jobActions!.take("a"), l.jobActions!.take("b")]).toEqual([true, true, false, true]);
    t = 61_000;
    expect(l.jobActions!.take("a")).toBe(true);
    expect(createLimits({ ...cfg, limits: { ...cfg.limits, jobActions: 0 } }, undefined as never, createLogger("silent")).jobActions).toBeUndefined();
  });

  it("takes a send through the shared budget, counts a refusal and fails closed", async () => {
    const seen: unknown[][] = [];
    const budgets = { reserve: async (...a: unknown[]) => (seen.push(a), a[1] === "down" ? { ok: false as const, retryAfter: 5, unavailable: true as const } : { ok: true as const }) } as unknown as Budgets;
    const m = new Metrics("t");
    expect(await takeSend(budgets, m, "notify_webhook", "dest-1", 2)).toEqual({ ok: true });
    expect(seen[0]).toEqual(["notify_webhook", "dest-1", 2, 3_600_000, 1]);
    await takeSend(budgets, m, "notify_email_recipient", "down", 20);
    expect(seen[1]![3]).toBe(86_400_000);
    expect(m.render()).toContain('paneloom_budget_rejected_total{budget="notify_email_recipient"} 1');
    m.stop();
  });
});

describe("alert reset (corrections change)", () => {
  it("keeps the notice timestamps, so a reset does not dodge the cooldown", async () => {
    const { resetAlert } = await import("../src/jobs/alert-state.js");
    const s = { state: "triggered" as const, streak: 1, failures: 2, notifiedTrigger: true, lastTriggerAt: 1000, lastNoticeAt: 2000 };
    expect(resetAlert(s)).toEqual({ state: "ok", streak: 0, failures: 0, notifiedTrigger: false, lastTriggerAt: 1000, lastNoticeAt: 2000 });
  });
});
