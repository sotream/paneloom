/** Pure parts of the accessibility check: which stories to open, how a violation matches the allowlist, and the report. No browser, no I/O. */

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** The WCAG 2.2 AA rule sets of axe-core. */
export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

/** A story is a fragment of a page, not a page: these two rules judge a whole page. */
export const OFF_RULES = ["region", "page-has-heading-one"] as const;

export type Violation = { story: string; theme: Theme; rule: string; impact: string; help: string; helpUrl: string; targets: string[] };
export type AllowEntry = { story: string; theme: Theme; rule: string; reason: string };

type StoryIndex = { entries?: Record<string, { id: string; type: string }> };

/** The ids of the stories (not the docs pages) of a Storybook `index.json`, in a stable order. */
export function storyIds(index: StoryIndex): string[] {
  return Object.values(index.entries ?? {})
    .filter((e) => e.type === "story")
    .map((e) => e.id)
    .sort();
}

const key = (v: { story: string; theme: string; rule: string }) => `${v.story}|${v.theme}|${v.rule}`;

/** An allowlist problem: an entry that is incomplete, repeated or not about a known theme. */
export function allowlistProblems(entries: readonly AllowEntry[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of entries) {
    const bad = !e.story || !e.rule || !e.reason.trim() || !THEMES.includes(e.theme);
    if (bad) out.push(`incomplete entry ${JSON.stringify(e)}`);
    else if (seen.has(key(e))) out.push(`repeated entry ${key(e)}`);
    seen.add(key(e));
  }
  return out;
}

/** Violations without an allowlist entry, and entries without a violation. A violation matches on story, theme and rule. */
export function compare(violations: readonly Violation[], allow: readonly AllowEntry[]): { unexpected: Violation[]; stale: AllowEntry[] } {
  const allowed = new Set(allow.map(key));
  const found = new Set(violations.map(key));
  return { unexpected: violations.filter((v) => !allowed.has(key(v))), stale: allow.filter((e) => !found.has(key(e))) };
}

/** The text of the failure: story, theme, rule, impact, the failing selectors and the help URL. */
export function report(unexpected: readonly Violation[], stale: readonly AllowEntry[], problems: readonly string[], offOrigin: readonly string[]): string {
  const lines: string[] = [];
  for (const v of unexpected) {
    lines.push(`${v.story} [${v.theme}] ${v.rule} (${v.impact}): ${v.help}`);
    for (const t of v.targets.slice(0, 3)) lines.push(`    ${t}`);
    if (v.targets.length > 3) lines.push(`    and ${v.targets.length - 3} more`);
    lines.push(`    ${v.helpUrl}`);
  }
  for (const e of stale) lines.push(`stale allowlist entry, no violation any more: ${e.story} [${e.theme}] ${e.rule}`);
  for (const p of problems) lines.push(`allowlist: ${p}`);
  for (const o of offOrigin) lines.push(`request to another origin: ${o}`);
  return lines.join("\n");
}
