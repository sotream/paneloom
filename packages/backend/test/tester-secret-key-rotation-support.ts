import { createCipheriv, randomBytes } from "node:crypto";
import { createFixtures, crmBody, startService, TOKEN, type Service } from "./api-harness.js";
import { makeCert, type TestCert } from "./certs.js";
import { DATABASE_URL, spawnCli, withClient } from "./helpers.js";
import { startPgProxy, type PgProxy } from "./pg-proxy.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;
export { TOKEN, crmBody, createFixtures };

export const SRC_PASSWORD = "reader-test-only";
export const WH_URL = "https://hooks.example.test/in/CANARY-PATH";
/** A random key for this run: never a real credential, never printed. */
export const hexKey = (): string => randomBytes(32).toString("hex");

/** A `v1.<iv>.<data>` value as the first format wrote it (AES-256-GCM, additional data `aad`), made here so the test needs no source code. */
export function seal1(keyHex: string, aad: string, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  c.setAAD(Buffer.from(aad));
  const data = Buffer.concat([c.update(plain, "utf8"), c.final(), c.getAuthTag()]);
  return `v1.${iv.toString("base64url")}.${data.toString("base64url")}`;
}

export const SERVICE_ENV = { WEBHOOK_ALLOWED_HOSTS: "hooks.example.test", SCHEDULER_ENABLED: "false" };
export const startSvc = (key: string, prev?: string, reset = false, extra: Record<string, string | undefined> = {}): Promise<Service> =>
  startService({ ...SERVICE_ENV, SECRET_KEY: key, SECRET_KEY_PREVIOUS: prev, ...extra }, { reset });

export const cliEnv = (key: string, prev?: string, extra: Record<string, string> = {}): Record<string, string> => ({
  DATABASE_URL, AUTH_TOKEN: TOKEN, SECRET_KEY: key, OLLAMA_HOST: "http://127.0.0.1:1", OLLAMA_MODEL: "m", WEBHOOK_ALLOWED_HOSTS: SERVICE_ENV.WEBHOOK_ALLOWED_HOSTS,
  ...(prev ? { SECRET_KEY_PREVIOUS: prev } : {}), ...extra,
});

export interface Ran { code: number | null; out: string; err: string; all: string }
/** Runs `paneloom <args>` to its end (killed after `ms`, then the code is null). */
export async function runCli(args: string[], env: Record<string, string>, ms = 90_000): Promise<Ran> {
  const p = spawnCli(args, env);
  const timer = setTimeout(() => p.child.kill("SIGKILL"), ms);
  const code = await p.exit;
  clearTimeout(timer);
  return { code, out: p.stdout(), err: p.stderr(), all: p.stdout() + p.stderr() };
}

export const rekey = (key: string, prev: string | undefined, ...args: string[]) => runCli(["rekey", ...args], cliEnv(key, prev));

/** Every sealed column of the five, keyed `table.column.id`; a NULL stays null. */
export const snapshot = (): Promise<Record<string, string | null>> =>
  withClient(async (c) => {
    const m: Record<string, string | null> = {};
    for (const r of (await c.query("SELECT id, config_ciphertext, ca_ciphertext FROM sources")).rows) {
      m[`sources.config_ciphertext.${r.id}`] = r.config_ciphertext;
      m[`sources.ca_ciphertext.${r.id}`] = r.ca_ciphertext;
    }
    for (const r of (await c.query("SELECT id, url_ciphertext, secret_ciphertext, previous_secret_ciphertext FROM webhook_destinations")).rows)
      for (const col of ["url_ciphertext", "secret_ciphertext", "previous_secret_ciphertext"]) m[`webhook_destinations.${col}.${r.id}`] = r[col];
    return m;
  });
export const sealed = (m: Record<string, string | null>) => Object.entries(m).filter((e): e is [string, string] => e[1] !== null);
export const kidOf = (v: string): string | undefined => (v.startsWith("v2.") ? v.split(".")[1] : undefined);
/** True when every non-NULL value is `v2.<kid>.…` for one and the same kid; returns that kid, or undefined. */
export function allCurrent(m: Record<string, string | null>): string | undefined {
  const kids = new Set(sealed(m).map(([, v]) => kidOf(v)));
  const [kid] = [...kids];
  return kids.size === 1 && kid !== undefined && /^[A-Za-z0-9_-]{8}$/.test(kid) ? kid : undefined;
}
/** The names of the secrets that appear in `text` (the text itself is never returned). */
export const leaks = (text: string, secrets: Record<string, string>): string[] => Object.entries(secrets).filter(([, v]) => v && text.includes(v)).map(([k]) => k);
/** Sum of the numbers that follow the word `word` in a run's output, and how many times the word is followed by a number. */
export function counts(out: string, word: string): { sum: number; n: number } {
  const all = [...out.matchAll(new RegExp(`${word}\\D{0,4}(\\d+)`, "gi"))].map((m) => Number(m[1]));
  return { sum: all.reduce((a, b) => a + b, 0), n: all.length };
}

export interface Rig { proxy: PgProxy; cert: TestCert; close: () => Promise<void> }
/** The source database and a TLS front for it, so that a source can carry a CA certificate. */
export async function rig(): Promise<Rig> {
  await createFixtures();
  const cert = makeCert("localhost", "DNS:localhost");
  const u = new URL(DATABASE_URL);
  const proxy = await startPgProxy({ host: u.hostname, port: Number(u.port || 5432) }, cert);
  return { proxy, cert, close: () => proxy.close() };
}

export const tlsBody = (r: Rig, name = "TLS") => ({ name, type: "postgres", host: "localhost", port: r.proxy.port, database: "pa_src", user: "pa_reader", password: SRC_PASSWORD, schema: "crm", caCertificate: r.cert.cert });

export interface Seeded { a?: string; b: string; d: string }
/**
 * A fresh store written by a service under `k1`: source B with a CA certificate, destination D (URL, secret, and with `rotate` a previous
 * secret), and with `plain` also source A. The service is stopped before this returns.
 */
export async function seedUnder(r: Rig, k1: string, o: { plain?: boolean; rotate?: boolean } = {}): Promise<Seeded> {
  const s = await startSvc(k1, undefined, true);
  try {
    const a = o.plain ? ((await s.api("POST", "/api/v1/sources", crmBody)).body as Any).id : undefined;
    const bRes = await s.api("POST", "/api/v1/sources", tlsBody(r));
    const dRes = await s.api("POST", "/api/v1/webhooks", { name: "Ops hook", url: WH_URL });
    if (bRes.status !== 201 || dRes.status !== 201) throw new Error(`setup: source ${bRes.status}, destination ${dRes.status}`);
    const d = (dRes.body as Any).id as string;
    if (o.rotate && (await s.api("POST", `/api/v1/webhooks/${d}/rotate`)).status !== 200) throw new Error("setup: rotate");
    return { a, b: (bRes.body as Any).id, d };
  } finally {
    await s.stop();
  }
}

export const auditRows = (like = "Credentials re-encrypted%") =>
  withClient(async (c) => (await c.query("SELECT kind, status, text, actor_id, actor_kind, actor_label, sql, params FROM audit WHERE text LIKE $1 ORDER BY at", [like])).rows as Any[]);
