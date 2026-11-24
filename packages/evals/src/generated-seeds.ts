import type { SchemaInput } from "@paneloom/model";

/**
 * The generated seeds of the medium and heavy tiers (`erp`, 45 tables; `enterprise`, 200 tables and 6 views). One deterministic model (a fixed-seed PRNG,
 * no clock, no environment) gives the SQL file and the static data that `seeds.integration.test.ts` compares with the introspection of the loaded seed.
 * `pnpm --filter @paneloom/evals gen:seeds` writes `seeds/erp.sql` and `seeds/enterprise.sql`.
 */
export const generatedSeedNames = ["erp", "enterprise"] as const;
export type GeneratedSeedName = (typeof generatedSeedNames)[number];
export type GeneratedSeed = {
  sql: string;
  schema: SchemaInput;
  /** Keyed by `table.column`, values sorted. */
  categoryValues: Record<string, string[]>;
  /** Columns with more than 20 distinct values, `table.column`; 51 means "more than 50". */
  distinct: Record<string, number>;
  signals: { rows: Record<string, number>; columns: Record<string, { unique?: true; duplicates?: number }> };
};

type Val = string | number | boolean | null;
type Kind = "i" | "n" | "t" | "d" | "b";
type Col = { name: string; kind: Kind; notNull: boolean };
type Table = { name: string; view?: string; cols: Col[]; fks: { name: string; col: string; to: string }[]; rows: Val[][] };

const KINDS: Record<Kind, { type: "number" | "text" | "timestamp" | "boolean"; native: string }> = {
  i: { type: "number", native: "integer" },
  n: { type: "number", native: "numeric(12,2)" },
  t: { type: "text", native: "text" },
  d: { type: "timestamp", native: "timestamp with time zone" },
  b: { type: "boolean", native: "boolean" },
};
// the rules of the introspection that the static data mirrors (packages/data/src/introspect-shared.ts); the integration test keeps the copies honest
const SENSITIVE = /pass(word)?|passwd|secret|token|api[_-]?key|ssn|card|cvv|iban|private[_-]?key/i;
const PERSONAL = new RegExp(
  [
    "e[-_]?mail|phone|mobile|address|street|postal|birth|passport|licen[sc]e|account[-_]?(no|number)|salary|income",
    "(first|last|middle|full|sur|user|display|customer|contact|requester|author)[-_]?name",
    "(^|[^a-z])(tel|telephone|fax|name|ip|dob|lat|lon|lng|zip|city|geo)($|[^a-z])",
    "(^|[^a-z])(subject|body|description|comments?|notes?|message|text|title|summary|content)($|[^a-z])",
    "(^|[^a-z])(owner|assignee|agent|manager|rep|author|reviewer|approver|created_by|updated_by|sales_rep)($|[^a-z])",
  ].join("|"),
  "i",
);
const ID_LIKE = /^(id|uuid)$|(_id|_uuid|_no|_num|_number)$|^(ticket|order|invoice)_(ref|code|no|id)$/;
const SIGNAL_MAX_TABLES = 40;

function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const parse = (spec: string): Col[] =>
  spec.split(" ").filter(Boolean).map((s) => {
    const [name, k] = s.split(":") as [string, string];
    return { name, kind: k.replace("!", "") as Kind, notNull: k.endsWith("!") };
  });
const POOL = parse(
  "code:t status:t created_at:d updated_at:d is_active:b region_code:t currency_code:t priority_level:i amount_net:n amount_tax:n reference_no:t version_no:i closed_at:d sort_order:i external_ref:t batch_no:i unit_count:i weight_kg:n valid_from:d valid_to:d",
);
const single = (p: string) => p.replace(/^[a-z]+_/, "").replace(/ies$/, "y").replace(/s$/, "");
const pad3 = (n: number) => String(n).padStart(3, "0");

type Opts = { fk?: Record<string, string>; parent?: string; width?: number; place?: Record<string, [number, Kind]>; n?: number; fill?: (i: number) => Record<string, Val> };

