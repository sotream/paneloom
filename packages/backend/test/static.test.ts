import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp, createState } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createLogger } from "../src/logger.js";
import { CSP, makeStaticDir, OUTSIDE } from "./static-fixture.js";

const app = (staticDir?: string) =>
  buildApp({ log: createLogger("silent"), state: createState(), readiness: async () => ({ store: "ok", migrations: "ok" }), ...(staticDir ? { staticDir } : {}) });

describe("static handler", () => {
  const dir = makeStaticDir();
  const a = app(dir);

  it("serves the app and its files with the right headers", async () => {
    for (const url of ["/", "/index.html"]) {
      const r = await a.inject(url);
      expect(r.statusCode).toBe(200);
      expect(r.body).toBe(readFileSync(join(dir, "index.html"), "utf8"));
      expect(r.headers).toMatchObject({
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-cache",
        "content-security-policy": CSP,
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "x-frame-options": "DENY",
      });
    }
    const types: Record<string, string> = {
      "/assets/app-abc.js": "text/javascript; charset=utf-8",
      "/assets/app-abc.css": "text/css; charset=utf-8",
      "/favicon.svg": "image/svg+xml",
    };
    for (const [url, type] of Object.entries(types)) {
      const r = await a.inject(url);
      expect(r.statusCode).toBe(200);
      expect(r.headers["content-type"]).toBe(type);
      expect(r.headers["cache-control"]).toBe(url.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=86400");
      expect(r.headers["x-content-type-options"]).toBe("nosniff");
    }
  });

  it("HEAD has the headers and no body", async () => {
    const g = await a.inject("/assets/app-abc.js");
    const h = await a.inject({ method: "HEAD", url: "/assets/app-abc.js" });
    expect(h.statusCode).toBe(200);
    expect(h.body).toBe("");
    expect(h.headers["content-type"]).toBe(g.headers["content-type"]);
    expect((await a.inject({ method: "HEAD", url: "/" })).statusCode).toBe(200);
  });

  it("other paths and methods", async () => {
    for (const url of ["/settings", "/assets/nope.js", "/assets/", "/assets", "/assets/x"]) {
      const r = await a.inject(url);
      expect(r.statusCode, url).toBe(404);
    }
    expect((await a.inject("/settings")).json()).toEqual({ error: "not_found" });
    const p = await a.inject({ method: "POST", url: "/" });
    expect(p.statusCode).toBe(405);
    expect(p.headers["allow"]).toBe("GET, HEAD");
  });

  it("does not follow traversal or links out", async () => {
    for (const url of ["/assets/../OUTSIDE.txt", "/assets/%2e%2e/OUTSIDE.txt", "/assets/..%2fOUTSIDE.txt", "/assets/%2e%2e%5cOUTSIDE.txt", "/assets/a%00.js", "/assets/link.txt"]) {
      const r = await a.inject(url);
      expect(r.statusCode, url).toBe(404);
      expect(r.body).not.toContain(OUTSIDE);
    }
  });

  it("is absent without a directory, and leaves probes and the API alone", async () => {
    const none = app();
    expect((await none.inject("/")).json()).toEqual({ error: "not_found" });
    expect((await a.inject("/livez")).json()).toEqual({ status: "ok" });
    expect((await a.inject("/api/v1/nope")).statusCode).toBe(404);
  });
});

describe("STATIC_DIR", () => {
  const env = {
    DATABASE_URL: "postgres://u:p@h/db", AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB", SECRET_KEY: "9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e", OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_MODEL: "m",
  };
  it("accepts a directory, rejects anything else, only for serve", () => {
    const dir = makeStaticDir();
    expect(loadConfig({ ...env, STATIC_DIR: dir }, "serve").staticDir).toBe(dir);
    expect(() => loadConfig({ ...env, STATIC_DIR: "/nonexistent" }, "serve")).toThrow(/STATIC_DIR/);
    expect(() => loadConfig({ ...env, STATIC_DIR: join(dir, "index.html") }, "serve")).toThrow(/STATIC_DIR/);
    expect(() => loadConfig({ STATIC_DIR: "/nonexistent" }, "healthcheck")).not.toThrow();
  });
});
