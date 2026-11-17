import type { ReplacePreview } from "./types.js";

/** Titles and widget rows shown in the confirm dialog; the counts are always exact. */
export const REPLACE_LIST_CAP = 100;

/** The designer's second sentence, verbatim. */
export const REPLACE_SAME_NAMES = "Widgets keep working if the columns they use have the same names.";

/** The first paragraph of the confirm dialog, by the number of dashboards on the source. */
export function dashboardsSentence(n: number): string {
  if (n === 0) return "No dashboard uses this source yet.";
  const lead = n === 1 ? "The dashboard on this source will read the new file." : n === 2 ? "Both dashboards on this source will read the new file." : `All ${n} dashboards on this source will read the new file.`;
  return `${lead} ${REPLACE_SAME_NAMES}`;
}

/** "The new file has 1200 rows and 8 columns (2 new, 1 not in the file, 1 with another type)." Brackets only for the non-zero counts. */
export function newFileLine({ rows, columns: c }: ReplacePreview): string {
  const counts: [number, string][] = [
    [c.added.length, "new"],
    [c.removed.length, "not in the file"],
    [c.retyped.length, "with another type"],
  ];
  const parts = counts
    .filter(([n]) => n !== 0)
    .map(([n, t]) => `${n} ${t}`);
  return `The new file has ${rows} rows and ${c.kept.length + c.retyped.length + c.added.length} columns${parts.length > 0 ? ` (${parts.join(", ")})` : ""}.`;
}

/** The affected widgets by dashboard, at most `REPLACE_LIST_CAP` widget rows; `more` is the exact number left out. Dashboards without an affected widget are not listed. */
export function affectedRows(preview: ReplacePreview): { groups: { id: string; title: string; rows: { id: string; text: string }[] }[]; more: number } {
  const now = new Map(preview.columns.retyped.map((c) => [c.name, c.to]));
  const problem = (c: { name: string; problem: string }) => (c.problem === "missing" ? `${c.name} is missing` : `${c.name} is now ${now.get(c.name) ?? "of another type"}`);
  let left = REPLACE_LIST_CAP;
  let shown = 0;
  const groups = preview.dashboards
    .filter((d) => d.widgets.length > 0)
    .flatMap((d) => {
      const widgets = d.widgets.slice(0, left);
      left -= widgets.length;
      shown += widgets.length;
      return widgets.length === 0 ? [] : [{ id: d.id, title: d.title, rows: widgets.map((w) => ({ id: w.id, text: `${w.title}: ${w.columns.map(problem).join("; ")}` })) }];
    });
  return { groups, more: preview.affected - shown };
}