function model(name: GeneratedSeedName) {
  const rng = prng(name === "erp" ? 0x45525001 : 0x454e5402);
  const int = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
  const money = (lo: number, hi: number) => Math.round((lo + rng() * (hi - lo)) * 100) / 100;
  const ts = (days: number) => new Date(Date.UTC(2026, 0, 1) + Math.floor(days * 24) * 3_600_000).toISOString().replace("T", " ").replace(/\.\d+Z$/, "+00");
  const tables: Table[] = [];
  const minW = name === "erp" ? 10 : 8;

  /** A table: the core columns, a parent (a foreign key column, null in the tiny tables), filler columns up to the width, and the rows (`fill`, or 0 to 3 rows with an id only). */
  function table(tname: string, core: string, o: Opts = {}): Table {
    const cols = parse(core);
    const fks = Object.entries(o.fk ?? {}).map(([col, to]) => ({ name: `${tname}_${col}_fk`, col, to }));
    if (o.parent) {
      const col = `${single(o.parent)}_id`;
      cols.push({ name: col, kind: "i", notNull: false });
      fks.push({ name: `${tname}_${col}_fk`, col, to: o.parent });
    }
    const has = (n: string) => cols.some((c) => c.name === n);
    const width = o.width ?? int(minW, 20);
    const wide = width > 30;
    if (wide) {
      for (let p = cols.length + 1; p <= width; p++) {
        const placed = Object.entries(o.place ?? {}).find(([, [at]]) => at === p);
        cols.push(placed ? { name: placed[0], kind: placed[1][1], notNull: false } : { name: `metric_${pad3(p)}`, kind: "n", notNull: false });
      }
    } else {
      const off = int(0, POOL.length - 1);
      for (let i = 0; cols.length < width && i < POOL.length; i++) {
        const c = POOL[(off + i) % POOL.length]!;
        if (!has(c.name)) cols.push({ ...c });
      }
      for (let i = 1; cols.length < width; i++) cols.push({ name: `extra_${pad3(i)}`, kind: "i", notNull: false });
    }
    for (const c of cols) {
      if (SENSITIVE.test(c.name)) throw new Error(`column ${tname}.${c.name} would be hidden`);
    }
    const t: Table = { name: tname, cols, fks, rows: [] };
    const n = o.fill ? (o.n as number) : int(0, 3);
    for (let i = 1; i <= n; i++) {
      const v = o.fill ? { id: i, ...o.fill(i) } : { id: i };
      t.rows.push(cols.map((c) => (c.name in v ? (v as Record<string, Val>)[c.name]! : wide && o.fill && c.name.startsWith("metric_") ? int(1, 9) : null)));
    }
    tables.push(t);
    return t;
  }
  const view = (vname: string, sql: string, cols: [string, Kind][], rows: Val[][]) =>
    tables.push({ name: vname, view: sql, cols: cols.map(([n, kind]) => ({ name: n, kind, notNull: false })), fks: [], rows });
  const col = (t: Table, c: string) => t.cols.findIndex((x) => x.name === c);
  const get = (t: Table) => (r: Val[], c: string) => r[col(t, c)]!;

  if (name === "erp") {
    const countries = ["Germany", "Poland", "Spain", "Italy", "Portugal"];
    const generic: [string, string?][] = [
      ["ap_invoices", "suppliers"], ["ap_payments", "ap_invoices"], ["ar_payments", "ar_invoices"], ["asset_registers"], ["budgets", "cost_centers"], ["cost_centers"], ["currencies"],
      ["customer_contacts", "customers"], ["departments"], ["employees", "departments"], ["expense_reports", "employees"], ["fixed_assets", "asset_registers"], ["gl_accounts"], ["gl_entries", "gl_accounts"],
      ["inventory_items"], ["item_categories"], ["job_titles"], ["leave_requests", "employees"], ["machines", "production_lines"], ["maintenance_plans", "machines"], ["order_templates", "customers"],
      ["orders_archive", "customers"], ["payroll_runs"], ["price_lists", "currencies"], ["production_lines"], ["products", "item_categories"], ["project_tasks", "projects"], ["projects", "customers"],
      ["purchase_order_drafts", "suppliers"], ["quality_checks", "products"], ["receipts", "purchase_orders"], ["sales_targets", "employees"], ["tax_codes"], ["time_entries", "employees"],
      ["units_of_measure"], ["work_centers", "production_lines"], ["work_order_templates", "work_centers"],
    ];
    table("customers", "id:i! name:t segment:t country:t", { n: 20, fill: (i) => ({ name: `Customer ${pad3(i)}`, segment: pick(["retail", "wholesale", "enterprise"]), country: pick(countries), created_at: ts(int(0, 120)), is_active: rng() < 0.9 }) });
    table("ar_invoices", "id:i! customer_id:i invoice_no:t amount:n status:t issued_at:d due_at:d", {
      fk: { customer_id: "customers" }, n: 40, fill: (i) => { const d = int(0, 150); return { customer_id: int(1, 20), invoice_no: `INV-${pad3(i)}`, amount: money(50, 5000), status: pick(["open", "paid", "overdue"]), issued_at: ts(d), due_at: ts(d + 30) }; },
    });
    table("suppliers", "id:i! name:t country:t rating:i status:t", { n: 15, fill: (i) => ({ name: `Supplier ${pad3(i)}`, country: pick(countries), rating: int(1, 5), status: pick(["active", "on_hold"]) }) });
    table("purchase_orders", "id:i! supplier_id:i status:t ordered_at:d total_amount:n", {
      fk: { supplier_id: "suppliers" }, n: 40, fill: () => ({ supplier_id: int(1, 15), status: pick(["draft", "approved", "received", "closed"]), ordered_at: ts(int(0, 150)), total_amount: money(200, 9000) }),
    });
    table("purchase_order_lines", "id:i! purchase_order_id:i line_no:i item_code:t quantity:i unit_price:n line_total:n", {
      fk: { purchase_order_id: "purchase_orders" }, n: 100, fill: () => { const q = int(1, 40); const p = money(2, 300); return { purchase_order_id: int(1, 40), line_no: int(1, 5), item_code: `ITM-${pad3(int(1, 60))}`, quantity: q, unit_price: p, line_total: Math.round(q * p * 100) / 100 }; },
    });
    // one truth for spend: an order's total is the sum of its lines (the draw above is kept, so the other seed data does not move)
    {
      const po = tables.find((t) => t.name === "purchase_orders")!, pol = tables.find((t) => t.name === "purchase_order_lines")!;
      pol.rows.slice(0, po.rows.length).forEach((r, i) => (r[col(pol, "purchase_order_id")] = i + 1)); // every order has at least one line
      const sums = new Map<number, number>();
      for (const r of pol.rows) sums.set(r[col(pol, "purchase_order_id")] as number, (sums.get(r[col(pol, "purchase_order_id")] as number) ?? 0) + (r[col(pol, "line_total")] as number));
      for (const r of po.rows) r[col(po, "total_amount")] = Math.round((sums.get(r[col(po, "id")] as number) ?? 0) * 100) / 100;
    }
    table("warehouses", "id:i! name:t city:t country:t capacity_units:i", { n: 6, fill: (i) => ({ name: `Warehouse ${i}`, city: ["Hamburg", "Gdansk", "Valencia", "Milan", "Porto", "Lyon"][i - 1]!, country: pick(countries), capacity_units: int(1000, 9000) }) });
    table("stock_levels", "id:i! warehouse_id:i item_code:t quantity_on_hand:i reorder_level:i", {
      fk: { warehouse_id: "warehouses" }, n: 40, fill: () => ({ warehouse_id: int(1, 6), item_code: `ITM-${pad3(int(1, 60))}`, quantity_on_hand: int(1, 900), reorder_level: int(5, 100) }),
    });
    table("work_orders", "id:i! machine_id:i status:t priority:t created_at:d due_at:d completed_at:d estimated_hours:n", {
      fk: { machine_id: "machines" }, n: 80, fill: () => {
        const status = pick(["open", "in_progress", "done", "cancelled"]); const c = int(0, 160);
        return { status, priority: pick(["low", "normal", "high", "urgent"]), created_at: ts(c), due_at: ts(c + int(3, 30)), completed_at: status === "done" ? ts(c + int(1, 20)) : null, estimated_hours: money(1, 40) };
      },
    });
    for (const [t, parent] of generic) table(t, "id:i!", { parent });
  } else {
    const names: Record<string, string> = {
      crm: "account_snapshot accounts contacts leads opportunities activities campaigns_link segments territories pipelines stages quotes quote_lines notes_log interactions preferences lead_sources competitors partners referrals scores tags account_tags teams forecasts renewals win_loss events",
      fin: "invoices payments ledger_wide forecast_matrix accounts_gl journal_entries journal_lines budgets cost_centers tax_rates currencies fx_rates credit_notes collections write_offs bank_accounts bank_statements reconciliations accruals assets depreciation allocations periods approvals vendors vendor_bills expense_claims audit_trail",
      hr: "employee_snapshot payroll_detail departments positions contracts leave_requests leave_balances attendance timesheets benefits trainings certifications reviews goals onboarding offboarding recruiting_jobs candidates interviews offers grades locations holidays shifts org_units skills",
      mkt: "campaign_metrics_wide campaigns channels audiences creatives budgets emails email_events landing_pages leads_import ab_tests content_calendar social_posts ad_spend keywords newsletters webinars attribution surveys promotions coupons brand_assets",
      ops: "asset_telemetry work_history_wide machines maintenance_logs incidents shifts_plan vehicles routes depots inspections safety_events spare_parts suppliers_link tool_cribs calibrations downtime energy_usage waste_logs quality_checks batches recipes schedules sites permits",
      prj: "status_matrix projects tasks milestones risks issues budgets resources allocations timelog deliverables dependencies sprints backlogs releases retrospectives",
      sup: "tickets ticket_metrics_wide agents queues slas macros articles escalations csat_surveys categories channels ticket_tags",
      web: "orders sessions page_views carts cart_items products visitors events coupons reviews wishlists search_terms",
      wh: "shipments carriers stock_snapshot_wide locations bins pallets receipts picks packing_slips returns inventory_counts transfers",
      zz_legacy: "customer_dump invoices_2019 invoices_2020 products_old stock_2018 tickets_old users_old accounts_old shipments_2019 payments_old mapping_tmp import_stage lookup_codes notes_dump audit_2017 contacts_old",
    };
    const wideWidth: Record<string, number> = {
      crm_account_snapshot: 100, fin_ledger_wide: 140, fin_forecast_matrix: 90, hr_employee_snapshot: 150, hr_payroll_detail: 120, mkt_campaign_metrics_wide: 110, ops_asset_telemetry: 160,
      ops_work_history_wide: 85, prj_status_matrix: 95, sup_ticket_metrics_wide: 80, wh_stock_snapshot_wide: 130, zz_legacy_customer_dump: 125,
    };
    const parents: Record<string, string> = { crm_contacts: "crm_accounts", crm_leads: "crm_accounts", crm_opportunities: "crm_accounts", fin_payments: "fin_invoices", prj_tasks: "prj_projects", wh_picks: "wh_shipments", web_cart_items: "web_carts", hr_leave_requests: "hr_departments" };
    table("crm_accounts", "id:i! account_name:t segment:t region:t status:t created_at:d", {
      n: 30, fill: (i) => ({ account_name: `Account ${pad3(i)}`, segment: pick(["smb", "mid_market", "enterprise"]), region: pick(["emea", "amer", "apac"]), status: pick(["active", "churned"]), created_at: ts(int(0, 150)) }),
    });
    table("fin_invoices", "id:i! account_id:i invoice_no:t amount:n status:t issued_at:d", {
      fk: { account_id: "crm_accounts" }, n: 60, fill: (i) => ({ account_id: int(1, 30), invoice_no: `FIN-${pad3(i)}`, amount: money(100, 20000), status: pick(["open", "paid", "overdue"]), issued_at: ts(int(0, 170)) }),
    });
    table("web_orders", "id:i! ordered_at:d status:t total_amount:n channel:t currency_code:t", {
      n: 70, fill: () => ({ ordered_at: ts(int(0, 180)), status: pick(["placed", "shipped", "cancelled"]), total_amount: money(5, 900), channel: pick(["web", "app"]), currency_code: pick(["EUR", "USD"]) }),
    });
    table("wh_carriers", "id:i! carrier_code:t carrier_name:t is_active:b", { n: 6, fill: (i) => ({ carrier_code: ["DHL", "UPS", "FEDEX", "DPD", "GLS", "TNT"][i - 1]!, carrier_name: ["DHL Express", "UPS", "FedEx", "DPD", "GLS", "TNT"][i - 1]!, is_active: i < 6 }) });
    table("wh_shipments", "id:i! carrier_id:i shipped_at:d status:t weight_kg:n destination_country:t", {
      fk: { carrier_id: "wh_carriers" }, n: 60, fill: () => ({ carrier_id: int(1, 6), shipped_at: ts(int(0, 170)), status: pick(["in_transit", "delivered", "returned"]), weight_kg: money(1, 80), destination_country: pick(["Germany", "France", "Spain", "Poland"]) }),
    });
    table("sup_tickets", "id:i! account_id:i priority:t status:t opened_at:d", {
      fk: { account_id: "crm_accounts" }, n: 60, fill: () => ({ account_id: int(1, 30), priority: pick(["low", "normal", "high", "urgent"]), status: pick(["open", "pending", "solved"]), opened_at: ts(int(0, 170)) }),
    });
    table("hr_employee_snapshot", "id:i! employee_id:i department:t snapshot_at:d grade:t headcount_weight:n", {
      width: 150, place: { regular_hours: [108, "n"], overtime_hours: [110, "n"], overtime_cost: [111, "n"], overtime_rate: [112, "n"] }, n: 60,
      fill: (i) => ({ employee_id: i, department: pick(["engineering", "sales", "support", "operations", "finance"]), snapshot_at: ts(int(150, 180)), grade: pick(["g1", "g2", "g3"]), headcount_weight: 1, regular_hours: money(120, 170), overtime_hours: Math.round(int(2, 60) * 5) / 10, overtime_cost: money(10, 900), overtime_rate: money(15, 60) }),
    });
    const done = new Set(tables.map((t) => t.name));
    for (const [pre, words] of Object.entries(names)) {
      for (const w of words.split(" ")) {
        const t = `${pre}_${w}`;
        if (done.has(t)) continue;
        const wide = wideWidth[t];
        table(t, "id:i!", { ...(wide ? { width: wide } : {}), ...(parents[t] ? { parent: parents[t] } : {}) });
      }
    }
    for (const t of ["orders", "orders_archive", "orders_staging", "sales_orders"]) table(t, "id:i! status:t total_amount:n ordered_at:d", { width: int(8, 14) });
    // the first rows of the distractor orders tables carry data of their own, so a wrong table gives a wrong answer
    const arch = tables.find((t) => t.name === "orders_archive")!;
    arch.rows = [1, 2, 3].map((i) => arch.cols.map((c) => (c.name === "id" ? i : c.name === "status" ? "archived" : c.name === "total_amount" ? 10 * i : c.name === "ordered_at" ? ts(i) : null)));

    const T = (n: string) => tables.find((t) => t.name === n)!;
    const acc = T("crm_accounts"), inv = T("fin_invoices"), web = T("web_orders"), ship = T("wh_shipments"), car = T("wh_carriers"), tic = T("sup_tickets"), emp = T("hr_employee_snapshot");
    const A = get(acc), I = get(inv), W = get(web), S = get(ship), C = get(car), K = get(tic), E = get(emp), R = get(arch);
    view("rpt_account_revenue", "SELECT a.id AS account_id, a.segment, i.amount AS revenue FROM crm_accounts a JOIN fin_invoices i ON i.account_id = a.id", [["account_id", "i"], ["segment", "t"], ["revenue", "n"]],
      inv.rows.map((r) => { const a = acc.rows.find((x) => A(x, "id") === I(r, "account_id"))!; return [A(a, "id"), A(a, "segment"), I(r, "amount")]; }));
    view("rpt_web_order_summary", "SELECT id AS order_id, status, total_amount AS amount, ordered_at FROM web_orders", [["order_id", "i"], ["status", "t"], ["amount", "n"], ["ordered_at", "d"]],
      web.rows.map((r) => [W(r, "id"), W(r, "status"), W(r, "total_amount"), W(r, "ordered_at")]));
    view("rpt_shipment_carrier", "SELECT s.id AS shipment_id, c.carrier_code, c.carrier_name, s.shipped_at, s.status FROM wh_shipments s JOIN wh_carriers c ON c.id = s.carrier_id", [["shipment_id", "i"], ["carrier_code", "t"], ["carrier_name", "t"], ["shipped_at", "d"], ["status", "t"]],
      ship.rows.map((r) => { const c = car.rows.find((x) => C(x, "id") === S(r, "carrier_id"))!; return [S(r, "id"), C(c, "carrier_code"), C(c, "carrier_name"), S(r, "shipped_at"), S(r, "status")]; }));
    view("rpt_ticket_priority", "SELECT id AS ticket_id, priority, status, opened_at FROM sup_tickets", [["ticket_id", "i"], ["priority", "t"], ["status", "t"], ["opened_at", "d"]],
      tic.rows.map((r) => [K(r, "id"), K(r, "priority"), K(r, "status"), K(r, "opened_at")]));
    // a near miss, not a second path: it has department and an hours column, but not overtime_hours, which only column 110 of the wide table holds
    view("rpt_employee_headcount", "SELECT id AS employee_id, department, regular_hours FROM hr_employee_snapshot", [["employee_id", "i"], ["department", "t"], ["regular_hours", "n"]],
      emp.rows.map((r) => [E(r, "id"), E(r, "department"), E(r, "regular_hours")]));
    view("rpt_orders_legacy", "SELECT id AS order_id, status, total_amount FROM orders_archive", [["order_id", "i"], ["status", "t"], ["total_amount", "n"]],
      arch.rows.map((r) => [R(r, "id"), R(r, "status"), R(r, "total_amount")]));
  }
  tables.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { name, tables };
}

