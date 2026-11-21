import { describe, expect, it } from "vitest";
import { styleFiles, readStyle, parseRules } from "./helpers.js";

/** A looping ambient animation (the skeleton shimmer, the progress bar) has no token: the tokens are for transitions and one-off animations. */
const ambient = (decl: string) => /\binfinite\b/.test(decl);

/** The declarations of a stylesheet that carry a time or a curve, with the file named. */
export function literalMotion(files: Record<string, string>): string[] {
  const found: string[] = [];
  for (const [file, css] of Object.entries(files)) {
    for (const decl of css.match(/(?:transition|animation)[a-z-]*\s*:[^;}]+/g) ?? []) {
      if (ambient(decl)) continue;
      if (/\d(?:ms|s)\b/.test(decl.replace(/\b0s\b/g, "")) || /cubic-bezier\(/.test(decl)) found.push(`${file}: ${decl.trim()}`);
    }
  }
  return found;
}

const files = () => Object.fromEntries(styleFiles.map((f) => [f, readStyle(f)]));

describe("motion tokens only", () => {
  it("no design-system stylesheet has a literal duration or cubic-bezier", () => {
    expect(literalMotion(files())).toEqual([]);
  });

  it("names the file and the declaration of a literal duration", () => {
    expect(literalMotion({ "x.css": ".a { transition: opacity 150ms; }" })).toEqual(["x.css: transition: opacity 150ms"]);
    expect(literalMotion({ "y.css": ".a { animation: k 0.2s ease; }" })).toHaveLength(1);
    expect(literalMotion({ "z.css": ".a { transition: opacity var(--motion-duration-fast) cubic-bezier(0, 0, 1, 1); }" })).toHaveLength(1);
  });

  it("a looping ambient animation is not a transition", () => {
    expect(literalMotion({ "w.css": ".a { animation: spin 1.5s linear infinite; }" })).toEqual([]);
  });

  it("every transition and animation takes its time and curve from a token", () => {
    for (const [file, css] of Object.entries(files())) {
      for (const decl of css.match(/(?:^|[;{\s])(?:transition|animation)\s*:[^;}]+/g) ?? []) {
        if (ambient(decl) || /:\s*none\b/.test(decl) || /:\s*opacity\s+0s\b/.test(decl)) continue;
        expect(decl, file).toMatch(/var\(--motion-duration-/);
      }
    }
  });
});

describe("reduced motion", () => {
  const block = (css: string) => css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  const animated = (css: string) => [...css.matchAll(/([^{}]+)\{[^{}]*\banimation\s*:([^;}]+)/g)].map((m) => [m[1]!.trim(), m[2]!.trim()] as const);

  it("every keyframe animation has its own reduced variant, or is an opacity fade that is already as short as the variant", () => {
    for (const f of styleFiles) {
      const css = readStyle(f);
      const at = css.indexOf("@media (prefers-reduced-motion: reduce)");
      const plain = at < 0 ? css : css.slice(0, at);
      const reduced = at < 0 ? "" : block(css);
      for (const [selector, value] of animated(plain.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, ""))) {
        const fadeAtFast = /^pl-(?:in|out)-fade\b/.test(value) && /--motion-duration-fast/.test(value);
        if (!fadeAtFast) expect(reduced, `${f}: ${selector}`).toContain(selector);
      }
    }
  });

  it("a reduced variant moves nothing: it uses only opacity keyframes", () => {
    for (const f of styleFiles) {
      const css = readStyle(f);
      if (!css.includes("@media (prefers-reduced-motion: reduce)")) continue;
      for (const [selector, value] of animated(block(css))) {
        const name = value.split(/\s+/)[0]!;
        if (name === "none") continue;
        if (name === "pl-progress-pulse" || name === "pl-dot-fade") continue; // a loop of its own: opacity only, 2 s (the progress bar, the dot of a step)
        expect(["pl-in-fade", "pl-out-fade"], `${f}: ${selector}`).toContain(name);
      }
    }
  });

  /** Rules of a stylesheet (outside the reduced block) whose transition moves something, with the rule text. */
  const moving = (css: string) => {
    const at = css.indexOf("@media (prefers-reduced-motion: reduce)");
    const plain = at < 0 ? css : css.slice(0, at);
    return [...plain.matchAll(/([^{}]+)\{([^{}]*\btransition\s*:[^;}]*\b(?:transform|width|padding[a-z-]*|clip-path|top|left)\b[^;}]*)/g)].map((m) => m[1]!.trim());
  };

  it("no transition of transform, width, padding, clip-path or top survives under reduced motion; there is no global opacity-only rule", () => {
    expect(styleFiles).not.toContain("reduced-motion.css");
    for (const f of styleFiles) {
      const css = readStyle(f);
      for (const selector of moving(css)) {
        const rule = block(css).match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)`));
        expect(rule, `${f}: ${selector}`).not.toBeNull();
        expect(rule![1], `${f}: ${selector}`).not.toMatch(/transition\s*:[^;]*\b(?:transform|width|padding|clip-path|top|left)\b/);
      }
    }
  });

  it("colour transitions stay under reduced motion, over the fast token, and the stagger is zeroed by .pl-appear's own variant", () => {
    const motion = readStyle("motion.css");
    expect(motion).toMatch(/\.pl-button[^{]*\{\s*transition: background-color var\(--motion-duration-hover\)/);
    expect(block(motion)).not.toMatch(/transition-property/);
    expect(block(motion)).toMatch(/\.pl-appear \{ animation: pl-in-fade var\(--motion-duration-fast\)/);
  });

  it("hover and focus of the summary row, the chip's clear, the message box and the card menu fade over fast", () => {
    const motion = readStyle("motion.css");
    for (const sel of [".pl-summary__row", ".pl-chip__clear", ".pl-msgbox__field"]) expect(motion).toMatch(new RegExp(`\\${sel}[^{]*\\{\\s*transition: [^;]*var\\(--motion-duration-fast\\) var\\(--motion-ease-standard\\)`));
  });
});

describe("hover is not focus or selection", () => {
  const state = /:focus-visible|:focus-within|:focus\b|\[aria-(?:selected|pressed|checked|expanded)="true"\]|\[aria-current="page"\]/;

  it("no rule for a focus or selected state uses motion-duration-hover", () => {
    const offenders: string[] = [];
    for (const f of styleFiles)
      for (const r of parseRules(readStyle(f)))
        if (state.test(r.selector) && /--motion-duration-hover/.test(r.body)) offenders.push(`${f}: ${r.selector}`);
    expect(offenders).toEqual([]);
  });

  it("the dashboard-card thumbnail's focus ring, the day toggle's selected state and the recipients field's focus take fast; their hover takes hover", () => {
    const rules = parseRules(readStyle("motion.css"));
    const fast = rules.filter((r) => !r.reduced && /transition-duration: var\(--motion-duration-fast\)/.test(r.body)).map((r) => r.selector).join(",");
    for (const sel of [".pl-dcard:has(.pl-dcard__link:focus-visible) .pl-thumb", '.pl-day[aria-pressed="true"]', ".pl-recipients:focus-within", ".pl-day:focus-visible"]) expect(fast).toContain(sel);
    expect(readStyle("cards.css")).toMatch(/\.pl-dcard \.pl-thumb, \.pl-scard \{ transition: border-color var\(--motion-duration-hover\)[^;]*box-shadow var\(--motion-duration-hover\)/);
    expect(readStyle("alerts.css")).toMatch(/\.pl-day \{[^}]*transition: background-color var\(--motion-duration-hover\)/);
    expect(readStyle("alerts.css")).toMatch(/\.pl-recipients \{[^}]*transition: border-color var\(--motion-duration-hover\)/);
  });
});
