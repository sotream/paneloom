import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLeaseStore, newReplicaId } from "../src/jobs/lease.js";
import type { JobKind } from "../src/jobs/lease-types.js";
import { Runner, type FireOutcome, type JobHandler } from "../src/jobs/runner.js";
import { Metrics } from "../src/metrics.js";
import { DATABASE_URL, dbProxy, freePort, get, lines, spawnCli, waitFor, withClient, type Proc } from "./helpers.js";
import { addJob as addJobBy, count, freshStore, jobRow, newPool, type NewJob } from "./jobs-db.js";

/** The claim reads the creator live and a job with no creator fails closed (security-before-public): these jobs are the static admin's unless a test names another. */
const addJob = (dashboard: string, j: NewJob = {}) => addJobBy(dashboard, { createdBy: { id: "static", kind: "static" }, ...j });
const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };
const pools = [newPool(), newPool()];
let dashboardId = "";
const metricsOf: Metrics[] = [];

beforeEach(async () => {
  ({ dashboardId } = await freshStore());
});
afterAll(async () => {
  metricsOf.forEach((m) => m.stop());
  await Promise.all(pools.map((p) => p.end()));
});

const runnerOf = (pool: number, handlers: Partial<Record<JobKind, JobHandler>>, over: { graceMinutes?: number; leaseMs?: number; concurrency?: number } = {}) => {
  const metrics = new Metrics("test");
  metricsOf.push(metrics);
  const leaseMs = over.leaseMs ?? 75_000;
  const runner = new Runner({
    store: createLeaseStore(pools[pool]!, leaseMs), handlers, replicaId: newReplicaId(), concurrency: over.concurrency ?? 2, graceMinutes: over.graceMinutes ?? 360,
    heartbeatMs: leaseMs / 3, metrics, log: quiet, inflight: { begin: () => undefined, end: () => undefined },
  });
  return { runner, metrics };
};
const series = (m: Metrics, name: string): string => m.render().split("\n").filter((l) => l.startsWith(name)).join("\n");
const ok: FireOutcome = { type: "done", status: "ok" };
const runs = () => withClient(async (c) => (await c.query("SELECT * FROM job_runs ORDER BY scheduled_for")).rows);

