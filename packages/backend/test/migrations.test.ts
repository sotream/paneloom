import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadMigrations, defaultMigrationsDir } from "../src/store/migrate.js";
import { redact } from "../src/logger.js";

describe("migration files", () => {
  const dir = defaultMigrationsDir();
  it("are named NNNN_name.sql, gap free, from 0001", () => {
    const files = readdirSync(dir).sort();
    files.forEach((f, i) => {
      expect(f).toMatch(/^[0-9]{4}_[a-z0-9_]+\.sql$/);
      expect(Number(f.slice(0, 4))).toBe(i + 1);
    });
    expect(files[0]).toBe("0001_baseline.sql");
  });

  it("there are no down migrations", () => {
    for (const f of readdirSync(dir)) expect(f).not.toMatch(/down|rollback|revert/i);
  });

  it("no migration contains a statement that cannot run inside a transaction", () => {
    for (const f of readdirSync(dir)) {
      const text = readFileSync(`${dir}/${f}`, "utf8").replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
      for (const re of [/\bconcurrently\b/i, /\bvacuum\b/i, /\balter\s+system\b/i, /\bcreate\s+database\b/i, /\bdrop\s+database\b/i, /\b(create|drop)\s+tablespace\b/i])
        expect(text, `${f} matches ${re}`).not.toMatch(re);
    }
  });

  it("checksum is sha256 of the file bytes", () => {
    const m = loadMigrations(dir)[0];
    expect(m?.name).toBe("baseline");
    expect(m?.checksum).toBe(
      createHash("sha256").update(readFileSync(`${dir}/0001_baseline.sql`)).digest("hex"),
    );
  });
});

describe("redact", () => {
  it("hides password and url", () => {
    const url = "postgres://paneloom:pw-canary-9f2@127.0.0.1:1/paneloom";
    expect(redact(`bad ${url} pw-canary-9f2`, url)).not.toContain("pw-canary-9f2");
  });
});
