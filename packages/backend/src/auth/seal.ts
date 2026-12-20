import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

/** The purpose "key-id" is reserved: crypto.ts uses the HKDF info "paneloom:key-id" for the kid.
 * A key for one purpose, derived from the current SECRET_KEY only (never SECRET_KEY_PREVIOUS: a rotation must end sessions sealed with a leaked key), so the session cookie key is not the credential key. */
export const deriveKey = (secretKey: Buffer, purpose: string): Buffer =>
  Buffer.from(hkdfSync("sha256", secretKey, Buffer.alloc(0), `paneloom:${purpose}`, 32));

/** `s1.<iv>.<ciphertext+tag>`, AES-256-GCM; the purpose is authenticated, so a login cookie is not a session. */
export function seal(key: Buffer, purpose: string, value: unknown): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(purpose));
  const data = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final(), c.getAuthTag()]);
  return `s1.${iv.toString("base64url")}.${data.toString("base64url")}`;
}

/** The value, or undefined for anything that was not sealed with this key and purpose. */
export function unseal<T>(key: Buffer, purpose: string, text: string): T | undefined {
  const [version, iv, data, extra] = text.split(".");
  if (version !== "s1" || iv === undefined || data === undefined || extra !== undefined) return undefined;
  const raw = Buffer.from(data, "base64url");
  if (raw.length < 17) return undefined;
  try {
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    d.setAAD(Buffer.from(purpose));
    d.setAuthTag(raw.subarray(raw.length - 16));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString("utf8")) as T;
  } catch {
    return undefined;
  }
}

export const hmac = (key: Buffer, text: string): string => createHmac("sha256", key).update(text).digest("base64url");

export function sameText(a: string, b: string): boolean {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

export const sha256hex = (text: string): string => createHash("sha256").update(text).digest("hex");

/** The cookies of a request as name and value pairs. */
export function parseCookies(header: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    if (!out.has(name)) out.set(name, part.slice(i + 1).trim());
  }
  return out;
}

export function cookie(name: string, value: string, opts: { maxAge: number; path: string; secure: boolean }): string {
  return `${name}=${value}; Max-Age=${opts.maxAge}; Path=${opts.path}; HttpOnly; SameSite=Lax${opts.secure ? "; Secure" : ""}`;
}
