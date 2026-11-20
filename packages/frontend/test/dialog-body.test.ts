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
    // Webhooks.tsx renders its Add (`webhook`) and Rename (`confirm`) dialogs from one `content` that holds the one DialogBody: that file may count one body fewer
    const SHARED: Record<string, number> = { "screens/Webhooks.tsx": 1 };
    it(`${f.slice(src.length + 1)} has a <DialogBody> for every <Dialog`, () => {
      const text = readFileSync(f, "utf8");
      const dialogs = (text.match(/<Dialog[\s>]/g) ?? []).length;
      const bodies = (text.match(/<DialogBody>/g) ?? []).length;
      expect(bodies).toBeGreaterThanOrEqual(dialogs - (SHARED[f.slice(src.length + 1)] ?? 0));
    });
  }
});
