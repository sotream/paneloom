import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { encryptSecret } from "../src/crypto.js";
import { generateSecret, liveSecrets, signature, unseal, verifySignature, webhookAad, webhookHeaders } from "../src/notify/sign.js";

const body = '{"id":"d1","type":"report"}';
const now = new Date("2026-11-17T10:00:00Z");
const input = (secrets: string[], b = body) => ({ deliveryId: "11111111-1111-4111-8111-111111111111", secrets, body: b, version: "1.2.3", now });

describe("webhook signing", () => {
  it("makes whsec_ and 43 base64url characters", () => {
    const s = generateSecret();
    expect(s).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(generateSecret()).not.toBe(s);
  });

  it("sets the exact headers and a receiver verifies the signature", () => {
    const secret = generateSecret();
    const h = webhookHeaders(input([secret]));
    expect(Object.keys(h).sort()).toEqual(["Content-Type", "User-Agent", "X-Paneloom-Delivery", "X-Paneloom-Signature", "X-Paneloom-Timestamp"]);
    expect(h["Content-Type"]).toBe("application/json");
    expect(h["User-Agent"]).toBe("Paneloom/1.2.3");
    expect(h["X-Paneloom-Timestamp"]).toBe(String(now.getTime() / 1000));
    expect(h["X-Paneloom-Signature"]).toMatch(/^v1=[0-9a-f]{64}$/);
    const v = (over: Partial<Parameters<typeof verifySignature>[0]> = {}) =>
      verifySignature({ secrets: [secret], header: h["X-Paneloom-Signature"]!, timestamp: h["X-Paneloom-Timestamp"]!, deliveryId: h["X-Paneloom-Delivery"]!, body, ...over });
    expect(v()).toBe(true);
    expect(v({ body: body.replace("report", "reporT") })).toBe(false);
    expect(v({ timestamp: String(now.getTime() / 1000 + 1) })).toBe(false);
    expect(v({ deliveryId: "another" })).toBe(false);
    expect(v({ secrets: [generateSecret()] })).toBe(false);
    expect(v({ header: "" })).toBe(false);
    expect(v({ header: "v1=zz" })).toBe(false);
    expect(v({ now, toleranceSeconds: 300 })).toBe(true);
    expect(v({ now: new Date(now.getTime() + 301_000) })).toBe(false);
  });

  it("is HMAC-SHA256 over timestamp.id.body, keyed with the secret text", () => {
    // the RFC 4231-style check of the construction: independent computation with node:crypto
    const expected = createHmac("sha256", "key").update("1700000000.d1.{}").digest("hex");
    expect(signature("key", "1700000000", "d1", "{}")).toBe(expected);
    expect(signature("key", "1700000000", "d1", Buffer.from("{}"))).toBe(expected);
  });

  it("rotation: two signatures, newest first, for 24 hours, then one", () => {
    const [cur, prev] = [generateSecret(), generateSecret()];
    const rotatedAt = new Date("2026-11-17T00:00:00Z");
    const until = new Date(rotatedAt.getTime() + 24 * 3600_000);
    const within = liveSecrets(cur, prev, until, new Date(rotatedAt.getTime() + 3600_000));
    const after = liveSecrets(cur, prev, until, new Date(rotatedAt.getTime() + 25 * 3600_000));
    expect(within).toEqual([cur, prev]);
    expect(after).toEqual([cur]);
    expect(liveSecrets(cur, undefined, undefined, now)).toEqual([cur]);
    const header = webhookHeaders(input(within))["X-Paneloom-Signature"]!;
    const parts = header.split(" ");
    expect(parts).toHaveLength(2);
    const ts = String(now.getTime() / 1000);
    const o = { header, timestamp: ts, deliveryId: input([]).deliveryId, body };
    expect(verifySignature({ ...o, secrets: [cur] })).toBe(true);
    expect(verifySignature({ ...o, secrets: [prev] })).toBe(true);
    expect(parts[0]).toBe(`v1=${signature(cur, ts, o.deliveryId, body)}`);
    expect(webhookHeaders(input(after))["X-Paneloom-Signature"]!.split(" ")).toHaveLength(1);
  });

  it("a retry keeps the id and the body and gets a fresh timestamp and a signature that verifies", () => {
    const secret = generateSecret();
    const a = webhookHeaders(input([secret]));
    const b = webhookHeaders({ ...input([secret]), now: new Date(now.getTime() + 60_000) });
    expect(b["X-Paneloom-Delivery"]).toBe(a["X-Paneloom-Delivery"]);
    expect(b["X-Paneloom-Timestamp"]).not.toBe(a["X-Paneloom-Timestamp"]);
    expect(b["X-Paneloom-Signature"]).not.toBe(a["X-Paneloom-Signature"]);
    expect(verifySignature({ secrets: [secret], header: b["X-Paneloom-Signature"]!, timestamp: b["X-Paneloom-Timestamp"]!, deliveryId: b["X-Paneloom-Delivery"]!, body })).toBe(true);
  });

  it("a ciphertext moved to another row or column is secret_unreadable", () => {
    const key = { current: Buffer.alloc(32, 9) };
    const secret = generateSecret();
    const sealed = encryptSecret(key, webhookAad("A", "webhook-secret"), secret);
    expect(sealed.startsWith("v2.")).toBe(true);
    expect(sealed).not.toContain(secret);
    expect(unseal(key, "A", "webhook-secret", sealed)).toEqual({ ok: true, value: secret });
    expect(unseal(key, "B", "webhook-secret", sealed)).toEqual({ ok: false, class: "secret_unreadable" });
    expect(unseal(key, "A", "webhook-url", sealed)).toEqual({ ok: false, class: "secret_unreadable" });
    expect(unseal({ current: Buffer.alloc(32, 1) }, "A", "webhook-secret", sealed)).toEqual({ ok: false, class: "secret_unreadable" });
    expect(webhookAad("A", "webhook-secret-prev")).toBe("A:webhook-secret-prev");
  });
});
