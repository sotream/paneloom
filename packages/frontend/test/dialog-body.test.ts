import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const src = resolve(import.meta.dirname, "../src");
const tsx = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tsx(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : []));

describe("every dialog of the app scrolls its body (alerts-review-448 4.4)", () => {
  const files = tsx(src).filter((f) => /<Dialog[\s>]/.test(readFileSync(f, "utf8")));

  it("finds the screens that render a Dialog (the scan is not vacuous)", () => {
    expect(files.map((f) => f.slice(src.length + 1)).sort()).toEqual(
      expect.arrayContaining(["screens/Access.tsx", "screens/ReplaceFile.tsx", "screens/Settings.tsx", "screens/Sources.tsx", "screens/Webhooks.tsx", "screens/dashboard-header.tsx", "screens/report-dialog.tsx", "ui/index.tsx"]),
    );
  });

  for (const f of files) {
    // two dialogs of Webhooks share one `content`, so the count of bodies can be below the count of dialogs: the file must render one
    it(`${f.slice(src.length + 1)} renders a <DialogBody>`, () => {
      expect(readFileSync(f, "utf8")).toMatch(/<DialogBody>/);
    });
  }
});
