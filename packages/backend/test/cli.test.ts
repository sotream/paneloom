import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { run } from "../src/cli.js";

const capture = () => {
  const io = { out: "", err: "" };
  return { io, hooks: { out: (s: string) => (io.out += s), err: (s: string) => (io.err += s) } };
};

describe("cli", () => {
  it("help names all commands", async () => {
    const c = capture();
    expect(await run(["--help"], {}, c.hooks)).toBe(0);
    for (const w of ["serve", "healthcheck", "migrate"]) expect(c.io.out).toContain(w);
  });

  it("-h prints the usage like --help", async () => {
    const c = capture();
    expect(await run(["-h"], {}, c.hooks)).toBe(0);
    for (const w of ["serve", "healthcheck", "migrate"]) expect(c.io.out).toContain(w);
  });

  it.each([["serve", "extra"], ["migrate", "--bogus"], ["--frobnicate"], ["serve", "migrate"], ["healthcheck", "livez", "readyz"]])(
    "unexpected arguments (%s) exit 2",
    async (...args) => {
      const c = capture();
      expect(await run(args, { DATABASE_URL: "postgres://u:p@127.0.0.1:1/db" }, c.hooks)).toBe(2);
      expect(c.io.out).toBe("");
      expect(c.io.err).not.toBe("");
    },
  );

  it("healthcheck with an invalid PORT exits 1 with nothing on stdout", async () => {
    const c = capture();
    expect(await run(["healthcheck"], { PORT: "abc" }, c.hooks)).toBe(1);
    expect(c.io.out).toBe("");
  });

  it("migrate with an invalid configuration exits 1 and names the variables", async () => {
    const c = capture();
    expect(await run(["migrate"], { DATABASE_URL: "mysql://u:p@h/db", LOG_LEVEL: "loud" }, c.hooks)).toBe(1);
    expect(c.io.out).toBe("");
    expect(c.io.err).toMatch(/DATABASE_URL/);
    expect(c.io.err).toMatch(/LOG_LEVEL/);
  });

  it("unknown command is a usage error", async () => {
    const c = capture();
    expect(await run(["frobnicate"], {}, c.hooks)).toBe(2);
    expect(c.io.out).toBe("");
    for (const w of ["serve", "healthcheck", "migrate"]) expect(c.io.err).toContain(w);
  });

  it("unknown healthcheck target is a usage error", async () => {
    expect(await run(["healthcheck", "bogus"], {}, capture().hooks)).toBe(2);
  });

  it("serve without DATABASE_URL fails fast with the config message", async () => {
    const c = capture();
    expect(await run(["serve"], {}, c.hooks)).toBe(1);
    expect(c.io.out).toBe("");
    expect(c.io.err.startsWith("paneloom: invalid configuration\n")).toBe(true);
  });

  it("healthcheck: 0 on 200, 1 otherwise, nothing on stdout", async () => {
    let status = 200;
    const server = createServer((_req, res) => {
      res.statusCode = status;
      res.end("{}");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = String((server.address() as { port: number }).port);
    try {
      const ok = capture();
      expect(await run(["healthcheck"], { PORT: port }, ok.hooks)).toBe(0);
      expect(ok.io).toEqual({ out: "", err: "" });
      expect(await run(["healthcheck", "startupz"], { PORT: port }, capture().hooks)).toBe(0);
      status = 503;
      expect(await run(["healthcheck", "startupz"], { PORT: port }, capture().hooks)).toBe(1);
      const bad = capture();
      expect(await run(["healthcheck", "readyz"], { PORT: port }, bad.hooks)).toBe(1);
      expect(bad.io.err.startsWith("healthcheck failed")).toBe(true);
    } finally {
      server.close();
    }
    const down = capture();
    expect(await run(["healthcheck"], { PORT: port }, down.hooks)).toBe(1);
    expect(down.io.err.split("\n").filter(Boolean)).toHaveLength(1);
  });
});
