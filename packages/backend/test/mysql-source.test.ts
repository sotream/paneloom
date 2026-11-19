import { describe, expect, it } from "vitest";
import { DataError, parseMysqlUrl } from "@paneloom/data";
import { pluginOf, reasonOf } from "../src/api/access.js";
import { readConnection } from "../src/api/connection.js";
import type { ApiDeps, SourceRow } from "../src/api/context.js";
import { sourceView } from "../src/api/store.js";
import { capabilitiesOf } from "../src/api/sources.js";
import { ApiError } from "../src/api/util.js";

const issues = (fn: () => unknown): { path: string; message: string }[] => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    return (e as ApiError).extra["issues"] as { path: string; message: string }[];
  }
  throw new Error("expected a 400");
};
const f = { name: "Shop", type: "mysql", host: "db.example.com", database: "shop", user: "u", password: "pw" };
const reg = (b: Record<string, unknown>) => readConnection({ ...f, ...b }, "register");

describe("a mysql source: the field form", () => {
  it("builds a mysql:// URL with port 3306 and the resolved mode, and the database is the schema", () => {
    const r = reg({});
    expect(r.type).toBe("mysql");
    expect(r.connection.schema).toBe("shop");
    expect(parseMysqlUrl(r.connection.url)).toMatchObject({ host: "db.example.com", port: 3306, user: "u", password: "pw", database: "shop", sslmode: "verify-full" });
    expect(parseMysqlUrl(reg({ host: "localhost" }).connection.url).sslmode).toBe("disable");
    expect(parseMysqlUrl(reg({ port: 3307, sslmode: "no-verify" }).connection.url)).toMatchObject({ port: 3307, sslmode: "no-verify" });
  });
  it("round-trips a user and a password with characters that need an escape", () => {
    const user = "a@b:c ü";
    const password = "p@ss:w/rd%20#?&=+ ü '\"\\";
    expect(parseMysqlUrl(reg({ user, password }).connection.url)).toMatchObject({ user, password });
  });
  it("refuses a schema, with the sentence of the spec", () => {
    expect(issues(() => reg({ schema: "shop" }))).toEqual([{ path: "/schema", message: "A MySQL or MariaDB source has no schema: the database is its schema." }]);
  });
  it("has its own limits: a database of 64 characters and a user of 80", () => {
    expect(() => reg({ database: "d".repeat(64), user: "u".repeat(80) })).not.toThrow();
    expect(issues(() => reg({ database: "d".repeat(65) })).map((i) => i.path)).toEqual(["/database"]);
    expect(issues(() => reg({ user: "u".repeat(81) })).map((i) => i.path)).toEqual(["/user"]);
    expect(issues(() => reg({ port: 0 })).map((i) => i.path)).toEqual(["/port"]);
  });
  it("the type is postgres or mysql: a test with none is postgres, a registration needs one", () => {
    expect(readConnection({ host: "db.example.com", database: "d", user: "u", password: "pw" }, "test").type).toBe("postgres");
    expect(issues(() => readConnection({ host: "db.example.com", database: "d", user: "u", password: "pw", type: "csv" }, "test")).map((i) => i.path)).toEqual(["/type"]);
    expect(issues(() => readConnection({ name: "Shop", host: "db.example.com", database: "d", user: "u", password: "pw" }, "register")).map((i) => i.path)).toEqual(["/type"]);
  });
});

