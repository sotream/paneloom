import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";

const URL_OK = "postgres://u:p@db.example/paneloom";
const TOKEN = "t".repeat(32);
const KEY = "a".repeat(64);
const SECRETS = { AUTH_TOKEN: TOKEN, SECRET_KEY: KEY };

function problems(env: Record<string, string>, cmd: "serve" | "migrate" | "healthcheck" = "serve") {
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
    const raw = Buffer.alloc(32, 9);
    for (const k of ["b".repeat(64), raw.toString("base64"), raw.toString("base64url"), raw.toString("base64").replace(/\+/g, "-").replace(/\//g, "_")])
      expect(loadConfig({ ...base, SECRET_KEY: k }, "serve").secretKey).toHaveLength(32);
    expect(() => loadConfig({ ...base, SECRET_KEY: Buffer.alloc(31).toString("base64") }, "serve")).toThrow();
  });

  it("limits the token to printable ASCII without whitespace", () => {
    for (const t of ["a b".padEnd(20, "x"), "x".repeat(257), "tøken".padEnd(20, "x"), "x".repeat(15)])
      expect(() => loadConfig({ ...base, AUTH_TOKEN: t }, "serve"), t).toThrow();
    expect(loadConfig({ ...base, AUTH_TOKEN: "x".repeat(256) }, "serve").authToken).toHaveLength(256);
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

  it("reads secrets from files and ignores the variables for other commands", () => {
    const dir = mkdtempSync(join(tmpdir(), "cfg2-"));
    writeFileSync(join(dir, "t"), `${TOKEN}\n`);
    expect(loadConfig({ DATABASE_URL: URL_OK, SECRET_KEY: KEY, AUTH_TOKEN_FILE: join(dir, "t") }, "serve").authToken).toBe(TOKEN);
    expect(() => loadConfig({ DATABASE_URL: URL_OK, AUTH_TOKEN: "x" }, "migrate")).not.toThrow();
  });
});
