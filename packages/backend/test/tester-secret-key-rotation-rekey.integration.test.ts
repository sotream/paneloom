import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL, spawnCli, withClient } from "./helpers.js";
import {
  allCurrent, cliEnv, counts, hexKey, kidOf, leaks, rekey, rig, runCli, seal1, seedUnder, SRC_PASSWORD, snapshot, startSvc, WH_URL, type Rig,
} from "./tester-secret-key-rotation-support.js";

/*
 * Black-box tests of the change secret-key-rotation, delta spec cli ("The rekey command", "A value that opens with neither key is
 * reported and left"), task 2.3. Values are made by a service under K1, then the keys are rotated to K2 with K1 as the previous key.
 * it.fails until secret-key-rotation is merged: every test needs the `rekey` command. The output format is read loosely: the word
 * `changed` followed by a number, and the table, column and id of an unreadable value.
 */

let r: Rig;
const K1 = hexKey();
const K2 = hexKey();
const K3 = hexKey();
const secrets = (extra: Record<string, string> = {}) => ({ K1, K2, K3, password: SRC_PASSWORD, urlPath: "CANARY-PATH", webhookHost: "hooks.example.test", ...extra });
const sum = (m: Record<string, string | null>) => Object.values(m).filter((v) => v !== null).length;

beforeAll(async () => {
  r = await rig();
}, 120_000);
afterAll(() => r?.close());

describe("a run after a rotation", () => {
  it.fails("turns every value of the five columns into v2 under the current kid, prints no value, and a second run changes nothing; the previous key can then go", async () => {
    const ids = await seedUnder(r, K1, { plain: true, rotate: true });
    const before = await snapshot();
    expect(sum(before)).toBe(6);
    const first = await rekey(K2, K1);
    expect(first.code, first.all.slice(0, 400)).toBe(0);
    expect(counts(first.all, "changed").sum).toBeGreaterThanOrEqual(6);
    const after = await snapshot();
    const kid = allCurrent(after);
    expect(kid, "every value is v2 under one kid").toBeDefined();
    for (const [k, v] of Object.entries(after)) if (before[k] !== null) expect(v, k).not.toBe(before[k]);
    expect(leaks(first.all, { ...secrets(), ...Object.fromEntries(Object.entries(before).map(([k, v]) => [`stored ${k}`, v ?? ""])) })).toEqual([]);

    const second = await rekey(K2, K1);
    expect(second.code).toBe(0);
    const c = counts(second.all, "changed");
    expect(c.n).toBeGreaterThan(0);
    expect(c.sum).toBe(0);
    expect(await snapshot()).toEqual(after);

    // the previous key is removed: every source and the delivery work
    const s = await startSvc(K2);
    try {
      for (const id of [ids.a, ids.b]) expect((await s.api("GET", `/api/v1/sources/${id}/schema`)).status, String(id)).toBe(200);
      const t = await s.api("POST", `/api/v1/webhooks/${ids.d}/test`);
      expect(JSON.stringify(t.body)).not.toContain("secret_unreadable");
    } finally {
      await s.stop();
    }
  }, 240_000);

  it.fails("a source with a CA certificate and a destination (4 values) are all changed by one run, then `changed 0`", async () => {
    await seedUnder(r, K1);
    const first = await rekey(K2, K1);
    expect(first.code, first.all.slice(0, 400)).toBe(0);
    expect(counts(first.all, "changed").sum).toBeGreaterThanOrEqual(4);
    expect(allCurrent(await snapshot())).toBeDefined();
    const second = await rekey(K2, K1);
    expect([second.code, counts(second.all, "changed").sum]).toEqual([0, 0]);
  }, 240_000);

  it.fails("a value that is v1 under the current key (written by a fixture) and a v2 under the old kid are both turned current", async () => {
    const ids = await seedUnder(r, K1);
    // under K2 as current: one value stays v1 sealed under K2 itself, another comes from K1
    await withClient((c) => c.query("UPDATE webhook_destinations SET url_ciphertext = $2 WHERE id = $1", [ids.d, seal1(K2, `${ids.d}:webhook-url`, WH_URL)]));
    const res = await rekey(K2, K1);
    expect(res.code, res.all.slice(0, 400)).toBe(0);
    expect(allCurrent(await snapshot())).toBeDefined();
    const s = await startSvc(K2);
    try {
      expect((await s.api("GET", `/api/v1/sources/${ids.b}/schema`)).status).toBe(200);
    } finally {
      await s.stop();
    }
  }, 240_000);

  it.fails("a NULL (a csv source or no previous secret) is skipped and the run still exits 0", async () => {
    const ids = await seedUnder(r, K1);
    const m = await snapshot();
    expect(m[`webhook_destinations.previous_secret_ciphertext.${ids.d}`]).toBeNull();
    const res = await rekey(K2, K1);
    expect(res.code).toBe(0);
    expect((await snapshot())[`webhook_destinations.previous_secret_ciphertext.${ids.d}`]).toBeNull();
  }, 240_000);
});

describe("a dry run", () => {
  it.fails("writes nothing and exits 1 while a value is not current; after the real run it exits 0", async () => {
    await seedUnder(r, K1, { rotate: true });
    const before = await snapshot();
    const dry = await rekey(K2, K1, "--dry-run");
    expect(dry.code, dry.all.slice(0, 400)).toBe(1);
    expect(await snapshot()).toEqual(before);
    expect(leaks(dry.all, secrets())).toEqual([]);
    expect((await rekey(K2, K1)).code).toBe(0);
    const done = await rekey(K2, K1, "--dry-run");
    expect(done.code).toBe(0);
    expect(counts(done.all, "changed").sum).toBe(0);
  }, 240_000);
});

