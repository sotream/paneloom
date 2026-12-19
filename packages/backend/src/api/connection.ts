import { lookup } from "node:dns/promises";
import net from "node:net";
import { DataError, parseMysqlUrl, parseUrlParts, urlSslMode, validateCaCertificate } from "@paneloom/data";
import { sourceHostNarrowed, sourceHostRefused, type Networks } from "../notify/address.js";
import { ApiError, bodyObject, invalid, type Issue } from "./util.js";

export const SSL_MODES = ["verify-full", "no-verify", "disable"] as const;
export type SslMode = (typeof SSL_MODES)[number];
/** The source types that connect with a URL: `postgres`, and `mysql` for MySQL and MariaDB. */
export type SourceType = "postgres" | "mysql";

const FIELDS = ["host", "port", "database", "user", "password", "sslmode"] as const;
const COMMON = ["type", "schema", "caCertificate"] as const;
const REGISTER_KEYS = ["key", "name", "currency", "url", ...FIELDS, ...COMMON];
const TEST_KEYS = ["url", ...FIELDS, ...COMMON];

/** What the connection part of a request gives the routes: the URL to connect with (the resolved mode in it), its CA certificate and schema. Never logged. */
export type Connection = { url: string; ca?: string; schema: string };

/** The host of a stored or built source URL, without the brackets of an IPv6 address; undefined when the URL does not parse. */
export function hostOfUrl(type: SourceType, url: string): string | undefined {
  try {
    return (type === "mysql" ? parseMysqlUrl : parseUrlParts)(url).host.replace(/^\[|\]$/g, "");
  } catch {
    return undefined;
  }
}

/** The most a name lookup of the host check may take (seconds of the 20-second test deadline are not spent on DNS). */
const LOOKUP_TIMEOUT_MS = 5000;

/**
 * Refuses (`422 source_host_blocked`, one fixed message, no host) a source host whose literal or resolved address is a metadata, link-local, unspecified, multicast or reserved one,
 * or, when `SOURCE_ALLOWED_NETWORKS` is set, lies outside it. A name that does not resolve passes: the connection fails on its own. Run before any connection to the host.
 * ponytail: the driver resolves again when it connects, so a rebinding between this check and the connect is not caught; SOURCE_ALLOWED_NETWORKS and network policy at the database are the answer.
 */
export async function assertSourceHost(
  host: string | undefined,
  networks: Networks | undefined,
  resolve: (name: string) => Promise<string[]> = async (name) => (await lookup(name, { all: true })).map((a) => a.address),
  timeoutMs: number = LOOKUP_TIMEOUT_MS,
): Promise<void> {
  if (host === undefined) return;
  const blocked = () => new ApiError(422, "source_host_blocked", "This host cannot be used as a source.");
  let addresses: string[];
  let timer: NodeJS.Timeout | undefined;
  try {
    // a lookup that fails or takes longer than `timeoutMs` counts as no answer
    addresses = await Promise.race([resolve(host.replace(/^\[|\]$/g, "")), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), timeoutMs); })]);
  } catch {
    addresses = [];
  } finally {
    clearTimeout(timer);
  }
  // with SOURCE_ALLOWED_NETWORKS every resolved address must lie in an entry, so no address is a refusal; without it a name that does not resolve passes and the connection fails on its own
  if (addresses.length === 0) {
    if (networks !== undefined) throw blocked();
    return;
  }
  if (addresses.some((a) => sourceHostRefused(a) || !sourceHostNarrowed(a, networks))) throw blocked();
}

/** What differs between the types in the field and URL forms: the default port, the limits of the names, the URL scheme the stored URL has. */
const PROFILE = {
  postgres: { port: 5432, database: 63, user: 63 },
  mysql: { port: 3306, database: 64, user: 80 },
} as const;

