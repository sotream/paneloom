import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, sameSecret } from "../src/crypto.js";

const key = Buffer.alloc(32, 7);

describe("secrets", () => {
  it("round-trips and uses a random iv", () => {
    const a = encryptSecret(key, "row-1", "postgres://u:p@h/db");
    const b = encryptSecret(key, "row-1", "postgres://u:p@h/db");
    expect(a).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(a).not.toBe(b);
    expect(decryptSecret(key, "row-1", a)).toBe("postgres://u:p@h/db");
    expect(a).not.toContain("postgres");
  });

  it("is bound to its row, its key and its bytes", () => {
    const a = encryptSecret(key, "row-1", "secret");
    expect(() => decryptSecret(key, "row-2", a)).toThrow("secret_decrypt_failed");
    expect(() => decryptSecret(Buffer.alloc(32, 8), "row-1", a)).toThrow();
    const [v, iv, data] = a.split(".");
    const flipped = `${v}.${iv}.${(data![0] === "A" ? "B" : "A") + data!.slice(1)}`;
    expect(() => decryptSecret(key, "row-1", flipped)).toThrow();
    for (const bad of ["", "v2.a.b", "v1.a", "v1.a.b.c", "v1..", "v1.AAAA.AA"]) expect(() => decryptSecret(key, "row-1", bad), bad).toThrow();
  });

  it("a CA certificate is sealed with the additional data <id>:ca: it opens with that and not with the bare id, and the URL does not open with it", () => {
    const ca = encryptSecret(key, "row-1:ca", "-----BEGIN CERTIFICATE-----");
    expect(decryptSecret(key, "row-1:ca", ca)).toBe("-----BEGIN CERTIFICATE-----");
    expect(() => decryptSecret(key, "row-1", ca)).toThrow("secret_decrypt_failed");
    expect(() => decryptSecret(key, "row-2:ca", ca)).toThrow();
    expect(() => decryptSecret(key, "row-1:ca", encryptSecret(key, "row-1", "postgres://u:p@h/db"))).toThrow();
    expect(ca).not.toContain("BEGIN");
  });

  it("compares secrets", () => {
    expect(sameSecret("abc", "abc")).toBe(true);
    expect(sameSecret("abc", "abd")).toBe(false);
    expect(sameSecret("abc", "abcd")).toBe(false);
  });
});
