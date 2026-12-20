import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, keyId, sameSecret, storedKeyId } from "../src/crypto.js";
import { sealV1 } from "./seal-v1.js";

const k = randomBytes(32);
const other = randomBytes(32);
const ring = { current: k };

describe("secrets", () => {
  it("round-trips as v2 with the key id and a random iv", () => {
    const a = encryptSecret(ring, "row-1", "postgres://u:p@h/db");
    const b = encryptSecret(ring, "row-1", "postgres://u:p@h/db");
    expect(a).toMatch(/^v2\.[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(a.split(".")[1]).toBe(keyId(k));
    expect(a).not.toBe(b);
    expect(decryptSecret(ring, "row-1", a)).toBe("postgres://u:p@h/db");
    expect(a).not.toContain("postgres");
  });

  it("the key id is stable, differs per key and is not the key", () => {
    expect(keyId(k)).toBe(keyId(Buffer.from(k)));
    expect(keyId(k)).not.toBe(keyId(other));
    expect(k.toString("base64url")).not.toContain(keyId(k));
    expect(storedKeyId(encryptSecret(ring, "r", "x"))).toBe(keyId(k));
    expect(storedKeyId("v1.a.b")).toBeUndefined();
  });

  it("is bound to its row, its key and its bytes", () => {
    const a = encryptSecret(ring, "row-1", "secret");
    expect(() => decryptSecret(ring, "row-2", a)).toThrow("secret_decrypt_failed");
    expect(() => decryptSecret({ current: other }, "row-1", a)).toThrow("secret_decrypt_failed");
    const [v, kid, iv, data] = a.split(".");
    const flipped = `${v}.${kid}.${iv}.${(data![0] === "A" ? "B" : "A") + data!.slice(1)}`;
    expect(() => decryptSecret(ring, "row-1", flipped)).toThrow();
    for (const bad of ["", "v1.a", "v1.a.b.c", "v1..", "v1.AAAA.AA", "v2.a.b", "v2.a.b.c.d", "v3.a.b.c", `v2.${kid}.${iv}.AA`]) expect(() => decryptSecret(ring, "row-1", bad), bad).toThrow();
  });

  it("a v1 value opens forever: with the current key, or the previous one", () => {
    const old = sealV1(k, "row-1", "legacy");
    expect(old.startsWith("v1.")).toBe(true);
    expect(decryptSecret(ring, "row-1", old)).toBe("legacy");
    expect(decryptSecret({ current: other, previous: k }, "row-1", old)).toBe("legacy");
    expect(() => decryptSecret({ current: other }, "row-1", old)).toThrow("secret_decrypt_failed");
  });

  it("a v2 value names its key: the previous key opens it, an unknown id fails", () => {
    const sealed = encryptSecret({ current: other }, "row-1", "value");
    expect(decryptSecret({ current: k, previous: other }, "row-1", sealed)).toBe("value");
    expect(() => decryptSecret(ring, "row-1", sealed)).toThrow("secret_decrypt_failed");
    // a right kid on bytes sealed by another key fails the tag
    const [v, , iv, data] = sealed.split(".");
    expect(() => decryptSecret({ current: k, previous: other }, "row-1", `${v}.${keyId(k)}.${iv}.${data}`)).toThrow("secret_decrypt_failed");
  });

  it("never writes with the previous key", () => {
    expect(encryptSecret({ current: k, previous: other }, "r", "x").split(".")[1]).toBe(keyId(k));
  });

  it("an error holds no key, id or value", () => {
    const sealed = encryptSecret({ current: other }, "row-1", "hunter2-value");
    try {
      decryptSecret(ring, "row-1", sealed);
    } catch (e) {
      expect((e as Error).message).toBe("secret_decrypt_failed");
    }
  });

  it("a CA certificate is sealed with the additional data <id>:ca: it opens with that and not with the bare id, and the URL does not open with it", () => {
    const ca = encryptSecret(ring, "row-1:ca", "-----BEGIN CERTIFICATE-----");
    expect(decryptSecret(ring, "row-1:ca", ca)).toBe("-----BEGIN CERTIFICATE-----");
    expect(() => decryptSecret(ring, "row-1", ca)).toThrow("secret_decrypt_failed");
    expect(() => decryptSecret(ring, "row-2:ca", ca)).toThrow();
    expect(() => decryptSecret(ring, "row-1:ca", encryptSecret(ring, "row-1", "postgres://u:p@h/db"))).toThrow();
    expect(ca).not.toContain("BEGIN");
  });

  it("compares secrets", () => {
    expect(sameSecret("abc", "abc")).toBe(true);
    expect(sameSecret("abc", "abd")).toBe(false);
    expect(sameSecret("abc", "abcd")).toBe(false);
  });
});
