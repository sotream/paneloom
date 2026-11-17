import { X509Certificate } from "node:crypto";
import { DataError } from "../errors.js";

/** The ten reasons a connection fails (`details.reason` of the `DataError`); `auth_unsupported` is produced only by the MySQL adapter. The same list is in `sources-api` and the app. */
export const connectionReasons = [
  "host_unreachable",
  "auth_failed",
  "database_missing",
  "schema_missing",
  "ssl_required",
  "ssl_unsupported",
  "certificate_untrusted",
  "ssl_failed",
  "auth_unsupported",
  "other",
] as const;
export type ConnectionReason = (typeof connectionReasons)[number];

export const MAX_CA_CHARS = 524_288;
export const MAX_CA_CERTS = 256;
/** The sentences of a refused CA certificate: fixed, with no part of the value. */
export const CA_MESSAGES = {
  shape: "The CA certificate must be one or more PEM certificates (-----BEGIN CERTIFICATE-----) and nothing else.",
  size: "The CA certificate is larger than 512 KB.",
  count: "Send at most 256 certificates.",
  read: "One of the certificates could not be read.",
} as const;

const BEGIN = "-----BEGIN CERTIFICATE-----";
const END = "-----END CERTIFICATE-----";
const BASE64_BODY = /^[A-Za-z0-9+/=\s]*$/;

/**
 * Checks a CA certificate and returns its normal form (each certificate as Node prints it, joined by one newline, one final
 * newline). One to 256 PEM `CERTIFICATE` blocks and nothing else. The checks run in the order size, structure, count, reading,
 * so a hostile value is refused before anything is parsed. Every error is a fixed sentence.
 */
export function validateCaCertificate(pem: unknown): string {
  const bad = (m: string) => new DataError("invalid_config", m);
  if (typeof pem !== "string") throw bad(CA_MESSAGES.shape);
  if (pem.length > MAX_CA_CHARS) throw bad(CA_MESSAGES.size);
  const blocks: string[] = [];
  let rest = pem.replace(/\r\n/g, "\n").trim();
  while (rest !== "") {
    const end = rest.indexOf(END);
    if (!rest.startsWith(BEGIN) || end < 0) throw bad(CA_MESSAGES.shape);
    const body = rest.slice(BEGIN.length, end);
    if (!BASE64_BODY.test(body)) throw bad(CA_MESSAGES.shape);
    blocks.push(`${BEGIN}${body}${END}`);
    rest = rest.slice(end + END.length).trimStart();
  }
  if (blocks.length === 0) throw bad(CA_MESSAGES.shape);
  if (blocks.length > MAX_CA_CERTS) throw bad(CA_MESSAGES.count);
  const out: string[] = [];
  for (const b of blocks) {
    try {
      out.push(new X509Certificate(b).toString().trim());
    } catch {
      throw bad(CA_MESSAGES.read);
    }
  }
  return `${out.join("\n")}\n`;
}

export type UrlParts = { host: string; port: number; user: string; password: string; database: string; sslmode: string | undefined };

/** Why a stored or sent URL cannot be read; only a code, never a part of the URL. */
export type UrlProblem = "url" | "scheme" | "escape" | "host" | "user";

const fail = (problem: UrlProblem, message: string) => new DataError("invalid_config", message, { details: { problem } });

/**
 * The parts of a connection URL, read the way the adapter uses them: user and password with `decodeURIComponent`, the database with
 * `decodeURI` (a `pg-connection-string` rule, so a URL written for the driver reads the same), the host without brackets. Nothing else
 * of the query is read. A percent escape that does not decode, a host that is empty or a path (a Unix socket) and a missing user are
 * `invalid_config` before any network access. An empty password is `""`. The same function is used by the backend to check a URL.
 */
export function parseUrlParts(url: string): UrlParts {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw fail("url", "The url is not a valid URL.");
  }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") throw fail("scheme", "The url must use the postgres or postgresql scheme.");
  let user: string, password: string, host: string, database: string;
  try {
    user = decodeURIComponent(u.username);
    password = decodeURIComponent(u.password);
    host = decodeURIComponent(u.hostname);
    database = decodeURI(u.pathname.slice(1));
  } catch {
    throw fail("escape", "The url has a character code that is not valid.");
  }
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (host === "" || host.startsWith("/")) throw fail("host", "The url must name a host, not a socket.");
  if (user === "") throw fail("user", "The url must name a user.");
  const mode = u.searchParams.get("sslmode") ?? "";
  return { host, port: u.port === "" ? 5432 : Number(u.port), user, password, database: database === "" ? user : database, sslmode: mode === "" ? undefined : mode };
}

/** The `sslmode` of a URL as the adapter reads it (`undefined` when there is none). Throws like `parseUrlParts`. */
export const urlSslMode = (url: string): string | undefined => parseUrlParts(url).sslmode;

/** `pg` 8's `ssl` option for a `sslmode`. Stored values of earlier versions (`require`, `prefer`, `verify-ca`) verify; so does any value this does not know. */
export function sslOption(sslmode: string | undefined, ca?: string): false | { rejectUnauthorized: boolean; ca?: string } {
  if (sslmode === undefined || sslmode === "disable") {
    if (ca !== undefined) throw new DataError("invalid_config", "A CA certificate is used only with the verify-full SSL mode.");
    return false;
  }
  if (sslmode === "no-verify") {
    if (ca !== undefined) throw new DataError("invalid_config", "A CA certificate is used only with the verify-full SSL mode.");
    return { rejectUnauthorized: false };
  }
  return ca === undefined ? { rejectUnauthorized: true } : { rejectUnauthorized: true, ca };
}
