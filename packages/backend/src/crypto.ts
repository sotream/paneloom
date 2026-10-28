import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

const b64 = (b: Buffer): string => b.toString("base64url");

/** `v1.<iv>.<ciphertext+tag>`, AES-256-GCM, the row id as additional authenticated data. */
export function encryptSecret(key: Buffer, aad: string, plaintext: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad, "utf8"));
  const data = Buffer.concat([c.update(plaintext, "utf8"), c.final(), c.getAuthTag()]);
  return `v1.${b64(iv)}.${b64(data)}`;
}

/** Throws when the key, the aad or the text is not the one used to encrypt. */
export function decryptSecret(key: Buffer, aad: string, stored: string): string {
  const [version, iv, data, extra] = stored.split(".");
  if (version !== "v1" || iv === undefined || data === undefined || extra !== undefined) throw new Error("secret_decrypt_failed");
  const raw = Buffer.from(data, "base64url");
  if (raw.length < 16) throw new Error("secret_decrypt_failed");
  try {
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    d.setAAD(Buffer.from(aad, "utf8"));
    d.setAuthTag(raw.subarray(raw.length - 16));
    return Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString("utf8");
  } catch {
    throw new Error("secret_decrypt_failed");
  }
}

/** Constant-time string comparison. */
export function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}
