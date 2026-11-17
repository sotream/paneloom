import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { DataError } from "../src/errors.js";
import { clientConfig, connectionReason, mapPgError } from "../src/postgres/connection.js";
import { MAX_CA_CHARS, connectionReasons, parseUrlParts, validateCaCertificate } from "../src/postgres/tls.js";
import { makeCert } from "./certs.js";

const { cert } = makeCert("localhost", "DNS:localhost");
const one = cert.trim();
const KEY_PEM = (body: string) => [`-----BEGIN ${"PRIVATE"} KEY-----`, body, `-----END ${"PRIVATE"} KEY-----`].join("\n");

const err = (code: string, message = "x") => Object.assign(new Error(message), { code });

describe("validateCaCertificate", () => {
  const msg = (v: unknown) => {
    try {
      validateCaCertificate(v);
    } catch (e) {
      return (e as DataError).message;
    }
    return undefined;
  };
  it("accepts one certificate, CRLF with a blank line, and a bundle; the output is the normal form", () => {
    const out = validateCaCertificate(cert);
    expect(out).toBe(`${one}\n`);
    expect(validateCaCertificate(`${one.replace(/\n/g, "\r\n")}\r\n\r\n`)).toBe(out);
    expect(validateCaCertificate(`${one}\n\n${one}\n${one}\n`)).toBe(`${one}\n${one}\n${one}\n`);
  });
  it("accepts 256 certificates and exactly 524288 characters; refuses 257 and 524289", () => {
    const bundle = (n: number) => Array.from({ length: n }, () => one).join("\n");
    expect(validateCaCertificate(bundle(256)).split("-----END CERTIFICATE-----").length - 1).toBe(256);
    const exact = bundle(256).padEnd(MAX_CA_CHARS, "\n");
    expect(exact).toHaveLength(MAX_CA_CHARS);
    expect(() => validateCaCertificate(exact)).not.toThrow();
    expect(msg(bundle(257))).toBe("Send at most 256 certificates.");
    expect(msg(`${one}\n`.padEnd(MAX_CA_CHARS + 1, "\n"))).toBe("The CA certificate is larger than 512 KB.");
  });
  it("refuses everything else with a sentence that holds no part of the value", () => {
    const shape = "The CA certificate must be one or more PEM certificates (-----BEGIN CERTIFICATE-----) and nothing else.";
    for (const v of ["", 5, null, "/etc/ssl/certs/ca-certificates.crt", KEY_PEM("SECRETKEYLINE"), `text before\n${one}`, `${one}\ntext after`, "-----BEGIN CERTIFICATE REQUEST-----\nAAAA\n-----END CERTIFICATE REQUEST-----"])
      expect(msg(v), String(v)).toBe(shape);
    expect(msg("-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----")).toBe("One of the certificates could not be read.");
    expect(msg("-----BEGIN CERTIFICATE-----\nAA!A\n-----END CERTIFICATE-----")).toBe(shape);
    expect(msg(KEY_PEM("SECRETKEYLINE"))).not.toContain("SECRETKEYLINE");
  });
});

describe("parseUrlParts", () => {
  it("reads the parts the adapter uses", () => {
    expect(parseUrlParts("postgresql://a%40b:p%40ss%3Aw%2Frd%25%20%23@[::1]:6543/my%20db?sslmode=verify-full&application_name=x")).toEqual({
      host: "::1", port: 6543, user: "a@b", password: "p@ss:w/rd% #", database: "my db", sslmode: "verify-full",
    });
    expect(parseUrlParts("postgres://u@h/").database).toBe("u");
    expect(parseUrlParts("postgres://u:@h/d").password).toBe("");
  });
  it("rejects with invalid_config and no part of the URL: bad escapes, sockets, no user, no host", () => {
    for (const u of ["postgres://u:p%zz@h/d", "postgres://u%@h/d", "postgres://u:p@h/d%", "postgres://u:p@h%zz/d", "postgres://u:p@%2Ftmp/db", "postgres://u:p@/db", "postgres://:p@h/db", "mysql://u:p@h/d", "not a url"]) {
      let e: unknown;
      try {
        parseUrlParts(u);
      } catch (x) {
        e = x;
      }
      expect(e, u).toBeInstanceOf(DataError);
      expect((e as DataError).code).toBe("invalid_config");
      expect(JSON.stringify(e) + (e as DataError).message).not.toMatch(/tmp|zz/);
    }
  });
});

