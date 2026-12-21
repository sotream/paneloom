/** A dashboard and the answers of a fake server for the layout check: every widget kind, with the content that used to stretch a widget past its grid height. */
const q = (o: Record<string, unknown>) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const W = (id: string, component: string, props: object, query: object, layout: object, confidence = 0.9) => ({ id, component, props, query, layout, confidence, assumptions: ["A short assumption."] });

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
  // widget-content-fit (#1189): widgets with two notes. Every part must fit the box whatever the notes: the line chart gives its plot, the table its scroll area, the KPI one line.
  // rows in row form (widths add up to 12, one height): 4 rows [line-two, bar-two], 3 rows [line-low, bar-three], 2 rows [kpi-low and three more cards], 5 rows [table-two]
  W("line-two", "LineChart", { title: "Two notes, 6 x 4" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "created_at", bucket: "week", alias: "week" }], orderBy: [{ by: "week", dir: "asc" }] }), { col: 0, row: 13, w: 6, h: 4 }),
  W("bar-two", "BarChart", { title: "Bars, two notes" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "stage", alias: "stage" }], orderBy: [{ by: "leads", dir: "desc" }] }), { col: 6, row: 13, w: 6, h: 4 }),
  W("line-low", "LineChart", { title: "Low confidence, 4 x 3" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "created_at", bucket: "week", alias: "week" }], orderBy: [{ by: "week", dir: "asc" }] }), { col: 0, row: 17, w: 4, h: 3 }, 0.5),
  W("bar-three", "BarChart", { title: "Bars, 8 x 3" }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "stage", alias: "stage" }], orderBy: [{ by: "leads", dir: "desc" }] }), { col: 4, row: 17, w: 8, h: 3 }),
  W("kpi-low", "KpiCard", { title: "Low confidence KPI" }, q({ measures: [{ agg: "sum", field: "amount", alias: "amount" }], limit: 1 }), { col: 0, row: 20, w: 3, h: 2 }, 0.5),
  ...["a", "b", "c"].map((k, i) => W(`kpi-pad-${k}`, "KpiCard", { title: `Leads per month ${k}` }, q({ measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }] }), { col: 3 + i * 3, row: 20, w: 3, h: 2 })),
  W("table-two", "DataTable", { title: "Table, two notes", columns: [{ field: "name", label: "Name", type: "text", priority: 1 }, { field: "amount", label: "Amount", type: "currency", priority: 1 }] }, q({ dimensions: [{ field: "name", alias: "name" }, { field: "amount", alias: "amount" }], orderBy: [{ by: "name", dir: "asc" }], limit: 100 }), { col: 0, row: 22, w: 12, h: 5 }),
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
  "line-two": { ...meta, columns: [col("week", "dimension", "timestamp"), col("leads", "measure", "number")], rows: Array.from({ length: 12 }, (_, i) => ({ week: week(i), leads: 10 + ((i * 7) % 13) })), rowCount: 12, partialBuckets: { first: false, last: true, from: "2026-01-01", until: "2026-03-26" }, missing: [{ field: "leads", missing: 9, total: 3436 }] },
  "line-low": { ...meta, columns: [col("week", "dimension", "timestamp"), col("leads", "measure", "number")], rows: Array.from({ length: 12 }, (_, i) => ({ week: week(i), leads: 10 + ((i * 7) % 13) })), rowCount: 12, partialBuckets: { first: false, last: true, from: "2026-01-01", until: "2026-03-26" }, missing: [{ field: "leads", missing: 9, total: 3436 }] },
  "bar-three": { ...meta, columns: [col("stage", "dimension", "text"), col("leads", "measure", "number")], rows: stages.map((stage, i) => ({ stage, leads: 60 - i * 8 })), rowCount: stages.length },
  "kpi-pad-a": { ...meta, columns: [col("month", "dimension", "timestamp"), col("leads", "measure", "number")], rows: [1, 2, 3].map((m, i) => ({ month: month(m), leads: 40 + i * 12 })), rowCount: 3 },
  "kpi-low": { ...meta, columns: [col("amount", "measure", "number")], rows: [{ amount: 1234567 }], rowCount: 1, missing: [{ field: "amount", missing: 9, total: 3436 }], repeats: [{ column: "ticket_no", rows: 400, distinct: 380 }] },
  "kpi-pad-b": { ...meta, columns: [col("month", "dimension", "timestamp"), col("leads", "measure", "number")], rows: [1, 2, 3].map((m, i) => ({ month: month(m), leads: 40 + i * 12 })), rowCount: 3 },
  "kpi-pad-c": { ...meta, columns: [col("month", "dimension", "timestamp"), col("leads", "measure", "number")], rows: [1, 2, 3].map((m, i) => ({ month: month(m), leads: 40 + i * 12 })), rowCount: 3 },
  "bar-two": { ...meta, columns: [col("stage", "dimension", "text"), col("leads", "measure", "number")], rows: stages.map((stage, i) => ({ stage, leads: 60 - i * 8 })), rowCount: stages.length, missing: [{ field: "leads", missing: 9, total: 3436 }], repeats: [{ column: "ticket_no", rows: 400, distinct: 380 }] },
  "table-two": { ...meta, columns: [col("name", "dimension", "text"), col("amount", "dimension", "number")], rows: Array.from({ length: 40 }, (_, i) => ({ name: `Lead ${String(i + 1).padStart(3, "0")}`, amount: 500 * (i % 20 + 1) })), rowCount: 40, missing: [{ field: "amount", missing: 1100, total: 1500 }], repeats: [{ column: "name", rows: 40, distinct: 38 }] },
  table: {
    ...meta, columns: [col("name", "dimension", "text"), col("stage", "dimension", "text"), col("owner", "dimension", "text"), col("amount", "dimension", "number")],
    rows: Array.from({ length: 100 }, (_, i) => ({ name: `Lead ${String(i + 1).padStart(3, "0")}`, stage: stages[i % 6], owner: ["ann", "bob", "chen"][i % 3], amount: 500 * (i % 20 + 1) })), rowCount: 100,
  },
};