const BAD = {
  both: "Send either url or the separate fields, not both.",
  neither: "Send url, or host, database, user and password.",
  testUrl: "Send the separate fields here: host, database, user and password.",
  url: "Must be a postgres:// or postgresql:// URL.",
  urlMysql: "Must be a mysql:// URL.",
  noDatabase: "The URL must name a database.",
  mysqlQuery: "The URL can have only sslmode in its query.",
  noSchema: "A MySQL or MariaDB source has no schema: the database is its schema.",
  type: 'Must be "postgres" or "mysql".',
  host: "Must be a host name or an IP address, without a scheme, a port or a path.",
  port: "Must be an integer from 1 to 65535.",
  database: "Must be 1 to 63 characters, without control characters or any of / ? # ; : @ & = + $ , and not . or ..",
  user: "Must be 1 to 63 characters without control characters.",
  databaseMysql: "Must be 1 to 64 characters, without control characters or any of / ? # ; : @ & = + $ , and not . or ..",
  userMysql: "Must be 1 to 80 characters without control characters.",
  password: "Must be 1 to 1024 characters and cannot contain a NUL character.",
  schema: "Must be a string of 1 to 63 characters.",
  sslmode: "Use verify-full, no-verify or disable.",
  urlMode: "The sslmode of the URL must be verify-full, no-verify or disable.",
  caMode: "A CA certificate is used only with Verify full.",
  userinfo: "The URL must include a user and a password.",
  socket: "The URL host must be a host name or an IP address, not a socket path.",
  query: "The URL cannot name a host or certificate files in its query. Send a CA certificate as caCertificate.",
  twoModes: "The URL has more than one sslmode.",
  fragment: "The URL cannot have a # fragment.",
  escape: "The URL has a character code that is not valid.",
  completed: "The URL could not be completed with an SSL mode. Check it.",
  assembled: "The connection details could not be assembled. Check them.",
} as const;

// eslint-disable-next-line no-control-regex
const CONTROL = new RegExp("[\\u0000-\\u001F\\u007F]");
const LABEL = /^(?!-)[A-Za-z0-9_-]{1,63}(?<!-)$/;
const LOCAL = new Set(["localhost", "127.0.0.1", "::1"]);

/** A DNS name, an IPv4 address or an IPv6 address (with or without brackets, no zone id). A name whose last label is all digits is refused: the URL parser would read it as an IPv4 address. */
export function validHost(h: unknown): h is string {
  if (typeof h !== "string" || h.length < 1 || h.length > 253) return false;
  if (h.startsWith("[")) return h.endsWith("]") && !h.includes("%") && net.isIPv6(h.slice(1, -1));
  if (net.isIPv4(h)) return true;
  if (net.isIPv6(h)) return !h.includes("%");
  const labels = (h.endsWith(".") ? h.slice(0, -1) : h).split(".");
  return labels.every((l) => LABEL.test(l)) && !/^[0-9]+$/.test(labels[labels.length - 1]!);
}

/**
 * The SSL mode a connection uses: an explicit mode wins; otherwise a CA certificate means `verify-full`; otherwise `disable` for the three names of
 * this machine (`localhost`, `127.0.0.1`, `::1`; one pair of brackets and one trailing dot removed, lower case) and `verify-full` for everything else.
 */
export function resolveSslMode(host: string, sslmode: SslMode | undefined, hasCa: boolean): SslMode {
  if (sslmode !== undefined) return sslmode;
  if (hasCa) return "verify-full";
  let h = host.toLowerCase();
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  if (h.endsWith(".")) h = h.slice(0, -1);
  return LOCAL.has(h) ? "disable" : "verify-full";
}

const encodable = (s: string): boolean => {
  try {
    encodeURIComponent(s);
    return true;
  } catch {
    return false; // a lone surrogate
  }
};

export type Fields = { host: string; port: number; database: string; user: string; password: string };

/** `postgresql://user:$password@host:port/database?sslmode=mode` (`mysql://` for a MySQL or MariaDB source), composed (the `URL` setters leave a literal `%` alone), the IPv6 host in brackets. */
export function buildUrl(f: Fields, mode: SslMode, type: SourceType = "postgres"): string {
  const host = net.isIPv6(f.host) ? `[${f.host}]` : f.host;
  return `${type === "mysql" ? "mysql" : "postgresql"}://${encodeURIComponent(f.user)}:${encodeURIComponent(f.password)}@${host}:${f.port}/${encodeURIComponent(f.database)}?sslmode=${mode}`;
}

/** The mode written into the URL when it has none, with the rest of the string as it was written (re-serialising changes percent-encoding). */
export function completeUrl(url: string, mode: SslMode, read: (u: string) => string | undefined = urlSslMode): string {
  const sep = !url.includes("?") ? "?" : url.endsWith("?") || url.endsWith("&") ? "" : "&";
  const done = `${url}${sep}sslmode=${mode}`;
  let found: string | undefined;
  try {
    found = read(done);
  } catch {
    found = undefined;
  }
  if (found !== mode) throw invalid([{ path: "/url", message: BAD.completed }]);
  return done;
}

