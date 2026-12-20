import { createCipheriv, randomBytes } from "node:crypto";

/** The writer of the previous release: `v1.<iv>.<data>`, for fixtures that stand for a database made before `v2.`. */
export function sealV1(key: Buffer, aad: string, plaintext: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad, "utf8"));
  const data = Buffer.concat([c.update(plaintext, "utf8"), c.final(), c.getAuthTag()]);
  return `v1.${iv.toString("base64url")}.${data.toString("base64url")}`;
}