describe("a value that opens with neither key", () => {
  it.fails("is counted unreadable, reported by table, column and id, left byte for byte; the rest is migrated; exit 1; nothing secret is printed", async () => {
    const ids = await seedUnder(r, K1, { plain: true });
    const dead = seal1(K3, `${ids.d}:webhook-url`, WH_URL);
    await withClient((c) => c.query("UPDATE webhook_destinations SET url_ciphertext = $2 WHERE id = $1", [ids.d, dead]));
    const before = await snapshot();
    const res = await rekey(K2, K1);
    expect(res.code, res.all.slice(0, 400)).toBe(1);
    expect(res.all).toContain(ids.d);
    expect(res.all).toContain("webhook_destinations");
    expect(res.all).toContain("url_ciphertext");
    const after = await snapshot();
    expect(after[`webhook_destinations.url_ciphertext.${ids.d}`]).toBe(dead);
    for (const [k, v] of Object.entries(after)) {
      if (k === `webhook_destinations.url_ciphertext.${ids.d}` || v === null) continue;
      expect(kidOf(v), k).toBeDefined();
      expect(v, k).not.toBe(before[k]);
    }
    expect(leaks(res.all, { ...secrets(), dead, urlSecret: WH_URL })).toEqual([]);
    expect(counts(res.all, "unreadable").sum).toBeGreaterThanOrEqual(1);
    // a rerun finds the same dead row and still changes nothing else
    const again = await rekey(K2, K1);
    expect([again.code, counts(again.all, "changed").sum]).toEqual([1, 0]);
  }, 240_000);

  it.fails("a malformed value (not even the shape) is unreadable too", async () => {
    const ids = await seedUnder(r, K1);
    await withClient((c) => c.query("UPDATE webhook_destinations SET secret_ciphertext = 'garbage-value' WHERE id = $1", [ids.d]));
    const res = await rekey(K2, K1);
    expect(res.code, res.all.slice(0, 400)).toBe(1);
    expect(res.all).toContain(ids.d);
    expect(res.all).not.toContain("garbage-value");
    expect((await snapshot())[`webhook_destinations.secret_ciphertext.${ids.d}`]).toBe("garbage-value");
  }, 240_000);

  it.fails("a v2 value whose kid is that of neither key is unreadable and left", async () => {
    const ids = await seedUnder(r, K1);
    const [iv, data] = (await snapshot())[`sources.config_ciphertext.${ids.b}`]!.split(".").slice(-2);
    const odd = `v2.AAAAAAAA.${iv}.${data}`;
    await withClient((c) => c.query("UPDATE sources SET config_ciphertext = $2 WHERE id = $1", [ids.b, odd]));
    const res = await rekey(K2, K1);
    expect(res.code, res.all.slice(0, 400)).toBe(1);
    expect(res.all).toContain(ids.b);
    expect((await snapshot())[`sources.config_ciphertext.${ids.b}`]).toBe(odd);
  }, 240_000);
});

describe("two runs and a live service", () => {
  it.fails("a second run while one holds the lock exits 1 with 'another rekey is running' and changes nothing; the service answers during the run", async () => {
    const ids = await seedUnder(r, K1, { plain: true });
    const svc = await startSvc(K2, K1);
    const holder = new pg.Client({ connectionString: DATABASE_URL });
    await holder.connect();
    let first: ReturnType<typeof spawnCli> | undefined;
    try {
      // this client holds the row of the destination: the first run takes the lock and then waits for the row
      await holder.query("BEGIN");
      await holder.query("SELECT 1 FROM webhook_destinations WHERE id = $1 FOR UPDATE", [ids.d]);
      first = spawnCli(["rekey"], cliEnv(K2, K1));
      for (const end = Date.now() + 30_000; ; await new Promise((res) => setTimeout(res, 200))) {
        if (first.child.exitCode !== null) throw new Error(`the first rekey ended (${first.child.exitCode}) before it waited for a row: ${(first.stdout() + first.stderr()).slice(0, 300)}`);
        if ((await withClient((c) => c.query("SELECT 1 FROM pg_locks WHERE NOT granted LIMIT 1"))).rowCount) break;
        if (Date.now() > end) throw new Error("the first rekey never waited for the locked row");
      }
      const mid = await snapshot();
      const second = await runCli(["rekey"], cliEnv(K2, K1), 30_000);
      expect(second.code, second.all.slice(0, 300)).toBe(1);
      expect(second.all).toMatch(/another rekey is running/);
      expect(await snapshot()).toEqual(mid);
      // the service keeps answering while the run is in progress
      expect((await fetch(`http://127.0.0.1:${svc.port}/readyz`)).status).toBe(200);
      expect((await svc.api("GET", `/api/v1/sources/${ids.a}/schema`)).status).toBe(200);
      await holder.query("COMMIT");
      expect(await first.exit).toBe(0);
      expect(allCurrent(await snapshot())).toBeDefined();
    } finally {
      await holder.query("ROLLBACK").catch(() => undefined);
      await holder.end();
      if (first && first.child.exitCode === null) {
        first.child.kill("SIGKILL");
        await first.exit;
      }
      await svc.stop();
    }
  }, 240_000);
});
