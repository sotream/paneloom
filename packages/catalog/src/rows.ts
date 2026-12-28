// The rows of a dashboard (layout-rules "Row rules" to "Moves and resizes"). A light entry: no zod, so the browser bundle can import it.
import type { ComponentName } from "./schema.js";

type RowComponent = Exclude<ComponentName, "Filter">;
type Bucket = "hour" | "day" | "week" | "month" | "quarter" | "year";

function freeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) freeze(v);
  }
  return value;
}

export const rowRules = freeze({
  maxPerRow: 4,
  kpiShareW: 3,
  defaultH: { KpiCard: 2, LineChart: 4, BarChart: 4, DataTable: 5 },
  minW: { KpiCard: 2, LineChart: 3, BarChart: 3, DataTable: 3 },
  minH: { KpiCard: 2, LineChart: 3, BarChart: 3, DataTable: 3 },
  maxH: 8,
  minWidthPx: { KpiCard: 200, LineChart: 300, BarChart: 300, DataTable: 320 },
  rowsFromPx: 600,
  longLine: { lines: 3, points: 90 },
});

const COLUMNS = 12;
/** The rows of the grid (`layoutRules.maxRows`). */
const MAX_ROWS = 200;
const GUTTER_PX = 16;
/** A stored table may be this high (the catalog allowed it before the rows); by hand it can only be made lower. */
const TABLE_MAX_H = 12;
/** A LineChart with several measures needs this many rows (validator: "A LineChart with several measures needs four rows"). */
const SEVERAL_SERIES_MIN_H = 4;

export type Layout = { col: number; row: number; w: number; h: number };
/** What the rows need of a widget; a dashboard `Widget` fits. */
export type RowWidget = {
  id: string;
  component: ComponentName;
  layout: Layout;
  query: {
    measures: readonly unknown[];
    dimensions: readonly { field: string; table?: string | undefined; bucket?: string | undefined }[];
    filters: readonly { field: string; table?: string | undefined; op: string; value?: unknown }[];
  };
};
/** A row: its widgets in order, their widths in twelfths (adding up to 12) and the row's height in rows. */
export type Row<W extends RowWidget = RowWidget> = { ids: string[]; w: number[]; h: number; widgets: W[] };
/** A line of a row as drawn: `px` the widths at the canvas width, `h` the line's height in rows. */
export type RowLine = { ids: string[]; w: number[]; px: number[]; h: number };
/** Where a moved widget goes: into row `row` before the widget `before` (the end without it), or a new row at index `newRow` (0 to rows.length). */
export type MoveTarget = { row: number; before?: string } | { newRow: number };
/** A resize: `dw` columns against the right neighbour, `dh` rows of the row's height; or the default widths or height of the row. */
export type ResizeChange = { dw?: number; dh?: number } | { reset: "w" | "h" };

const kind = (w: RowWidget) => w.component as RowComponent;
export const minWOf = (w: RowWidget): number => rowRules.minW[kind(w)];
export const minHOf = (w: RowWidget): number =>
  w.component === "LineChart" && w.query.measures.length > 1 ? Math.max(SEVERAL_SERIES_MIN_H, rowRules.minH.LineChart) : rowRules.minH[kind(w)];
const maxHOf = (w: RowWidget): number => (w.component === "DataTable" ? TABLE_MAX_H : rowRules.maxH);
const rowMinH = (ws: readonly RowWidget[]) => Math.max(...ws.map(minHOf));
const rowMaxH = (ws: readonly RowWidget[]) => Math.min(...ws.map(maxHOf));

/** `s` columns shared among `m`: floor each, the first `s mod m` one more. */
function share(s: number, m: number): number[] {
  return Array.from({ length: m }, (_, i) => Math.floor(s / m) + (i < s % m ? 1 : 0));
}

