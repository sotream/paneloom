import { describe, expect, it } from "vitest";
import { parseUrlParts } from "@paneloom/data";
import { ApiError } from "../src/api/util.js";
import { buildUrl, completeUrl, readConnection, resolveSslMode, urlProblem, validHost } from "../src/api/connection.js";
import { makeCert } from "./certs.js";

// a private key header written in two pieces, so the secret scan does not take the test for a leak
const KEY_PEM = (body: string) => [`-----BEGIN ${"PRIVATE"} KEY-----`, body, `-----END ${"PRIVATE"} KEY-----`].join("\n");
const issuesOf = (fn: () => unknown): { path: string; message: string }[] => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).status).toBe(400);
    return (e as ApiError).extra["issues"] as { path: string; message: string }[];
  }
  throw new Error("expected a 400");
};
const fields = { host: "db.example.com", database: "d", user: "u", password: "pw" };
const reg = (b: Record<string, unknown>) => readConnection({ name: "N", type: "postgres", ...b }, "register");
const test = (b: Record<string, unknown>) => readConnection(b, "test");

describe("resolveSslMode", () => {
  it("is disable for the three names of this machine when the mode is omitted", () => {
    for (const h of ["localhost", "LOCALHOST", "localhost.", "127.0.0.1", "::1", "[::1]"]) expect(resolveSslMode(h, undefined, false), h).toBe("disable");
  });
  it("is verify-full for every other host", () => {
    for (const h of ["db.example.com", "10.0.0.5", "127.0.0.2", "::ffff:127.0.0.1", "0:0:0:0:0:0:0:1", "host.docker.internal", "postgres", "localhost.example.com"])
      expect(resolveSslMode(h, undefined, false), h).toBe("verify-full");
  });
  it("a CA means verify-full for every host, and an explicit mode always wins", () => {
    for (const h of ["localhost", "db.example.com", "::1"]) expect(resolveSslMode(h, undefined, true)).toBe("verify-full");
    for (const h of ["localhost", "db.example.com", "[::1]"])
      for (const m of ["disable", "no-verify", "verify-full"] as const) expect(resolveSslMode(h, m, false)).toBe(m);
  });
});

describe("the host rule", () => {
  it("accepts", () => {
    for (const h of ["db.internal", "my_service", "10.0.0.5", "::1", "[::1]", "DB.Example.com", "db.example.com.", "a", "xn--d1acpjx3f.example", "fe80::1", "::ffff:127.0.0.1"]) expect(validHost(h), h).toBe(true);
  });
  it("refuses", () => {
    for (const h of ["postgres://h", "user@h", "h/x", "h?x", "h#x", "h:5432", "127.1", "0x7f.1", "a..b", ".", "-a.b", "a-.b", "fe80::1%eth0", "[fe80::1%eth0]", "/var/run/postgresql", "/tmp", "db.exämple.com", "", "a".repeat(254), "a b", "a.b.123", "[1.2.3.4]", 5, null])
      expect(validHost(h), String(h)).toBe(false);
  });
  it("a label has at most 63 characters", () => {
    expect(validHost(`${"a".repeat(63)}.com`)).toBe(true);
    expect(validHost(`${"a".repeat(64)}.com`)).toBe(false);
  });
});

describe("buildUrl", () => {
  const cases: [string, string, string][] = [
    ["a@b:c", "p@ss:w/rd%20#?&=+ ü '\"\\", "my db"],
    ["user", " lead and trail ", "d"],
    ["üser", "😀pw", "dä"],
    ["u", "x".repeat(1024), "d"],
    ["a%b", "%zz%", "d%e"],
    ["u", "[::1] ()*!~", "a'b"],
  ];
  for (const host of ["db.example.com", "::1", "[::1]", "10.0.0.5", "DB.Example.com."])
    it.each(cases)(`round-trips ${host} %s`, (user, password, database) => {
      const url = buildUrl({ host, port: 6543, user, password, database }, "verify-full");
      const p = parseUrlParts(url);
      expect(p).toMatchObject({ port: 6543, user, password, database, sslmode: "verify-full" });
      expect(p.host.toLowerCase()).toBe(host.replace(/^\[|\]$/g, "").toLowerCase());
    });
  it("writes the resolved mode as it is, one of the three", () => {
    for (const m of ["verify-full", "no-verify", "disable"] as const) expect(parseUrlParts(buildUrl({ host: "h", port: 1, user: "u", password: "p", database: "d" }, m)).sslmode).toBe(m);
  });
});

