import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";

const URL_OK = "postgres://u:p@db.example/paneloom";
const TOKEN = "test-token-Zk3qR9vLm2XwP7aB";
const KEY = "9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e";
const SECRETS = { AUTH_TOKEN: TOKEN, SECRET_KEY: KEY };

function problems(env: Record<string, string>, cmd: "serve" | "migrate" | "healthcheck" | "rekey" = "serve") {
  try {
    loadConfig(env, cmd);
  } catch (e) {
    if (e instanceof ConfigError) return e;
    throw e;
  }
  throw new Error("expected ConfigError");
}

describe("defaults", () => {
  it("applies defaults and treats empty as unset", () => {
    const c = loadConfig({ DATABASE_URL: URL_OK, ...SECRETS, PORT: "", LOG_LEVEL: "" }, "serve");
    expect(c).toMatchObject({ port: 8080, shutdownTimeout: 30, logLevel: "info", autoMigrate: false });
  });
});

describe("HOST (serve only)", () => {
  it("defaults to all interfaces", () => {
    expect(loadConfig({ DATABASE_URL: URL_OK, ...SECRETS }, "serve").host).toBe("0.0.0.0");
    expect(loadConfig({ DATABASE_URL: URL_OK, ...SECRETS, HOST: "" }, "serve").host).toBe("0.0.0.0");
  });

  it.each(["127.0.0.1", "::1", "10.0.0.7"])("accepts the IP address %s", (host) => {
    expect(loadConfig({ DATABASE_URL: URL_OK, ...SECRETS, HOST: host }, "serve").host).toBe(host);
  });

  it.each(["localhost", "abc", "127.0.0.1:8080", "[::1]"])("rejects %s with the message", (host) => {
    expect(problems({ DATABASE_URL: URL_OK, ...SECRETS, HOST: host }).format()).toContain("  HOST: must be an IP address");
  });

  it("is not read by migrate or healthcheck", () => {
    expect(() => loadConfig({ DATABASE_URL: URL_OK, HOST: "abc" }, "migrate")).not.toThrow();
    expect(() => loadConfig({ HOST: "abc" }, "healthcheck")).not.toThrow();
  });
});

describe("validation", () => {
  it.each([
    ["PORT", "abc"], ["PORT", "0"], ["PORT", "65536"], ["PORT", "-1"], ["PORT", "8080.5"], ["PORT", "0x50"], ["PORT", "1e3"], ["PORT", " 80"], ["PORT", "+80"],
    ["SHUTDOWN_TIMEOUT", "1.5"], ["SHUTDOWN_TIMEOUT", "-5"], ["LOG_LEVEL", "INFO"],
    ["SHUTDOWN_TIMEOUT", "0"], ["SHUTDOWN_TIMEOUT", "601"], ["SHUTDOWN_TIMEOUT", "abc"],
    ["LOG_LEVEL", "loud"],
    ["AUTO_MIGRATE", "yes"], ["AUTO_MIGRATE", "1"], ["AUTO_MIGRATE", "TRUE"],
    ["DATABASE_URL", "mysql://u:p@h/db"], ["DATABASE_URL", "not a url"], ["DATABASE_URL", "postgres://"],
  ])("rejects %s=%s", (name, value) => {
    const env: Record<string, string> = { DATABASE_URL: URL_OK, ...SECRETS, [name]: value };
    const e = problems(env);
    expect(e.format().startsWith("paneloom: invalid configuration\n")).toBe(true);
    expect(e.format()).toMatch(new RegExp(`^  ${name}: `, "m"));
  });

  it.each([
    ["PORT", "1"], ["PORT", "65535"], ["SHUTDOWN_TIMEOUT", "1"], ["SHUTDOWN_TIMEOUT", "600"],
    ["LOG_LEVEL", "silent"], ["LOG_LEVEL", "trace"], ["AUTO_MIGRATE", "true"], ["AUTO_MIGRATE", "false"],
  ])(
    "accepts boundary %s=%s",
    (name, value) => {
      expect(() => loadConfig({ DATABASE_URL: URL_OK, ...SECRETS, [name]: value }, "serve")).not.toThrow();
    },
  );

  it("accepts the postgresql:// scheme", () => {
    expect(() => loadConfig({ DATABASE_URL: "postgresql://u:p@127.0.0.1:1/db", ...SECRETS }, "serve")).not.toThrow();
  });

  it("accepts a unix socket URL", () => {
    expect(() =>
      loadConfig({ DATABASE_URL: "postgres:///paneloom?host=/var/run/postgresql", ...SECRETS }, "serve"),
    ).not.toThrow();
  });

  it("reports all problems at once", () => {
    const lines = problems({ PORT: "abc", LOG_LEVEL: "loud" }).format().trim().split("\n");
    expect(lines).toHaveLength(6);
    expect(lines.slice(1).map((l) => l.split(":")[0])).toEqual(["  PORT", "  LOG_LEVEL", "  DATABASE_URL", "  AUTH_TOKEN", "  SECRET_KEY"]);
  });

  it("never prints the secret", () => {
    expect(problems({ DATABASE_URL: "mysql://user:s3cr3t-canary@host/db" }).format()).not.toContain("s3cr3t-canary");
  });

  it("does not leak a valid secret while another variable is invalid", () => {
    expect(problems({ PORT: "abc", DATABASE_URL: "postgres://user:s3cr3t-canary@127.0.0.1:1/db", ...SECRETS }).format()).not.toContain("s3cr3t-canary");
  });

  it("migrate validates DATABASE_URL and LOG_LEVEL", () => {
    const e = problems({ DATABASE_URL: "mysql://u:p@h/db", LOG_LEVEL: "loud" }, "migrate").format();
    expect(e).toMatch(/^ {2}DATABASE_URL: /m);
    expect(e).toMatch(/^ {2}LOG_LEVEL: /m);
  });

  it("validates only the variables a command uses", () => {
    expect(() => loadConfig({ DATABASE_URL: URL_OK, PORT: "abc" }, "migrate")).not.toThrow();
    expect(() => loadConfig({ PORT: "9090" }, "healthcheck")).not.toThrow();
    expect(loadConfig({ PORT: "9090" }, "healthcheck").port).toBe(9090);
  });
});