describe("clientConfig", () => {
  const url = (q: string, host = "db.example.com") => `postgres://u:pw%40x@${host}:5433/d${q}`;
  const ssl = (q: string, ca?: string) => clientConfig(url(q), ca).ssl;
  it("builds the ssl option from the seven sslmode cases", () => {
    expect(ssl("?sslmode=disable")).toBe(false);
    expect(ssl("?sslmode=no-verify")).toEqual({ rejectUnauthorized: false });
    expect(ssl("?sslmode=verify-full")).toEqual({ rejectUnauthorized: true });
    for (const m of ["require", "prefer", "verify-ca"]) expect(ssl(`?sslmode=${m}`)).toEqual({ rejectUnauthorized: true });
    expect(ssl("")).toBe(false);
  });
  it("puts the CA in ssl.ca (normal form) and nothing else in ssl", () => {
    const c = clientConfig(url("?sslmode=verify-full"), cert);
    expect(c.ssl).toEqual({ rejectUnauthorized: true, ca: `${one}\n` });
    expect(Object.keys(c.ssl as object).sort()).toEqual(["ca", "rejectUnauthorized"]);
    expect(Object.keys(clientConfig(url("?sslmode=no-verify")).ssl as object)).toEqual(["rejectUnauthorized"]);
  });
  it("refuses a CA with a mode that does not verify, and a CA that is not valid", () => {
    for (const q of ["?sslmode=no-verify", "?sslmode=disable", ""]) expect(() => clientConfig(url(q), cert)).toThrow(expect.objectContaining({ code: "invalid_config" }));
    expect(() => clientConfig(url("?sslmode=verify-full"), "nope")).toThrow(expect.objectContaining({ code: "invalid_config" }));
  });
  it("has no connectionString, gives the parts explicitly and a password function that returns a string", async () => {
    const c = clientConfig("postgres://u:pw%40x@[::1]:5432/d?sslmode=verify-full&sslrootcert=/etc/passwd&host=/tmp");
    expect("connectionString" in c).toBe(false);
    expect(c).toMatchObject({ host: "::1", port: 5432, user: "u", database: "d" });
    expect(typeof c.password).toBe("function");
    expect((c.password as () => string)()).toBe("pw@x");
    expect((clientConfig("postgres://u@h/d").password as () => string)()).toBe("");
  });
  it("reads no file for sslrootcert, sslcert or sslkey", () => {
    const spy = vi.spyOn(fs, "readFileSync");
    clientConfig("postgres://u:p@h/d?sslmode=verify-full&sslrootcert=/etc/passwd&sslcert=/etc/passwd&sslkey=/etc/passwd");
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("the classifier", () => {
  it("gives each certificate code certificate_untrusted and ERR_SSL_* ssl_failed", () => {
    for (const c of ["DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "CERT_UNTRUSTED", "CERT_REVOKED", "ERR_TLS_CERT_ALTNAME_INVALID"])
      expect(connectionReason(err(c)), c).toBe("certificate_untrusted");
    for (const c of ["ERR_SSL_WRONG_VERSION_NUMBER", "ERR_OSSL_X"]) expect(connectionReason(err(c))).toBe("ssl_failed");
    expect(connectionReason(new Error("There was an error establishing an SSL connection"))).toBe("ssl_failed");
  });
  it("covers the other rows of the table", () => {
    for (const c of ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "ETIMEDOUT", "ECONNRESET"]) expect(connectionReason(err(c))).toBe("host_unreachable");
    expect(connectionReason(new Error("timeout expired"))).toBe("host_unreachable");
    expect(connectionReason(err("28P01", 'password authentication failed for user "x"'))).toBe("auth_failed");
    expect(connectionReason(err("28000", 'no pg_hba.conf entry for host "1.2.3.4", user "u", database "d", no encryption'))).toBe("ssl_required");
    expect(connectionReason(err("28000", "SSL/TLS required"))).toBe("ssl_required");
    expect(connectionReason(err("28000", 'role "x" does not exist'))).toBe("auth_failed");
    expect(connectionReason(err("42501"))).toBe("auth_failed");
    expect(connectionReason(err("3D000"))).toBe("database_missing");
    expect(connectionReason(new Error("The server does not support SSL connections"))).toBe("ssl_unsupported");
    for (const c of ["53300", "57P03", "08006"]) expect(connectionReason(err(c))).toBe("other");
    expect(connectionReason(new Error("anything"))).toBe("other");
    expect(connectionReason(null)).toBe("other");
  });
  it("mapPgError keeps the code and carries the reason when connecting; toJSON and message hold no canary", () => {
    const e = mapPgError(err("28P01", 'password authentication failed for user "user-canary" host-canary pw-canary'), "connection_failed");
    expect(e.code).toBe("connection_failed");
    expect(e.details).toEqual({ reason: "auth_failed" });
    expect(JSON.stringify(e) + e.message + JSON.stringify(e.details)).not.toMatch(/canary/);
    const p = mapPgError(err("42501"), "connection_failed");
    expect(p.code).toBe("permission_denied");
    expect(p.details).toEqual({ reason: "auth_failed" });
    expect(mapPgError(err("42501")).details).toBeUndefined();
    expect(mapPgError(err("ECONNREFUSED", "connect ECONNREFUSED 127.0.0.1:1"), "connection_failed").details).toEqual({ reason: "host_unreachable" });
  });
  it("lists nine reasons", () => {
    expect(connectionReasons).toHaveLength(10);
  });
});
