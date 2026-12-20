import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, keyId, sourceAad } from "../src/crypto.js";
import { webhookAad } from "../src/notify/sign.js";
import { SEALED_COLUMNS } from "../src/rekey.js";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";
import { sealV1 } from "./seal-v1.js";

// The store of the upgrade fixture (generation 0030) holds one source sealed as `v1.` under the test key of the fixture.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0030-v2.sql");
const FIXTURE_KEY = "0123456789abcdef".repeat(4);
const SOURCE_ID = "e2e6f4f3-dec7-44ef-906c-c6a340d9fd64";
const DEST_ID = "5b2d1f0e-7c3a-4e8b-9a61-0c4d2e7f8a13";
const WEBHOOK_URL = "https://hooks.example.test/in/abc";
const WEBHOOK_SECRET = "whsec_" + "a1B2c3".repeat(7);

const k1 = Buffer.from(FIXTURE_KEY, "hex");
const hex = (b: Buffer) => b.toString("hex");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

const rekey = async (env: Record<string, string>, ...args: string[]) => {
  const p = spawnCli(["rekey", ...args], { DATABASE_URL, ...env });
  const code = await p.exit;
  return { code, out: p.stdout(), err: p.stderr() };
};

async function restore(): Promise<void> {
  await resetDatabase();
  await withClient((c) => c.query(readFileSync(FIXTURE, "utf8")));
  const m = spawnCli(["migrate"], { DATABASE_URL });
  expect(await m.exit, m.stderr()).toBe(0);
  await q(
    "INSERT INTO webhook_destinations (id, name, url_ciphertext, host, port, secret_ciphertext) VALUES ($1, 'hook', $2, 'hooks.example.test', 443, $3)",
    [DEST_ID, sealV1(k1, webhookAad(DEST_ID, "webhook-url"), WEBHOOK_URL), sealV1(k1, webhookAad(DEST_ID, "webhook-secret"), WEBHOOK_SECRET)],
  );
}

const stored = async () => ({
  src: (await q<{ config_ciphertext: string; ca_ciphertext: string | null }>("SELECT config_ciphertext, ca_ciphertext FROM sources WHERE id = $1", [SOURCE_ID]))[0]!,
  hook: (await q<{ url_ciphertext: string; secret_ciphertext: string; previous_secret_ciphertext: string | null }>("SELECT url_ciphertext, secret_ciphertext, previous_secret_ciphertext FROM webhook_destinations WHERE id = $1", [DEST_ID]))[0]!,
});