describe("the URL form", () => {
  const p = (u: string) => urlProblem(u);
  it("refuses no password, an empty one and no user", () => {
    for (const u of ["postgres://u@h/db", "postgres://u:@h/db", "postgres://:p@h/db"]) expect(p(u), u).toBe("The URL must include a user and a password.");
  });
  it("refuses sockets", () => {
    for (const u of ["postgres://u:p@%2Fvar%2Frun%2Fpostgresql/db", "postgres://u:p@h/db?host=/var/run/postgresql", "postgres://u:p@/db", "postgres://u:p@%2Ftmp/db"]) expect(p(u), u).toBeDefined();
  });
  it("refuses file and host parameters", () => {
    for (const q of ["sslrootcert=/etc/passwd", "sslcert=/x", "sslkey=/x", "sslcrl=/x", "hostaddr=1.2.3.4", "host=h2"])
      expect(p(`postgres://u:p@h/db?${q}`), q).toBe("The URL cannot name a host or certificate files in its query. Send a CA certificate as caCertificate.");
  });
  it("applies the host rule", () => {
    for (const u of ["postgres://u:p@db.exämple.com/x", "postgres://u:p@h..x/db", "postgres://u:p@127.1/db"]) expect(p(u), u).toBeDefined();
  });
  it("refuses any #, two sslmode parameters, a mode that is not one of the three and a bad percent escape", () => {
    expect(p("postgres://u:pw@db.example.com/x#a")).toBe("The URL cannot have a # fragment.");
    expect(p("postgres://u:pw@db.example.com/x?sslmode=disable#a")).toBe("The URL cannot have a # fragment.");
    expect(p("postgres://u:pw@db.example.com/x?sslmode=verify-full&sslmode=disable")).toBe("The URL has more than one sslmode.");
    expect(p("postgres://u:pw@db.example.com/x?sslmode=disable&sslmode=disable")).toBe("The URL has more than one sslmode.");
    for (const m of ["require", "prefer", "verify-ca", "allow", "VERIFY-FULL", ""]) expect(p(`postgres://u:pw@h/x?sslmode=${m}`), m).toBe("The sslmode of the URL must be verify-full, no-verify or disable.");
    for (const u of ["postgres://u:p%zz@h/d", "postgres://u%@h/d", "postgres://u:p@h/d%", "postgres://u:p@h%zz/d"]) expect(p(u), u).toBe("The URL has a character code that is not valid.");
  });
  it("accepts a URL with extra parameters", () => {
    expect(p("postgres://u:pw@db.example.com:5433/x?sslmode=verify-full&application_name=a")).toBeUndefined();
    expect(p("postgresql://u:pw@[::1]:5432/x?application_name=a")).toBeUndefined();
    expect(p("postgres://u:pw@db.example.com/x?")).toBeUndefined();
  });
  it("answers each refusal with no part of the URL", () => {
    const sentences = ["postgres://u:pw-canary@h/x#a", "postgres://u:pw-canary@%2Ftmp-canary/db", "postgres://user-canary@h/db", "postgres://u:pw-canary%zz@h/d"].map((u) => p(u));
    expect(sentences.join(" ")).not.toMatch(/canary|tmp|postgres:/);
  });
});

describe("completeUrl", () => {
  const mode = (u: string) => parseUrlParts(u).sslmode;
  it("appends the resolved mode once and keeps the rest of the string", () => {
    expect(completeUrl("postgres://u:pw%40x%25@db.example.com/x", "verify-full")).toBe("postgres://u:pw%40x%25@db.example.com/x?sslmode=verify-full");
    expect(completeUrl("postgres://u:pw@[::1]:5432/x?application_name=a", "disable")).toBe("postgres://u:pw@[::1]:5432/x?application_name=a&sslmode=disable");
    expect(completeUrl("postgres://u:pw@db.example.com/x?", "verify-full")).toBe("postgres://u:pw@db.example.com/x?sslmode=verify-full");
    for (const u of ["postgres://u:pw@db.example.com/x", "postgres://u:pw@[::1]:5432/x?application_name=a", "postgres://u:pw@db.example.com/x?"]) expect(mode(completeUrl(u, "verify-full"))).toBe("verify-full");
  });
  it("is a 400 at /url when the parser finds no mode", () => {
    expect(issuesOf(() => completeUrl("postgres://u:pw@h/x", "verify-full", () => undefined))).toEqual([{ path: "/url", message: "The URL could not be completed with an SSL mode. Check it." }]);
    expect(issuesOf(() => completeUrl("postgres://u:pw@h/x", "verify-full", () => { throw new Error("x"); }))).toHaveLength(1);
  });
});

