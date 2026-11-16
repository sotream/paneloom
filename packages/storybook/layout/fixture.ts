/** A dashboard and the answers of a fake server for the layout check: every widget kind, with the content that used to stretch a widget past its grid height. */
const q = (o: Record<string, unknown>) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const W = (id: string, component: string, props: object, query: object, layout: object) => ({ id, component, props, query, layout, confidence: 0.9, assumptions: ["A short assumption."] });

/** The size of a widget in grid units, by id: its height must be h rows in the 12-column grid whatever it holds. */
export const WIDGETS = [
  W("kpi-bucket", "KpiCard", { title: "Leads per month" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }] }), { col: 0, row: 0, w: 3, h: 2 }),
  W("kpi-note", "KpiCard", { title: "Won amount" }, q({ measures: [{ agg: "sum", field: "amount", alias: "amount" }], limit: 1 }), { col: 3, row: 0, w: 3, h: 2 }),
  W("line", "LineChart", { title: "Leads per week" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "created_at", bucket: "week", alias: "week" }], orderBy: [{ by: "week", dir: "asc" }] }), { col: 6, row: 0, w: 6, h: 4 }),
  W("bar", "BarChart", { title: "Leads by stage" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "stage", alias: "stage" }], orderBy: [{ by: "leads", dir: "desc" }] }), { col: 0, row: 2, w: 6, h: 4 }),
  W(
    "table", "DataTable",
    { title: "Leads", columns: [{ field: "name", label: "Name", type: "text", priority: 1 }, { field: "stage", label: "Stage", type: "text", priority: 1 }, { field: "owner", label: "Owner", type: "text", priority: 2 }, { field: "amount", label: "Amount", type: "currency", priority: 1 }] },
    q({ dimensions: [{ field: "name", alias: "name" }, { field: "stage", alias: "stage" }, { field: "owner", alias: "owner" }, { field: "amount", alias: "amount" }], orderBy: [{ by: "name", dir: "asc" }], limit: 100 }),
    { col: 6, row: 4, w: 6, h: 5 },
  ),
  // a line chart with a note under it and a bar chart side by side, alone in their rows: both are exactly 4 rows
  W("line-alone", "LineChart", { title: "Leads per week, alone" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "created_at", bucket: "week", alias: "week" }], orderBy: [{ by: "week", dir: "asc" }] }), { col: 0, row: 9, w: 6, h: 4 }),
  W("bar-alone", "BarChart", { title: "Leads by stage, alone" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "stage", alias: "stage" }], orderBy: [{ by: "leads", dir: "desc" }] }), { col: 6, row: 9, w: 6, h: 4 }),
] as const;

const meta = { durationMs: 1, sql: "SELECT 1", params: [] as unknown[], truncated: false };
const col = (alias: string, kind: "dimension" | "measure", type: string) => ({ alias, kind, type });
const month = (m: number) => `2026-${String(m).padStart(2, "0")}-01T00:00:00.000Z`;
const week = (i: number) => new Date(Date.UTC(2026, 0, 5) + i * 7 * 86_400_000).toISOString();
const stages = ["new", "contacted", "qualified", "proposal", "won", "lost"];

export const RUNS: Record<string, object> = {
  "kpi-bucket": { ...meta, columns: [col("month", "dimension", "timestamp"), col("leads", "measure", "number")], rows: [1, 2, 3].map((m, i) => ({ month: month(m), leads: 40 + i * 12 })), rowCount: 3 },
  // the note beside "No comparison" is long: "110 of 200 leads have an amount"
  "kpi-note": { ...meta, columns: [col("amount", "measure", "number")], rows: [{ amount: 1234567 }], rowCount: 1, missing: [{ field: "amount", missing: 110, total: 200 }] },
  line: {
    ...meta, columns: [col("week", "dimension", "timestamp"), col("leads", "measure", "number")], rows: Array.from({ length: 12 }, (_, i) => ({ week: week(i), leads: 10 + ((i * 7) % 13) })), rowCount: 12,
    partialBuckets: { first: true, last: true, from: "2026-01-01", until: "2026-03-26" },
  },
  "line-alone": { ...meta, columns: [col("week", "dimension", "timestamp"), col("leads", "measure", "number")], rows: Array.from({ length: 12 }, (_, i) => ({ week: week(i), leads: 10 + ((i * 7) % 13) })), rowCount: 12, partialBuckets: { first: true, last: true, from: "2026-01-01", until: "2026-03-26" } },
  "bar-alone": { ...meta, columns: [col("stage", "dimension", "text"), col("leads", "measure", "number")], rows: stages.map((stage, i) => ({ stage, leads: 60 - i * 8 })), rowCount: stages.length },
  bar: { ...meta, columns: [col("stage", "dimension", "text"), col("leads", "measure", "number")], rows: stages.map((stage, i) => ({ stage, leads: 60 - i * 8 })), rowCount: stages.length },
  table: {
    ...meta, columns: [col("name", "dimension", "text"), col("stage", "dimension", "text"), col("owner", "dimension", "text"), col("amount", "dimension", "number")],
    rows: Array.from({ length: 100 }, (_, i) => ({ name: `Lead ${String(i + 1).padStart(3, "0")}`, stage: stages[i % 6], owner: ["ann", "bob", "chen"][i % 3], amount: 500 * (i % 20 + 1) })), rowCount: 100,
  },
};
