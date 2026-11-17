import net from "node:net";
import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { buildApp, createState, hostAllowed } from "../src/app.js";
import { withTransitionLog, type Readiness } from "../src/health.js";
import { createLogger } from "../src/logger.js";

function setup(level: "fatal" | "error" | "warn" | "info" | "debug" | "silent" = "debug", r: Readiness = { store: "ok", migrations: "ok" }) {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk, _enc, cb) {
      lines.push(...String(chunk).split("\n").filter(Boolean));
      cb();
    },
  });
  const log = createLogger(level, sink);
  const state = createState();
  let current = r;
  const app = buildApp({ log, state, readiness: withTransitionLog(async () => current, log) });
  return { app, state, lines, set: (x: Readiness) => (current = x) };
}

const JSON_CT = "application/json; charset=utf-8";

describe("probes", () => {
  it("livez: headers, HEAD, query string", async () => {
    const { app } = setup();
    const res = await app.inject("/livez?x=1");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
    expect(res.headers["content-type"]).toBe(JSON_CT);
    expect(res.headers["cache-control"]).toBe("no-store");
    const head = await app.inject({ method: "HEAD", url: "/livez" });
    expect(head.statusCode).toBe(200);
    expect(head.headers["content-type"]).toBe(JSON_CT);
    expect(head.body).toBe("");
  });

  it.each(["/livez", "/readyz", "/startupz"])("%s: headers, HEAD and a query string on every probe", async (url) => {
    const { app, state } = setup();
    state.started = true;
    for (const u of [url, `${url}?x=1&y=2`]) {
      const res = await app.inject(u);
      expect(res.statusCode, u).toBe(200);
      expect(res.headers["content-type"]).toBe(JSON_CT);
      expect(res.headers["cache-control"]).toBe("no-store");
    }
    const head = await app.inject({ method: "HEAD", url });
    expect(head.statusCode).toBe(200);
    expect(head.headers["content-type"]).toBe(JSON_CT);
    expect(head.headers["cache-control"]).toBe("no-store");
    expect(head.body).toBe("");
  });

  it.each(["POST", "PUT", "DELETE", "PATCH", "OPTIONS"] as const)("%s on a probe path is 405 with Allow", async (method) => {
    const { app } = setup();
    for (const url of ["/livez", "/readyz", "/startupz"]) {
      const res = await app.inject({ method, url });
      expect(res.statusCode, `${method} ${url}`).toBe(405);
      expect(res.json()).toEqual({ error: "method_not_allowed" });
      expect(res.headers.allow).toBe("GET, HEAD");
    }
  });

  it("405 on wrong method", async () => {
    const res = await setup().app.inject({ method: "POST", url: "/readyz" });
    expect(res.statusCode).toBe(405);
    expect(res.json()).toEqual({ error: "method_not_allowed" });
    expect(res.headers.allow).toBe("GET, HEAD");
  });

  it("startupz follows state", async () => {
    const { app, state } = setup();
    expect((await app.inject("/startupz")).statusCode).toBe(503);
    expect((await app.inject("/startupz")).json()).toEqual({ status: "starting" });
    state.started = true;
    expect((await app.inject("/startupz")).json()).toEqual({ status: "started" });
  });

  it("readyz bodies", async () => {
    const { app, set } = setup();
    expect((await app.inject("/readyz")).json()).toEqual({
      status: "ready",
      checks: { store: "ok", migrations: "ok" },
      degraded: [],
    });
    set({ store: "ok", migrations: "pending" });
    const p = await app.inject("/readyz");
    expect(p.statusCode).toBe(503);
    expect(p.json()).toEqual({ status: "not_ready", checks: { store: "ok", migrations: "pending" } });
    set({ store: "fail", migrations: "unknown" });
    expect((await app.inject("/readyz")).json()).toEqual({
      status: "not_ready",
      checks: { store: "fail", migrations: "unknown" },
    });
  });

  it("readyz reports shutdown, livez keeps answering, Connection: close", async () => {
    const { app, state } = setup();
    state.shuttingDown = true;
    const r = await app.inject("/readyz");
    expect(r.statusCode).toBe(503);
    expect(r.json()).toEqual({ status: "shutting_down" });
    expect(r.headers.connection).toBe("close");
    expect((await app.inject("/livez")).statusCode).toBe(200);
  });
});

describe("errors", () => {
  it.each(["/", "/healthz", "/livez/", "/readyz/", "/startupz/", "/LIVEZ", "/livez/x", "/health", "/robots.txt"])("404 for %s", async (url) => {
    const res = await setup().app.inject(url);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "not_found" });
    expect(res.headers["content-type"]).toBe(JSON_CT);
  });
});

