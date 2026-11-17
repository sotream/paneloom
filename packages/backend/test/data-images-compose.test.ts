import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

// The database servers of the MySQL and MariaDB tests of @paneloom/data. The file once did not parse (an unquoted ${...} in a flow mapping).
const FILE = resolve(import.meta.dirname, "../../data/test/images/compose.yaml");

describe("packages/data/test/images/compose.yaml", () => {
  const doc = parse(readFileSync(FILE, "utf8")) as { services: Record<string, { image: string; ports: string[]; environment: Record<string, string> }> };
  it("parses, with the three servers, each image pinned by digest", () => {
    expect(Object.keys(doc.services).sort()).toEqual(["mariadb1011", "mariadb118", "mysql84"]);
    for (const s of Object.values(doc.services)) expect(s.image).toMatch(/^(mysql|mariadb):[\d.]+@sha256:[0-9a-f]{64}$/);
  });
  it("binds to the loopback and takes the root password from one variable with a default", () => {
    for (const s of Object.values(doc.services)) {
      expect(s.ports.every((p) => p.startsWith("127.0.0.1:"))).toBe(true);
      expect(Object.values(s.environment)).toEqual(["${PA_DATA_TEST_DB_PASSWORD:-test-only-root}"]);
    }
  });
});
