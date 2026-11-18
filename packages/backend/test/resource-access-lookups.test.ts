import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Schema } from "@paneloom/data";
import { cutSchema } from "../src/api/dashboards.js";
import { schemaLines } from "../src/copy.js";

// per-resource-access design 6: the purpose is written at every call site, and nothing but store.ts names the unfiltered lookup.
const SRC = join(import.meta.dirname, "../src");
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : []));
const text = (f: string) => readFileSync(join(SRC, f), "utf8");

describe("the source of a dashboard is read with its purpose", () => {
  it("only store.ts names the unfiltered source lookup", () => {
    const named = files(SRC).filter((f) => /findSourceUnchecked/.test(readFileSync(f, "utf8")));
    expect(named).toEqual([join(SRC, "api/store.ts")]);
    expect(text("api/store.ts")).not.toMatch(/export (async )?function findSourceUnchecked/);
  });

  it('the run path and copy say "run"; no model route does', () => {
    expect(text("api/execute-widget.ts")).toMatch(/sourceOfAuthorized\(pool, d, "run"\)/);
    expect(text("api/dashboards.ts")).toMatch(/sourceOfAuthorized\(pool, d, "run"\)/);
    for (const f of ["api/chat.ts", "api/generate.ts"]) {
      expect(text(f), f).not.toMatch(/sourceOfAuthorized\([^)]*"run"/);
      for (const line of text(f).split("\n").filter((l) => /\bfindSource\(/.test(l) && !l.includes("import"))) expect(line, f).toContain('need: "use"');
    }
  });
});

describe("the source grant on the model routes", () => {
  it('chat (both verbs), generate and the dashboard save read the source with "use"', () => {
    expect(text("api/chat.ts").match(/sourceOfAuthorized\(pool, d, "use", req\.actor\)/g)).toHaveLength(2);
    expect(text("api/generate.ts")).toMatch(/sourceOfAuthorized\(pool, d, "use", req\.actor\)/);
    expect(text("api/dashboards.ts")).toMatch(/sourceOfAuthorized\(pool, current, "use", req\.actor\)/);
  });

  it("a cut schema names no other table, and no relation to one", () => {
    const col = { name: "id", type: "number", nativeType: "int", nullable: false } as const;
    const schema = {
      namespace: "crm", truncated: false,
      tables: ["leads", "customers", "salaries"].map((name) => ({ name, kind: "table" as const, columns: [col] })),
      relations: [{ name: "leads_customer_fk", from: "leads", to: "customers", columns: [{ from: "id", to: "id" }], childIndexed: true }],
    } as unknown as Schema;
    const cut = cutSchema(schema, ["leads"]);
    const text = schemaLines(cut, []).join("\n");
    expect(text).toContain("leads");
    expect(text).not.toMatch(/customers|salaries/);
    expect(cut.relations).toEqual([]);
    expect(cutSchema(schema, ["leads", "customers"]).relations).toHaveLength(1);
  });
});
