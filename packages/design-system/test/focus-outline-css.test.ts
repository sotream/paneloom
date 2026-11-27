import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

// The app's ui.css has a global `:focus-visible { outline }` that loads after the design system. A bare class rule with
// `outline: none` (0,1,0) loses to it, so every such rule needs a `.x:focus-visible` twin that wins (#735).
const dir = resolve(import.meta.dirname, "../src/styles");
it("every bare-selector outline: none has a :focus-visible rule", () => {
  const missing: string[] = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".css"))) {
    const css = readFileSync(resolve(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));
    for (const { sel, body } of rules) {
      if (!/outline:\s*none/.test(body) || /:focus|:hover/.test(sel)) continue;
      const twin = rules.some((r) => r.sel.split(",").some((s) => s.trim() === `${sel}:focus-visible`) && /outline:\s*none/.test(r.body));
      if (!twin) missing.push(`${f}: ${sel}`);
    }
  }
  expect(missing).toEqual([]);
});
