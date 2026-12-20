import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withClient } from "./helpers.js";
import { auditRows, cliEnv, hexKey, rekey, rig, runCli, seal1, seedUnder, startSvc, WH_URL, type Any, type Rig } from "./tester-secret-key-rotation-support.js";

/*
 * Black-box tests of the change secret-key-rotation, delta specs audit-log ("A rekey run is recorded") and cli ("The paneloom
 * executable"), task 2.4. it.fails until secret-key-rotation is merged. Plain it: usage errors that main already answers with `2`.
 */

let r: Rig;
const K1 = hexKey();
const K2 = hexKey();
const K3 = hexKey();
const FOUR = ["serve", "healthcheck", "migrate", "rekey"];

beforeAll(async () => {
  r = await rig();
}, 120_000);
afterAll(() => r?.close());

describe("the audit entry of a rekey run", () => {
  it.fails("one settings entry 'Credentials re-encrypted: 4 changed, 0 unreadable', ok, actor cli/cli with no id, no sql, no params; a rerun and dry runs add none", async () => {
    await seedUnder(r, K1);
    const dry = await rekey(K2, K1, "--dry-run");
    expect(dry.code, dry.all.slice(0, 300)).toBe(1);
    expect(await auditRows()).toHaveLength(0);
    const run = await rekey(K2, K1);
    expect(run.code, run.all.slice(0, 300)).toBe(0);
    const rows = await auditRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "settings", status: "ok", text: "Credentials re-encrypted: 4 changed, 0 unreadable", actor_kind: "cli", actor_label: "cli", sql: null, params: null });
    expect(rows[0].actor_id ?? "").toBe("");
    const dump = JSON.stringify(rows[0]);
    for (const v of [K1, K2, "v2.", "v1."]) expect(dump.includes(v)).toBe(false);
    expect((await rekey(K2, K1)).code).toBe(0);
    expect((await rekey(K2, K1, "--dry-run")).code).toBe(0);
    expect(await auditRows()).toHaveLength(1);
    const s = await startSvc(K2);
    try {
      const list = await s.api("GET", "/api/v1/runs?kind=settings&limit=100");
      const hit = (list.body as Any).runs.filter((x: Any) => x.text === "Credentials re-encrypted: 4 changed, 0 unreadable");
      expect(hit).toHaveLength(1);
      expect(hit[0].status).toBe("ok");
    } finally {
      await s.stop();
    }
  }, 240_000);

  it.fails("a run with an unreadable value writes 'n changed, 1 unreadable' with status failed, and no value or id of the value", async () => {
    const ids = await seedUnder(r, K1);
    await withClient((c) => c.query("UPDATE webhook_destinations SET url_ciphertext = $2 WHERE id = $1", [ids.d, seal1(K3, `${ids.d}:webhook-url`, WH_URL)]));
    const run = await rekey(K2, K1);
    expect(run.code, run.all.slice(0, 300)).toBe(1);
    const rows = await auditRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "settings", status: "failed", text: "Credentials re-encrypted: 3 changed, 1 unreadable", actor_kind: "cli", actor_label: "cli" });
    expect(JSON.stringify(rows[0])).not.toContain("CANARY-PATH");
    // the same state again changes nothing but is still unreadable: the entry is written because an unreadable value was found
    expect((await rekey(K2, K1)).code).toBe(1);
    expect((await auditRows()).length).toBeGreaterThanOrEqual(1);
  }, 240_000);

  it.fails("a run on an empty store changes nothing and writes no entry", async () => {
    const s = await startSvc(K2, undefined, true);
    await s.stop();
    const run = await rekey(K2, K1);
    expect(run.code, run.all.slice(0, 300)).toBe(0);
    expect(await auditRows()).toHaveLength(0);
  }, 120_000);
});

describe("usage and help", () => {
  const env = () => cliEnv(K2);
  it("an unknown argument to rekey exits 2 with nothing on stdout", async () => {
    for (const args of [["rekey", "--bogus"], ["rekey", "--dry-run", "extra"], ["rekey", "now"]]) {
      const res = await runCli(args, env());
      expect([args.join(" "), res.code, res.out]).toEqual([args.join(" "), 2, ""]);
    }
  });
  it.fails("the usage text of an unknown argument to rekey is on stderr and names rekey", async () => {
    const res = await runCli(["rekey", "--bogus"], env());
    expect(res.code).toBe(2);
    expect(res.err).toContain("rekey");
    expect(res.err).toContain("--dry-run");
  });
  it.fails("an unknown command prints a usage text naming serve, healthcheck, migrate and rekey to stderr, exits 2, stdout empty", async () => {
    const res = await runCli(["frobnicate"], env());
    expect([res.code, res.out]).toEqual([2, ""]);
    for (const c of FOUR) expect(res.err, c).toContain(c);
  });
  it.fails.each([["--help"], ["-h"]])("%s exits 0 and stdout names all four commands", async (flag) => {
    const res = await runCli([flag], env());
    expect(res.code).toBe(0);
    for (const c of FOUR) expect(res.out, c).toContain(c);
  });
  it.fails("rekey is accepted without --dry-run and with it (exit is never the usage code 2)", async () => {
    const s = await startSvc(K2, undefined, true);
    await s.stop();
    for (const args of [["rekey"], ["rekey", "--dry-run"]]) expect((await runCli(args, env())).code, args.join(" ")).not.toBe(2);
  });
});
