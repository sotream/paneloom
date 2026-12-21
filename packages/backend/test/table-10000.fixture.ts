/*
 * A 10,000 × 8 run result for the 100 ms budget of canvas-table-windowing (#1204): two text columns, one long text column (some values over 37
 * characters, one of 60 characters 9,000 rows down), three numbers (number, currency, percent), a date and a delta. A stub: no model, no source.
 */
export const TABLE_10000_ROWS = 10_000;

export const TABLE_10000_COLUMNS = [
  { field: "name", label: "Customer", type: "text", priority: 1 },
  { field: "city", label: "City", type: "text", priority: 1 },
  { field: "note", label: "Note", type: "text", priority: 1 },
  { field: "seats", label: "Seats", type: "number", priority: 1 },
  { field: "mrr", label: "MRR, $", type: "currency", priority: 1 },
  { field: "churn", label: "Churn", type: "percent", priority: 1 },
  { field: "since", label: "Since", type: "date", priority: 1 },
  { field: "change", label: "Change", type: "delta", priority: 1, previous: "change_prev" },
] as const;

const CITIES = ["Kyiv", "Lviv", "Odesa", "Kharkiv", "Dnipro", "Zaporizhzhia", "Vinnytsia", "Poltava"];

export function table10000Run(rows = TABLE_10000_ROWS) {
  const col = (alias: string, kind: "dimension" | "measure", type: string) => ({ alias, kind, type });
  return {
    columns: [
      col("name", "dimension", "text"), col("city", "dimension", "text"), col("note", "dimension", "text"), col("seats", "measure", "number"),
      col("mrr", "measure", "number"), col("churn", "measure", "number"), col("since", "dimension", "date"), col("change", "measure", "number"), col("change_prev", "measure", "number"),
    ],
    rows: Array.from({ length: rows }, (_, i) => ({
      name: `Customer ${String(i).padStart(5, "0")}`,
      city: CITIES[i % CITIES.length],
      note: i === 9_000 ? "x".repeat(60) : i % 7 === 0 ? `Renewal discussed with the account owner, case ${i}` : `ok ${i}`,
      seats: (i * 37) % 500,
      mrr: ((i * 7919) % 100_000) / 10,
      churn: ((i * 31) % 1000) / 1000,
      since: new Date(Date.UTC(2020, 0, 1) + (i % 2000) * 86_400_000).toISOString().slice(0, 10),
      change: (i * 13) % 200,
      change_prev: (i * 11) % 200,
    })),
    rowCount: rows,
    truncated: false,
    durationMs: 1,
    sql: "SELECT 1",
    params: [] as unknown[],
    currency: "USD",
  };
}