describe("secrets from files", () => {
  const dir = mkdtempSync(join(tmpdir(), "cfg-"));
  const file = (name: string, content: string) => {
    const p = join(dir, name);
    writeFileSync(p, content);
    return p;
  };

  it("reads and trims, including CRLF", () => {
    for (const tail of ["\n", "\r\n", "  \n"]) {
      const c = loadConfig({ DATABASE_URL_FILE: file("a", URL_OK + tail), ...SECRETS }, "serve");
      expect(c.databaseUrl).toBe(URL_OK);
    }
  });

  it("rejects both set", () => {
    const e = problems({ DATABASE_URL: URL_OK, DATABASE_URL_FILE: file("b", URL_OK) });
    expect(e.format()).toMatch(/^ {2}DATABASE_URL: .*DATABASE_URL_FILE/m);
  });

  it("names the path of an unreadable, directory or empty file", () => {
    expect(problems({ DATABASE_URL_FILE: "/nonexistent/db-url" }).format()).toContain("/nonexistent/db-url");
    expect(problems({ DATABASE_URL_FILE: dir }).format()).toContain(dir);
    const empty = file("c", " \n");
    expect(problems({ DATABASE_URL_FILE: empty }).format()).toContain(empty);
  });

  it("treats an empty DATABASE_URL_FILE as unset", () => {
    const e = problems({ DATABASE_URL_FILE: "", ...SECRETS }).format();
    expect(e).toMatch(/^ {2}DATABASE_URL: /m);
    expect(e).toMatch(/DATABASE_URL: required/);
  });

  it.skipIf(process.getuid?.() === 0)("names the path of a file without read permission", () => {
    const p = file("noperm", URL_OK);
    chmodSync(p, 0o000);
    try {
      expect(problems({ DATABASE_URL_FILE: p }).format()).toContain(p);
    } finally {
      chmodSync(p, 0o600);
    }
  });

  it("never prints file contents", () => {
    const p = file("d", "mysql://user:file-canary@h/db");
    expect(problems({ DATABASE_URL_FILE: p }).format()).not.toContain("file-canary");
  });
});

