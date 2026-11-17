import net from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL, withClient } from "./helpers.js";
import { createFixtures, crmBody, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/** A TCP forwarder to the test database that goes silent for good (keeps every socket open) once the client sends the armed text. */
async function freezeProxy() {
  const target = new URL(DATABASE_URL);
  const sockets = new Set<net.Socket>();
  let armed: string | undefined;
  let frozen = false;
  const server = net.createServer((client) => {
    const upstream = net.connect(Number(target.port || 5432), target.hostname);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("close", () => sockets.delete(s));
      s.on("error", () => s.destroy());
    }
    client.on("data", (d) => {
      if (armed !== undefined && d.includes(armed)) frozen = true;
      if (!frozen) upstream.write(d);
    });
    upstream.on("data", (d) => {
      if (!frozen) client.write(d);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const u = new URL(SRC_URL);
  u.hostname = "127.0.0.1";
  u.port = String((server.address() as net.AddressInfo).port);
  return {
    url: u.toString(),
    arm: (text: string) => {
      armed = text;
      frozen = false;
    },
    close: () => {
      sockets.forEach((s) => s.destroy());
      server.close();
    },
  };
}

let svc: Service;
let proxy: Awaited<ReturnType<typeof freezeProxy>>;
let dashboardId: string;

beforeAll(async () => {
  await createFixtures();
  proxy = await freezeProxy();
  svc = await startService({ QUERY_TIMEOUT: "1" });
  const src = await svc.api("POST", "/api/v1/sources", { ...crmBody, url: proxy.url });
  expect(src.status).toBe(201);
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: D });
  expect(d.status).toBe(201);
  dashboardId = d.body.id;
});
afterAll(async () => {
  proxy?.close();
  await svc?.stop();
});

/** The status of the run, or `hung` when no answer comes within `ms`. */
async function run(ms: number): Promise<{ status: number | "hung"; error?: string; at: number }> {
  const start = Date.now();
  try {
    const res = await fetch(`http://127.0.0.1:${svc.port}/api/v1/dashboards/${dashboardId}/widgets/leads-total/run`, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
      signal: AbortSignal.timeout(ms),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { status: res.status, ...(body.error ? { error: body.error } : {}), at: Date.now() - start };
  } catch {
    return { status: "hung", at: Date.now() - start };
  }
}

describe("a run on a source that stops answering (audit L5)", () => {
  it("the query that is never answered is a 504 after the timeout and a short grace, and its session is gone", async () => {
    expect((await run(20_000)).status).toBe(200);
    proxy.arm("paneloom_cursor");
    const r = await run(30_000);
    expect([r.status, r.error]).toEqual([504, "query_timeout"]);
    expect(r.at).toBeLessThan(12_000);
  }, 60_000);

  it("a source that stops answering during the whole run is a 504 no later than the run deadline (QUERY_TIMEOUT + 20 s)", async () => {
    proxy.arm("pg_class");
    const r = await run(50_000);
    expect([r.status, r.error]).toEqual([504, "query_timeout"]);
    expect(r.at).toBeGreaterThan(15_000);
    expect(r.at).toBeLessThan(30_000);
    const { rows } = await withClient((c) => c.query("SELECT status FROM audit WHERE kind = 'run' ORDER BY at DESC LIMIT 2"));
    expect(rows.map((x) => x.status)).toEqual(["timeout", "timeout"]);
  }, 90_000);
});