const lit = (v: Val): string => (v === null ? "NULL" : typeof v === "string" ? `'${v.replace(/'/g, "''")}'` : String(v));

function sqlOf(name: GeneratedSeedName, tables: Table[]): string {
  const out = [
    `-- ${name} seed, generated by packages/evals/src/generated-seeds.ts (pnpm --filter @paneloom/evals gen:seeds). Do not edit: the unit test compares this file with the generator's output.`,
    "-- Deterministic (a fixed-seed PRNG). Foreign keys are added after the rows.",
  ];
  for (const t of tables.filter((x) => !x.view)) {
    out.push(`CREATE TABLE ${t.name} (\n${t.cols.map((c) => `  ${c.name} ${KINDS[c.kind].native}${c.name === "id" ? " PRIMARY KEY" : c.notNull ? " NOT NULL" : ""}`).join(",\n")}\n);`);
    const used = t.cols.map((_, i) => i).filter((i) => t.rows.some((r) => r[i] !== null));
    if (t.rows.length > 0) out.push(`INSERT INTO ${t.name} (${used.map((i) => t.cols[i]!.name).join(", ")}) VALUES\n${t.rows.map((r) => `  (${used.map((i) => lit(r[i]!)).join(", ")})`).join(",\n")};`);
  }
  for (const t of tables) for (const f of t.fks) out.push(`ALTER TABLE ${t.name} ADD CONSTRAINT ${f.name} FOREIGN KEY (${f.col}) REFERENCES ${f.to} (id);`);
  for (const t of tables.filter((x) => x.view)) out.push(`CREATE VIEW ${t.name} AS ${t.view};`);
  return `${out.join("\n")}\n`;
}