/** "Default sizes": a KPI card beside other types takes `kpiShareW`, the others share the rest; else all share 12. */
export function defaultWidths(components: readonly ComponentName[]): number[] {
  const kpis = components.filter((c) => c === "KpiCard").length;
  if (kpis === 0 || kpis === components.length) return share(COLUMNS, components.length);
  const rest = share(COLUMNS - rowRules.kpiShareW * kpis, components.length - kpis);
  return components.map((c) => (c === "KpiCard" ? rowRules.kpiShareW : rest.shift()!));
}

/** The largest default height of the types, at least the largest minimum of the widgets. */
export function defaultHeight(widgets: readonly RowWidget[]): number {
  return Math.max(...widgets.map((w) => Math.max(rowRules.defaultH[kind(w)], minHOf(w))));
}

const make = <W extends RowWidget>(widgets: W[], w: number[], h: number): Row<W> => ({ ids: widgets.map((x) => x.id), w, h, widgets });
const defaults = <W extends RowWidget>(widgets: W[]): Row<W> => make(widgets, defaultWidths(widgets.map((x) => x.component)), defaultHeight(widgets));
/** Default widths and at least the default height (a taller row keeps its height, within the row's maximum). */
const regrown = <W extends RowWidget>(widgets: W[], h: number): Row<W> =>
  make(widgets, defaultWidths(widgets.map((x) => x.component)), Math.min(Math.max(h, defaultHeight(widgets)), Math.max(rowMaxH(widgets), defaultHeight(widgets))));

/** Whether stored widths and height are a row: widths add up to 12, one height, every widget within its bounds. */
function inRowForm(widgets: readonly RowWidget[]): boolean {
  const h = widgets[0]!.layout.h;
  return (
    widgets.reduce((s, x) => s + x.layout.w, 0) === COLUMNS &&
    widgets.every((x) => x.layout.h === h && x.layout.w >= minWOf(x) && h >= minHOf(x) && h <= maxHOf(x))
  );
}

/** `n` items in `k` groups as evenly as possible, the earlier groups taking the extra one. */
function splitEven<T>(items: readonly T[], k: number): T[][] {
  const sizes = share(items.length, k);
  let at = 0;
  return sizes.map((s) => items.slice(at, (at += s)));
}

/** Steps 1 to 3 of "Rows of a layout": the widgets other than Filter in reading order, grouped by `row`, more than four split. */
function groups<W extends RowWidget>(widgets: readonly W[]): { widgets: W[]; split: boolean; row: number }[] {
  const ordered = widgets
    .map((w, i) => ({ w, i }))
    .filter(({ w }) => w.component !== "Filter")
    .sort((a, b) => a.w.layout.row - b.w.layout.row || a.w.layout.col - b.w.layout.col || a.i - b.i)
    .map(({ w }) => w);
  const out: { widgets: W[]; split: boolean; row: number }[] = [];
  for (let i = 0; i < ordered.length; ) {
    let j = i;
    while (j < ordered.length && ordered[j]!.layout.row === ordered[i]!.layout.row) j++;
    const run = ordered.slice(i, j);
    const split = run.length > rowRules.maxPerRow;
    for (const part of split ? splitEven(run, Math.ceil(run.length / rowRules.maxPerRow)) : [run]) out.push({ widgets: part, split, row: run[0]!.layout.row });
    i = j;
  }
  return out;
}

/** "Rows of a layout": a stored layout read as rows, the same way for every dashboard. Pure; the stored layout does not change. */
export function layoutRows<W extends RowWidget>(widgets: readonly W[]): Row<W>[] {
  return groups(widgets).map((g) =>
    !g.split && inRowForm(g.widgets) ? make(g.widgets, g.widgets.map((x) => x.layout.w), g.widgets[0]!.layout.h) : defaults(g.widgets),
  );
}