describe("errors on unknown paths", () => {
  it("POST to an unknown path is 404 not_found", async () => {
    const res = await setup().app.inject({ method: "POST", url: "/nope", payload: "{}", headers: { "content-type": "application/json" } });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "not_found" });
  });

  it("a malformed JSON body to an unknown path is a 4xx {error} without internals", async () => {
    const res = await setup().app.inject({ method: "POST", url: "/nope", payload: "{not json", headers: { "content-type": "application/json" } });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(res.statusCode).toBeLessThan(500);
    expect(res.headers["content-type"]).toBe(JSON_CT);
    expect(Object.keys(res.json())).toEqual(["error"]);
    expect(res.body).not.toMatch(/\n\s+at |node_modules|Unexpected token/);
  });
});

describe("logging", () => {
  it("logs one request line without query or headers, with generated request id", async () => {
    const { app, lines } = setup("info");
    const res = await app.inject({
      url: "/nope?token=query-canary",
      headers: { "x-request-id": "client-supplied", authorization: "Bearer header-canary", cookie: "c=cookie-canary" },
    });
    expect(res.headers["x-request-id"]).not.toBe("client-supplied");
    const line = lines.find((l) => l.includes("request completed")) as string;
    const o = JSON.parse(line);
    expect(o).toMatchObject({ level: "info", msg: "request completed", method: "GET", path: "/nope", statusCode: 404 });
    expect(typeof o.durationMs).toBe("number");
    expect(o.reqId).toBe(res.headers["x-request-id"]);
    expect(o.time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const all = lines.join("\n");
    for (const s of ["token", "query-canary", "header-canary", "cookie-canary"]) expect(all).not.toContain(s);
  });

  it("probe requests are debug level", async () => {
    const info = setup("info");
    await info.app.inject("/livez");
    expect(info.lines).toHaveLength(0);
    const dbg = setup("debug");
    await dbg.app.inject("/livez");
    expect(JSON.parse(dbg.lines[0] as string)).toMatchObject({ path: "/livez", statusCode: 200, level: "debug" });
  });

  it("probe line at debug has the path only, and HEAD is logged with method HEAD", async () => {
    const { app, lines } = setup("debug");
    await app.inject("/livez?x=1");
    await app.inject({ method: "HEAD", url: "/livez" });
    const logged = lines.map((l) => JSON.parse(l));
    expect(logged[0]).toMatchObject({ method: "GET", path: "/livez" });
    expect(lines[0]).not.toContain("x=1");
    expect(logged[1]).toMatchObject({ method: "HEAD", path: "/livez", statusCode: 200 });
  });

  it("a 503 from /readyz is logged at debug, not error", async () => {
    const { app, lines } = setup("debug", { store: "fail", migrations: "unknown" });
    expect((await app.inject("/readyz")).statusCode).toBe(503);
    const o = lines.map((l) => JSON.parse(l)).find((x) => x.msg === "request completed");
    expect(o).toMatchObject({ level: "debug", statusCode: 503 });
  });

  it("every request id is unique, on probes and 405s too", async () => {
    const { app } = setup("silent");
    const ids = new Set<unknown>();
    for (const r of [{ url: "/livez" }, { url: "/readyz" }, { url: "/nope" }, { method: "POST", url: "/livez" }, { url: "/livez" }] as const)
      ids.add((await app.inject(r)).headers["x-request-id"]);
    expect(ids.size).toBe(5);
  });

  it.each([["warn", 0], ["error", 0], ["fatal", 0]] as const)("LOG_LEVEL=%s hides request lines (404 is info)", async (level, n) => {
    const { app, lines } = setup(level);
    await app.inject("/nope");
    await app.inject("/livez");
    expect(lines).toHaveLength(n);
  });

  it("silent writes nothing", async () => {
    const s = setup("silent");
    await s.app.inject("/nope");
    expect(s.lines).toHaveLength(0);
  });

  it("logs readiness transitions only on change, baseline silent", async () => {
    const { app, lines, set } = setup("info");
    await app.inject("/readyz");
    set({ store: "fail", migrations: "unknown" });
    await app.inject("/readyz");
    await app.inject("/readyz");
    set({ store: "ok", migrations: "ok" });
    await app.inject("/readyz");
    const changes = lines.map((l) => JSON.parse(l)).filter((o) => o.msg === "readiness changed");
    expect(changes.map((c) => [c.level, c.ready])).toEqual([["warn", false], ["warn", true]]);
  });
});

describe("error format over a real socket", () => {
  const raw = async (request: string) => {
    const { app, lines } = setup("info");
    await app.listen({ host: "127.0.0.1", port: 0 });
    const port = (app.server.address() as { port: number }).port;
    const sock = net.connect(port, "127.0.0.1");
    let data = "";
    sock.on("data", (d) => (data += d));
    sock.write(request);
    await new Promise((r) => sock.once("close", r));
    await app.close();
    return { data, lines };
  };

  it("malformed path gets a JSON 4xx without stack trace", async () => {
    const { data, lines } = await raw("GET /%zz HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n");
    const logged = lines.map((l) => JSON.parse(l)).filter((o) => o.msg === "request completed");
    expect(logged).toHaveLength(1);
    expect(data.toLowerCase()).toContain(`x-request-id: ${logged[0].reqId}`);
    expect(logged[0]).toMatchObject({ statusCode: 400, method: "GET" });
    expect(data).toMatch(/^HTTP\/1\.1 4\d\d/);
    expect(data.toLowerCase()).toContain("content-type: application/json; charset=utf-8");
    expect(data.toLowerCase()).toContain("x-request-id:");
    const body = JSON.parse(data.split("\r\n\r\n")[1] as string);
    expect(typeof body.error).toBe("string");
    expect(data).not.toMatch(/\bat .*\(/);
  });

  it("unknown routes are JSON 404, trailing slash included", async () => {
    const { app } = setup();
    for (const url of ["/", "/healthz", "/livez/"]) {
      const res = await app.inject(url);
      expect(res.statusCode, url).toBe(404);
      expect(res.json()).toEqual({ error: "not_found" });
      expect(res.headers["content-type"]).toBe(JSON_CT);
    }
  });
});

describe("Host check (audit M6, DNS rebinding)", () => {
  const get = (app: ReturnType<typeof setup>["app"], host: string, url = "/api/v1/session") => app.inject({ url, headers: { host } });

  it("answers 421 for a foreign Host, with the usual headers and no data", async () => {
    const { app } = setup();
    const res = await get(app, "rebind.attacker.example:8080");
    expect(res.statusCode).toBe(421);
    expect(res.json()).toEqual({ error: "misdirected_request" });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("without PUBLIC_URL accepts loopback names on any port, and nothing else", async () => {
    const { app } = setup();
    for (const h of ["localhost", "localhost:8080", "LOCALHOST:1", "127.0.0.1:8080", "[::1]:8080", "[::1]"]) expect((await get(app, h, "/livez")).statusCode, h).toBe(200);
    for (const h of ["paneloom.example.com", "127.0.0.1.attacker.example", "localhost.attacker.example:8080", "[::2]:8080", "0.0.0.0:8080"]) {
      expect((await get(app, h, "/api/v1/session")).statusCode, h).toBe(421);
    }
  });

  it("with PUBLIC_URL accepts its host, with the port when it has one", async () => {
    const log = createLogger("silent", new Writable({ write: (_c, _e, cb) => cb() }));
    const app = buildApp({ log, state: createState(), readiness: async () => ({ store: "ok", migrations: "ok" }), publicHost: "paneloom.example.com" });
    expect((await get(app, "paneloom.example.com", "/nope")).statusCode).toBe(404);
    expect((await get(app, "PANELOOM.example.com", "/nope")).statusCode).toBe(404);
    expect((await get(app, "paneloom.example.com:8443", "/nope")).statusCode).toBe(421);
    expect((await get(app, "other.example.com", "/nope")).statusCode).toBe(421);
    expect((await get(app, "127.0.0.1:8080", "/nope")).statusCode).toBe(404);
    const withPort = buildApp({ log, state: createState(), readiness: async () => ({ store: "ok", migrations: "ok" }), publicHost: "10.0.0.5:8080" });
    expect((await get(withPort, "10.0.0.5:8080", "/nope")).statusCode).toBe(404);
    expect((await get(withPort, "10.0.0.5", "/nope")).statusCode).toBe(421);
  });

  it("a missing Host is refused", () => {
    expect(hostAllowed(undefined)).toBe(false);
    expect(hostAllowed("")).toBe(false);
  });

  it("exempts the probes: the orchestrator calls a pod by its IP", async () => {
    const { app, state } = setup();
    state.started = true;
    for (const url of ["/livez", "/readyz", "/startupz"]) expect((await get(app, "10.1.2.3:8080", url)).statusCode, url).toBe(200);
  });

  it("checks every route, static files and unknown paths included", async () => {
    const { app } = setup();
    for (const url of ["/", "/assets/x.js", "/auth/login", "/nope"]) expect((await get(app, "evil.example", url)).statusCode, url).toBe(421);
  });
});
