/*
 * Fixture of the black-box tests of canvas-table-windowing (#1204): a dashboard with big DataTable widgets whose run is stubbed in the
 * browser (page.route), so no source or model is involved. Not a test file. Written from the spec only.
 *
 * 8 columns: name, region (text), note (text, mostly short, a few values past 37 characters, one of 60 characters at position 8999),
 * units (number), mrr (currency, "MRR, $"), share (percent), created (date), change (delta, previous "prev").
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export const ROWS = 10_000;
export const LONG_AT = 8999;
export const LONG_NOTE = "L".repeat(60);
export const COLS = [
  { field: "name", label: "Customer name", type: "text", priority: 1 },
  { field: "region", label: "Region", type: "text", priority: 1 },
  { field: "note", label: "Note", type: "text", priority: 1 },
  { field: "units", label: "Units", type: "number", priority: 1 },
  { field: "mrr", label: "MRR, $", type: "currency", priority: 1 },
  { field: "share", label: "Share", type: "percent", priority: 1 },
  { field: "created", label: "Created", type: "date", priority: 1 },
  { field: "change", label: "Change", type: "delta", previous: "prev", priority: 1 },
];
export const TEXT_COLS = ["name", "region", "note"] as const;

/** The text of the text cells of row i, exactly as the page shows them (text is not reformatted). */
export const nameOf = (i: number) => `Customer ${String(i).padStart(5, "0")}`;
export const regionOf = (i: number) => ["North", "South", "East", "West"][i % 4]!;
export const noteOf = (i: number) => (i === LONG_AT ? LONG_NOTE : i % 500 === 499 ? `A rather long note for row ${i}, past the limit` : `Note ${i % 97}`);

export function rowOf(i: number): Record<string, unknown> {
  return {
    name: nameOf(i), region: regionOf(i), note: noteOf(i),
    units: (i * 7919) % 100_000, mrr: ((i * 104_729) % 900_000) + 0.5, share: ((i * 31) % 1000) / 1000,
    created: new Date(Date.UTC(2020, 0, 1) + (i % 2000) * 86_400_000).toISOString(),
    change: 100 + (i % 50), prev: 100 + ((i * 3) % 50),
  };
}

export function runBody(widgetId: string, n = ROWS, truncated = false): Any {
  return {
    widgetId,
    columns: [
      { alias: "name", kind: "dimension", type: "text" }, { alias: "region", kind: "dimension", type: "text" }, { alias: "note", kind: "dimension", type: "text" },
      { alias: "created", kind: "dimension", type: "timestamp" },
      { alias: "units", kind: "measure", type: "number" }, { alias: "mrr", kind: "measure", type: "number" }, { alias: "share", kind: "measure", type: "number" },
      { alias: "change", kind: "measure", type: "number" }, { alias: "prev", kind: "measure", type: "number" },
    ],
    rows: Array.from({ length: n }, (_, i) => rowOf(i)),
    rowCount: n, truncated, durationMs: 5,
    sql: 'SELECT "name" FROM "crm"."leads" LIMIT $1', displaySql: 'SELECT\n  "name"\nFROM "crm"."leads"\nLIMIT $1', params: [n], currency: "USD",
  };
}

/** A DataTable widget over crm.leads whose aliases are those of COLS (the run is stubbed, the query only has to be valid). */
export function tableWidget(id: string, title: string, limit: number, layout: Any, cols: Any[] = COLS): Any {
  return {
    id, component: "DataTable", confidence: 0.8, layout,
    props: { title, columns: cols },
    query: {
      source: "crm", table: "leads", filters: [], limit,
      measures: [
        { agg: "count", alias: "units" }, { agg: "sum", field: "amount", alias: "mrr" }, { agg: "avg", field: "amount", alias: "share" },
        { agg: "sum", field: "amount", alias: "change" }, { agg: "sum", field: "amount", alias: "prev" },
      ],
      dimensions: [{ field: "name", alias: "name" }, { field: "stage", alias: "region" }, { field: "closed", alias: "note" }, { field: "created_at", alias: "created" }],
      orderBy: [{ by: "name", dir: "asc" }],
    },
  };
}

/** A run body for a chart's table view: a text category and one number, `n` rows. */
export function chartBody(widgetId: string, kind: "line" | "bar", n: number): Any {
  const first = kind === "line" ? { alias: "month", kind: "dimension", type: "timestamp" } : { alias: "stage", kind: "dimension", type: "text" };
  return {
    widgetId, columns: [first, { alias: "lead_count", kind: "measure", type: "number" }],
    rows: Array.from({ length: n }, (_, i) => ({
      [first.alias]: kind === "line" ? new Date(Date.UTC(1700, i, 1)).toISOString() : `Stage ${String(i).padStart(4, "0")}`,
      lead_count: (i * 37) % 1000,
    })),
    rowCount: n, truncated: false, durationMs: 5, sql: 'SELECT 1 LIMIT $1', displaySql: "SELECT 1\nLIMIT $1", params: [n], currency: null,
  };
}

/** Fulfils the run of the widgets named in `bodies` (JSON strings, built once) and lets every other request through. */
export async function stubRuns(page: Any, bodies: Record<string, string>, onFulfilled?: () => Promise<void> | void): Promise<void> {
  await page.route(/\/api\/v1\/dashboards\/[^/]+\/widgets\/([^/]+)\/run(\?|$)/, async (route: Any) => {
    const id = /widgets\/([^/]+)\/run/.exec(route.request().url())![1]!;
    const b = bodies[id];
    if (b === undefined) return route.continue();
    await route.fulfill({ status: 200, contentType: "application/json", body: b });
    await onFulfilled?.();
  });
}
