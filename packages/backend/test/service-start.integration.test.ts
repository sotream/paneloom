import net from "node:net";
import { once } from "node:events";
import { expect, it, vi } from "vitest";
import { freePort } from "./helpers.js";

// lets one test see each port freePort() hands out, and take one of them before the service listens
const hook = vi.hoisted(() => ({ after: undefined as undefined | ((n: number, port: number) => Promise<void>), calls: 0 }));
vi.mock("./helpers.js", async (orig) => {
  const m = await orig<typeof import("./helpers.js")>();
  return { ...m, freePort: async () => {
    const p = await m.freePort();
    hook.calls++;
    await hook.after?.(hook.calls, p);
    return p;
  } };
});
import { createFixtures, startService } from "./api-harness.js";

it("reports a service that cannot listen at once, with its own words, not after a fixed wait", async () => {
  await createFixtures();
  const busy = net.createServer();
  busy.listen(await freePort(), "0.0.0.0");
  await once(busy, "listening");
  const port = (busy.address() as net.AddressInfo).port;
  const t = Date.now();
  try {
    await expect(startService({ METRICS_PORT: String(port) })).rejects.toThrow(/cannot listen on the metrics port/);
    expect(Date.now() - t).toBeLessThan(10_000);
  } finally {
    busy.close();
  }
});

it("allocates {metricsPort} per attempt: a collision on the first attempt's metrics port is retried on a new pair", async () => {
  await createFixtures();
  const busy = net.createServer();
  hook.calls = 0;
  // the first pair is [main, metrics]: the metrics port is taken on 0.0.0.0 after it is handed out, as another process would
  hook.after = async (n, p) => {
    if (n !== 2) return;
    busy.listen(p, "0.0.0.0");
    await once(busy, "listening");
  };
  let svc: Awaited<ReturnType<typeof startService>> | undefined;
  try {
    svc = await startService({ METRICS_PORT: "{metricsPort}" });
    expect(hook.calls).toBeGreaterThanOrEqual(4);
    expect(svc.metricsPort).not.toBe((busy.address() as net.AddressInfo).port);
    expect((await fetch(`http://127.0.0.1:${svc.metricsPort}/metrics`)).status).toBe(200);
  } finally {
    hook.after = undefined;
    await svc?.stop();
    busy.close();
  }
}, 60_000);
