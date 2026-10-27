import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";

const URL_OK = "postgres://u:p@db.example/paneloom";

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
    const c = loadConfig({ DATABASE_URL: URL_OK, PORT: "", LOG_LEVEL: "" }, "serve");
    expect(c).toMatchObject({ port: 8080, shutdownTimeout: 30, logLevel: "info", autoMigrate: false });
  });
});

describe("validation", () => {
  it.each([
    ["PORT", "abc"], ["PORT", "0"], ["PORT", "65536"], ["PORT", "-1"], ["PORT", "8080.5"], ["PORT", "0x50"],
    ["SHUTDOWN_TIMEOUT", "0"], ["SHUTDOWN_TIMEOUT", "601"], ["SHUTDOWN_TIMEOUT", "abc"],
    ["LOG_LEVEL", "loud"],
    ["AUTO_MIGRATE", "yes"], ["AUTO_MIGRATE", "1"], ["AUTO_MIGRATE", "TRUE"],
    ["DATABASE_URL", "mysql://u:p@h/db"], ["DATABASE_URL", "not a url"], ["DATABASE_URL", "postgres://"],
  ])("rejects %s=%s", (name, value) => {
    const env: Record<string, string> = { DATABASE_URL: URL_OK, [name]: value };
    const e = problems(env);
    expect(e.format().startsWith("paneloom: invalid configuration\n")).toBe(true);
    expect(e.format()).toMatch(new RegExp(`^  ${name}: `, "m"));
  });

  it.each([["PORT", "1"], ["PORT", "65535"], ["SHUTDOWN_TIMEOUT", "1"], ["SHUTDOWN_TIMEOUT", "600"]])(
    "accepts boundary %s=%s",
    (name, value) => {
      expect(() => loadConfig({ DATABASE_URL: URL_OK, [name]: value }, "serve")).not.toThrow();
    },
  );

  it("accepts a unix socket URL", () => {
    expect(() =>
      loadConfig({ DATABASE_URL: "postgres:///paneloom?host=/var/run/postgresql" }, "serve"),
    ).not.toThrow();
  });

  it("reports all problems at once", () => {
    const lines = problems({ PORT: "abc", LOG_LEVEL: "loud" }).format().trim().split("\n");
    expect(lines).toHaveLength(4);
    expect(lines.slice(1).map((l) => l.split(":")[0])).toEqual(["  PORT", "  LOG_LEVEL", "  DATABASE_URL"]);
  });

  it("never prints the secret", () => {
    expect(problems({ DATABASE_URL: "mysql://user:s3cr3t-canary@host/db" }).format()).not.toContain("s3cr3t-canary");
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
      const c = loadConfig({ DATABASE_URL_FILE: file("a", URL_OK + tail) }, "serve");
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

  it("never prints file contents", () => {
    const p = file("d", "mysql://user:file-canary@h/db");
    expect(problems({ DATABASE_URL_FILE: p }).format()).not.toContain("file-canary");
  });
});