function analyse(name: GeneratedSeedName, tables: Table[]): Omit<GeneratedSeed, "sql"> {
  const key = (t: Table, c: Col) => `${t.name}.${c.name}`;
  const categoryValues: GeneratedSeed["categoryValues"] = {};
  const distinct: GeneratedSeed["distinct"] = {};
  const rows: Record<string, number> = {};
  const columns: GeneratedSeed["signals"]["columns"] = {};
  let read = 0;
  for (const t of tables) {
    const catalogUnique = !t.view;
    t.cols.forEach((c, i) => {
      const vals = t.rows.map((r) => r[i]!).filter((v) => v !== null);
      const set = new Set(vals);
      if (set.size > 20) distinct[key(t, c)] = Math.min(set.size, 51);
      if (c.kind === "t" && !PERSONAL.test(c.name) && set.size >= 1 && set.size <= 20 && [...set].every((v) => String(v).length <= 64)) categoryValues[key(t, c)] = [...set].map(String).sort();
      if (c.kind === "i" || c.kind === "n") for (const v of vals) if ((v as number) <= 0) throw new Error(`${key(t, c)} holds a value of 0 or less`);
      if (c.name === "id" && catalogUnique) columns[key(t, c)] = { unique: true };
    });
    if (t.view || read >= SIGNAL_MAX_TABLES) continue;
    read++;
    rows[t.name] = t.rows.length;
    const ids = t.cols.filter((c) => (c.kind === "i" || c.kind === "n" || c.kind === "t") && ID_LIKE.test(c.name) && !PERSONAL.test(c.name)).slice(0, 3);
    for (const c of ids) {
      if (c.name === "id") continue;
      const vals = t.rows.map((r) => r[t.cols.indexOf(c)]!).filter((v) => v !== null);
      const d = new Set(vals).size;
      if (vals.length > 0 && d === vals.length) columns[key(t, c)] = { unique: true };
      else if (vals.length > 0 && d < vals.length && d * 10 >= vals.length * 9) columns[key(t, c)] = { duplicates: vals.length - d };
    }
  }
  const schema: SchemaInput = {
    namespace: name,
    tables: tables.map((t) => ({ name: t.name, kind: t.view ? "view" : "table", columns: t.cols.map((c) => ({ name: c.name, type: KINDS[c.kind].type, nativeType: KINDS[c.kind].native, nullable: t.view ? true : !(c.name === "id" || c.notNull) })) })),
    relations: tables.flatMap((t) => t.fks.map((f) => ({ name: f.name, from: t.name, to: f.to }))).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.name < b.name ? -1 : 1)),
  };
  return { schema, categoryValues, distinct, signals: { rows, columns } };
}

const cache = new Map<GeneratedSeedName, GeneratedSeed>();
/** The seed `erp` or `enterprise`: the SQL and the static data, from one model. The same on every call. */
export function generateSeed(name: GeneratedSeedName): GeneratedSeed {
  let seed = cache.get(name);
  if (!seed) {
    const { tables } = model(name);
    for (const t of tables) for (const f of t.fks) if (!tables.some((x) => x.name === f.to) || f.name.length > 63) throw new Error(`bad foreign key ${f.name}`);
    seed = { sql: sqlOf(name, tables), ...analyse(name, tables) };
    cache.set(name, seed);
  }
  return seed;
}