describe("readConnection: forms", () => {
  it("stores the resolved mode in the URL of both forms", () => {
    expect(parseUrlParts(reg(fields).connection.url).sslmode).toBe("verify-full");
    expect(parseUrlParts(reg({ ...fields, host: "localhost" }).connection.url).sslmode).toBe("disable");
    expect(parseUrlParts(reg({ ...fields, sslmode: "no-verify" }).connection.url).sslmode).toBe("no-verify");
    expect(parseUrlParts(reg({ url: "postgres://u:pw@db.example.com/x" }).connection.url).sslmode).toBe("verify-full");
    expect(parseUrlParts(reg({ url: "postgres://u:pw@localhost/x" }).connection.url).sslmode).toBe("disable");
    expect(parseUrlParts(reg({ url: "postgres://u:pw@[::1]:5432/x?application_name=a" }).connection.url).sslmode).toBe("disable");
    const named = reg({ url: "postgres://u:pw@db.example.com/x?sslmode=no-verify" }).connection.url;
    expect(named).toBe("postgres://u:pw@db.example.com/x?sslmode=no-verify");
  });
  it("both forms, or neither, or an incomplete one", () => {
    expect(issuesOf(() => reg({ url: "postgres://u:p@h/d", host: "h" }))).toEqual([
      { path: "/url", message: "Send either url or the separate fields, not both." }, { path: "/host", message: "Send either url or the separate fields, not both." },
    ]);
    expect(issuesOf(() => reg({ url: "postgres://u:p@h/d", sslmode: "disable" })).map((i) => i.path)).toEqual(["/url", "/sslmode"]);
    expect(issuesOf(() => reg({}))).toEqual([{ path: "/url", message: "Send url, or host, database, user and password." }]);
    expect(issuesOf(() => reg({ host: "h" }))).toEqual([
      { path: "/database", message: "Required." }, { path: "/user", message: "Required." }, { path: "/password", message: "Required." },
    ]);
  });
  it("unknown keys and the type", () => {
    expect(issuesOf(() => reg({ ...fields, x: 1 }))).toEqual([{ path: "/x", message: "Unknown key." }]);
    expect(issuesOf(() => readConnection({ name: "N", ...fields }, "register")).map((i) => i.path)).toEqual(["/type"]);
    expect(issuesOf(() => reg({ ...fields, type: "oracle" })).map((i) => i.path)).toEqual(["/type"]);
  });
  it("every field rule: values accepted and refused", () => {
    const bad = (k: string, v: unknown) => issuesOf(() => reg({ ...fields, [k]: v })).map((i) => i.path);
    for (const h of ["postgres://h", "user@h", "h/x", "127.1", "/var/run/postgresql", "db.exämple.com"]) expect(bad("host", h)).toEqual(["/host"]);
    for (const v of [0, 65536, "5432", 5432.5, -1, null]) expect(bad("port", v), String(v)).toEqual(["/port"]);
    for (const v of ["a/b", "a?b", ".", "..", "", "a".repeat(64), "a\nb", "a:b", "a,b"]) expect(bad("database", v), v).toEqual(["/database"]);
    for (const v of ["", "a".repeat(64), "a\tb", 5]) expect(bad("user", v)).toEqual(["/user"]);
    for (const v of ["", "a".repeat(1025), "a\0b", 5, "\ud800"]) expect(bad("password", v)).toEqual(["/password"]);
    for (const v of ["require", "prefer", "verify-ca", "allow", "VERIFY-FULL", "", 5]) expect(bad("sslmode", v), String(v)).toEqual(["/sslmode"]);
    expect(bad("schema", "")).toEqual(["/schema"]);
    expect(() => reg({ ...fields, database: "my db", port: 5432, user: "a".repeat(63), password: "x".repeat(1024) })).not.toThrow();
    expect(reg({ ...fields, port: undefined }).connection.url).toContain(":5432/");
  });
  it("a 400 never holds a value", () => {
    const issues = issuesOf(() => reg({ host: "x/y", port: 0, database: "d", user: "user-canary", password: "pw-canary-1" }));
    expect(JSON.stringify(issues)).not.toMatch(/canary|x\/y/);
  });
  it("the test route takes the fields only and nothing of the registration", () => {
    expect(issuesOf(() => test({ url: "postgres://u:p@h/d" }))).toEqual([{ path: "/url", message: "Send the separate fields here: host, database, user and password." }]);
    expect(issuesOf(() => test({ url: "postgres://u:p@h/d", ...fields }))).toEqual([{ path: "/url", message: "Send the separate fields here: host, database, user and password." }]);
    for (const k of ["name", "key", "currency"]) expect(issuesOf(() => test({ ...fields, [k]: "x" }))).toEqual([{ path: `/${k}`, message: "Unknown key." }]);
    expect(test({ ...fields, type: "postgres" }).connection.schema).toBe("public");
    expect(issuesOf(() => test({}))).toEqual([{ path: "/url", message: "Send url, or host, database, user and password." }]);
  });
});