describe("a mysql source: the URL form", () => {
  const url = (u: string, extra: Record<string, unknown> = {}) => readConnection({ name: "Shop", type: "mysql", url: u, ...extra }, "register");
  it("accepts a mysql:// URL, completes the mode, and reads the database from the path", () => {
    const r = url("mysql://r:pw@db.example.com:3306/shop");
    expect(r.connection.schema).toBe("shop");
    expect(parseMysqlUrl(r.connection.url).sslmode).toBe("verify-full");
    expect(parseMysqlUrl(url("mysql://r:pw@host/shop?sslmode=disable").connection.url).sslmode).toBe("disable");
  });
  it.each([
    "mariadb://r:pw@h/shop", "postgres://r:pw@h/shop", "mysql://r:pw@h", "mysql://r@h/shop", "mysql://r:pw@h/shop#x", "mysql://r:pw@h/shop?sslmode=require",
    "mysql://r:pw@h/shop?sslmode=disable&sslmode=disable", "mysql://r:pw@%2Ftmp%2Fm.sock/shop", "mysql://r:p%zz@h/shop",
    ...["flags=%2BLOCAL_FILES", "ssl=1", "socketPath=%2Ftmp%2Fm", "multipleStatements=true", "host=other", "database=other", "charset=latin1", "localInfile=1", "timezone=local"].map((q) => `mysql://r:pw@h/shop?${q}`),
  ])("refuses %s at /url with a fixed sentence", (u) => {
    const i = issues(() => url(u));
    expect(i).toHaveLength(1);
    expect(i[0]!.path).toBe("/url");
    expect(i[0]!.message).not.toMatch(/LOCAL_FILES|socketPath|pw|other|latin1/);
  });
  it("a schema is refused with the URL form too", () => {
    expect(issues(() => url("mysql://r:pw@h/shop", { schema: "shop" })).map((i) => i.path)).toEqual(["/schema"]);
  });
});

describe("the ten reasons and the plugin", () => {
  const err = (details: Record<string, string>) => new DataError("connection_failed", "x", { details });
  it("auth_unsupported is a reason, and only its plugin is passed on, when it looks like an identifier", () => {
    expect(reasonOf(err({ reason: "auth_unsupported" }))).toBe("auth_unsupported");
    expect(pluginOf(err({ reason: "auth_unsupported", plugin: "client_ed25519" }))).toBe("client_ed25519");
    expect(pluginOf(err({ reason: "auth_unsupported", plugin: "x; DROP" }))).toBeUndefined();
    expect(pluginOf(err({ reason: "auth_failed", plugin: "client_ed25519" }))).toBeUndefined();
    expect(pluginOf(new Error("x"))).toBeUndefined();
    expect(reasonOf(err({ reason: "something_new" }))).toBe("other");
  });
});

describe("the source view", () => {
  const row = { id: "i", key: "k", name: "n", type: "mysql", flavor: "mariadb", ca_ciphertext: null, role_warnings: null, currency: null, created_at: new Date(0) } as unknown as SourceRow;
  it("a mysql source has its flavor and hasCaCertificate", () => {
    expect(sourceView(row)).toMatchObject({ type: "mysql", flavor: "mariadb", hasCaCertificate: false });
    expect(sourceView({ ...row, ca_ciphertext: "v1.x" })).toMatchObject({ hasCaCertificate: true });
    expect("flavor" in sourceView({ ...row, type: "postgres", flavor: null })).toBe(false);
  });
  it("capabilities appears only when it is given", () => {
    expect(sourceView(row)).not.toHaveProperty("capabilities");
    expect(sourceView(row, { estimate: false })).toMatchObject({ capabilities: { estimate: false } });
  });
});

describe("capabilities of a type (the source view and the answer of POST /sources/test, designer-review-4 2.6)", () => {
  const deps = (guard: { maxCost: number; maxEstimatedRows: number }, estimates: boolean) =>
    ({ config: { queryGuard: guard }, adapter: new Map([["mysql", estimates ? { estimate: () => undefined } : {}]]) }) as unknown as ApiDeps;
  it("says estimate false only when the guard is on and the adapter cannot estimate", () => {
    expect(capabilitiesOf(deps({ maxCost: 1000, maxEstimatedRows: 0 }, false), { type: "mysql" })).toEqual({ estimate: false });
    expect(capabilitiesOf(deps({ maxCost: 0, maxEstimatedRows: 10 }, false), { type: "mysql" })).toEqual({ estimate: false });
    expect(capabilitiesOf(deps({ maxCost: 1000, maxEstimatedRows: 10 }, true), { type: "mysql" })).toBeUndefined();
    expect(capabilitiesOf(deps({ maxCost: 0, maxEstimatedRows: 0 }, false), { type: "mysql" })).toBeUndefined();
    // no adapter for the type: nothing is said
    expect(capabilitiesOf(deps({ maxCost: 1000, maxEstimatedRows: 0 }, false), { type: "postgres" })).toBeUndefined();
  });
});