/** Writes the rows back: the Filters in a band at the top (document order, their own sizes), then the rows in order. Returns every widget with its new layout, Filters first. */
export function toLayout<W extends RowWidget, F extends RowWidget = W>(rows: readonly Row<W>[], filters: readonly F[] = []): (W | F)[] {
  const out: (W | F)[] = [];
  let col = 0;
  let line = 0; // the first row of the band line
  let lineH = 0;
  for (const f of filters) {
    if (col + f.layout.w > COLUMNS && col > 0) {
      line += lineH;
      col = 0;
      lineH = 0;
    }
    out.push({ ...f, layout: { col, row: line, w: f.layout.w, h: f.layout.h } });
    col += f.layout.w;
    lineH = Math.max(lineH, f.layout.h);
  }
  let row = line + lineH;
  for (const r of rows) {
    let c = 0;
    // ponytail: past the grid's 200 rows a row is made lower to end at 200 (only reachable with many tables stored 12 high); the layout stays valid, the height is lost
    const h = Math.max(1, Math.min(r.h, MAX_ROWS - row));
    r.widgets.forEach((x, i) => {
      out.push({ ...x, layout: { col: c, row: Math.min(row, MAX_ROWS - h), w: r.w[i]!, h } });
      c += r.w[i]!;
    });
    row += h;
  }
  return out;
}

/** The widgets in their input order with the layouts of `laid`. */
const inOrder = <W extends RowWidget>(widgets: readonly W[], laid: readonly W[]): W[] => {
  const by = new Map(laid.map((x) => [x.id, x]));
  return widgets.map((x) => by.get(x.id) ?? x);
};

/** "Lines at a narrow width": how a row is drawn at a canvas width. A drawing only. */
export function rowLines(row: Row, widthPx: number): RowLine[] {
  const n = row.widgets.length;
  const fits = (l: RowLine) => l.px.every((px, i) => px >= rowRules.minWidthPx[kind(row.widgets[row.ids.indexOf(l.ids[i]!)]!)]);
  // in proportion, else at equal widths; a line that fits neither comes back in proportion, and `fits` refuses it
  const lineOf = (from: number, to: number, several: boolean): RowLine => {
    const ws = row.w.slice(from, to);
    const sum = ws.reduce((s, x) => s + x, 0);
    const free = widthPx - (ws.length - 1) * GUTTER_PX;
    const kpiOnly = row.widgets.slice(from, to).every((x) => x.component === "KpiCard");
    const at = (w: number[]): RowLine => ({ ids: row.ids.slice(from, to), w, px: w.map((x) => (free * x) / sum), h: several && kpiOnly ? rowRules.defaultH.KpiCard : row.h });
    const inProportion = at(ws);
    if (fits(inProportion)) return inProportion;
    const equal = at(ws.map(() => sum / ws.length));
    return fits(equal) ? equal : inProportion;
  };
  const linesOf = (k: number): RowLine[] => {
    let at = 0;
    return share(n, k).map((s) => lineOf(at, (at += s), k > 1));
  };
  if (widthPx < rowRules.rowsFromPx) return linesOf(n);
  for (let k = 1; k < n; k++) {
    const lines = linesOf(k);
    if (lines.every(fits)) return lines;
  }
  return linesOf(n);
}

// ---------------------------------------------------------------- moves and resizes

/** "Moves and resizes": a move. A move into another row of four is refused (the same rows come back). */
export function moveWidget<W extends RowWidget>(rows: readonly Row<W>[], id: string, target: MoveTarget): Row<W>[] {
  const from = rows.findIndex((r) => r.ids.includes(id));
  if (from < 0) return [...rows];
  const src = rows[from]!;
  const at = src.ids.indexOf(id);
  const moved = src.widgets[at]!;
  if ("row" in target && target.row === from) {
    if (target.before === id) return [...rows];
    const order = src.widgets.map((x, i) => ({ x, w: src.w[i]! })).filter((_, i) => i !== at);
    const to = target.before === undefined ? order.length : order.findIndex((o) => o.x.id === target.before);
    if (to < 0) return [...rows];
    order.splice(to, 0, { x: moved, w: src.w[at]! });
    return rows.map((r, i) => (i === from ? make(order.map((o) => o.x), order.map((o) => o.w), r.h) : r));
  }
  if ("row" in target && (rows[target.row] === undefined || rows[target.row]!.widgets.length >= rowRules.maxPerRow)) return [...rows];
  const left = src.widgets.filter((x) => x.id !== id);
  const out: (Row<W> | undefined)[] = rows.map((r, i) => (i !== from ? r : left.length === 0 ? undefined : regrown(left, r.h)));
  if ("row" in target) {
    const dst = rows[target.row]!;
    const list = [...dst.widgets];
    const to = target.before === undefined ? list.length : list.findIndex((x) => x.id === target.before);
    list.splice(to < 0 ? list.length : to, 0, moved);
    out[target.row] = regrown(list, dst.h);
  } else out.splice(target.newRow, 0, defaults([moved]));
  return out.filter((r): r is Row<W> => r !== undefined);
}

