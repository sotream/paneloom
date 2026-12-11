import { DataError, type DataErrorCode } from "../errors.js";
import type { ConnectionReason } from "../postgres/tls.js";

type Raw = { code?: unknown; errno?: unknown; sqlState?: unknown; message?: unknown; fatal?: unknown } | null | undefined;

const NETWORK_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "ETIMEDOUT", "ECONNRESET"]);
const CERTIFICATE_CODES = new Set([
  "DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "CERT_UNTRUSTED", "CERT_REVOKED", "ERR_TLS_CERT_ALTNAME_INVALID",
]);
/** Codes of a connection that is gone (the driver's own and Node's). */
const LOST_CODES = new Set(["PROTOCOL_CONNECTION_LOST", "ECONNRESET", "EPIPE", "ETIMEDOUT", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH"]);
const AUTH_ERRNOS = new Set([1045, 1044, 1130, 1698]);
const PLUGIN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

const errno = (e: Raw): number | undefined => (typeof e?.errno === "number" ? e.errno : undefined);
const codeOf = (e: Raw): string | undefined => (typeof e?.code === "string" ? e.code : undefined);

/** The name of the authentication plugin the driver's text names, kept only when it looks like an identifier; nothing else of the text is read out. */
export function pluginOf(err: unknown): string | undefined {
  const text = String((err as Raw)?.message ?? "");
  // the driver ends the name with a full stop ("... unknown plugin x_plugin. See ...")
  const m = /unknown plugin (\S+?)\.?(?:\s|$)/i.exec(text) ?? /Plugin '([^']{0,100})' is not loaded/i.exec(text);
  return m?.[1] !== undefined && PLUGIN.test(m[1]) ? m[1] : undefined;
}

const CERTIFICATE_TEXT = /self[- ]signed certificate|unable to (verify|get)|certificate (has expired|is not yet valid|chain)|not yet valid|Hostname\/IP does not match|altnames|CERT_|certificate verify failed/i;

/** Why a connection failed, from the driver error's `errno` and `code` and, for the TLS cases that have no code, its text. The text is only read here. */
export function connectionReason(err: unknown): ConnectionReason {
  const e = err as Raw;
  // the driver wraps a TLS failure as HANDSHAKE_SSL_ERROR, with Node's code in `cause` when it keeps one and Node's text otherwise
  const cause = (err as { cause?: unknown } | null)?.cause;
  if (cause !== undefined && cause !== null && cause !== err) {
    const inner = connectionReason(cause);
    if (inner === "certificate_untrusted" || inner === "ssl_failed") return inner;
  }
  if (codeOf(e) === "HANDSHAKE_SSL_ERROR") return CERTIFICATE_TEXT.test(String(e?.message ?? "")) ? "certificate_untrusted" : "ssl_failed";
  const n = errno(e);
  const code = codeOf(e);
  if (n === 1524 || n === 1251 || code === "AUTH_SWITCH_PLUGIN_ERROR" || code === "ER_PLUGIN_IS_NOT_LOADED" || code === "ER_NOT_SUPPORTED_AUTH_MODE") return "auth_unsupported";
  if (n !== undefined && AUTH_ERRNOS.has(n)) return "auth_failed";
  if (n === 1049) return "database_missing";
  if (n === 3159) return "ssl_required";
  if (code === "PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED") return "ssl_required";
  if (code === "HANDSHAKE_NO_SSL_SUPPORT") return "ssl_unsupported";
  if (code !== undefined) {
    if (CERTIFICATE_CODES.has(code)) return "certificate_untrusted";
    if (/^ERR_(SSL|OSSL)_/.test(code) || code === "EPROTO") return "ssl_failed";
    if (NETWORK_CODES.has(code)) return "host_unreachable";
    if (code === "ER_ACCESS_DENIED_ERROR" || code === "ER_DBACCESS_DENIED_ERROR" || code === "ER_HOST_NOT_PRIVILEGED" || code === "ER_ACCESS_DENIED_NO_PASSWORD_ERROR") return "auth_failed";
    if (code === "ER_BAD_DB_ERROR") return "database_missing";
    if (code === "ER_SECURE_TRANSPORT_REQUIRED") return "ssl_required";
  }
  const text = String(e?.message ?? "");
  if (/SSL routines|ssl\/tls alert|tlsv1 alert|ssl3_|wrong version number/i.test(text)) return "ssl_failed";
  return "other";
}

const sqlStateOf = (e: Raw): { sqlState?: string } => (typeof e?.sqlState === "string" && /^[0-9A-Z]{5}$/.test(e.sqlState) ? { sqlState: e.sqlState } : {});

function failed(err: unknown, message = "The data source connection failed."): DataError {
  const details: Record<string, string> = { reason: connectionReason(err) };
  if (details["reason"] === "auth_unsupported") {
    const plugin = pluginOf(err);
    if (plugin !== undefined) details["plugin"] = plugin;
  }
  return new DataError("connection_failed", message, { details });
}

/**
 * A driver error as a `DataError`: the code and the SQLSTATE, a fixed message, never the driver's text. With `fallback` `connection_failed`
 * (a call that connects) every error is a failed connection with its reason; otherwise `aborted` says whether the caller's abort signal fired
 * (error 1317 is then `cancelled`, else `timeout`).
 */
export function mapMysqlError(err: unknown, fallback: DataErrorCode = "execution_failed", aborted = false): DataError {
  if (err instanceof DataError) return err;
  if (fallback === "connection_failed") return failed(err);
  const e = err as Raw;
  const n = errno(e);
  const state = sqlStateOf(e);
  switch (n) {
    case 1792: case 1290:
      return new DataError("read_only_violation", "The statement would write in a read-only transaction.", state);
    case 1142: case 1143: case 1044: case 1370:
      return new DataError("permission_denied", "The account has no permission for this.", state);
    case 3024: case 1969: case 1205:
      return new DataError("timeout", "The query was cancelled.", state);
    case 1317:
      return aborted ? new DataError("cancelled", "The query was cancelled.", state) : new DataError("timeout", "The query was cancelled.", state);
    case 2013: case 1927: case 1053:
      return failed(err);
  }
  const code = codeOf(e);
  if (n === undefined && ((code !== undefined && LOST_CODES.has(code)) || e?.fatal === true)) return failed(err);
  return new DataError(fallback, "The data source rejected the statement.", state);
}
