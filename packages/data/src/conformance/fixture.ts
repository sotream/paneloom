const col = (name: string, type: "number" | "text" | "boolean" | "timestamp", nullable = false) => ({ name, type, nullable });

const events: unknown[][] = [
  [1, "signup", 10.5, "2026-01-05T10:00:00Z", true, "first"],
  [2, "signup", 20, "2026-01-20T12:30:00Z", true, null],
  [3, "purchase", 99.99, "2026-01-21T09:15:00Z", true, "100% sure"],
  [4, "purchase", 150, "2026-02-02T16:45:00Z", false, "a_b"],
  [5, "purchase", 75.25, "2026-02-14T08:00:00Z", true, null],
  [6, "refund", -20, "2026-02-15T11:11:00Z", false, "O'Brien"],
  [7, "signup", 0, "2026-02-28T23:59:59Z", true, "back\\slash"],
  [8, "purchase", 300, "2026-03-01T00:00:00Z", true, null],
  [9, "signup", 5, "2026-03-10T10:10:10Z", false, "x"],
  [10, "refund", -5.5, "2026-03-11T13:00:00Z", true, null],
  [11, "purchase", 42, "2026-03-31T22:00:00Z", true, "late"],
  [12, "signup", 12, "2026-04-01T00:00:00Z", true, null],
];

function deepFreeze<T>(v: T): T {
  if (typeof v === "object" && v !== null) for (const x of Object.values(v)) deepFreeze(x);
  return Object.freeze(v);
}

/** The dataset every adapter is tested with. */
export const conformanceFixture = deepFreeze({
  tables: [
    {
      name: "events",
      columns: [col("id", "number"), col("kind", "text"), col("amount", "number"), col("happened_at", "timestamp"), col("ok", "boolean"), col("note", "text", true)],
      rows: events,
    },
    {
      name: "accounts",
      columns: [col("id", "number"), col("email", "text")],
      rows: [[1, "a@example.com"], [2, "b@example.com"]],
    },
  ],
});
export type ConformanceFixture = typeof conformanceFixture;
