import { describe, expect, it } from "vitest";
import { DataError, connectionReasons, createMysqlAdapter } from "../src/index.js";
import { connectionReason, mapMysqlError, pluginOf } from "../src/mysql/errors.js";

const e = (errno: number | undefined, code?: string, message = "driver text with host-canary and pw-canary", sqlState?: string) => ({ errno, code, message, sqlState });

describe("connection reasons", () => {
  const rows: [string, unknown][] = [
    ["host_unreachable", e(undefined, "ENOTFOUND")], ["host_unreachable", e(undefined, "EAI_AGAIN")], ["host_unreachable", e(undefined, "ECONNREFUSED")],
    ["host_unreachable", e(undefined, "EHOSTUNREACH")], ["host_unreachable", e(undefined, "ENETUNREACH")], ["host_unreachable", e(undefined, "ETIMEDOUT")], ["host_unreachable", e(undefined, "ECONNRESET")],
    ["auth_failed", e(1045, "ER_ACCESS_DENIED_ERROR")], ["auth_failed", e(1044, "ER_DBACCESS_DENIED_ERROR")], ["auth_failed", e(1130, "ER_HOST_NOT_PRIVILEGED")], ["auth_failed", e(1698, "ER_ACCESS_DENIED_NO_PASSWORD_ERROR")],
    ["database_missing", e(1049, "ER_BAD_DB_ERROR")],
    ["ssl_required", e(3159, "ER_SECURE_TRANSPORT_REQUIRED")],
    ["ssl_required", e(undefined, "PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED")],
    ["ssl_unsupported", e(undefined, "HANDSHAKE_NO_SSL_SUPPORT")],
    ...["DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "CERT_UNTRUSTED", "CERT_REVOKED", "ERR_TLS_CERT_ALTNAME_INVALID"]
      .map((c): [string, unknown] => ["certificate_untrusted", e(undefined, c)]),
    // the driver's wrapper of a TLS failure: Node's text, or Node's code in the cause
    ["certificate_untrusted", e(undefined, "HANDSHAKE_SSL_ERROR", "self-signed certificate")], ["certificate_untrusted", e(undefined, "HANDSHAKE_SSL_ERROR", "self-signed certificate in certificate chain")],
    ["certificate_untrusted", e(undefined, "HANDSHAKE_SSL_ERROR", "Hostname/IP does not match certificate's altnames: x")], ["certificate_untrusted", e(undefined, "HANDSHAKE_SSL_ERROR", "certificate has expired")],
    ["certificate_untrusted", Object.assign(e(undefined, "HANDSHAKE_SSL_ERROR", "wrapped"), { cause: { code: "DEPTH_ZERO_SELF_SIGNED_CERT", message: "x" } })],
    ["ssl_failed", e(undefined, "HANDSHAKE_SSL_ERROR", "unsupported protocol")], ["ssl_failed", Object.assign(e(undefined, "HANDSHAKE_SSL_ERROR", "wrapped"), { cause: { code: "ERR_SSL_WRONG_VERSION_NUMBER" } })],
    ["ssl_failed", e(undefined, "ERR_SSL_WRONG_VERSION_NUMBER")], ["ssl_failed", e(undefined, "ERR_OSSL_X")], ["ssl_failed", e(undefined, "EPROTO")],
    ["ssl_failed", new Error("error:0A00010B:SSL routines::wrong version number")],
    ["auth_unsupported", e(1524, "ER_PLUGIN_IS_NOT_LOADED", "Plugin 'auth_ed25519' is not loaded")], ["auth_unsupported", e(1251, "ER_NOT_SUPPORTED_AUTH_MODE")],
    ["auth_unsupported", e(undefined, "AUTH_SWITCH_PLUGIN_ERROR", "Server requests authentication using unknown plugin client_ed25519")],
    ["other", e(1040, "ER_CON_COUNT_ERROR")], ["other", e(1226, "ER_USER_LIMIT_REACHED")], ["other", e(1129, "ER_HOST_IS_BLOCKED")], ["other", e(9999)], ["other", new Error("boom")], ["other", null], ["other", undefined],
  ];
  it.each(rows)("%s", (reason, err) => {
    expect(connectionReason(err)).toBe(reason);
    const mapped = mapMysqlError(err, "connection_failed");
    expect(mapped.code).toBe("connection_failed");
    expect(mapped.details?.["reason"]).toBe(reason);
  });
  it("every reason the mapping can give is in the list, which has ten", () => {
    expect(connectionReasons).toHaveLength(10);
    for (const [r] of rows) expect(connectionReasons).toContain(r);
  });
  it("the plugin name is kept only when it looks like an identifier", () => {
    expect(mapMysqlError(e(1524, "ER_PLUGIN_IS_NOT_LOADED", "Plugin 'auth_ed25519' is not loaded"), "connection_failed").details).toEqual({ reason: "auth_unsupported", plugin: "auth_ed25519" });
    expect(mapMysqlError(e(undefined, "AUTH_SWITCH_PLUGIN_ERROR", "Server requests authentication using unknown plugin client_ed25519"), "connection_failed").details).toEqual({ reason: "auth_unsupported", plugin: "client_ed25519" });
    expect(mapMysqlError(e(1251, "ER_NOT_SUPPORTED_AUTH_MODE", "Client does not support authentication protocol requested by server"), "connection_failed").details).toEqual({ reason: "auth_unsupported" });
    expect(mapMysqlError(e(undefined, "AUTH_SWITCH_PLUGIN_ERROR", "Server requests authentication using unknown plugin x; DROP"), "connection_failed").details).toEqual({ reason: "auth_unsupported" });
    // the real text of the driver: the name is followed by a full stop
    expect(pluginOf({ message: "Server requests authentication using unknown plugin x_plugin. See TODO: add plugins doco here on how to configure or author authentication plugins." })).toBe("x_plugin");
    expect(pluginOf({ message: "unknown plugin x; DROP" })).toBeUndefined();
    expect(pluginOf({ message: "unknown plugin 1abc" })).toBeUndefined();
    expect(pluginOf({ message: `unknown plugin ${"a".repeat(65)}` })).toBeUndefined();
  });
  it("a plugin is never attached to another reason", () => {
    expect(mapMysqlError(e(1045, "ER_ACCESS_DENIED_ERROR", "unknown plugin abc"), "connection_failed").details).toEqual({ reason: "auth_failed" });
  });
  it("no host, user, password, database or driver text is in the error", () => {
    for (const [, err] of rows) {
      const mapped = mapMysqlError(err, "connection_failed");
      const text = mapped.message + JSON.stringify(mapped) + JSON.stringify(mapped.details);
      for (const canary of ["host-canary", "pw-canary", "user-canary", "db-canary", "mysql://", "driver text"]) expect(text).not.toContain(canary);
    }
  });
});

describe("execution errors", () => {
  it.each([
    [1792, "read_only_violation", "25006"], [1290, "read_only_violation", "HY000"],
    [1142, "permission_denied", "42000"], [1143, "permission_denied", "42000"], [1044, "permission_denied", "42000"], [1370, "permission_denied", "42000"],
    [3024, "timeout", "HY000"], [1969, "timeout", "70100"], [1205, "timeout", "HY000"],
    [1317, "timeout", "70100"],
    [2013, "connection_failed", "HY000"], [1927, "connection_failed", "70100"], [1053, "connection_failed", "08S01"],
    [1064, "execution_failed", "42000"], [1105, "execution_failed", "HY000"],
  ] as const)("%i is %s", (errno, code, sqlState) => {
    const mapped = mapMysqlError(e(errno, undefined, "You have an error in your SQL syntax near 'secret-canary'", sqlState));
    expect(mapped.code).toBe(code);
    if (code !== "connection_failed") expect(mapped.sqlState).toBe(sqlState);
    expect(mapped.message + JSON.stringify(mapped)).not.toMatch(/secret-canary|syntax/);
  });
  it("1317 is cancelled when the abort signal fired", () => {
    expect(mapMysqlError(e(1317, undefined, "x", "70100"), "execution_failed", true).code).toBe("cancelled");
  });
  it("the driver's lost-connection codes and fatal errors are connection_failed", () => {
    expect(mapMysqlError({ code: "PROTOCOL_CONNECTION_LOST", message: "x" }).code).toBe("connection_failed");
    expect(mapMysqlError({ code: "ECONNRESET", message: "x" }).code).toBe("connection_failed");
    expect(mapMysqlError({ fatal: true, message: "x" }).code).toBe("connection_failed");
    expect(mapMysqlError(new Error("x")).code).toBe("execution_failed");
  });
  it("a DataError passes through and a bad SQLSTATE is not kept", () => {
    const d = new DataError("timeout", "t");
    expect(mapMysqlError(d)).toBe(d);
    expect(mapMysqlError(e(1064, undefined, "x", "bad state with text")).sqlState).toBeUndefined();
  });
});

describe("connect refuses what it must before any network access", () => {
  const adapter = createMysqlAdapter();
  const bad: unknown[] = [
    {}, { url: "postgres://u:p@h/db" }, { url: "mariadb://u:p@h/db" }, { url: "mysql://u:p@h" }, { url: "mysql://u@h/db" }, { url: "mysql://u:p@%2Ftmp%2Fm.sock/db" },
    { url: "mysql://u:p@h/db", schema: "other" }, { url: "mysql://u:p@h/db", extra: 1 }, { url: 5 }, null, undefined, [],
    { url: "mysql://u:p@h/db?flags=%2BLOCAL_FILES&multipleStatements=true&ssl=%7B%7D&socketPath=%2Ftmp%2Fm.sock&localInfile=1&charset=latin1&timezone=local" },
    { url: "mysql://u:p@h/db?sslmode=require" }, { url: "mysql://u:p@h/db?sslmode=disable&sslmode=disable" }, { url: "mysql://u:p@h/db?infileStreamFactory=1" },
    { url: "mysql://u:p@h/db", ca: "not a certificate", maxConnections: 4 }, { url: "mysql://u:p@h/db?sslmode=no-verify", ca: "-----BEGIN CERTIFICATE-----\n-----END CERTIFICATE-----" },
    { url: "mysql://u:p@h/db", maxConnections: 0 }, { url: "mysql://u:p@h/db", maxConnections: 101 }, { url: `mysql://u:p@h/${"d".repeat(65)}` }, { url: "mysql://u:p%zz@h/db" },
  ];
  it.each(bad.map((c, i) => [i, c] as const))("%i is invalid_config", async (_i, config) => {
    await expect(adapter.connect(config as never)).rejects.toMatchObject({ code: "invalid_config" });
  });
  it("a subset of the capabilities, and nothing else", () => {
    expect(() => createMysqlAdapter({ capabilities: { aggregations: ["median"], operators: [], buckets: [], features: { ilike: true, percentile: false, windowFunctions: true } } })).toThrow(DataError);
    expect(() => createMysqlAdapter({ capabilities: { aggregations: ["count"], operators: ["eq"], buckets: ["day"], features: { ilike: true, percentile: true, windowFunctions: true } } })).toThrow(DataError);
    expect(createMysqlAdapter({ capabilities: { aggregations: ["count"], operators: ["eq"], buckets: ["day"], features: { ilike: false, percentile: false, windowFunctions: false } } }).capabilities.operators).toEqual(["eq"]);
  });
});