/** "Moves and resizes": a resize of a widget's width against its right neighbour and of its row's height. */
export function resizeWidget<W extends RowWidget>(rows: readonly Row<W>[], id: string, change: ResizeChange): Row<W>[] {
  const ri = rows.findIndex((r) => r.ids.includes(id));
  if (ri < 0) return [...rows];
  const r = rows[ri]!;
  let w = r.w;
  let h = r.h;
  if ("reset" in change) {
    if (change.reset === "w") w = defaultWidths(r.widgets.map((x) => x.component));
    else h = defaultHeight(r.widgets);
  } else {
    const i = r.ids.indexOf(id);
    if (change.dw && i < r.ids.length - 1) {
      const pair = r.w[i]! + r.w[i + 1]!;
      const own = Math.min(Math.max(r.w[i]! + change.dw, minWOf(r.widgets[i]!)), pair - minWOf(r.widgets[i + 1]!));
      w = r.w.map((x, k) => (k === i ? own : k === i + 1 ? pair - own : x));
    }
    // a row taller than the maximum (an old table) can be made lower, never higher
    if (change.dh) h = Math.min(Math.max(r.h + change.dh, rowMinH(r.widgets)), Math.max(rowRules.maxH, r.h));
  }
  if (w === r.w && h === r.h) return [...rows];
  return rows.map((x, k) => (k === ri ? make(r.widgets, w, h) : x));
}

// ---------------------------------------------------------------- layouts from the model

const DAY = 86_400_000;
/** The index of the bucket a time falls in, so that the difference of two is the number of buckets between them. */
function bucketIndex(ms: number, bucket: Bucket): number {
  const d = new Date(ms);
  switch (bucket) {
    case "hour":
      return Math.floor(ms / 3_600_000);
    case "day":
      return Math.floor(ms / DAY);
    case "week":
      return Math.floor((Math.floor(ms / DAY) + 3) / 7); // weeks from Monday (1970-01-01 was a Thursday)
    case "month":
      return d.getUTCFullYear() * 12 + d.getUTCMonth();
    case "quarter":
      return d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3);
    case "year":
      return d.getUTCFullYear();
  }
}

/** The number of points of a LineChart, when the query tells: a bucket and a `between` filter with two dates on the same field. */
export function knownPoints(w: RowWidget): number | undefined {
  const dim = w.query.dimensions[0];
  if (dim?.bucket === undefined) return undefined;
  const f = w.query.filters.find((x) => x.op === "between" && x.field === dim.field && x.table === dim.table);
  const v = f?.value;
  if (!Array.isArray(v) || v.length !== 2 || typeof v[0] !== "string" || typeof v[1] !== "string") return undefined;
  const [a, b] = [Date.parse(v[0]), Date.parse(v[1])];
  if (Number.isNaN(a) || Number.isNaN(b)) return undefined;
  const bucket = dim.bucket as Bucket;
  return Math.abs(bucketIndex(b, bucket) - bucketIndex(a, bucket)) + 1;
}

const isLong = (w: RowWidget) =>
  w.component === "LineChart" && (w.query.measures.length >= rowRules.longLine.lines || (knownPoints(w) ?? 0) > rowRules.longLine.points);

