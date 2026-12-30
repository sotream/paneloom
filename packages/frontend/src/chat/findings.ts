import { differenceNote, groupedCount } from "@paneloom/design-system";
import type { FindingDetailView, FindingGroupView } from "../types.js";

/** `value-merge-chat`: from this many groups on a finding is compact cards; above it, one summary card. Constants of the code, not settings. */
export const VALUE_FINDING_COMPACT_MAX = 20;
/** `Review top 5` stops after this many groups. */
export const VALUE_FINDING_REVIEW_TOP = 5;
/** Compact cards shown before "<k> more groups". */
const COMPACT_SHOWN = 3;
/** More decided groups than this are told in one line per result, not one line each. */
const LINES_MAX = 5;

export type FindingAction = "keep" | "edit" | "merge" | "add" | "review" | "reviewTop";
/** A button: what it does, to which groups (indexes of the finding's groups), and its label. */
export type FindingButton = { id: string; act: FindingAction; label: string; groups: number[]; main?: true };

export type FindingBlock =
  | { kind: "line"; key: string; text: string }
  | { kind: "card"; key: string; index: number; variant: "full" | "compact"; lead: string; name: string; rows: string; spellings: { value: string; rows: number }[]; more: number; note: string | undefined; buttons: FindingButton[]; /** The line above the card of a group under review. */ intro?: string }
  | { kind: "summary"; key: string; headline: string; top: { title: string; meta: string }[]; more: string | undefined; limit: string | undefined; buttons: FindingButton[] }
  | { kind: "actions"; key: string; buttons: FindingButton[] };

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
export const rowsText = (n: number) => `${groupedCount(n)} ${plural(n, "row", "rows")}`;
const spellingsOf = (g: FindingGroupView) => `${g.values.length} ${plural(g.values.length, "spelling", "spellings")}`;

/** The name rule of `value-rules`: 1 to 100 characters, no control character. */
// eslint-disable-next-line no-control-regex -- control characters are what the rule rejects
export const nameError = (name: string): string | undefined => (/[\u0000-\u001f\u007f]/.test(name) || name.trim().length < 1 || name.trim().length > 100 ? "Enter a name of 1 to 100 characters." : undefined);

