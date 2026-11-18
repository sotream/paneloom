import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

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
