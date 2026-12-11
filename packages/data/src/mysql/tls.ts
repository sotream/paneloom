import { DataError } from "../errors.js";
import { sslOption, validateCaCertificate, type UrlParts, type UrlProblem } from "../postgres/tls.js";

export { sslOption, validateCaCertificate };

const fail = (problem: UrlProblem | "param" | "database" | "sslmode" | "password", message: string) => new DataError("invalid_config", message, { details: { problem } });

const MODES = new Set(["disable", "no-verify", "verify-full"]);
/** The hosts that are this machine: over them there is no network path on which a server's public key could be substituted. */
export const isLoopbackHost = (host: string): boolean => host === "localhost" || host === "127.0.0.1" || host === "::1";
const hasControl = (s: string) => /[\u0000-\u001F\u007F]/.test(s); // eslint-disable-line no-control-regex

/**
 * The parts of a `mysql://` URL. The adapter never gives the driver a URL string: the driver would apply a query's parameters as options
 * (`flags`, `multipleStatements`, `ssl`, `socketPath`, `infileStreamFactory`, `charset`, `timezone` ...), so the only parameter read is
 * `sslmode` (Paneloom's own words) and any other is `invalid_config`. The scheme is `mysql` only (the flavor is detected, not chosen). A host
 * that is empty or a path, a missing user, a missing database, a percent escape that does not decode and a name with a control character are
 * `invalid_config` before any network access. Only a code is in the error, never a part of the URL.
 */
export function parseMysqlUrl(url: string): UrlParts {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw fail("url", "The url is not a valid URL.");
  }
  if (u.protocol !== "mysql:") throw fail("scheme", "The url must use the mysql scheme.");
  let user: string, password: string, host: string, database: string;
  try {
    user = decodeURIComponent(u.username);
    password = decodeURIComponent(u.password);
    host = decodeURIComponent(u.hostname);
    database = decodeURIComponent(u.pathname.slice(1));
  } catch {
    throw fail("escape", "The url has a character code that is not valid.");
  }
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (host === "" || host.startsWith("/")) throw fail("host", "The url must name a host, not a socket.");
  if (user === "" || user.length > 80 || hasControl(user)) throw fail("user", "The url must name a user.");
  if (database === "" || database.length > 64 || hasControl(database) || database.includes("/")) throw fail("database", "The url must name a database of 1 to 64 characters.");
  if (password === "" || password.length > 1024 || password.includes("\0")) throw fail("password", "The url must carry a password of 1 to 1024 characters.");
  let mode: string | undefined;
  for (const [k, v] of u.searchParams) {
    if (k !== "sslmode" || mode !== undefined) throw fail("param", "The url has a parameter that is not allowed.");
    mode = v;
  }
  if (mode !== undefined && !MODES.has(mode)) throw fail("sslmode", "The sslmode must be disable, no-verify or verify-full.");
  return { host, port: u.port === "" ? 3306 : Number(u.port), user, password, database, sslmode: mode };
}