describe("app variables (serve only)", () => {
  const base = { DATABASE_URL: URL_OK, ...SECRETS };
  const W = "postgres://w:pw@sb.example/sandbox";
  const R = "postgres://r:pr@sb.example/sandbox";

  it("requires the two secrets and reports no value", () => {
    const e = problems({ DATABASE_URL: URL_OK }).format();
    expect(e).toMatch(/^ {2}AUTH_TOKEN: /m);
    expect(e).toMatch(/^ {2}SECRET_KEY: /m);
  });

  it("reports all bad values at once without echoing them", () => {
    const e = problems({
      ...base, AUTH_TOKEN: "short", SECRET_KEY: "a".repeat(63), QUERY_TIMEOUT: "0", QUERY_MAX_ROWS: "100001",
      SANDBOX_WRITER_URL: W, OLLAMA_TIMEOUT: "x",
    }).format();
    for (const name of ["AUTH_TOKEN", "SECRET_KEY", "QUERY_TIMEOUT", "QUERY_MAX_ROWS", "SANDBOX_READER_URL", "OLLAMA_TIMEOUT"])
      expect(e).toMatch(new RegExp(`^ {2}${name}: `, "m"));
    for (const v of ["short", "a".repeat(63)]) expect(e).not.toContain(v);
  });

  it("accepts the key as hex and as padded or unpadded base64", () => {
    const raw = Buffer.from("9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e", "hex");
    for (const k of ["9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e", raw.toString("base64"), raw.toString("base64url"), raw.toString("base64").replace(/\+/g, "-").replace(/\//g, "_")])
      expect(loadConfig({ ...base, SECRET_KEY: k }, "serve").secretKey).toHaveLength(32);
    expect(() => loadConfig({ ...base, SECRET_KEY: Buffer.alloc(31).toString("base64") }, "serve")).toThrow();
  });

  it("limits the token to printable ASCII without whitespace", () => {
    for (const t of ["a b".padEnd(20, "x"), "x".repeat(257), "tøken".padEnd(20, "x"), "x".repeat(15)])
      expect(() => loadConfig({ ...base, AUTH_TOKEN: t }, "serve"), t).toThrow();
    expect(loadConfig({ ...base, AUTH_TOKEN: "abcdefghij".repeat(26).slice(0, 256) }, "serve").authToken).toHaveLength(256);
  });

  it("takes the sandbox as a pair of different users and not the store", () => {
    expect(loadConfig({ ...base, SANDBOX_WRITER_URL: W, SANDBOX_READER_URL: R }, "serve").sandbox).toEqual({ writerUrl: W, readerUrl: R });
    expect(loadConfig(base, "serve").sandbox).toBeUndefined();
    expect(() => loadConfig({ ...base, SANDBOX_WRITER_URL: W, SANDBOX_READER_URL: W }, "serve")).toThrow(/SANDBOX_READER_URL/);
    expect(problems({ ...base, SANDBOX_WRITER_URL: "postgres://w:p@db.example/paneloom", SANDBOX_READER_URL: "postgres://r:p@db.example/paneloom" }).format()).toMatch(/SANDBOX_WRITER_URL/);
  });

  it("has defaults and limits for the query variables", () => {
    expect(loadConfig(base, "serve")).toMatchObject({ queryTimeoutMs: 15000, queryMaxRows: 10000 });
    expect(loadConfig({ ...base, QUERY_TIMEOUT: "300", QUERY_MAX_ROWS: "100000" }, "serve")).toMatchObject({ queryTimeoutMs: 300000, queryMaxRows: 100000 });
  });

  it("the cost guard variables: defaults, off, and a range", () => {
    expect(loadConfig(base, "serve").queryGuard).toEqual({ maxCost: 1000000, maxEstimatedRows: 5000000, explainTimeoutMs: 3000 });
    expect(loadConfig({ ...base, QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "0", EXPLAIN_TIMEOUT: "10" }, "serve").queryGuard).toEqual({ maxCost: 0, maxEstimatedRows: 0, explainTimeoutMs: 10000 });
    for (const [name, value, range] of [["QUERY_MAX_COST", "-1", "0 to 1000000000000 \\(0 is off\\)"], ["QUERY_MAX_ESTIMATED_ROWS", "1e6", "0 to 1000000000000"], ["QUERY_MAX_COST", "1000000000001", "0 to 1000000000000"], ["EXPLAIN_TIMEOUT", "11", "1 to 10"], ["EXPLAIN_TIMEOUT", "0", "1 to 10"]] as const) {
      const e = problems({ ...base, [name]: value }).format();
      expect(e).toMatch(new RegExp(`^ {2}${name}: must be an integer from ${range}`, "m"));
    }
    expect(() => loadConfig({ ...base, QUERY_MAX_COST: "x" }, "migrate")).not.toThrow();
  });

  it("QUERY_MAX_JOINS: default 4, 0 is off, 0 to 4, and the message names only its own variable", () => {
    expect(loadConfig(base, "serve").queryJoins).toEqual({ maxJoins: 4, indexHintRows: 100000 });
    expect(loadConfig({ ...base, QUERY_MAX_JOINS: "0" }, "serve").queryJoins).toEqual({ maxJoins: 0, indexHintRows: 100000 });
    expect(loadConfig({ ...base, QUERY_MAX_JOINS: "2" }, "serve").queryJoins).toEqual({ maxJoins: 2, indexHintRows: 100000 });
    expect(loadConfig({ ...base, QUERY_MAX_JOINS: "0", QUERY_INDEX_HINT_ROWS: "0" }, "serve").queryJoins).toEqual({ maxJoins: 0, indexHintRows: 0 });
    expect(loadConfig({ ...base, QUERY_INDEX_HINT_ROWS: "1000000000000" }, "serve").queryJoins.indexHintRows).toBe(1_000_000_000_000);
    for (const value of ["-1", "1000000000001", "many", "1.5", "1e6"]) {
      const e = problems({ ...base, QUERY_INDEX_HINT_ROWS: value, QUERY_MAX_COST: "7" }).format();
      expect(e, value).toMatch(/^ {2}QUERY_INDEX_HINT_ROWS: must be an integer from 0 to 1000000000000 \(0 is off\)/m);
      expect(e).not.toContain("QUERY_MAX_COST");
    }
    for (const value of ["5", "-1", "two", "1.5", "1e1"]) {
      const e = problems({ ...base, QUERY_MAX_JOINS: value, QUERY_MAX_COST: "7" }).format();
      expect(e, value).toMatch(/^ {2}QUERY_MAX_JOINS: must be an integer from 0 to 4 \(0 is off\)/m);
      expect(e).not.toContain("QUERY_MAX_COST");
    }
    expect(() => loadConfig({ ...base, QUERY_MAX_JOINS: "x" }, "migrate")).not.toThrow();
  });

  it("reads secrets from files and ignores the variables for other commands", () => {
    const dir = mkdtempSync(join(tmpdir(), "cfg2-"));
    writeFileSync(join(dir, "t"), `${TOKEN}\n`);
    expect(loadConfig({ DATABASE_URL: URL_OK, SECRET_KEY: KEY, AUTH_TOKEN_FILE: join(dir, "t") }, "serve").authToken).toBe(TOKEN);
    expect(() => loadConfig({ DATABASE_URL: URL_OK, AUTH_TOKEN: "x" }, "migrate")).not.toThrow();
  });
});

describe("placeholder and weak secrets (audit M6)", () => {
  const env = (o: Record<string, string>) => ({ DATABASE_URL: URL_OK, ...SECRETS, ...o });
  const ZEROS = "0".repeat(64);

  it.each([
    ["the all-zero key of the old Compose default", { SECRET_KEY: ZEROS }],
    ["one repeated byte", { SECRET_KEY: "ab".repeat(32) }],
    ["a short pattern", { SECRET_KEY: "0123".repeat(16) }],
    ["the same key as base64 zeros", { SECRET_KEY: Buffer.alloc(32).toString("base64") }],
    ["the old Compose token", { AUTH_TOKEN: "paneloom-dev-only-token" }],
    ["the Kubernetes example token", { AUTH_TOKEN: "example-not-a-real-token-replace-me" }],
    ["a repeated character", { AUTH_TOKEN: "t".repeat(32) }],
  ])("refuses %s, says how to generate one and never prints it", (_what, o) => {
    const name = Object.keys(o)[0]!;
    const e = problems(env(o)).format();
    expect(e).toMatch(new RegExp(`^ {2}${name}: refused, .*openssl rand -hex 32`, "m"));
    expect(e).not.toContain(Object.values(o)[0]!);
  });

  it("refuses them from a file too", () => {
    const dir = mkdtempSync(join(tmpdir(), "paneloom-weak-"));
    writeFileSync(join(dir, "k"), ZEROS + "\n");
    expect(problems({ DATABASE_URL: URL_OK, AUTH_TOKEN: TOKEN, SECRET_KEY_FILE: join(dir, "k") }).format()).toMatch(/^ {2}SECRET_KEY: refused/m);
  });

  it("still accepts a placeholder token only where there is no token check: migrate does not read it", () => {
    expect(() => loadConfig({ DATABASE_URL: URL_OK, AUTH_TOKEN: "paneloom-dev-only-token", SECRET_KEY: ZEROS }, "migrate")).not.toThrow();
  });

  it("accepts generated values", () => {
    expect(() => loadConfig(env({ AUTH_TOKEN: "3b9f0c7e5d1a4826b7c09e3f1d5a8b64c2e7f0a9d3b6851c4e7a2f9d0b3c6e18" }), "serve")).not.toThrow();
  });
});

describe("PUBLIC_URL (the Host allowlist, audit M6)", () => {
  const env = (o: Record<string, string> = {}) => ({ DATABASE_URL: URL_OK, ...SECRETS, ...o });

  it("is optional in token mode and unset means loopback only", () => {
    expect(loadConfig(env(), "serve").publicUrl).toBeUndefined();
  });

  it("is accepted in token mode, as an origin", () => {
    expect(loadConfig(env({ PUBLIC_URL: "https://paneloom.example.com" }), "serve").publicUrl).toBe("https://paneloom.example.com");
    expect(loadConfig(env({ PUBLIC_URL: "http://10.0.0.5:8080" }), "serve").publicUrl).toBe("http://10.0.0.5:8080");
  });

  it.each(["paneloom.example.com", "https://paneloom.example.com/app", "https://u:p@paneloom.example.com", "ftp://x.example"])(
    "refuses %s", (v) => {
      expect(problems(env({ PUBLIC_URL: v })).format()).toMatch(/^ {2}PUBLIC_URL: must be the origin/m);
    },
  );
});

describe("SECRET_KEY_PREVIOUS", () => {
  const PREV = "1d7e90b4c3a85f62e0d1b7a94c63f5082e9a1d4b7c0365f8a2e4d91b6c07f3a5";
  const env = (o: Record<string, string>) => ({ DATABASE_URL: URL_OK, ...SECRETS, ...o });

  it("is optional, and empty counts as unset", () => {
    expect(loadConfig(env({}), "serve").secretKeyPrevious).toBeUndefined();
    expect(loadConfig(env({ SECRET_KEY_PREVIOUS: "" }), "serve").secretKeyPrevious).toBeUndefined();
  });

  it("is read by serve and rekey, as hex, base64 or a file", () => {
    for (const cmd of ["serve", "rekey"] as const) expect(loadConfig(env({ SECRET_KEY_PREVIOUS: PREV }), cmd).secretKeyPrevious).toEqual(Buffer.from(PREV, "hex"));
    expect(loadConfig(env({ SECRET_KEY_PREVIOUS: Buffer.from(PREV, "hex").toString("base64") }), "rekey").secretKeyPrevious).toHaveLength(32);
    const dir = mkdtempSync(join(tmpdir(), "paneloom-prev-"));
    writeFileSync(join(dir, "p"), PREV + "\n");
    expect(loadConfig(env({ SECRET_KEY_PREVIOUS_FILE: join(dir, "p") }), "serve").secretKeyPrevious).toEqual(Buffer.from(PREV, "hex"));
  });

  it("rekey needs SECRET_KEY and DATABASE_URL", () => {
    const e = problems({ AUTH_TOKEN: TOKEN }, "rekey").format();
    expect(e).toMatch(/^ {2}DATABASE_URL: required/m);
    expect(e).toMatch(/^ {2}SECRET_KEY: required/m);
    expect(e).not.toMatch(/AUTH_TOKEN/);
  });

  it.each([
    ["invalid", { SECRET_KEY_PREVIOUS: "a".repeat(63) }, /^ {2}SECRET_KEY_PREVIOUS: must be 64 hex/m],
    ["weak", { SECRET_KEY_PREVIOUS: "0".repeat(64) }, /^ {2}SECRET_KEY_PREVIOUS: refused, .*openssl rand -hex 32/m],
    ["equal to SECRET_KEY", { SECRET_KEY_PREVIOUS: KEY }, /^ {2}SECRET_KEY_PREVIOUS: refused, it is the same key/m],
    ["equal in another form", { SECRET_KEY_PREVIOUS: Buffer.from(KEY, "hex").toString("base64") }, /^ {2}SECRET_KEY_PREVIOUS: refused, it is the same key/m],
    ["set twice", { SECRET_KEY_PREVIOUS: PREV, SECRET_KEY_PREVIOUS_FILE: "/nonexistent" }, /^ {2}SECRET_KEY_PREVIOUS: set either SECRET_KEY_PREVIOUS or SECRET_KEY_PREVIOUS_FILE, not both/m],
  ])("refuses a key that is %s, naming the variable and never the value", (_w, o, re) => {
    for (const cmd of ["serve", "rekey"] as const) {
      const e = problems(env(o), cmd).format();
      expect(e).toMatch(re);
      for (const v of Object.values(o)) expect(e).not.toContain(v);
    }
  });
});

describe("SMTP_FROM", () => {
  const env = { DATABASE_URL: URL_OK, ...SECRETS, SMTP_HOST: "smtp.example.test" };

  it("is refused at start when a send would refuse it", () => {
    for (const from of [".a@x.test", "a..b@x.test", "a.@x.test", "a@x.123"])
      expect(problems({ ...env, SMTP_FROM: from }).message).toContain("SMTP_FROM: must be one address");
    expect(loadConfig({ ...env, SMTP_FROM: "a.b@x.test" }, "serve")).toBeTruthy();
  });
});
