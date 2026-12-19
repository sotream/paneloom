import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, freePort, lines, spawnCli, waitReady, get, type Proc } from "./helpers.js";

/*
 * Black-box tests of the change security-hardening, delta specs metrics ("The metrics bind address"), rate-limits ("A warning
 * when a proxy is not trusted") and runtime-configuration ("Variables of the security hardening"). Written from the delta
 * specs only. it.fails until security-hardening is merged.
 *
 * The "another interface address" check of the metrics Loopback scenario needs a second local address; it uses the first
 * non-loopback IPv4 of the machine and is skipped when there is none.
 */

import { networkInterfaces } from "node:os";

const BASE = { DATABASE_URL, AUTO_MIGRATE: "true", AUTH_TOKEN: "integration-token-0123456789abcdef", OLLAMA_HOST: "http://127.0.0.1:1", OLLAMA_MODEL: "m" };
const running: Proc[] = [];
const warns = (p: Proc) => lines(p).filter((l) => l.level === "warn");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lan = Object.values(networkInterfaces()).flat().find((i) => i && i.family === "IPv4" && !i.internal)?.address;

async function serve(env: Record<string, string>) {
  const port = await freePort();
  let metricsPort = 0;
  do metricsPort = await freePort(); while (metricsPort === port);
  const full = { ...BASE, PORT: String(port), HOST: "127.0.0.1", RATE_LIMIT_REQUESTS: "0", RATE_LIMIT_AUTH_FAILURES: "0", ...Object.fromEntries(Object.entries(env).map(([k, v]) => [k, v.replaceAll("{metricsPort}", String(metricsPort))])) };
  const p = spawnCli(["serve"], full);
  running.push(p);
  await waitReady(p, async () => (await get(port, "/readyz")).status === 200);
  return { p, port, metricsPort };
}
async function stopAll() {
  for (const p of running.splice(0)) {
    p.child.kill("SIGKILL");
    await p.exit;
  }
}
const exitOf = async (env: Record<string, string>) => {
  const p = spawnCli(["serve"], { ...BASE, PORT: String(await freePort()), ...env });
  const code = await Promise.race([p.exit, new Promise<"running">((r) => setTimeout(() => r("running"), 8000))]);
  if (code === "running") {
    p.child.kill("SIGKILL");
    await p.exit;
  }
  return { code, err: p.stderr() };
};
const metrics = async (host: string, port: number) => {
  try {
    return (await fetch(`http://${host}:${port}/metrics`, { signal: AbortSignal.timeout(3000) })).status;
  } catch {
    return "refused";
  }
};

describe("METRICS_HOST", () => {
  // HOST=0.0.0.0 so that only METRICS_HOST can keep the listener on loopback; needs a non-loopback address of the machine to tell
  it.fails("loopback: /metrics works on 127.0.0.1, is refused on another interface address, and no warning is logged", async (ctx) => {
    if (!lan) return ctx.skip();
    try {
      const { p, metricsPort } = await serve({ HOST: "0.0.0.0", METRICS_PORT: "{metricsPort}", METRICS_HOST: "127.0.0.1" });
      expect(await metrics("127.0.0.1", metricsPort)).toBe(200);
      if (lan) expect(await metrics(lan, metricsPort)).toBe("refused");
      expect(warns(p).filter((l) => /metrics/i.test(String(l.msg)))).toEqual([]);
    } finally {
      await stopAll();
    }
  }, 60_000);

  it.fails("the host of the main listener does not move the metrics listener: HOST=127.0.0.1 and METRICS_HOST=0.0.0.0 logs one warning without an address", async () => {
    try {
      const { p, metricsPort } = await serve({ METRICS_PORT: "{metricsPort}", METRICS_HOST: "0.0.0.0" });
      expect(await metrics("127.0.0.1", metricsPort)).toBe(200);
      if (lan) expect(await metrics(lan, metricsPort)).toBe(200);
      const w = warns(p).filter((l) => /metrics/i.test(String(l.msg)));
      expect(w).toHaveLength(1);
      expect(JSON.stringify(w[0])).not.toMatch(/0\.0\.0\.0|127\.0\.0\.1/);
    } finally {
      await stopAll();
    }
  }, 60_000);

  it.fails("default (HOST unset, METRICS_HOST unset): the listener is on 0.0.0.0 and one warning is logged", async () => {
    const port = await freePort();
    const metricsPort = await freePort();
    const p = spawnCli(["serve"], { ...BASE, PORT: String(port), METRICS_PORT: String(metricsPort), RATE_LIMIT_REQUESTS: "0" });
    running.push(p);
    try {
      await waitReady(p, async () => (await get(port, "/readyz")).status === 200);
      if (lan) expect(await metrics(lan, metricsPort)).toBe(200);
      const w = warns(p).filter((l) => /metrics/i.test(String(l.msg)));
      expect(w).toHaveLength(1);
      expect(JSON.stringify(w[0])).not.toMatch(/0\.0\.0\.0|127\.0\.0\.1/);
    } finally {
      await stopAll();
    }
  }, 60_000);

  it.fails("METRICS_HOST=localhost stops the start naming METRICS_HOST", async () => {
    const r = await exitOf({ METRICS_PORT: String(await freePort()), METRICS_HOST: "localhost" });
    expect(r.code).toBe(1);
    expect(r.err).toContain("METRICS_HOST");
  }, 30_000);

  it.fails("METRICS_HOST=x stops the start naming METRICS_HOST, with or without METRICS_PORT", async () => {
    const r = await exitOf({ METRICS_HOST: "x" });
    expect(r.code).toBe(1);
    expect(r.err).toContain("METRICS_HOST");
  }, 30_000);
});

