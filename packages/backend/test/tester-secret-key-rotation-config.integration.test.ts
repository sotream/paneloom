import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freePort, withClient } from "./helpers.js";
import { cliEnv, crmBody, hexKey, rig, runCli, startSvc, type Any, type Rig } from "./tester-secret-key-rotation-support.js";

/*
 * Black-box tests of the change secret-key-rotation, delta spec runtime-configuration ("SECRET_KEY_PREVIOUS"), task 2.2.
 * (In an integration file because a start needs the database.)
 * it.fails until secret-key-rotation is merged: the refusals and the `rekey` command. Plain it: what main already does.
 */

let r: Rig;
let dir: string;
const K1 = hexKey();
const K2 = hexKey();
const WEAK = "0".repeat(64);
const file = (name: string, text: string) => {
  const p = join(dir, name);
  writeFileSync(p, `${text}\n`);
  return p;
};

beforeAll(async () => {
  r = await rig();
  dir = mkdtempSync(join(tmpdir(), "paneloom-rot-"));
}, 120_000);
afterAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  await r?.close();
});

/** `serve` that is not meant to start: its exit code and output, killed after 10 s when it keeps running. */
async function refused(env: Record<string, string>) {
  const { spawnCli } = await import("./helpers.js");
  const p = spawnCli(["serve"], { ...cliEnv(K2), PORT: String(await freePort()), HOST: "127.0.0.1", AUTO_MIGRATE: "true", ...env });
  const code = await Promise.race([p.exit, new Promise<"running">((res) => setTimeout(() => res("running"), 10_000))]);
  if (code === "running") {
    p.child.kill("SIGKILL");
    await p.exit;
  }
  return { code, all: p.stdout() + p.stderr() };
}

describe("a start with an unacceptable SECRET_KEY_PREVIOUS is refused, naming the variable and never a value", () => {
  const cases: [string, () => Record<string, string>, string[]][] = [
    ["not a key", () => ({ SECRET_KEY_PREVIOUS: "x" }), []],
    ["a weak key (all zero)", () => ({ SECRET_KEY_PREVIOUS: WEAK }), [WEAK]],
    ["a repeated byte", () => ({ SECRET_KEY_PREVIOUS: "ab".repeat(32) }), ["ab".repeat(32)]],
    ["equal to SECRET_KEY", () => ({ SECRET_KEY_PREVIOUS: K2 }), [K2]],
    ["equal to SECRET_KEY in base64", () => ({ SECRET_KEY_PREVIOUS: Buffer.from(K2, "hex").toString("base64") }), [K2, Buffer.from(K2, "hex").toString("base64")]],
    ["31 bytes of base64", () => ({ SECRET_KEY_PREVIOUS: Buffer.alloc(31, 9).toString("base64") }), []],
    ["a file with a bad value", () => ({ SECRET_KEY_PREVIOUS_FILE: file("bad", "not-a-key") }), ["not-a-key"]],
    ["a file with a weak key", () => ({ SECRET_KEY_PREVIOUS_FILE: file("weak", WEAK) }), [WEAK]],
    ["a file with the same key as SECRET_KEY", () => ({ SECRET_KEY_PREVIOUS_FILE: file("same", K2) }), [K2]],
    ["both the variable and the file", () => ({ SECRET_KEY_PREVIOUS: K1, SECRET_KEY_PREVIOUS_FILE: file("both", hexKey()) }), [K1]],
  ];
  it.fails.each(cases)("%s", async (_n, env, values) => {
    const e = env();
    const res = await refused(e);
    expect(res.code, res.all.slice(0, 300)).toBe(1);
    expect(res.all).toMatch(/SECRET_KEY_PREVIOUS/);
    for (const v of [...values, ...Object.values(e).filter((x) => /^[0-9a-f]{64}$/.test(x))]) expect(res.all.includes(v), "a value in the output").toBe(false);
  }, 60_000);
});

describe("an empty SECRET_KEY_PREVIOUS_FILE is a configuration error (Secrets from files), not an unset variable", () => {
  it.fails("the start fails naming the variable and the path, never a key", async () => {
    const path = file("empty", "  ");
    const res = await refused({ SECRET_KEY_PREVIOUS_FILE: path });
    expect(res.code, res.all.slice(0, 300)).toBe(1);
    expect(res.all).toContain("SECRET_KEY_PREVIOUS");
    expect(res.all).toContain(path);
    for (const k of [K1, K2]) expect(res.all.includes(k)).toBe(false);
  }, 60_000);
});

describe("an acceptable SECRET_KEY_PREVIOUS lets the service start", () => {
  const start = async (extra: Record<string, string | undefined>) => {
    const s = await startSvc(K2, undefined, true, extra);
    await s.stop();
  };
  it("unset", () => start({}));
  it("empty counts as unset", () => start({ SECRET_KEY_PREVIOUS: "" }));
  it("a valid key different from SECRET_KEY, as hex", () => start({ SECRET_KEY_PREVIOUS: K1 }));
  it("a valid key as base64 of 32 bytes", () => start({ SECRET_KEY_PREVIOUS: Buffer.from(K1, "hex").toString("base64") }));
  it("SECRET_KEY_PREVIOUS_FILE with a valid key", () => start({ SECRET_KEY_PREVIOUS_FILE: file("ok", K1) }));

  it("a stored value that opens with neither key does not stop the start and the source is still listed", async () => {
    const s1 = await startSvc(hexKey(), undefined, true);
    let id: string;
    try {
      id = ((await s1.api("POST", "/api/v1/sources", crmBody)).body as Any).id;
    } finally {
      await s1.stop();
    }
    const s2 = await startSvc(K2, K1);
    try {
      const list = await s2.api("GET", "/api/v1/sources");
      expect(list.status).toBe(200);
      expect(JSON.stringify(list.body)).toContain(id);
      expect((await s2.api("GET", `/api/v1/sources/${id}/schema`)).status).toBe(500);
      expect((await withClient((c) => c.query("SELECT count(*)::int AS n FROM sources"))).rows[0].n).toBe(1);
    } finally {
      await s2.stop();
    }
  });
});

describe("the rekey command reads the same variable", () => {
  const migrate = async () => {
    const s = await startSvc(K2, undefined, true);
    await s.stop();
  };
  it.fails("rekey --dry-run on an empty store accepts a valid SECRET_KEY_PREVIOUS and exits 0", async () => {
    await migrate();
    const res = await runCli(["rekey", "--dry-run"], cliEnv(K2, K1));
    expect(res.code, res.all.slice(0, 300)).toBe(0);
  });
  it.fails("rekey accepts SECRET_KEY_PREVIOUS_FILE", async () => {
    await migrate();
    const res = await runCli(["rekey", "--dry-run"], cliEnv(K2, undefined, { SECRET_KEY_PREVIOUS_FILE: file("rk", K1) }));
    expect(res.code, res.all.slice(0, 300)).toBe(0);
  });
  it.fails("rekey refuses SECRET_KEY_PREVIOUS equal to SECRET_KEY, naming the variable and no value", async () => {
    const res = await runCli(["rekey", "--dry-run"], cliEnv(K2, K2));
    expect(res.code).toBe(1);
    expect(res.all).toMatch(/SECRET_KEY_PREVIOUS/);
    expect(res.all.includes(K2)).toBe(false);
  });
});