describe("runner with the lease", () => {
  it("two replicas ticking together run a due alert once, and the slot moves on", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 2 });
    let fires = 0;
    const handler: JobHandler = { fire: async () => (fires++, await new Promise((r) => setTimeout(r, 200)), ok) };
    const a = runnerOf(0, { alert: handler });
    const b = runnerOf(1, { alert: handler });
    await Promise.all([a.runner.tick(), b.runner.tick()]);
    await a.runner.stop(5000);
    await b.runner.stop(5000);
    expect(fires).toBe(1);
    expect(await runs()).toHaveLength(1);
    const row = await jobRow(id);
    expect(row.next_run_at.getTime()).toBeGreaterThan(Date.now() - 2000);
    expect(row.lease_owner).toBeNull();
    const claimed = series(a.metrics, "paneloom_scheduler_claims_total") + series(b.metrics, "paneloom_scheduler_claims_total");
    expect(claimed.match(/result="claimed"} 1/g)).toHaveLength(1);
  });

  it("a runner that died: another replica takes the job after the lease ends and works the slot once", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 2 });
    const dead = createLeaseStore(pools[0]!, 75_000);
    expect(await dead.claim("dead-replica", 1, ["alert"])).toHaveLength(1); // claimed, never committed
    let fires = 0;
    const b = runnerOf(1, { alert: { fire: async () => (fires++, ok) } });
    await b.runner.tick();
    expect(fires).toBe(0); // the lease is alive
    await withClient((c) => c.query("UPDATE jobs SET lease_until = now() - interval '1 second' WHERE id = $1", [id]));
    await b.runner.tick();
    await b.runner.stop(5000);
    expect(fires).toBe(1);
    expect(await runs()).toHaveLength(1);
    expect(series(b.metrics, "paneloom_scheduler_claims_total")).toContain('result="takeover"} 1');
  });

  it("a lost lease writes nothing: the stalled runner's commit is refused, its delivery does not exist, `lost` is counted", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 2 });
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const a = runnerOf(0, { alert: { fire: async () => (await gate, { type: "done", status: "ok", deliveries: [{ channel: "webhook", target: "from-stalled", event: "alert.triggered" }] }) } });
    const b = runnerOf(1, { alert: { fire: async () => ({ type: "done", status: "ok", deliveries: [{ channel: "webhook", target: "from-taker", event: "alert.triggered" }] }) } });
    await a.runner.tick(); // claims and stalls
    await withClient((c) => c.query("UPDATE jobs SET lease_until = now() - interval '1 second' WHERE id = $1", [id]));
    await b.runner.tick();
    await waitFor(async () => (await runs()).length === 1);
    open(); // the stalled runner resumes and tries to commit
    await a.runner.stop(5000);
    await b.runner.stop(5000);
    expect(await runs()).toHaveLength(1);
    const deliveries = await withClient(async (c) => (await c.query("SELECT target FROM deliveries")).rows);
    expect(deliveries).toEqual([{ target: "from-taker" }]);
    expect(series(a.metrics, "paneloom_scheduler_claims_total")).toContain('result="lost"} 1');
    expect(series(a.metrics, "paneloom_job_runs_total")).not.toMatch(/ [1-9]/);
    expect(series(b.metrics, "paneloom_job_runs_total")).toContain('{kind="alert",status="ok"} 1');
  });

  it("a stalled runner's heartbeat keeps the lease; a runner that cannot heartbeat loses it", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 2 });
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    let aborted = false;
    // a 3 s lease, extended every second while the fire runs
    const a = runnerOf(0, { alert: { fire: async (_j, ctx) => (ctx.signal.addEventListener("abort", () => (aborted = true)), await gate, ok) } }, { leaseMs: 3000 });
    await a.runner.tick();
    await new Promise((r) => setTimeout(r, 4500));
    expect(await createLeaseStore(pools[1]!, 3000).claim("other", 1, ["alert"])).toEqual([]); // 4.5 s on a 3 s lease: kept alive
    await withClient((c) => c.query("UPDATE jobs SET lease_owner = 'someone-else' WHERE id = $1", [id])); // taken
    await waitFor(async () => aborted, 3000);
    open();
    await a.runner.stop(5000);
    expect(await runs()).toHaveLength(0);
    expect(series(a.metrics, "paneloom_scheduler_claims_total")).toContain('result="lost"} 1');
  });

  it("an alert down over 22 minutes runs one check at once; the next slot is the first after now", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 22 * 60, anchorSecondsAgo: 86_400 });
    const a = runnerOf(0, { alert: { fire: async () => ok } });
    await a.runner.tick();
    await a.runner.stop(5000);
    const rows = await runs();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "ok", trigger: "scheduled", attempts: 1 });
    const row = await jobRow(id);
    const next = row.next_run_at.getTime();
    expect(next).toBeGreaterThan(Date.now() - 1000);
    expect(next - Date.now()).toBeLessThanOrEqual(5 * 60_000);
    const [anchor, period] = [row.anchor_at.getTime(), 5 * 60_000];
    expect(Math.abs(((next - anchor) / period) % 1) < 1e-4 || Math.abs((((next - anchor) / period) % 1) - 1) < 1e-4).toBe(true);
    const slot = rows[0].scheduled_for.getTime(); // the latest missed slot, not the oldest
    expect(slot).toBeLessThanOrEqual(Date.now());
    expect(slot).toBeGreaterThan(Date.now() - 5 * 60_000 - 1000);
  });

  it("a report too late is recorded as skipped (missed), sends nothing, and moves on", async () => {
    const id = await addJob(dashboardId, { kind: "report", dueSecondsAgo: 3 * 86_400 });
    let fires = 0;
    const a = runnerOf(0, { report: { fire: async () => (fires++, ok) } }, { graceMinutes: 0 });
    await a.runner.tick();
    await a.runner.stop(5000);
    expect(fires).toBe(0);
    const rows = await runs();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "skipped", outcome: { reason: "missed" } });
    expect(rows[0].outcome.folded).toBeGreaterThanOrEqual(1);
    expect(await count("deliveries")).toBe(0);
    expect((await jobRow(id)).next_run_at.getTime()).toBeGreaterThan(Date.now());
    expect(series(a.metrics, "paneloom_job_runs_total")).toContain('{kind="report",status="skipped"} 1');
  });

  it("a job whose creator token is revoked is paused at the claim", async () => {
    const tokenId = await withClient(async (c) => (await c.query("INSERT INTO api_tokens (name, role, token_hash, created_by, revoked_at) VALUES ('t', 'editor', 'h', 'x', now()) RETURNING id")).rows[0].id as string);
    const id = await addJob(dashboardId, { dueSecondsAgo: 2, createdBy: { id: tokenId, kind: "token" } });
    let fires = 0;
    const a = runnerOf(0, { alert: { fire: async () => (fires++, ok) } });
    await a.runner.tick();
    await a.runner.stop(5000);
    expect(fires).toBe(0);
    expect(await jobRow(id)).toMatchObject({ enabled: false, disabled_reason: "creator_token_revoked", lease_owner: null });
  });

  it("the lag gauge: a due job that no replica can claim (all at their concurrency) is how late it is; 0 when none is due", async () => {
    await addJob(dashboardId, { dueSecondsAgo: 80 });
    await addJob(dashboardId, { dueSecondsAgo: 70 });
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const a = runnerOf(0, { alert: { fire: async () => (await gate, ok) } }, { concurrency: 1 });
    await a.runner.tick(); // takes the older one, stays busy
    await a.runner.tick(); // the other is due and unclaimable
    const lag = Number(/^paneloom_scheduler_lag_seconds (\S+)$/m.exec(a.metrics.render())![1]);
    expect(lag).toBeGreaterThanOrEqual(70);
    expect(lag).toBeLessThan(75);
    open();
    await a.runner.stop(5000);
    const b = runnerOf(1, { alert: { fire: async () => ok } });
    await b.runner.tick(); // works the other one
    await b.runner.tick(); // nothing is due now
    await b.runner.stop(5000);
    expect(b.metrics.render()).toContain("paneloom_scheduler_lag_seconds 0\n");
  });

  it("a kind with no handler is not claimed", async () => {
    const id = await addJob(dashboardId, { kind: "report", dueSecondsAgo: 2 });
    const a = runnerOf(0, { alert: { fire: async () => ok } });
    await a.runner.tick();
    await a.runner.stop(5000);
    expect((await jobRow(id)).lease_owner).toBeNull();
  });
});