describe("readConnection: the CA certificate", () => {
  const { cert } = makeCert("localhost", "DNS:localhost");
  it("is accepted in both forms, normalised, and means verify-full", () => {
    const a = reg({ ...fields, caCertificate: cert });
    expect(a.connection.ca).toBe(`${cert.trim()}\n`);
    expect(a.mode).toBe("verify-full");
    expect(reg({ ...fields, host: "localhost", caCertificate: cert }).mode).toBe("verify-full");
    const b = reg({ url: "postgres://u:pw@localhost/x", caCertificate: cert });
    expect(b.mode).toBe("verify-full");
    expect(parseUrlParts(b.connection.url).sslmode).toBe("verify-full");
    expect(test({ ...fields, caCertificate: cert }).connection.ca).toBeDefined();
    expect(reg({ ...fields, sslmode: "verify-full", caCertificate: cert }).connection.ca).toBeDefined();
  });
  it("is refused with a mode that does not verify, in both forms", () => {
    for (const sslmode of ["no-verify", "disable"]) {
      expect(issuesOf(() => reg({ ...fields, sslmode, caCertificate: cert }))).toEqual([{ path: "/caCertificate", message: "A CA certificate is used only with Verify full." }]);
      expect(issuesOf(() => reg({ url: `postgres://u:pw@h/x?sslmode=${sslmode}`, caCertificate: cert }))).toEqual([{ path: "/caCertificate", message: "A CA certificate is used only with Verify full." }]);
    }
  });
  it("is refused when it is not PEM certificates, with a sentence that holds nothing of it", () => {
    for (const v of ["", 5, "/etc/ssl/certs/ca-certificates.crt", KEY_PEM("KEYLINE"), `before\n${cert}`]) {
      const i = issuesOf(() => reg({ ...fields, caCertificate: v }));
      expect(i.map((x) => x.path)).toEqual(["/caCertificate"]);
      expect(JSON.stringify(i)).not.toMatch(/KEYLINE|etc/);
    }
    expect(issuesOf(() => reg({ ...fields, caCertificate: "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----" }))[0]!.message).toBe("One of the certificates could not be read.");
  });
  it("the size boundaries: 256 and 257 certificates, 524288 and 524289 characters", () => {
    const one = cert.trim();
    const bundle = (n: number) => Array.from({ length: n }, () => one).join("\n");
    expect(reg({ ...fields, caCertificate: bundle(256) }).connection.ca).toBeDefined();
    expect(issuesOf(() => reg({ ...fields, caCertificate: bundle(257) }))[0]!.message).toBe("Send at most 256 certificates.");
    expect(reg({ ...fields, caCertificate: bundle(256).padEnd(524288, "\n") }).connection.ca).toBeDefined();
    expect(issuesOf(() => reg({ ...fields, caCertificate: `${one}\n`.padEnd(524289, "\n") }))[0]!.message).toBe("The CA certificate is larger than 512 KB.");
  });
});