/** The first thing wrong with a URL of the URL form, as a fixed sentence (never a part of the URL), or undefined. */
export function urlProblem(url: unknown): string | undefined {
  if (typeof url !== "string") return BAD.url;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return BAD.url;
  }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") return BAD.url;
  if (url.includes("#")) return BAD.fragment;
  let parts: ReturnType<typeof parseUrlParts>;
  try {
    parts = parseUrlParts(url);
  } catch (err) {
    const p = err instanceof DataError ? err.details?.["problem"] : undefined;
    if (p === "escape") return BAD.escape;
    if (p === "user") return BAD.userinfo;
    return BAD.socket;
  }
  if (!validHost(net.isIPv6(parts.host) ? `[${parts.host}]` : parts.host)) return BAD.socket;
  if (parts.user === "" || parts.password === "") return BAD.userinfo;
  for (const k of ["host", "hostaddr", "sslrootcert", "sslcert", "sslkey", "sslcrl"]) if (u.searchParams.has(k)) return BAD.query;
  const modes = u.searchParams.getAll("sslmode");
  if (modes.length > 1) return BAD.twoModes;
  if (modes.length === 1 && !(SSL_MODES as readonly string[]).includes(modes[0]!)) return BAD.urlMode;
  return undefined;
}

/** The first thing wrong with a `mysql://` URL, as a fixed sentence (never a part of the URL), or undefined. The adapter reads only `sslmode` of its query. */
export function mysqlUrlProblem(url: unknown): string | undefined {
  if (typeof url !== "string") return BAD.urlMysql;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return BAD.urlMysql;
  }
  if (u.protocol !== "mysql:") return BAD.urlMysql;
  if (url.includes("#")) return BAD.fragment;
  if (u.searchParams.getAll("sslmode").length > 1) return BAD.twoModes;
  let parts: ReturnType<typeof parseMysqlUrl>;
  try {
    parts = parseMysqlUrl(url);
  } catch (err) {
    const p = err instanceof DataError ? err.details?.["problem"] : undefined;
    if (p === "escape") return BAD.escape;
    if (p === "user" || p === "password") return BAD.userinfo;
    if (p === "database") return BAD.noDatabase;
    if (p === "param") return BAD.mysqlQuery;
    if (p === "sslmode") return BAD.urlMode;
    if (p === "host") return BAD.socket;
    return BAD.urlMysql;
  }
  if (!validHost(net.isIPv6(parts.host) ? `[${parts.host}]` : parts.host)) return BAD.socket;
  return undefined;
}

function readCa(value: unknown, mode: SslMode | undefined, issues: Issue[]): string | undefined {
  if (value === undefined) return undefined;
  try {
    const pem = validateCaCertificate(value);
    if (mode === "disable" || mode === "no-verify") {
      issues.push({ path: "/caCertificate", message: BAD.caMode });
      return undefined;
    }
    return pem;
  } catch (err) {
    issues.push({ path: "/caCertificate", message: err instanceof DataError ? err.message : BAD.assembled });
    return undefined;
  }
}

/**
 * The connection part of a request body: the URL form (`url`) or the field form (`host`, `database`, `user`, `password`, `port?`, `sslmode?`), exactly one,
 * and `schema?` (PostgreSQL only: a MySQL or MariaDB source has none, its database is its schema) and `caCertificate?` in both. `type` is `postgres` or `mysql`
 * (a test with no `type` is `postgres`). `POST /sources/test` takes the field form only. Every message is a fixed sentence that holds no value.
 * `common` checks the keys that belong to the route alone (`name`, `key`, `currency`), so one answer lists every issue.
 */
