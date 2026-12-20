import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { decryptSecret, type Keyring } from "../crypto.js";

/** `whsec_` and 43 base64url characters (32 random bytes). */
export const generateSecret = (): string => `whsec_${randomBytes(32).toString("base64url")}`;

export type SealedField = "webhook-url" | "webhook-secret" | "webhook-secret-prev";
/** The additional data that binds a ciphertext to its row and column. */
export const webhookAad = (id: string, field: SealedField): string => `${id}:${field}`;

/** The plaintext, or the delivery class `secret_unreadable` (another SECRET_KEY, a moved ciphertext). */
export function unseal(key: Keyring, id: string, field: SealedField, stored: string): { ok: true; value: string } | { ok: false; class: "secret_unreadable" } {
  try {
    return { ok: true, value: decryptSecret(key, webhookAad(id, field), stored) };
  } catch {
    return { ok: false, class: "secret_unreadable" };
  }
}

/** HMAC-SHA256 hex over `<timestamp>.<delivery id>.<raw body bytes>`, keyed with the secret text. */
export function signature(secret: string, timestamp: string, deliveryId: string, body: Buffer | string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${deliveryId}.`).update(body).digest("hex");
}

/** The secrets that sign now: the current one and, for 24 hours after a rotation, the previous one. */
export function liveSecrets(current: string, previous: string | undefined, previousUntil: Date | undefined, now: Date): string[] {
  return previous !== undefined && previousUntil !== undefined && now < previousUntil ? [current, previous] : [current];
}

export type WebhookHeaderInput = { deliveryId: string; secrets: readonly string[]; body: Buffer | string; version: string; now: Date };

/** The request headers; the timestamp is taken at this attempt, the id and body stay the same on a retry. */
export function webhookHeaders(i: WebhookHeaderInput): Record<string, string> {
  const ts = String(Math.floor(i.now.getTime() / 1000));
  return {
    "Content-Type": "application/json",
    "User-Agent": `Paneloom/${i.version}`,
    "X-Paneloom-Delivery": i.deliveryId,
    "X-Paneloom-Timestamp": ts,
    "X-Paneloom-Signature": i.secrets.map((s) => `v1=${signature(s, ts, i.deliveryId, i.body)}`).join(" "),
  };
}

/** What a receiver does: constant-time check of every `v1=` value against its secrets; optional replay window. */
export function verifySignature(o: {
  secrets: readonly string[]; header: string; timestamp: string; deliveryId: string; body: Buffer | string; now?: Date; toleranceSeconds?: number;
}): boolean {
  if (o.now !== undefined && Math.abs(o.now.getTime() / 1000 - Number(o.timestamp)) > (o.toleranceSeconds ?? 300)) return false;
  const given = o.header.split(" ").filter((p) => /^v1=[0-9a-f]{64}$/.test(p)).map((p) => Buffer.from(p.slice(3), "hex"));
  let ok = false;
  for (const s of o.secrets) {
    const want = Buffer.from(signature(s, o.timestamp, o.deliveryId, o.body), "hex");
    for (const g of given) if (timingSafeEqual(g, want)) ok = true;
  }
  return ok;
}
