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

// the tickets: `ticket_no` repeats one value (9 distinct in 10), for the data checks
const tickets: unknown[][] = [[1, "T1"], [2, "T2"], [3, "T3"], [4, "T4"], [5, "T5"], [6, "T6"], [7, "T7"], [8, "T8"], [9, "T9"], [10, "T9"]];

// the join tables: `orders` hold a key to `customers` (one NULL, one with no parent row: id 99) and two keys to `addresses`
const customers: unknown[][] = [[1, "Ann", "EU"], [2, "Bob", "US"], [3, "Cy", "EU"]];
const addresses: unknown[][] = [[1, "Berlin"], [2, "Austin"], [3, "Paris"]];
const orders: unknown[][] = [
  [1, 1, 1, 1, 10],
  [2, 1, 1, 3, 20],
  [3, 2, 2, 2, 30],
  [4, null, 2, 2, 40], // the NULL key
  [5, 99, 3, 3, 50], // the orphan: no customer 99
  [6, 3, 3, 1, 60],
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
    { name: "tickets", columns: [col("id", "number"), col("ticket_no", "text")], rows: tickets },
    { name: "customers", columns: [col("id", "number"), col("name", "text"), col("region", "text")], rows: customers },
    { name: "addresses", columns: [col("id", "number"), col("city", "text")], rows: addresses },
    { name: "orders", columns: [col("id", "number"), col("customer_id", "number", true), col("billing_id", "number"), col("shipping_id", "number"), col("amount", "number")], rows: orders },
  ],
  // The foreign keys of the join tables, as the introspection must list them. The adapter's setup creates them after the rows are loaded, so the orphan row
  // (order 5, customer 99) loads: Postgres adds each constraint `NOT VALID`, MySQL and MariaDB add it with `FOREIGN_KEY_CHECKS = 0`. `orders.customer_id` has an
  // index (`orders_customer_idx`); the two keys to `addresses` have none (a server that indexes every foreign key says so with `foreignKeysIndexed`). In the order of the introspection: `from`, then `name`.
  relations: [
    { name: "orders_billing_fk", from: "orders", to: "addresses", columns: [{ from: "billing_id", to: "id" }], childIndexed: false },
    { name: "orders_customer_fk", from: "orders", to: "customers", columns: [{ from: "customer_id", to: "id" }], childIndexed: true },
    { name: "orders_shipping_fk", from: "orders", to: "addresses", columns: [{ from: "shipping_id", to: "id" }], childIndexed: false },
  ],
});
export type ConformanceFixture = typeof conformanceFixture;
