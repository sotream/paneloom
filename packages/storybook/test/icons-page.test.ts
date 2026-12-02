import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const story = readFileSync(resolve(import.meta.dirname, "../stories/Icons.stories.tsx"), "utf8");

describe("Foundations / Icons (#734)", () => {
  it("takes the list of icons from the exports of icons.tsx and the catalogue, not from a list written by hand", () => {
    expect(story).toMatch(/Object\.entries\(icons\)/);
    expect(story).toMatch(/ICON_CATALOGUE\[name\]/);
    expect(story).not.toMatch(/from "lucide-react"/);
  });

  it("a toggle card is the real control: IconButton with the icons' own turn and shown, and the quiet-after-press rule", () => {
    for (const part of ["<SunIcon turn={turn} />", "<MoonIcon turn={turn} />", "<EyeIcon shown={shown} />", "pressed={shown}", "pressed={pinned}", "<PinFilledIcon />", "<SortAscIcon />", "<SortDescIcon />"]) expect(story, part).toContain(part);
    expect((story.match(/quietAfterPress/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it("the toggle pairs name the state in aria-label or aria-pressed", () => {
    expect(story).toMatch(/Switch to (?:light|dark) theme/);
    expect(story).toMatch(/\$\{shown \? "Hide" : "Show"\} password/);
    expect(story).toMatch(/Sort direction: (?:highest|lowest) first/);
    expect(story).toMatch(/aria-label="Pin Title" pressed=\{pinned\}/);
  });
});
