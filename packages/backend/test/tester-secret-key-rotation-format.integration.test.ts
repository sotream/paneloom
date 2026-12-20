import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SRC_URL } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { allCurrent, crmBody, hexKey, kidOf, rig, seal1, seedUnder, SRC_PASSWORD, startSvc, snapshot, sealed, tlsBody, WH_URL, type Any, type Rig } from "./tester-secret-key-rotation-support.js";

/*
 * Black-box tests of the change secret-key-rotation, delta specs secrets ("A stored value names its key", "Encryption at rest",
 * "The CA certificate is encrypted too", "Webhook URL and secret are sealed like a source credential"), task 2.1.
 * it.fails until secret-key-rotation is merged: the `v2.<kid>` shape and the previous key. Plain it: what main already does.
 * Old values are written here with their own AES-256-GCM code, so nothing of the implementation is imported.
 */

const V2 = /^v2\.[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
let r: Rig;
const K1 = hexKey();
const K2 = hexKey();
let seeded: Awaited<ReturnType<typeof seedUnder>>;
let a2: string;
let b2: string;
let d2: string;

beforeAll(async () => {
  r = await rig();
  seeded = await seedUnder(r, K1, { plain: true });
  // a second source, certificate and destination under the same key, to compare two values of one key
  const s = await startSvc(K1);
  try {
    a2 = (await s.api("POST", "/api/v1/sources", { ...crmBody, key: "crm2", name: "CRM two" })).body.id;
    b2 = (await s.api("POST", "/api/v1/sources", tlsBody(r, "TLS two"))).body.id;
    d2 = (await s.api("POST", "/api/v1/webhooks", { name: "Ops hook two", url: WH_URL })).body.id;
  } finally {
    await s.stop();
  }
}, 240_000);
afterAll(() => r?.close());

const val = async (table: string, col: string, id: string) => (await withClient((c) => c.query(`SELECT ${col} AS v FROM ${table} WHERE id = $1`, [id]))).rows[0].v as string;
const set = (table: string, col: string, id: string, v: string) => withClient((c) => c.query(`UPDATE ${table} SET ${col} = $2 WHERE id = $1`, [id, v]));

describe("the shape of a new value", () => {
  it.fails("a new source URL, CA certificate and webhook URL and secret are v2.<8 base64url kid>.<iv>.<data>", async () => {
    const m = await snapshot();
    const ids = [`sources.config_ciphertext.${seeded.a}`, `sources.config_ciphertext.${seeded.b}`, `sources.ca_ciphertext.${seeded.b}`, `webhook_destinations.url_ciphertext.${seeded.d}`, `webhook_destinations.secret_ciphertext.${seeded.d}`];
    for (const k of ids) expect(m[k], k).toMatch(V2);
  });

  it("two registrations of the same URL, certificate and destination differ", async () => {
    const m = await snapshot();
    expect(m[`sources.config_ciphertext.${seeded.a}`]).not.toBe(m[`sources.config_ciphertext.${a2}`]);
    expect(m[`sources.ca_ciphertext.${seeded.b}`]).not.toBe(m[`sources.ca_ciphertext.${b2}`]);
    expect(m[`webhook_destinations.url_ciphertext.${seeded.d}`]).not.toBe(m[`webhook_destinations.url_ciphertext.${d2}`]);
  });

  it.fails("the kid is the same for every value of one key, and differs for another key", async () => {
    const m = await snapshot();
    const kid = allCurrent(m);
    expect(kid, "one kid for all values of K1").toBeDefined();
    const s = await startSvc(K2);
    try {
      const id = (await s.api("POST", "/api/v1/sources", { ...crmBody, key: "crm3", name: "CRM three" })).body.id as string;
      const k2 = kidOf(await val("sources", "config_ciphertext", id));
      expect(k2).toMatch(/^[A-Za-z0-9_-]{8}$/);
      expect(k2).not.toBe(kid);
    } finally {
      await s.stop();
    }
  });

  it.fails("the kid is not the start of the key, of its base64url form or of a plain hash of it", async () => {
    const { createHash } = await import("node:crypto");
    const kid = kidOf(await val("sources", "config_ciphertext", seeded.a!));
    expect(kid).toBeDefined();
    const key = Buffer.from(K1, "hex");
    for (const bad of [key.toString("base64url").slice(0, 8), K1.slice(0, 8), createHash("sha256").update(key).digest("base64url").slice(0, 8), createHash("sha256").update(K1).digest("base64url").slice(0, 8)]) expect(kid).not.toBe(bad);
  });
});

describe("nothing readable is stored", () => {
  it("no stored value holds a key, a password, the URL path, a certificate line or the plain secret", async () => {
    const all = JSON.stringify(sealed(await snapshot()));
    const rows = JSON.stringify((await withClient((c) => c.query("SELECT * FROM sources"))).rows) + JSON.stringify((await withClient((c) => c.query("SELECT * FROM webhook_destinations"))).rows);
    for (const needle of [K1, Buffer.from(K1, "hex").toString("base64"), Buffer.from(K1, "hex").toString("base64url"), SRC_PASSWORD, "CANARY-PATH", "BEGIN CERTIFICATE", "whsec_", "hooks.example.test/in"]) {
      expect(all.includes(needle), "sealed values").toBe(false);
      expect(rows.includes(needle), "rows").toBe(false);
    }
  });
});

describe("old values and the previous key", () => {
  it("a v1. value written by a fixture still opens under its key, for a source and for a destination", async () => {
    const s = await startSvc(K1);
    try {
      await set("sources", "config_ciphertext", seeded.a!, seal1(K1, seeded.a!, SRC_URL));
      const schema = await s.api("GET", `/api/v1/sources/${seeded.a}/schema`);
      expect(schema.status).toBe(200);
      await set("webhook_destinations", "url_ciphertext", seeded.d, seal1(K1, `${seeded.d}:webhook-url`, WH_URL));
      await set("webhook_destinations", "secret_ciphertext", seeded.d, seal1(K1, `${seeded.d}:webhook-secret`, "whsec_" + hexKey()));
      const t = await s.api("POST", `/api/v1/webhooks/${seeded.d}/test`);
      expect(JSON.stringify(t.body)).not.toContain("secret_unreadable");
    } finally {
      await s.stop();
    }
  });

  it.fails("a v1. value sealed under K1 opens when the service runs with SECRET_KEY=K2 and SECRET_KEY_PREVIOUS=K1, and a source registered then starts with v2.", async () => {
    const s = await startSvc(K2, K1);
    try {
      expect((await s.api("GET", `/api/v1/sources/${seeded.a}/schema`)).status).toBe(200);
      const id = (await s.api("POST", "/api/v1/sources", { ...crmBody, key: "crm4", name: "CRM four" })).body.id as string;
      expect(await val("sources", "config_ciphertext", id)).toMatch(V2);
    } finally {
      await s.stop();
    }
  });

  it.fails("a value sealed under K1 and read under K2 with K1 as the previous key opens for the CA certificate too (a TLS source answers)", async () => {
    const s = await startSvc(K2, K1);
    try {
      expect((await s.api("GET", `/api/v1/sources/${seeded.b}/schema`)).status).toBe(200);
    } finally {
      await s.stop();
    }
  });

  it("a v2-shaped value whose kid is that of neither key fails as secret_decrypt_failed, 500 internal_error, and names the source id only", async () => {
    const s = await startSvc(K1);
    try {
      const old = await val("sources", "config_ciphertext", a2);
      const [iv, data] = old.split(".").slice(-2);
      await set("sources", "config_ciphertext", a2, `v2.AAAAAAAA.${iv}.${data}`);
      const before = s.proc.stdout().length;
      const res = await s.api("GET", `/api/v1/sources/${a2}/schema`);
      expect([res.status, (res.body as Any).error]).toEqual([500, "internal_error"]);
      const log = s.proc.stdout().slice(before);
      expect(log).toContain("secret_decrypt_failed");
      expect(log).toContain(a2);
      expect(log).not.toContain(SRC_PASSWORD);
      expect((await s.api("GET", "/api/v1/sources")).status).toBe(200);
    } finally {
      await s.stop();
    }
  });
});