/** "A layout from the model": the order and the neighbours of the model's layout, the sizes by the rules. Returns the widgets in their order with new layouts. */
export function modelLayout<W extends RowWidget>(widgets: readonly W[]): W[] {
  const rows: W[][] = [];
  for (const g of groups(widgets)) {
    const kpis = g.widgets.filter((x) => x.component === "KpiCard");
    const rest = g.widgets.filter((x) => x.component !== "KpiCard");
    if (kpis.length > 0 && rest.length > 0) rows.push(...splitEven(kpis, Math.ceil(kpis.length / rowRules.maxPerRow)));
    let run: W[] = [];
    for (const x of kpis.length > 0 && rest.length > 0 ? rest : g.widgets) {
      if (!isLong(x)) {
        run.push(x);
        continue;
      }
      if (run.length > 0) rows.push(run);
      rows.push([x]);
      run = [];
    }
    if (run.length > 0) rows.push(run);
  }
  return inOrder(widgets, toLayout(rows.map(defaults), widgets.filter((x) => x.component === "Filter")));
}

/**
 * "A widget added or changed later": the stored layout of a version from a model answer on a dashboard that has widgets.
 * `answer` is the whole answered dashboard; widgets equal in layout to the stored ones keep their place and size. Returns the answer's widgets in their order.
 */
export function mergeLayout<W extends RowWidget>(stored: readonly W[], answer: readonly W[]): W[] {
  const given = new Map(answer.map((x) => [x.id, x]));
  const before = new Map(stored.map((x) => [x.id, x]));
  // the stored rows with the answer's widgets in them; `at` is the stored `row` a request can name
  type Slot = { widgets: W[]; w: number[]; h: number; at?: number; fresh: boolean };
  let slots: Slot[] = layoutRows(stored).map((r) => {
    const kept = r.widgets.map((x, i) => ({ x: given.get(x.id), w: r.w[i]! })).filter((k): k is { x: W; w: number } => k.x !== undefined && k.x.component !== "Filter");
    const changed = kept.length !== r.widgets.length;
    return { widgets: kept.map((k) => k.x), w: kept.map((k) => k.w), h: r.h, at: r.widgets[0]!.layout.row, fresh: changed };
  });
  const lastAt = Math.max(-1, ...slots.map((s) => s.at ?? -1));

  const placed: W[] = []; // new widgets and widgets the answer moves
  const asked = new Map<string, { w?: number; h?: number }>();
  for (const x of answer) {
    if (x.component === "Filter") continue;
    const old = before.get(x.id);
    if (old === undefined || old.component === "Filter") {
      placed.push(x);
      continue;
    }
    const slot = slots.find((s) => s.widgets.includes(x))!;
    const byCol = [...slot.widgets].sort((a, b) => a.layout.col - b.layout.col || slot.widgets.indexOf(a) - slot.widgets.indexOf(b));
    const stays = x.layout.row === old.layout.row && byCol.indexOf(x) === slot.widgets.indexOf(x);
    if (!stays) {
      const i = slot.widgets.indexOf(x);
      slot.widgets.splice(i, 1);
      slot.w.splice(i, 1);
      slot.fresh = true;
      placed.push(x);
    }
    const want: { w?: number; h?: number } = {};
    if (x.layout.w !== old.layout.w) want.w = x.layout.w;
    if (x.layout.h !== old.layout.h) want.h = x.layout.h;
    if (want.w !== undefined || want.h !== undefined) asked.set(x.id, want);
  }
  slots = slots.filter((s) => s.widgets.length > 0);

  for (const x of placed) {
    const r = x.layout.row;
    const join = (s: Slot, end = false) => {
      const i = end ? -1 : s.widgets.findIndex((o) => o.layout.col > x.layout.col);
      s.widgets.splice(i < 0 ? s.widgets.length : i, 0, x);
      s.fresh = true;
    };
    const fresh = (): Slot => ({ widgets: [x], w: [], h: 0, at: r, fresh: true });
    if (r > lastAt) {
      // item 9: a KPI card in the first row of KPI cards only with room, a chart beside a chart alone in the last row, else a new last row
      const last = slots[slots.length - 1];
      const chart = (c: ComponentName) => c === "LineChart" || c === "BarChart";
      const kpiRow = x.component === "KpiCard" ? slots.find((s) => s.widgets.length < rowRules.maxPerRow && s.widgets.every((o) => o.component === "KpiCard")) : undefined;
      if (kpiRow) join(kpiRow, true);
      else if (chart(x.component) && last && last.widgets.length === 1 && chart(last.widgets[0]!.component)) join(last, true);
      else slots.push({ ...fresh(), at: undefined });
      continue;
    }
    const same = slots.find((s) => s.at === r);
    if (same && same.widgets.length < rowRules.maxPerRow) join(same);
    else if (same) slots.splice(slots.indexOf(same), 0, fresh());
    else {
      const i = slots.findIndex((s) => s.at !== undefined && s.at > r);
      slots.splice(i < 0 ? slots.length : i, 0, fresh());
    }
  }

  let rows: Row<W>[] = slots.map((s) => {
    if (s.h === 0) return defaults(s.widgets);
    if (s.fresh) return regrown(s.widgets, s.h);
    const ok = s.widgets.every((x, i) => s.w[i]! >= minWOf(x) && s.h >= minHOf(x) && s.h <= maxHOf(x));
    return ok ? make(s.widgets, s.w, s.h) : regrown(s.widgets, s.h);
  });

  // sizes asked for: a new widget's w or h other than its default, a replaced widget's other than its stored one
  for (const x of placed) {
    if (before.has(x.id)) continue;
    const r = rows.find((o) => o.widgets.includes(x))!;
    const want: { w?: number; h?: number } = {};
    // a new KPI card joining KPI cards shares the row equally: its answered width is not a size asked for
    const shares = r.widgets.length > 1 && r.widgets.every((o) => o.component === "KpiCard");
    if (!shares && x.layout.w !== r.w[r.widgets.indexOf(x)]) want.w = x.layout.w;
    if (x.layout.h !== rowRules.defaultH[kind(x)]) want.h = x.layout.h;
    if (want.w !== undefined || want.h !== undefined) asked.set(x.id, want);
  }
  for (const [id, want] of asked) rows = rows.map((r) => (r.ids.includes(id) ? sized(r, id, want) : r));
  return inOrder(answer, toLayout(rows, answer.filter((x) => x.component === "Filter")));
}

