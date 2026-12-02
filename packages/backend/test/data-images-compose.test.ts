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

// The support page, the test compose file, the `integration` and `data` jobs of the CI file and Dependabot agree on the servers (mysql-adapter, 4.1 to 4.4).
describe("the MySQL and MariaDB servers agree across the repository", () => {
  const read = (rel: string) => readFileSync(resolve(import.meta.dirname, "../../..", rel), "utf8");
  const compose = parse(read("packages/data/test/images/compose.yaml")) as { services: Record<string, { image: string }> };
  const ci = read(".github/workflows/ci.yaml");
  const job = (name: string) => {
    const from = ci.search(new RegExp(`^ {2}${name}:`, "m"));
    const rest = ci.slice(from + 1);
    const next = rest.search(/^ {2}[a-z-]+:/m);
    return next < 0 ? rest : rest.slice(0, next);
  };
  const images = (text: string) => [...text.matchAll(/^\s*image:\s*(\S+)/gm)].map((m) => m[1]!);
  const label = (image: string) => /^(mysql|mariadb):([\d.]+)@/.exec(image)!.slice(1).map((x, i) => (i === 0 ? (x === "mysql" ? "MySQL" : "MariaDB") : x)).join(" ");

  it("every image of the compose file and of the services of the integration job has a digest", () => {
    const refs = [...Object.values(compose.services).map((s) => s.image), ...images(job("integration"))];
    expect(refs.length).toBeGreaterThanOrEqual(5);
    for (const r of refs) expect(r, r).toMatch(/^[\w./-]+:[\w.-]+@sha256:[0-9a-f]{64}$/);
  });

  it("the integration job runs the images of MySQL 8.4 and MariaDB 11.8 of the compose file, with the variables the tests read", () => {
    const integration = job("integration");
    expect(images(integration)).toContain(compose.services["mysql84"]!.image);
    expect(images(integration)).toContain(compose.services["mariadb118"]!.image);
    // MySQL through a forward on 127.0.0.1:3306 to the mysql service, so that host localhost reaches it
    expect(integration).toMatch(/MYSQL_TEST_URL: mysql:\/\/root:\S+@127\.0\.0\.1:3306\/mysql/);
    expect(integration).toMatch(/n\.connect\(3306,"mysql"\)/);
    expect(integration).toMatch(/MARIADB_TEST_URL: mysql:\/\/root:\S+@mariadb:3306\/mysql/);
    expect(integration.match(/--health-cmd/g)).toHaveLength(3); // postgres, mysql, mariadb
  });

  it("the data job runs the script that starts every server of the compose file, and the script names them all", () => {
    expect(job("data")).toContain("pnpm --filter @paneloom/data test:integration");
    const script = read("packages/data/scripts/run-integration.mjs");
    expect(script).toContain("test/images/compose.yaml");
    for (const name of Object.keys(compose.services)) expect(script, name).toContain(`"${name}"`);
  });

  it("the support page names exactly the versions of the compose file, MySQL 8.0 as unsupported, and the untested servers", () => {
    const support = read("docs/support.md");
    const labels = Object.values(compose.services).map((s) => label(s.image));
    expect(labels.sort()).toEqual(["MariaDB 10.11", "MariaDB 11.8", "MySQL 8.4"]);
    for (const l of labels) expect(support, l).toContain(l);
    expect([...support.matchAll(/\b(MySQL|MariaDB) (\d+\.\d+)/g)].map((m) => `${m[1]} ${m[2]}`).filter((l) => !labels.includes(l))).toEqual(["MySQL 8.0"]);
    expect(support).toContain("MySQL 8.0 reached end of life and is not supported");
    for (const other of ["TiDB", "Vitess", "PlanetScale", "SingleStore", "Aurora", "Percona"]) expect(support, other).toContain(other);
  });

  it("Dependabot watches the directory of the compose file with the cooldown of the others", () => {
    const dependabot = parse(read(".github/dependabot.yml")) as { updates: { "package-ecosystem": string; directory: string; cooldown?: { "default-days": number } }[] };
    const entry = dependabot.updates.find((u) => u["package-ecosystem"] === "docker-compose" && u.directory === "/packages/data/test/images");
    expect(entry?.cooldown?.["default-days"]).toBe(7);
  });
});
