import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const docs = readdirSync(join(root, "docs")).filter((f) => f.endsWith(".md"));

/** The rows of the first Markdown table under `## <heading>`, as cell arrays. */
function table(md: string, heading: string): string[][] {
  const start = md.indexOf(`## ${heading}`);
  expect(start, heading).toBeGreaterThanOrEqual(0);
  const rest = md.slice(start + heading.length + 3);
  const end = rest.search(/\n## /);
  const lines = (end < 0 ? rest : rest.slice(0, end)).split("\n").filter((l) => l.startsWith("|"));
  return lines.slice(2).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
}

const paths = (cell: string) => [...cell.matchAll(/`([^`\s]+\/[^`\s]+|[A-Za-z0-9_.-]+\.(?:md|ya?ml|sh|ts|json))`/g)].map((m) => m[1] as string);

describe("threat model", () => {
  const md = read("docs/threat-model.md");
  const rows = table(md, "Threats");
  const REQUIRED = [
    /model output/i,
    /prompt injection/i,
    /write through a data source/i,
    /SQL injection/i,
    /credentials/i,
    /cross-site scripting/i,
    /request forgery/i,
    /CSV/,
    /token/i,
    /remote model/i,
    /large results|slow queries/i,
    /supply chain/i,
  ];

  it("has a row for each threat, with a control and evidence", () => {
    for (const re of REQUIRED) expect(rows.some((r) => re.test(r[0] ?? "")), String(re)).toBe(true);
    for (const r of rows) {
      expect(r).toHaveLength(3);
      expect((r[1] ?? "").length, r[0]).toBeGreaterThan(10);
      expect((r[2] ?? "").length, r[0]).toBeGreaterThan(3);
    }
  });

  it("names only paths that exist", () => {
    for (const r of rows) {
      const found = paths(r[2] ?? "");
      expect(found.length, r[0]).toBeGreaterThan(0);
      for (const p of found) expect(existsSync(join(root, p)), `${r[0]}: ${p}`).toBe(true);
    }
  });

  it("states the gaps", () => {
    const not = md.slice(md.indexOf("## Not covered"));
    expect(not).toMatch(/roles/);
    expect(not).toMatch(/per-user limits/);
    expect(not).toMatch(/shared token/);
    expect(not).toMatch(/rate limit/);
    expect(not).toContain("docs/release-checklist.md");
  });
});

/** Plain-text `openspec/changes/...` and `openspec/specs/...` paths in a text (ends at a space, quote, backtick, comma, paren or a trailing dot). */
const openspecPaths = (text: string) => [...text.matchAll(/openspec\/(?:changes|specs)\/[A-Za-z0-9_./-]*[A-Za-z0-9_/-]/g)].map((m) => m[0]);

describe("openspec paths in text", () => {
  it("the matcher finds the paths and the check fails for one that does not exist", () => {
    const found = openspecPaths("see (`openspec/changes/archive/2026-11-18-fk-joins/tasks.md`, x) and openspec/specs/roles. Also openspec/changes/no-such-change-xyz/tasks.md.");
    expect(found).toEqual(["openspec/changes/archive/2026-11-18-fk-joins/tasks.md", "openspec/specs/roles", "openspec/changes/no-such-change-xyz/tasks.md"]);
    expect(found.map((p) => existsSync(join(root, p)))).toEqual([true, true, false]);
  });

  // CHANGELOG.md is not scanned: it names removed or renamed changes as history.
  it("every plain-text path in README.md and docs/*.md exists", () => {
    for (const f of ["README.md", ...docs.map((d) => `docs/${d}`)]) {
      for (const p of openspecPaths(read(f))) expect(existsSync(join(root, p)), `${f} -> ${p}`).toBe(true);
    }
  });
});

describe("documents", () => {
  const files = ["README.md", ...docs.map((d) => `docs/${d}`)];

  it("have relative links that resolve", () => {
    for (const f of files) {
      for (const m of read(f).matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)(?:#[^)]*)?\)/g)) {
        const target = resolve(root, dirname(f), m[1] as string);
        expect(existsSync(target), `${f} -> ${m[1]}`).toBe(true);
      }
    }
  });

  it("are all indexed in docs/README.md", () => {
    const index = read("docs/README.md");
    for (const d of docs.filter((d) => d !== "README.md")) expect(index, d).toContain(d);
  });

  it("the support policy matches the repository", () => {
    const md = read("docs/support.md");
    const node = read(".nvmrc").trim().split(".")[0];
    expect(md).toContain(`Node.js ${node}`);
    const pg = /postgres:(\d+)-alpine/.exec(read("deploy/compose.yaml"))?.[1];
    expect(pg).toBeDefined();
    expect(md).toContain(`PostgreSQL ${pg}`);
    expect(read(".github/workflows/ci.yaml")).toContain(`postgres:${pg}-alpine`);
    for (const f of ["SECURITY.md", "docs/README.md"]) expect(read(f), f).toContain("support.md");
    expect(md).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    expect(md).not.toMatch(/\+?\d[\d\s().-]{8,}\d/);
  });

  it("the store check accepts the major of the Compose image and names the README sections", () => {
    const pg = /postgres:(\d+)-alpine/.exec(read("deploy/compose.yaml"))?.[1];
    const check = read("deploy/postgres-start/check-store.sh");
    expect(/^want=(\d+)$/m.exec(check)?.[1]).toBe(pg);
    expect(read("deploy/compose.yaml")).toContain("/paneloom/check-store.sh");
    expect(check).toContain(`Upgrading the store from PostgreSQL 18 to $want`);
    expect(check).toContain("Upgrading from PostgreSQL 17 to 18");
    const readme = read("deploy/README.md");
    expect(readme).toContain(`### Upgrading the store from PostgreSQL 18 to ${pg}`);
    expect(readme).toContain("### Upgrading from PostgreSQL 17 to 18");
  });

  it("the security guide names the tested OIDC provider and the version that CI pins", () => {
    const ci = read(".github/workflows/ci.yaml");
    const version = /quay\.io\/keycloak\/keycloak:(\d+\.\d+\.\d+)@sha256/.exec(ci)?.[1];
    expect(version).toBeDefined();
    expect(read("docs/security.md")).toContain(`Keycloak ${version}`);
    expect(read("docs/support.md")).toContain(`Keycloak ${version}`);
    expect(read("docs/security.md")).toMatch(/Other providers .* are not tested/);
  });

  it("the README links the guides", () => {
    const readme = read("README.md");
    for (const g of ["install", "security", "operations", "upgrade", "extending", "threat-model", "configuration", "api"]) {
      expect(readme, g).toContain(`docs/${g}.md`);
    }
  });

  it("the README's first run is short and honest", () => {
    const md = read("README.md");
    const start = md.search(/^## Run it/m);
    expect(start).toBeGreaterThanOrEqual(0);
    const rest = md.slice(start + 3);
    const section = rest.slice(0, Math.max(0, rest.search(/\n## /)) || undefined);
    const commands = [...section.matchAll(/```[a-z]*\n([\s\S]*?)```/g)].flatMap((m) => (m[1] as string).split("\n").filter((l) => l.trim() && !l.trim().startsWith("#")));
    expect(commands.length).toBeGreaterThan(0);
    expect(commands.length).toBeLessThanOrEqual(5);
    expect(section).toContain("PANELOOM_AUTH_TOKEN");
    expect(md).toMatch(/Apache-2\.0|not (yet )?(decided|licen[sc]ed)|licen[sc]e is not decided|To be decided/i);
    expect(md).toMatch(/no [a-z ]*image is published|not published|nothing is published/i);
  });

  it("the changelog lists the groups, and the text of its newest version fits a GitHub release", () => {
    const md = read("CHANGELOG.md");
    expect(md).toContain("## [Unreleased]");
    for (const g of ["Group 1", "Group 2", "Group 3", "Group 4", "Group 6a", "Group 6b", "Group 7"]) expect(md, g).toContain(g);
    const newest = md.split(/^## /m)[2] ?? "";
    expect(newest).toMatch(/^\[\d+\.\d+\.\d+\] - \d{4}-\d\d-\d\d\n/);
    expect(newest.length).toBeLessThan(100_000);
  });
});

/** Every file below `dir` (relative to the root), also inside folders such as `docs/eval-runs/<slug>/`. */
const filesUnder = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((n) => (statSync(join(root, dir, n)).isDirectory() ? filesUnder(`${dir}/${n}`) : [`${dir}/${n}`]));

describe("repository files", () => {
  const tracked = [
    "README.md",
    "CHANGELOG.md",
    "SECURITY.md",
    "CONTRIBUTING.md",
    "CODE_OF_CONDUCT.md",
    // Images are compressed binary: a random byte run can look like an address.
    ...filesUnder("docs").filter((f) => !/\.(png|jpe?g|gif|webp)$/i.test(f)),
  ].filter((f) => existsSync(join(root, f)));

  it("hold no email address, private key header or cloud key shape", () => {
    for (const f of tracked) {
      const text = read(f);
      expect(text, f).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.-]+/);
      expect(text, f).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----/);
      expect(text, f).not.toMatch(/\b(AKIA|ASIA)[0-9A-Z]{16}\b|\bghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/);
    }
  });
});

describe("release checklist", () => {
  const md = read("docs/release-checklist.md");
  const rows = [...table(md, "Before opening the repository (spec section 11)"), ...table(md, "Open-source hygiene")];

  it("gives every row a state and a reason", () => {
    expect(rows.length).toBeGreaterThan(10);
    for (const r of rows) {
      expect(r[1], r[0]).toMatch(/^(done|open: owner|open: later)$/);
      expect((r[2] ?? "").length, r[0]).toBeGreaterThan(5);
    }
  });

  it("cites existing paths for every done row", () => {
    for (const r of rows.filter((r) => r[1] === "done")) {
      const found = paths(r[2] ?? "");
      expect(found.length, r[0]).toBeGreaterThan(0);
      for (const p of found) expect(existsSync(join(root, p)), `${r[0]}: ${p}`).toBe(true);
    }
  });

  it("claims the licence only with the LICENSE file in place and the README naming it", () => {
    const row = rows.find((r) => /licen[sc]e/i.test(r[0] ?? ""));
    expect(row).toBeTruthy();
    if (row?.[1] === "done") {
      expect(read("LICENSE")).toContain("Apache License");
      expect(read("LICENSE")).toContain("Version 2.0, January 2004");
      expect(read("README.md")).toContain("Apache");
    }
  });

  it("claims the designer credit only with the agreed NOTICE in place", () => {
    const row = rows.find((r) => /designer credit/i.test(r[0] ?? ""));
    expect(row).toBeTruthy();
    if (row?.[1] === "done") {
      const notice = read("NOTICE");
      expect(notice).toContain("Copyright 2026 Andrii Prisniak and dokiart");
      expect(notice).toContain("dokiart (dokiart.com)");
      expect(notice).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
      expect(read("README.md")).toContain("dokiart");
      for (const file of ["README.md", "docs/README.md"]) {
        const text = read(file);
        expect(text, file).toContain("[dokiart.com](https://dokiart.com)");
        expect(text, file).toContain("[Andrii Prisniak](https://www.linkedin.com/in/andrii-prisniak/)");
      }
    }
  });

  it("does not claim the owner's items", () => {
    for (const name of [/threat model reviewed/i]) {
      const row = rows.find((r) => name.test(r[0] ?? ""));
      expect(row, String(name)).toBeTruthy();
      expect(row?.[1]).not.toBe("done");
    }
  });
});
