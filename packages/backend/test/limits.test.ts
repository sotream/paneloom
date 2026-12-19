import { describe, expect, it } from "vitest";
import { tokenExpiry } from "../src/api/tokens.js";
import { clientAddress, parseTrustProxy, proxyWarning } from "../src/limits/address.js";
import { SlidingWindow } from "../src/limits/window.js";
import { formatTraceparent, parseTraceparent } from "../src/trace.js";
import { ConfigError, loadConfig } from "../src/config.js";

describe("SlidingWindow", () => {
  it("refuses over the limit, tells when to retry and forgets after the window", () => {
    let t = 1_000_000;
    const w = new SlidingWindow(3, 60_000, () => t);
    expect([w.take("a"), w.take("a"), w.take("a"), w.take("a")]).toEqual([true, true, true, false]);
    expect(w.take("b")).toBe(true);
    expect(w.retryAfter("a")).toBe(60);
    t += 59_000;
    expect(w.take("a")).toBe(false);
    expect(w.retryAfter("a")).toBe(1);
    t += 1_001;
    expect(w.take("a")).toBe(true);
  });

  it("counts without recording and drops idle keys", () => {
    let t = 0;
    const w = new SlidingWindow(2, 1000, () => t);
    w.add("x");
    expect(w.count("x")).toBe(1);
    expect(w.count("x")).toBe(1);
    t = 5000;
    expect(w.count("x")).toBe(0);
  });
});

describe("TRUST_PROXY and the client address", () => {
  const trust = (raw: string) => {
    const r = parseTrustProxy(raw);
    if (!r.ok) throw new Error(r.message);
    return r.list;
  };

  it("uses the socket address unless the peer is a trusted proxy", () => {
    expect(clientAddress("203.0.113.9", "1.2.3.4", undefined)).toBe("203.0.113.9");
    expect(clientAddress("203.0.113.9", "1.2.3.4", trust("10.0.0.0/8"))).toBe("203.0.113.9");
    expect(clientAddress("10.0.0.5", "203.0.113.9", trust("10.0.0.0/8"))).toBe("203.0.113.9");
    expect(clientAddress("::ffff:10.0.0.5", "203.0.113.9", trust("10.0.0.0/8"))).toBe("203.0.113.9");
  });

  it("takes the rightmost entry that is not a trusted proxy, so a client cannot pick its own", () => {
    const t = trust("private");
    expect(clientAddress("10.0.0.5", "6.6.6.6, 203.0.113.9, 10.0.0.7", t)).toBe("203.0.113.9");
    expect(clientAddress("10.0.0.5", "10.0.0.8, 10.0.0.7", t)).toBe("10.0.0.8");
  });

  it("falls back to the peer when the header is unusable", () => {
    expect(clientAddress("10.0.0.5", "not-an-ip", trust("private"))).toBe("10.0.0.5");
    expect(clientAddress("10.0.0.5", undefined, trust("private"))).toBe("10.0.0.5");
  });

  it("knows loopback, private, ranges and single addresses, and rejects nonsense", () => {
    expect(clientAddress("127.0.0.1", "8.8.8.8", trust("loopback"))).toBe("8.8.8.8");
    expect(clientAddress("::1", "8.8.8.8", trust("loopback"))).toBe("8.8.8.8");
    expect(clientAddress("192.168.1.1", "8.8.8.8", trust("192.168.1.1"))).toBe("8.8.8.8");
    expect(clientAddress("fd00::1", "8.8.8.8", trust("fc00::/7"))).toBe("8.8.8.8");
    for (const bad of ["nope", "10.0.0.0/33", "10.0.0.0/8/1", "::1/129", "10.0.0.0/x"]) expect(parseTrustProxy(bad).ok).toBe(false);
    expect(parseTrustProxy("")).toEqual({ ok: true, list: undefined });
  });
});

