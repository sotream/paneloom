import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

const b64 = (b: Buffer): string => b.toString("base64url");
const FAIL = "secret_decrypt_failed";

/** The key that seals new values, and the optional one that only opens old values during a rotation. */
export interface Keyring {
  current: Buffer;
  previous?: Buffer | undefined;
}

/** The ring of a config: the current key, and the previous one when set. */
export const keyringOf = (c: { secretKey: Buffer; secretKeyPrevious?: Buffer | undefined }): Keyring => ({ current: c.secretKey, ...(c.secretKeyPrevious ? { previous: c.secretKeyPrevious } : {}) });

/** The additional data of a source's sealed connection (`config_ciphertext`) or CA certificate (`ca_ciphertext`). */
export const sourceAad = (id: string, field: "config" | "ca" = "config"): string => (field === "ca" ? `${id}:ca` : id);

/** 8 base64url characters naming a key: 6 bytes of an HKDF output with its own context, so it is not a hash of the key. */
export const keyId = (key: Buffer): string => b64(Buffer.from(hkdfSync("sha256", key, Buffer.alloc(0), "paneloom:key-id", 6)));

/** Every new sealed column must be added to SEALED_COLUMNS in rekey.ts, or `rekey` leaves it under the old key. */
/** `v2.<kid>.<iv>.<ciphertext+tag>`, AES-256-GCM under the current key, the row binding as additional authenticated data. */
export function encryptSecret(ring: Keyring, aad: string, plaintext: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", ring.current, iv);
  c.setAAD(Buffer.from(aad, "utf8"));
  const data = Buffer.concat([c.update(plaintext, "utf8"), c.final(), c.getAuthTag()]);
  return `v2.${keyId(ring.current)}.${b64(iv)}.${b64(data)}`;
}

function open(key: Buffer, aad: string, iv: string, data: string): string {
  const raw = Buffer.from(data, "base64url");
  if (raw.length < 16) throw new Error(FAIL);
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  d.setAAD(Buffer.from(aad, "utf8"));
  d.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString("utf8");
}

/** The `kid` of a `v2.` value, or undefined for `v1.` or a malformed text. */
export const storedKeyId = (stored: string): string | undefined => {
  const p = stored.split(".");
  return p[0] === "v2" && p.length === 4 ? p[1] : undefined;
};

/** Throws `secret_decrypt_failed` when no configured key, the aad or the text fits. `v1.` has no id: current key, then previous. `v2.` names its key; an unknown id fails at once. */
export function decryptSecret(ring: Keyring, aad: string, stored: string): string {
  const p = stored.split(".");
  let keys: Buffer[];
  let iv: string | undefined;
  let data: string | undefined;
  if (p[0] === "v1" && p.length === 3) {
    keys = ring.previous ? [ring.current, ring.previous] : [ring.current];
    [, iv, data] = p;
  } else if (p[0] === "v2" && p.length === 4) {
    keys = [ring.current, ...(ring.previous ? [ring.previous] : [])].filter((k) => keyId(k) === p[1]);
    [, , iv, data] = p;
  } else throw new Error(FAIL);
  if (iv === undefined || data === undefined) throw new Error(FAIL);
  for (const k of keys) {
    try {
      return open(k, aad, iv, data);
    } catch {
      /* the next key */
    }
  }
  throw new Error(FAIL);
}

/** Constant-time string comparison. */
export function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}