describe("paneloom rekey", () => {
  beforeAll(restore);

  it("lists every sealed column of the migrated schema", async () => {
    const cols = await q<{ table_name: string; column_name: string }>(
      "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name LIKE '%\\_ciphertext' AND data_type = 'text' ORDER BY 1, 2",
    );
    expect(SEALED_COLUMNS.map((c) => `${c.table}.${c.column}`).sort()).toEqual(cols.map((c) => `${c.table_name}.${c.column_name}`).sort());
  });

  it("registers the same AAD builders the callers use", () => {
    const id = "abc";
    expect(SEALED_COLUMNS.map((c) => c.aad(id))).toEqual([sourceAad(id), sourceAad(id, "ca"), webhookAad(id, "webhook-url"), webhookAad(id, "webhook-secret"), webhookAad(id, "webhook-secret-prev")]);
  });

  it("opens the v1 values of the previous version, then turns them into v2, once", async () => {
    const before = await stored();
    expect(before.src.config_ciphertext.startsWith("v1.")).toBe(true);
    expect(before.hook.secret_ciphertext.startsWith("v1.")).toBe(true);
    const ring = { current: k1 };
    expect(decryptSecret(ring, sourceAad(SOURCE_ID), before.src.config_ciphertext)).toMatch(/^postgres/);
    expect(decryptSecret(ring, webhookAad(DEST_ID, "webhook-url"), before.hook.url_ciphertext)).toBe(WEBHOOK_URL);

    const env = { SECRET_KEY: FIXTURE_KEY };
    const dry = await rekey(env, "--dry-run");
    expect(dry.code, dry.err).toBe(1);
    expect(dry.out).toMatch(/^total: changed 3, current 0, unreadable 0, empty \d+$/m);
    expect(await stored()).toEqual(before);
    expect(await q("SELECT id FROM audit WHERE actor_kind = 'cli'")).toEqual([]);

    const run = await rekey(env);
    expect(run.code, run.err).toBe(0);
    expect(run.out).toMatch(/^total: changed 3, current 0, unreadable 0/m);
    const after = await stored();
    for (const v of [after.src.config_ciphertext, after.hook.url_ciphertext, after.hook.secret_ciphertext]) expect(v).toMatch(new RegExp(`^v2\\.${keyId(k1)}\\.`));
    expect(decryptSecret(ring, sourceAad(SOURCE_ID), after.src.config_ciphertext)).toMatch(/^postgres/);
    expect(decryptSecret(ring, webhookAad(DEST_ID, "webhook-secret"), after.hook.secret_ciphertext)).toBe(WEBHOOK_SECRET);
    for (const out of [run.out, run.err]) {
      expect(out).not.toContain(WEBHOOK_URL);
      expect(out).not.toContain(WEBHOOK_SECRET);
      expect(out).not.toContain(FIXTURE_KEY);
    }

    const audit = await q<{ kind: string; status: string; text: string; actor_id: string | null; actor_kind: string; actor_label: string; sql: string | null; params: unknown }>(
      "SELECT kind, status, text, actor_id, actor_kind, actor_label, sql, params FROM audit WHERE actor_kind = 'cli'",
    );
    expect(audit).toEqual([{ kind: "settings", status: "ok", text: "Credentials re-encrypted: 3 changed, 0 unreadable", actor_id: null, actor_kind: "cli", actor_label: "cli", sql: null, params: null }]);

    const again = await rekey(env);
    expect([again.code, /^total: changed 0, current 3, unreadable 0/m.test(again.out)]).toEqual([0, true]);
    expect((await rekey(env, "--dry-run")).code).toBe(0);
    expect(await stored()).toEqual(after);
    expect(await q("SELECT id FROM audit WHERE actor_kind = 'cli'")).toHaveLength(1);
  });

  it("moves values to a new key, leaves an unreadable one and reports it by place", async () => {
    await restore();
    const k2 = randomBytes(32);
    const stranger = randomBytes(32);
    // a second destination sealed under the previous key as v2, a third that opens with neither key
    const second = "7a1c3e5f-2b4d-4f60-8a9b-1c2d3e4f5a6b";
    const third = "9c8b7a65-4d3e-4f21-b0a9-8c7d6e5f4a3b";
    const row = (id: string, key: Buffer) => [id, "n" + id.slice(0, 4), encryptSecret({ current: key }, webhookAad(id, "webhook-url"), "https://x.example.test/p"), encryptSecret({ current: key }, webhookAad(id, "webhook-secret"), "whsec_x")];
    for (const [id, n, u, s] of [row(second, k1), row(third, stranger)] as string[][])
      await q("INSERT INTO webhook_destinations (id, name, url_ciphertext, host, port, secret_ciphertext) VALUES ($1, $2, $3, 'x.example.test', 443, $4)", [id, n, u, s]);

    const env = { SECRET_KEY: hex(k2), SECRET_KEY_PREVIOUS: FIXTURE_KEY };
    const dry = await rekey(env, "--dry-run");
    expect(dry.code).toBe(1);
    const run = await rekey(env);
    expect(run.code).toBe(1);
    expect(run.out).toContain(`unreadable: webhook_destinations.url_ciphertext ${third}`);
    expect(run.out).toContain(`unreadable: webhook_destinations.secret_ciphertext ${third}`);
    expect(run.out).toMatch(/^total: changed 5, current 0, unreadable 2/m);
    for (const s of [hex(k2), FIXTURE_KEY, hex(stranger), "https://x.example.test"]) expect(run.out + run.err).not.toContain(s);

    const now = { ...(await stored()) };
    const ring = { current: k2 };
    expect(now.src.config_ciphertext).toMatch(new RegExp(`^v2\\.${keyId(k2)}\\.`));
    expect(decryptSecret(ring, webhookAad(DEST_ID, "webhook-url"), now.hook.url_ciphertext)).toBe(WEBHOOK_URL);
    const rows = await q<{ id: string; url_ciphertext: string }>("SELECT id, url_ciphertext FROM webhook_destinations WHERE id IN ($1, $2)", [second, third]);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r.url_ciphertext]));
    expect(decryptSecret(ring, webhookAad(second, "webhook-url"), byId[second]!)).toBe("https://x.example.test/p");
    expect(byId[third]).toMatch(new RegExp(`^v2\\.${keyId(stranger)}\\.`)); // unchanged

    const audit = await q<{ status: string; text: string }>("SELECT status, text FROM audit WHERE actor_kind = 'cli' ORDER BY at DESC LIMIT 1");
    expect(audit).toEqual([{ status: "failed", text: "Credentials re-encrypted: 5 changed, 2 unreadable" }]);

    // the previous key is no longer needed for what was moved
    expect((await rekey({ SECRET_KEY: hex(k2) }, "--dry-run")).out).toMatch(/^total: changed 0, current 5, unreadable 2/m);
  });

  it("refuses a second run at once and a bad argument", async () => {
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query("SELECT pg_advisory_lock(hashtextextended('paneloom:rekey', 0))");
      const r = await rekey({ SECRET_KEY: FIXTURE_KEY });
      expect([r.code, r.err]).toEqual([1, "paneloom: another rekey is running\n"]);
    } finally {
      await c.end();
    }
    expect((await rekey({ SECRET_KEY: FIXTURE_KEY }, "--now")).code).toBe(2);
    expect((await rekey({ SECRET_KEY: FIXTURE_KEY }, "--dry-run", "x")).code).toBe(2);
  });
});