describe("SOURCE_ALLOWED_NETWORKS=x", () => {
  it.fails("stops the start naming the variable", async () => {
    const r = await exitOf({ SOURCE_ALLOWED_NETWORKS: "x" });
    expect(r.code).toBe(1);
    expect(r.err).toContain("SOURCE_ALLOWED_NETWORKS");
  }, 30_000);
});

describe("docs/configuration.md", () => {
  const doc = readFileSync(resolve(import.meta.dirname, "../../../docs/configuration.md"), "utf8");
  it.fails("lists SOURCE_ALLOWED_NETWORKS and METRICS_HOST", () => {
    expect(doc).toContain("SOURCE_ALLOWED_NETWORKS");
    expect(doc).toContain("METRICS_HOST");
  });
});

describe("a warning when a proxy is not trusted", () => {
  const WARNING_RE = /TRUST_PROXY/;
  const via = (port: number, ip: string | null, fwd: string | null) =>
    new Promise<number>((res, rej) => {
      // the socket address is the local one; a private socket address needs a private source: only loopback is reachable here
      void ip;
      fetch(`http://127.0.0.1:${port}/api/v1/session`, { headers: fwd ? { "x-forwarded-for": fwd } : {} }).then((r) => res(r.status), rej);
    });
  const trustLines = (p: Proc) => warns(p).filter((l) => WARNING_RE.test(String(l.msg)));

  it.fails("two proxied requests (loopback socket, x-forwarded-for 203.0.113.9) give exactly one warning with no address", async () => {
    try {
      const { p, port } = await serve({ RATE_LIMIT_AUTH_FAILURES: "10" });
      await via(port, null, "203.0.113.9");
      await via(port, null, "203.0.113.9");
      await sleep(500);
      const w = trustLines(p);
      expect(w).toHaveLength(1);
      expect(JSON.stringify(w[0])).not.toMatch(/203\.0\.113\.9|127\.0\.0\.1/);
    } finally {
      await stopAll();
    }
  }, 60_000);

  it("no warning without the x-forwarded-for header", async () => {
    try {
      const { p, port } = await serve({ RATE_LIMIT_AUTH_FAILURES: "10" });
      await via(port, null, null);
      await via(port, null, null);
      await sleep(500);
      expect(trustLines(p)).toEqual([]);
    } finally {
      await stopAll();
    }
  }, 60_000);

  it("no warning with TRUST_PROXY set", async () => {
    try {
      const { p, port } = await serve({ RATE_LIMIT_AUTH_FAILURES: "10", TRUST_PROXY: "loopback" });
      await via(port, null, "203.0.113.9");
      await sleep(500);
      expect(trustLines(p)).toEqual([]);
    } finally {
      await stopAll();
    }
  }, 60_000);

  it("no warning with RATE_LIMIT_AUTH_FAILURES=0", async () => {
    try {
      const { p, port } = await serve({ RATE_LIMIT_AUTH_FAILURES: "0" });
      await via(port, null, "203.0.113.9");
      await sleep(500);
      expect(trustLines(p)).toEqual([]);
    } finally {
      await stopAll();
    }
  }, 60_000);
});