export function readConnection(
  rawBody: unknown,
  route: "register" | "test",
  common?: (body: Record<string, unknown>, issues: Issue[]) => void,
): { body: Record<string, unknown>; connection: Connection; mode: SslMode; type: SourceType; host: string | undefined } {
  const body = bodyObject(rawBody, route === "register" ? REGISTER_KEYS : TEST_KEYS, []);
  const issues: Issue[] = [];
  const sent = FIELDS.filter((k) => body[k] !== undefined);
  const hasUrl = body["url"] !== undefined;
  if (route === "test" && hasUrl) throw invalid([{ path: "/url", message: BAD.testUrl }]);
  if (hasUrl && sent.length > 0) throw invalid([{ path: "/url", message: BAD.both }, ...sent.map((k) => ({ path: `/${k}`, message: BAD.both }))]);
  if (!hasUrl && sent.length === 0) throw invalid([{ path: "/url", message: BAD.neither }]);

  const asked = body["type"];
  const type: SourceType = asked === "mysql" ? "mysql" : "postgres";
  if (asked === undefined ? route === "register" : asked !== "postgres" && asked !== "mysql")
    issues.push({ path: "/type", message: asked === undefined ? "Required." : BAD.type });
  const profile = PROFILE[type];
  const my = type === "mysql";

  let schema = "public";
  if (body["schema"] !== undefined) {
    const s = body["schema"];
    if (my) issues.push({ path: "/schema", message: BAD.noSchema });
    else if (typeof s !== "string" || s.length < 1 || s.length > 63 || s.includes("\0")) issues.push({ path: "/schema", message: BAD.schema });
    else schema = s;
  }
  common?.(body, issues);

  let url: string;
  let mode: SslMode;
  let ca: string | undefined;
  if (hasUrl) {
    const problem = my ? mysqlUrlProblem(body["url"]) : urlProblem(body["url"]);
    if (problem) issues.push({ path: "/url", message: problem });
    const given = typeof body["url"] === "string" ? body["url"] : "";
    const explicit = problem === undefined ? (new URL(given).searchParams.get("sslmode") as SslMode | null) : null;
    ca = readCa(body["caCertificate"], explicit ?? undefined, issues);
    if (issues.length > 0) throw invalid(issues);
    const parse = my ? parseMysqlUrl : parseUrlParts;
    mode = resolveSslMode(parse(given).host, explicit ?? undefined, ca !== undefined);
    url = explicit === null ? completeUrl(given, mode, my ? (u) => parseMysqlUrl(u).sslmode : urlSslMode) : given;
    if (my) schema = parseMysqlUrl(url).database;
  } else {
    for (const k of ["host", "database", "user", "password"] as const) if (body[k] === undefined) issues.push({ path: `/${k}`, message: "Required." });
    const { host, port, database, user, password } = body;
    if (host !== undefined && !validHost(host)) issues.push({ path: "/host", message: BAD.host });
    if (port !== undefined && !(typeof port === "number" && Number.isInteger(port) && port >= 1 && port <= 65535)) issues.push({ path: "/port", message: BAD.port });
    if (database !== undefined && !(typeof database === "string" && database.length >= 1 && database.length <= profile.database && !CONTROL.test(database) && !/[/?#;:@&=+$,]/.test(database) && database !== "." && database !== ".." && encodable(database)))
      issues.push({ path: "/database", message: my ? BAD.databaseMysql : BAD.database });
    if (user !== undefined && !(typeof user === "string" && user.length >= 1 && user.length <= profile.user && !CONTROL.test(user) && encodable(user))) issues.push({ path: "/user", message: my ? BAD.userMysql : BAD.user });
    if (password !== undefined && !(typeof password === "string" && password.length >= 1 && password.length <= 1024 && !password.includes("\0") && encodable(password)))
      issues.push({ path: "/password", message: BAD.password });
    const explicit = body["sslmode"];
    if (explicit !== undefined && !(SSL_MODES as readonly unknown[]).includes(explicit)) issues.push({ path: "/sslmode", message: BAD.sslmode });
    ca = readCa(body["caCertificate"], (SSL_MODES as readonly unknown[]).includes(explicit) ? (explicit as SslMode) : undefined, issues);
    if (issues.length > 0) throw invalid(issues);
    const f = { host: host as string, port: (port as number | undefined) ?? profile.port, database: database as string, user: user as string, password: password as string };
    mode = resolveSslMode(f.host, explicit as SslMode | undefined, ca !== undefined);
    url = buildUrl(f, mode, type);
    if (my) schema = f.database;
    // what the adapter reads back is what was sent
    let back: ReturnType<typeof parseUrlParts> | undefined;
    try {
      back = (my ? parseMysqlUrl : parseUrlParts)(url);
    } catch {
      back = undefined;
    }
    const sameHost = net.isIPv6(f.host.replace(/^\[|\]$/g, "")) || back?.host.toLowerCase() === f.host.toLowerCase();
    if (!back || !sameHost || back.port !== f.port || back.user !== f.user || back.password !== f.password || back.database !== f.database || back.sslmode !== mode)
      throw invalid([{ path: "", message: BAD.assembled }]);
  }
  return { body, connection: { url, schema, ...(ca !== undefined ? { ca } : {}) }, mode, type, host: hostOfUrl(type, url) };
}