describe("traceparent", () => {
  const ok = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
  it("keeps a valid trace id and flags", () => {
    expect(parseTraceparent(ok)).toEqual({ traceId: "4bf92f3577b34da6a3ce929d0e0e4736", flags: "01" });
    expect(formatTraceparent("a".repeat(32), "b".repeat(16), "00")).toBe(`00-${"a".repeat(32)}-${"b".repeat(16)}-00`);
  });
  it.each([
    "junk", "", `00-${"0".repeat(32)}-00f067aa0ba902b7-01`, `00-4bf92f3577b34da6a3ce929d0e0e4736-${"0".repeat(16)}-01`,
    "01-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01", "00-4BF92F3577B34DA6A3CE929D0E0E4736-00f067aa0ba902b7-01", `${ok}-extra`,
  ])("ignores %s", (v) => expect(parseTraceparent(v)).toBeUndefined());
  it("ignores a non-string", () => expect(parseTraceparent(undefined)).toBeUndefined());
});

describe("configuration of limits", () => {
  const base = { DATABASE_URL: "postgres://u:p@db.example/paneloom", AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB", SECRET_KEY: "9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e", OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_MODEL: "m" };
  const problems = (env: Record<string, string>): string => {
    try {
      loadConfig({ ...base, ...env }, "serve");
    } catch (e) {
      if (e instanceof ConfigError) return e.format();
      throw e;
    }
    throw new Error("expected ConfigError");
  };

  it("defaults are on for requests and off for budgets and metrics", () => {
    const c = loadConfig(base, "serve");
    expect(c.limits).toMatchObject({ requests: 600, model: 20, authFailures: 10, trust: undefined });
    expect(c.budgets).toEqual({ sourceQueries: 0, modelTokens: 0 });
    expect(c.metricsPort).toBeUndefined();
  });

  it("the connection limits: 20 per actor and 60 over all actors by default, 0 is off", () => {
    expect(loadConfig(base, "serve").limits).toMatchObject({ sourceTest: 20, sourceTestGlobal: 60 });
    expect(loadConfig({ ...base, RATE_LIMIT_SOURCE_TEST: "0", RATE_LIMIT_SOURCE_TEST_GLOBAL: "0" }, "serve").limits).toMatchObject({ sourceTest: 0, sourceTestGlobal: 0 });
    expect(loadConfig({ ...base, RATE_LIMIT_SOURCE_TEST: "3", RATE_LIMIT_SOURCE_TEST_GLOBAL: "100000" }, "serve").limits).toMatchObject({ sourceTest: 3, sourceTestGlobal: 100000 });
  });

  it("the export limit: 30 per actor by default, 0 is off", () => {
    expect(loadConfig(base, "serve").limits.export).toBe(30);
    expect(loadConfig({ ...base, RATE_LIMIT_EXPORT: "0" }, "serve").limits.export).toBe(0);
    expect(loadConfig({ ...base, RATE_LIMIT_EXPORT: "100000" }, "serve").limits.export).toBe(100000);
  });

  it("reads values, and 0 turns a limit off", () => {
    const c = loadConfig({ ...base, RATE_LIMIT_REQUESTS: "0", RATE_LIMIT_MODEL: "5", SOURCE_QUERY_BUDGET: "100", MODEL_TOKEN_BUDGET: "50000", METRICS_PORT: "9464", TRUST_PROXY: "private" }, "serve");
    expect(c.limits).toMatchObject({ requests: 0, model: 5 });
    expect(c.budgets).toEqual({ sourceQueries: 100, modelTokens: 50000 });
    expect(c.metricsPort).toBe(9464);
    expect(c.limits.trust).toBeDefined();
  });

  it.each([
    ["RATE_LIMIT_REQUESTS", "abc"], ["RATE_LIMIT_REQUESTS", "100001"], ["RATE_LIMIT_MODEL", "-1"], ["RATE_LIMIT_AUTH_FAILURES", "1.5"],
    ["RATE_LIMIT_SOURCE_TEST", "x"], ["RATE_LIMIT_SOURCE_TEST", "100001"], ["RATE_LIMIT_SOURCE_TEST_GLOBAL", "100001"], ["RATE_LIMIT_SOURCE_TEST_GLOBAL", "x"], ["RATE_LIMIT_SOURCE_TEST_GLOBAL", "-1"],
    ["RATE_LIMIT_EXPORT", "-1"], ["RATE_LIMIT_EXPORT", "abc"], ["RATE_LIMIT_EXPORT", "100001"],
    ["SOURCE_QUERY_BUDGET", "10000001"], ["MODEL_TOKEN_BUDGET", "x"], ["METRICS_PORT", "0"], ["METRICS_PORT", "70000"], ["METRICS_PORT", "8080"], ["TRUST_PROXY", "nope"],
  ])("rejects %s=%s and names the variable", (name, value) => {
    expect(problems({ [name]: value })).toMatch(new RegExp(`^  ${name}: `, "m"));
  });
});

describe("proxyWarning", () => {
  const trust = (raw: string) => {
    const r = parseTrustProxy(raw);
    if (!r.ok) throw new Error(r.message);
    return r.list;
  };
  const run = (limits: Parameters<typeof proxyWarning>[1], calls: [string, string | undefined][]) => {
    const lines: string[] = [];
    const warn = proxyWarning({ warn: (m) => lines.push(m) }, limits);
    for (const [p, f] of calls) warn(p, f);
    return lines;
  };
  const on = { trust: undefined, authFailures: {} };

  it("warns once for two proxied requests, with no address in the line", () => {
    const lines = run(on, [["10.0.0.5", "203.0.113.9"], ["10.0.0.5", "203.0.113.9"], ["::ffff:127.0.0.1", "1.2.3.4"]]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("TRUST_PROXY is empty");
    expect(lines[0]).not.toMatch(/10\.0\.0\.5|203\.0\.113\.9/);
  });

  it("is silent without the header, from a public peer, with TRUST_PROXY set, or with the limit off", () => {
    expect(run(on, [["10.0.0.5", undefined], ["203.0.113.7", "1.2.3.4"]])).toEqual([]);
    expect(run({ trust: trust("10.0.0.0/8"), authFailures: {} }, [["10.0.0.5", "1.2.3.4"]])).toEqual([]);
    expect(run({ trust: undefined, authFailures: undefined }, [["10.0.0.5", "1.2.3.4"]])).toEqual([]);
  });
});

describe("tokenExpiry", () => {
  const now = Date.parse("2027-01-01T00:00:00.000Z");
  const day = (n: number) => new Date(now + n * 86_400_000);
  it("is 90 days when none is asked, the days asked, or null for never", () => {
    expect(tokenExpiry(undefined, false, null, now)).toEqual(day(90));
    expect(tokenExpiry(7, false, null, now)).toEqual(day(7));
    expect(tokenExpiry(undefined, true, null, now)).toBeNull();
  });
  it("is capped by a parent: the earlier of 90 days and its expiry; never and longer are refused", () => {
    expect(tokenExpiry(undefined, false, day(30), now)).toEqual(day(30));
    expect(tokenExpiry(undefined, false, day(200), now)).toEqual(day(90));
    expect(tokenExpiry(7, false, day(30), now)).toEqual(day(7));
    expect(() => tokenExpiry(31, false, day(30), now)).toThrow(expect.objectContaining({ code: "expires_after_parent" }));
    expect(() => tokenExpiry(undefined, true, day(30), now)).toThrow(expect.objectContaining({ code: "expires_after_parent" }));
  });
});

describe("METRICS_HOST", () => {
  const env = { DATABASE_URL: "postgres://u:p@db.example/paneloom", AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB", SECRET_KEY: "9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e" };
  it("defaults to HOST, and takes an IP address", () => {
    expect(loadConfig({ ...env, METRICS_PORT: "9464" }, "serve").metricsHost).toBe("0.0.0.0");
    expect(loadConfig({ ...env, HOST: "10.0.0.7", METRICS_PORT: "9464" }, "serve").metricsHost).toBe("10.0.0.7");
    expect(loadConfig({ ...env, METRICS_PORT: "9464", METRICS_HOST: "127.0.0.1" }, "serve").metricsHost).toBe("127.0.0.1");
  });
  it("stops the start naming the variable for a name", () => {
    expect(() => loadConfig({ ...env, METRICS_PORT: "9464", METRICS_HOST: "localhost" }, "serve")).toThrow(/METRICS_HOST: must be an IP address/);
  });
});
