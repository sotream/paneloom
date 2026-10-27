import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const pkg = resolve(import.meta.dirname, "..");
const dist = join(pkg, "dist");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

describe("built output", () => {
  it("is self-contained and contains Paneloom", () => {
    execFileSync("pnpm", ["exec", "vite", "build"], { cwd: pkg, stdio: "pipe" });
    const files = walk(dist);
    const html = readFileSync(join(dist, "index.html"), "utf8");
    const js = files.filter((f) => f.endsWith(".js")).map((f) => readFileSync(f, "utf8"));
    expect(html.includes("Paneloom") || js.some((s) => s.includes("Paneloom"))).toBe(true);
    for (const f of files.filter((f) => /\.(html|css)$/.test(f))) {
      const text = readFileSync(f, "utf8");
      const targets = [
        ...text.matchAll(/(?:src|href)=["']([^"']+)["']/g),
        ...text.matchAll(/@import\s+(?:url\()?["']?([^"')\s;]+)/g),
        ...text.matchAll(/url\(\s*["']?([^"')]+)/g),
      ].map((m) => m[1] ?? "");
      for (const t of targets) expect(t, f).not.toMatch(/^(https?:)?\/\//);
    }
  });
});