const share = (part: number, whole: number) => {
  if (whole <= 0) return "<1%";
  const p = (part / whole) * 100;
  return p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`;
};

const KEEP = (groups: number[], label = "Keep separate"): FindingButton => ({ id: "keep", act: "keep", label, groups });

/** A group's decision as a quiet line. */
function lineOf(d: FindingDetailView, g: FindingGroupView, i: number): FindingBlock {
  if (g.status === "kept") return { kind: "line", key: `l${i}`, text: `“${g.name}” · ${spellingsOf(g)} · kept separate` };
  return { kind: "line", key: `l${i}`, text: d.kind === "add" ? `Added ${spellingsOf(g)} to “${g.name}”.` : `Merged ${spellingsOf(g)} as “${g.name}”.` };
}

/** The lines of the decided groups: one each, or, when there are many, one per result. */
function decidedLines(d: FindingDetailView, all: number[]): FindingBlock[] {
  // the groups of a bulk pick are told once, by the answer
  const decided = all.filter((i) => !d.groups[i]!.bulk);
  if (decided.length <= LINES_MAX) return decided.map((i) => lineOf(d, d.groups[i]!, i));
  const out: FindingBlock[] = [];
  const merged = decided.filter((i) => d.groups[i]!.status === "merged");
  const kept = decided.length - merged.length;
  if (merged.length > 0) out.push({ kind: "line", key: "lm", text: `Merged ${merged.length} groups in “${d.column}”, ${merged.reduce((n, i) => n + d.groups[i]!.values.length, 0)} spellings in all.` });
  if (kept > 0) out.push({ kind: "line", key: "lk", text: `Kept ${kept} ${plural(kept, "group", "groups")} in “${d.column}” separate.` });
  return out;
}

/** The note line of a group: what differs, and, for a group the engine cut, that only the listed spellings are merged. */
function noteOf(g: FindingGroupView): string | undefined {
  const base = differenceNote(g.values.map((v) => v.value));
  return g.more ? [base, "Only the 20 spellings listed are merged."].filter(Boolean).join(" ") : base;
}

/** The note line of a suggestion of a model (`value-merge-chat`, "A suggestion is a finding that a person confirms"; for review by the designer): a judgement, not a mechanical match. */
export const AI_NOTE = "Suggested by AI. These may be the same place.";

function cardOf(d: FindingDetailView, i: number, variant: "full" | "compact", buttons: boolean): FindingBlock {
  const g = d.groups[i]!;
  const add = d.kind === "add";
  const lead = add ? `${g.values.length} new ${plural(g.values.length, "spelling", "spellings")}` : spellingsOf(g);
  return {
    kind: "card",
    key: `c${i}`,
    index: i,
    variant,
    lead,
    name: g.name,
    rows: rowsText(g.rows),
    spellings: g.values,
    more: 0,
    note: d.origin === "ai" ? AI_NOTE : noteOf(g),
    buttons: !buttons || variant === "compact" ? [] : add ? [KEEP([i]), { id: "add", act: "add", label: `Add to “${g.name}”`, groups: [i], main: true }] : [KEEP([i]), { id: "edit", act: "edit", label: "Edit name", groups: [i] }, { id: "merge", act: "merge", label: "Merge", groups: [i], main: true }],
  };
}

/** The review order: the largest group (by rows) first. */
const bySize = (d: FindingDetailView) => d.groups.map((_, i) => i).sort((a, b) => d.groups[b]!.rows - d.groups[a]!.rows || a - b);

/**
 * What the panel shows for a finding: a list of blocks (cards, lines, action rows) decided by the number of groups, the groups' states and the person's pick of a review.
 * `canAct`: the buttons show (an open finding, no turn running, an editor). `reviewing`: the person pressed `Review each` / `Review top 5` (kept in the panel; a reload shows a review by the states).
 */
export function layoutOf(d: FindingDetailView, o: { canAct: boolean; reviewing: boolean }): FindingBlock[] {
  // the groups merged in another dashboard fold into one line; the rest is drawn as if they were not there
  const here = d.groups.map((_, i) => i).filter((i) => !d.groups[i]!.elsewhere);
  const total = here.length;
  const pending = bySize(d).filter((i) => d.groups[i]!.status === "pending");
  const decided = here.filter((i) => d.groups[i]!.status !== "pending");
  const blocks: FindingBlock[] = [];
  const act = (key: string, buttons: FindingButton[]) => {
    if (o.canAct && pending.length > 0) blocks.push({ kind: "actions", key, buttons });
  };
  const all = (n: number): FindingButton => ({ id: "all", act: "merge", label: `Merge all ${n}`, groups: pending, main: true });
  const inReview = decided.length > 0 || o.reviewing;
  if (here.length < d.groups.length) blocks.push({ kind: "line", key: "elsewhere", text: "Merged in another dashboard." });
  /** The line about other dashboards, above what merges. */
  const done = () => {
    const n = d.others ?? 0;
    if (!d.open || pending.length === 0 || n <= 0) return blocks;
    let at = blocks.findIndex((b) => b.kind === "summary" || (b.kind === "card" && b.variant === "full"));
    if (at < 0) at = blocks.findIndex((b) => b.kind === "actions");
    blocks.splice(at < 0 ? blocks.length : at, 0, { kind: "line", key: "others", text: `The numbers will also change in ${n} other ${plural(n, "dashboard", "dashboards")}.` });
    return blocks;
  };

  if (d.kind === "add" || (!inReview && total <= 3)) {
    for (const i of d.kind === "add" ? decided.concat(pending) : [...pending]) {
      if (d.groups[i]!.status === "pending") blocks.push(cardOf(d, i, "full", o.canAct));
      else blocks.push(lineOf(d, d.groups[i]!, i));
    }
    if (d.kind !== "add" && pending.length >= 2) act("all", [all(pending.length)]);
    return done();
  }

  if (!inReview) {
    const changing = (i: number) => d.groups[i]!.changeRows;
    const sorted = [...pending].sort((a, b) => changing(b) - changing(a) || a - b);
    if (total <= VALUE_FINDING_COMPACT_MAX) {
      for (const i of sorted.slice(0, COMPACT_SHOWN)) blocks.push(cardOf(d, i, "compact", false));
      const rest = sorted.slice(COMPACT_SHOWN);
      if (rest.length > 0) blocks.push({ kind: "line", key: "more", text: `${rest.length} more ${plural(rest.length, "group", "groups")} · ${rowsText(rest.reduce((n, i) => n + changing(i), 0))} to change` });
      act("set", [KEEP(pending), { id: "review", act: "review", label: "Review each", groups: pending }, all(pending.length)]);
      return done();
    }
    const sum = here.reduce((n, i) => n + d.groups[i]!.rows, 0);
    const top = sorted.slice(0, 3).map((i) => ({ title: `“${d.groups[i]!.name}”`, meta: `${spellingsOf(d.groups[i]!)} · ${rowsText(d.groups[i]!.rows)}` }));
    const limit = [d.more ? "The numbers are for the groups read, not for the whole column." : undefined, d.partial ? "The column was read over its first 100,000 rows." : undefined].filter(Boolean).join(" ");
    blocks.push({
      kind: "summary",
      key: "summary",
      headline: d.more ? `50+ groups · ${rowsText(sum)} · ${share(sum, d.rows)} of the rows read` : `${total} groups · ${rowsText(sum)} · ${share(sum, d.rows)}`,
      top,
      more: total > 3 ? `and ${total - 3} more` : undefined,
      limit: limit || undefined,
      buttons: o.canAct ? [KEEP(pending), { id: "reviewTop", act: "reviewTop", label: `Review top ${VALUE_FINDING_REVIEW_TOP}`, groups: pending }, all(pending.length)] : [],
    });
    return done();
  }

  // in review: what was decided as lines, then the next group, or, after the top five of a long list, what is left
  blocks.push(...decidedLines(d, decided));
  if (pending.length === 0) return done();
  if (total > VALUE_FINDING_COMPACT_MAX && decided.length >= VALUE_FINDING_REVIEW_TOP) {
    const rows = pending.reduce((n, i) => n + d.groups[i]!.changeRows, 0);
    blocks.push({ kind: "line", key: "left", text: `${pending.length} ${plural(pending.length, "group", "groups")} left, ${rowsText(rows)} to change` });
    act("rest", [KEEP(pending), { id: "rest", act: "merge", label: "Merge the rest", groups: pending, main: true }]);
    return done();
  }
  const counted = total > 3 && total <= VALUE_FINDING_COMPACT_MAX;
  blocks.push({ ...cardOf(d, pending[0]!, "full", o.canAct), ...(counted && { intro: `Group ${decided.length + 1} of ${total}. Largest first.` }) } as FindingBlock);
  return done();
}
