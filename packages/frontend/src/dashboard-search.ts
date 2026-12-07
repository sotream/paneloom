/** The search, the match line and the sorts of the Dashboards page (dashboards-toolbar). Pure: no React, no DOM. */

/** The type labels a person searches by and the match line shows. */
export const TYPE_LABEL: Record<string, string> = { KpiCard: "KPI", LineChart: "Line chart", BarChart: "Bar chart", DataTable: "Table", Filter: "Filter" };
const typeLabel = (type: string) => TYPE_LABEL[type] ?? type;

export type SearchWidget = { type: string; title?: string };
export type SearchRow = { id: string; title: string; updatedAt: string; sourceId: string; layout: readonly SearchWidget[] };

/** The words of a search text: split on spaces, lower case; none for an empty or spaces-only text. Accents are not folded. */
export const searchWords = (q: string): string[] => q.toLowerCase().split(/\s+/).filter(Boolean);

const has = (text: string | undefined, w: string) => text !== undefined && text.toLowerCase().includes(w);

/**
 * Whether a dashboard stays in the list: every word is in its name, its source's name, a widget's title or a widget's type label. With `match`, the words that the
 * name and the source did not match, and the widgets that carry one of them (for the match line).
 */
export function searchRow(row: SearchRow, sourceName: string, words: readonly string[]): { ok: boolean; widgets: SearchWidget[] } {
  if (words.length === 0) return { ok: true, widgets: [] };
  const rest = words.filter((w) => !has(row.title, w) && !has(sourceName, w));
  if (rest.length === 0) return { ok: true, widgets: [] };
  const inWidget = (x: SearchWidget, w: string) => has(x.title, w) || has(typeLabel(x.type), w);
  if (!rest.every((w) => row.layout.some((x) => inWidget(x, w)))) return { ok: false, widgets: [] };
  return { ok: true, widgets: row.layout.filter((x) => rest.some((w) => inWidget(x, w))) };
}

/**
 * "KPI: Revenue, Orders · Line chart: Revenue by month": the matched widgets grouped by type in the order of the types' first appearance, the titles after the type name,
 * only widgets with a title are listed; a type none of whose matched widgets has a title is the type alone (#878: "KPI: Orders", never "KPI: Orders + 1" or "KPI: KPI, Orders").
 */
export function matchLine(widgets: readonly SearchWidget[]): string {
  const groups = new Map<string, string[]>();
  for (const x of widgets) {
    const label = typeLabel(x.type);
    const g = groups.get(label) ?? [];
    if (x.title) g.push(x.title);
    groups.set(label, g);
  }
  return [...groups].map(([label, titles]) => (titles.length ? `${label}: ${titles.join(", ")}` : label)).join(" · ");
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const time = (r: { updatedAt: string }) => new Date(r.updatedAt).getTime();
const byUpdated = (a: SearchRow, b: SearchRow) => time(b) - time(a);

export type Sort = "updated" | "name";

/** "Last updated": `updatedAt`, newest first, then id. "Name A-Z": the name, case-insensitive, numbers in order, then `updatedAt`, newest first. */
export const compareRows = (sort: Sort) => (a: SearchRow, b: SearchRow) =>
  sort === "name" ? collator.compare(a.title, b.title) || byUpdated(a, b) || a.id.localeCompare(b.id) : byUpdated(a, b) || a.id.localeCompare(b.id);

/** The source choice for dashboards on sources the person cannot read. */
export const OTHER_SOURCES = "~other";

/** The Source menu: the sources that have a dashboard, A to Z, then "Other sources" when a dashboard is on a source that is not named. */
export function sourceChoices(rows: readonly SearchRow[], names: ReadonlyMap<string, string>): { value: string; label: string }[] {
  const seen = new Set(rows.map((r) => r.sourceId));
  const named = [...seen].filter((id) => names.has(id)).map((id) => ({ value: id, label: names.get(id) as string })).sort((a, b) => collator.compare(a.label, b.label));
  return [...named, ...([...seen].some((id) => !names.has(id)) ? [{ value: OTHER_SOURCES, label: "Other sources" }] : [])];
}

/** Whether a row is on the chosen source. */
export const onSource = (row: SearchRow, source: string | undefined, names: ReadonlyMap<string, string>) =>
  source === undefined || (source === OTHER_SOURCES ? !names.has(row.sourceId) : row.sourceId === source);
