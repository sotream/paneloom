import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("the sheet button's marks (ask-ai-panel-scope)", () => {
  const css = readFileSync(join(__dirname, "../src/ui/ui.css"), "utf8");
  it("the working plate and the unread dot are absolute in the button's top right corner", () => {
    expect(css).toMatch(/\.chat-open \{[^}]*position: fixed/);
    for (const sel of [".chat-open .pl-chat__working", ".chat-open .chat-open__dot"]) {
      const rule = css.split("\n").find((l) => l.startsWith(`${sel} {`)) ?? "";
      expect(rule, sel).toContain("position: absolute");
      expect(rule, sel).toContain("top: 10px");
      expect(rule, sel).toContain("right: 10px");
      expect(rule, sel).toContain("transform: translate(50%, -50%)");
    }
  });
});