/** A size asked for: the widget's width against the others of its row (in proportion), the row's height within its bounds. */
function sized<W extends RowWidget>(r: Row<W>, id: string, want: { w?: number; h?: number }): Row<W> {
  const i = r.ids.indexOf(id);
  let w = r.w;
  if (want.w !== undefined && r.widgets.length > 1) {
    const others = r.widgets.filter((_, k) => k !== i);
    const own = Math.min(Math.max(want.w, minWOf(r.widgets[i]!)), COLUMNS - others.reduce((s, x) => s + minWOf(x), 0));
    const rest = COLUMNS - own;
    const weights = r.w.filter((_, k) => k !== i);
    const total = weights.reduce((s, x) => s + x, 0);
    const parts = weights.map((x) => Math.floor((rest * x) / total));
    for (let k = 0; parts.reduce((s, x) => s + x, 0) < rest; k++) parts[k]!++;
    // each held to its minimum: the column comes from the one with the most to spare (`own` leaves enough for every minimum)
    const spare = (m: number) => parts[m]! - minWOf(others[m]!);
    others.forEach((x, k) => {
      while (parts[k]! < minWOf(x)) {
        const j = parts.reduce((best, _, m) => (spare(m) > spare(best) ? m : best), 0);
        parts[j]!--;
        parts[k]!++;
      }
    });
    w = r.w.map((_, k) => (k === i ? own : parts[k < i ? k : k - 1]!));
  }
  const h = want.h === undefined ? r.h : Math.min(Math.max(want.h, rowMinH(r.widgets)), rowRules.maxH);
  return make(r.widgets, w, h);
}