describe("the service", () => {
  const running: Proc[] = [];
  const dist = pathToFileURL(resolve(import.meta.dirname, "../dist")).href;
  // a serve with a fake handler for alerts (the real handlers come in the next change); FAKE_MODE: short (2 s), hang (until aborted)
  const script = join(mkdtempSync(join(tmpdir(), "sched-")), "serve-fake.mjs");
  writeFileSync(script, `
    import { loadConfig } from "${dist}/config.js";
    import { serve } from "${dist}/lifecycle.js";
    const handler = { fire: async (job, ctx) => {
      console.log(JSON.stringify({ msg: "fake fire", job: job.id }));
      if (process.env.FAKE_MODE === "hang") await new Promise((_, rej) => ctx.signal.addEventListener("abort", () => rej(new Error("aborted"))));
      else await new Promise((r) => setTimeout(r, 2000));
      return { type: "done", status: "ok" };
    } };
    await serve(loadConfig(process.env, "serve"), { alert: handler });
  `);
  const start = async (env: Record<string, string> = {}) => {
    const port = await freePort();
    const p = spawnCli([], { DATABASE_URL, PORT: String(port), AUTO_MIGRATE: "true", ...env }, script);
    running.push(p);
    await waitFor(async () => (await get(port, "/livez")).status === 200);
    return { p, port };
  };
  const msgs = (p: Proc) => lines(p).map((l) => l.msg);
  afterEach(async () => {
    for (const p of running.splice(0)) {
      p.child.kill("SIGKILL");
      await p.exit;
    }
  });

  it("graceful stop: claims nothing new, the running fire commits, the process exits 0, no live lease is left", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 2 });
    const { p } = await start({ SHUTDOWN_TIMEOUT: "30" });
    await waitFor(async () => msgs(p).includes("fake fire"));
    await addJob(dashboardId, { dueSecondsAgo: 2 }); // due now, but we are stopping
    const t0 = Date.now();
    p.child.kill("SIGTERM");
    expect(await p.exit).toBe(0);
    expect(Date.now() - t0).toBeLessThan(10_000);
    expect(msgs(p).filter((m) => m === "fake fire")).toHaveLength(1);
    expect(await runs()).toHaveLength(1);
    const row = await jobRow(id);
    expect([row.lease_owner, row.lease_until]).toEqual([null, null]);
    const live = await withClient(async (c) => (await c.query("SELECT 1 FROM jobs WHERE lease_until > now()")).rowCount);
    expect(live).toBe(0);
    expect(msgs(p).indexOf("started")).toBeLessThan(msgs(p).indexOf("fake fire"));
  });

  it("forced stop: at the deadline the fire is aborted, its lease released, nothing committed, and the slot is due for another replica", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 2 });
    const { p } = await start({ SHUTDOWN_TIMEOUT: "3", FAKE_MODE: "hang" });
    await waitFor(async () => msgs(p).includes("fake fire"));
    const t0 = Date.now();
    p.child.kill("SIGTERM");
    expect(await p.exit).toBe(0);
    expect(Date.now() - t0).toBeLessThan(3500);
    expect(await runs()).toHaveLength(0);
    const row = await jobRow(id);
    expect(row.lease_owner).toBeNull();
    expect(row.lease_until.getTime()).toBeLessThanOrEqual(Date.now());
    expect(await createLeaseStore(pools[1]!, 60_000).claim("next", 1, ["alert"])).toMatchObject([{ id, takeover: false }]);
  });

  it("SCHEDULER_ENABLED=false claims nothing, and the replica is still ready", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 2 });
    const { p, port } = await start({ SCHEDULER_ENABLED: "false" });
    await waitFor(async () => (await get(port, "/readyz")).status === 200);
    await new Promise((r) => setTimeout(r, 1500));
    expect(msgs(p)).not.toContain("fake fire");
    expect(msgs(p)).not.toContain("scheduler started");
    expect((await jobRow(id)).lease_owner).toBeNull();
  });

  it("no job is claimed before `started`, whatever the store does before", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 2 });
    const proxy = dbProxy(await freePort());
    const { p } = await start({ DATABASE_URL: proxy.url() }); // the store is unreachable
    await new Promise((r) => setTimeout(r, 3500));
    expect(msgs(p)).not.toContain("started");
    expect(msgs(p)).not.toContain("fake fire");
    await proxy.start();
    await waitFor(async () => msgs(p).includes("fake fire"), 20_000);
    expect(msgs(p).indexOf("started")).toBeGreaterThanOrEqual(0);
    expect(msgs(p).indexOf("started")).toBeLessThan(msgs(p).indexOf("fake fire"));
    expect((await jobRow(id)).lease_owner).not.toBeNull();
    p.child.kill("SIGTERM");
    await p.exit;
    await proxy.stop();
  });
});
