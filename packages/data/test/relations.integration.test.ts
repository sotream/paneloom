import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createPostgresAdapter, type IntrospectOptions, type Schema } from "../src/index.js";
import { DATA_DB, READER_URL, port } from "./env.js";
import { adminQuery } from "./pg.js";

const adapter = createPostgresAdapter();
const open = (schema: string, url = READER_URL()) => adapter.connect({ url, schema });
const rels = async (schema: string, o: IntrospectOptions = {}, url?: string) => {
  const c = await open(schema, url);
  try {
    return (await adapter.introspect(c, { relations: true, ...o })).relations;
  } finally {
    await c.close();
  }
};
const names = (r: Schema["relations"]) => (r ?? []).map((x) => x.name);

const SCHEMAS = ["fxr", "fxr_cap", "fxr_other"];
beforeAll(async () => {
  for (const s of SCHEMAS) await adminQuery(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
  await adminQuery(`
    CREATE SCHEMA fxr; CREATE SCHEMA fxr_cap; CREATE SCHEMA fxr_other;
    CREATE TABLE fxr_other.far (id int PRIMARY KEY);
    CREATE TABLE fxr.cust (id int PRIMARY KEY, name text);
    CREATE TABLE fxr.ord (id int PRIMARY KEY, cust_id int, pay_id int, note text);
    ALTER TABLE fxr.ord ADD CONSTRAINT ord_cust_fk FOREIGN KEY (cust_id) REFERENCES fxr.cust (id);
    CREATE INDEX ord_cust_idx ON fxr.ord (cust_id);
    -- a composite key to a unique (x, y), an index on (a) only
    CREATE TABLE fxr.par (x int, y int, UNIQUE (x, y));
    CREATE TABLE fxr.chi (a int, b int, c int);
    ALTER TABLE fxr.chi ADD CONSTRAINT chi_par_fk FOREIGN KEY (a, b) REFERENCES fxr.par (x, y);
    CREATE INDEX chi_a_idx ON fxr.chi (a);
    -- keys that are not usable
    CREATE TABLE fxr.card (id int PRIMARY KEY);
    ALTER TABLE fxr.ord ADD CONSTRAINT ord_card_fk FOREIGN KEY (pay_id) REFERENCES fxr.card (id);
    CREATE TABLE fxr.hid (id int PRIMARY KEY, secret_ref int, plain_ref int);
    ALTER TABLE fxr.hid ADD CONSTRAINT hid_secret_fk FOREIGN KEY (secret_ref) REFERENCES fxr.cust (id);
    ALTER TABLE fxr.hid ADD CONSTRAINT hid_plain_fk FOREIGN KEY (plain_ref) REFERENCES fxr.cust (id);
    CREATE TABLE fxr.far_ref (id int PRIMARY KEY, far_id int REFERENCES fxr_other.far (id));
    CREATE VIEW fxr.cust_view AS SELECT id FROM fxr.cust;
    -- a partitioned table: the clone on the partition is not a relation
    CREATE TABLE fxr.pt (id int, cust_id int) PARTITION BY RANGE (id);
    CREATE TABLE fxr.pt_1 PARTITION OF fxr.pt FOR VALUES FROM (0) TO (100);
    ALTER TABLE fxr.pt ADD CONSTRAINT pt_cust_fk FOREIGN KEY (cust_id) REFERENCES fxr.cust (id);
    -- the only index of the key is partial, an expression, or invalid
    CREATE TABLE fxr.ix (id int PRIMARY KEY, k1 int, k2 text, k3 int, k4 int, k5 int);
    CREATE TABLE fxr.tgt (id int PRIMARY KEY, code text UNIQUE);
    ALTER TABLE fxr.ix ADD CONSTRAINT ix_k1_fk FOREIGN KEY (k1) REFERENCES fxr.cust (id);
    ALTER TABLE fxr.ix ADD CONSTRAINT ix_k3_fk FOREIGN KEY (k3) REFERENCES fxr.cust (id);
    ALTER TABLE fxr.ix ADD CONSTRAINT ix_k4_fk FOREIGN KEY (k4) REFERENCES fxr.cust (id);
    ALTER TABLE fxr.ix ADD CONSTRAINT ix_k5_fk FOREIGN KEY (k5) REFERENCES fxr.cust (id);
    CREATE INDEX ix_k1_partial ON fxr.ix (k1) WHERE k1 > 0;
    CREATE INDEX ix_k3_expr ON fxr.ix ((k3 + 0));
    CREATE INDEX ix_k4_incl ON fxr.ix (id) INCLUDE (k4);
    CREATE INDEX ix_k5_ok ON fxr.ix (k5, id);
    -- hostile names
    CREATE TABLE fxr."o""rd ers'--" (id int PRIMARY KEY, "c""ol" int);
    ALTER TABLE fxr."o""rd ers'--" ADD CONSTRAINT "fk ""x'; DROP TABLE cust; --" FOREIGN KEY ("c""ol") REFERENCES fxr.cust (id);
    GRANT USAGE ON SCHEMA fxr, fxr_cap, fxr_other TO fx_reader;
    GRANT SELECT ON ALL TABLES IN SCHEMA fxr, fxr_cap, fxr_other TO fx_reader;
  `);
  // an index that is built concurrently and fails is left invalid
  await adminQuery("CREATE TABLE fxr.inv (id int PRIMARY KEY, k int); INSERT INTO fxr.inv VALUES (1, 1), (2, 1); ALTER TABLE fxr.inv ADD CONSTRAINT inv_fk FOREIGN KEY (k) REFERENCES fxr.cust (id) NOT VALID; GRANT SELECT ON fxr.inv TO fx_reader");
  await adminQuery("CREATE UNIQUE INDEX CONCURRENTLY inv_k_uq ON fxr.inv (k)").catch(() => undefined);
});
afterAll(async () => {
  for (const s of SCHEMAS) await adminQuery(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
});

describe("relations of the fixture", () => {
  it("lists the three foreign keys of the conformance fixture in order, with the index each has", async () => {
    expect(await rels("fx")).toEqual([
      { name: "orders_billing_fk", from: "orders", to: "addresses", columns: [{ from: "billing_id", to: "id" }], childIndexed: false },
      { name: "orders_customer_fk", from: "orders", to: "customers", columns: [{ from: "customer_id", to: "id" }], childIndexed: true },
      { name: "orders_shipping_fk", from: "orders", to: "addresses", columns: [{ from: "shipping_id", to: "id" }], childIndexed: false },
    ]);
  });
  it("is absent without the option and the rest of the result is unchanged", async () => {
    const c = await open("fx");
    try {
      const plain = await adapter.introspect(c);
      expect("relations" in plain).toBe(false);
      const { relations, ...rest } = await adapter.introspect(c, { relations: true });
      expect(relations).toBeDefined();
      expect(rest).toEqual(plain);
      await expect(adapter.introspect(c, { relations: "yes" } as never)).rejects.toMatchObject({ code: "invalid_config" });
    } finally {
      await c.close();
    }
  });
  it("is an empty list for a schema with no foreign key", async () => {
    expect(await rels("fxr_cap")).toEqual([]);
  });
});

describe("relations of the test schema", () => {
  it("a composite key keeps the order of the constraint, and an index on the first column only is no index for it", async () => {
    const r = (await rels("fxr"))!.find((x) => x.name === "chi_par_fk");
    expect(r).toEqual({ name: "chi_par_fk", from: "chi", to: "par", columns: [{ from: "a", to: "x" }, { from: "b", to: "y" }], childIndexed: false });
    await adminQuery("CREATE INDEX chi_ab_idx ON fxr.chi (a, b)");
    expect((await rels("fxr"))!.find((x) => x.name === "chi_par_fk")!.childIndexed).toBe(true);
    await adminQuery("DROP INDEX fxr.chi_ab_idx; CREATE INDEX chi_ba_idx ON fxr.chi (b, a)");
    expect((await rels("fxr"))!.find((x) => x.name === "chi_par_fk")!.childIndexed).toBe(false);
    await adminQuery("DROP INDEX fxr.chi_ba_idx");
  });
  it("a partial, an expression, an invalid index, or an index where the key is only an INCLUDE column, is not an index; a plain one with the key first is", async () => {
    const by = new Map((await rels("fxr"))!.map((x) => [x.name, x.childIndexed]));
    expect(by.get("ix_k1_fk")).toBe(false);
    expect(by.get("ix_k3_fk")).toBe(false);
    expect(by.get("ix_k4_fk")).toBe(false);
    expect(by.get("ix_k5_fk")).toBe(true);
    const invalid = await adminQuery<{ indisvalid: boolean }>("SELECT indisvalid FROM pg_index WHERE indexrelid = 'fxr.inv_k_uq'::regclass");
    expect(invalid).toEqual([{ indisvalid: false }]);
    expect(by.get("inv_fk")).toBe(false);
  });
  it("a foreign key that is not validated is listed; a partition's clone, a view, another schema and a hidden key are not", async () => {
    const all = names(await rels("fxr"));
    expect(all).toContain("inv_fk");
    expect(all).toContain("pt_cust_fk");
    expect(all.filter((n) => n.startsWith("pt_"))).toEqual(["pt_cust_fk"]); // not the clone on pt_1
    expect(all).not.toContain("far_ref_far_id_fkey");
    expect(all).toContain("ord_card_fk"); // a table named `card` is not a hidden column
    const withHidden = names(await rels("fxr", { redactColumns: ["hid.secret_ref"] }));
    expect(withHidden).not.toContain("hid_secret_fk");
    expect(withHidden).toContain("hid_plain_fk");
    const byName = names(await rels("fxr", { redactColumns: ["*.id"] }));
    expect(byName).toEqual(["chi_par_fk"]); // every other parent here is referenced by `id`
  });
  it("a column hidden by the default pattern takes its relation away (either side)", async () => {
    await adminQuery("CREATE TABLE fxr.tok (id int PRIMARY KEY, card_no int UNIQUE); CREATE TABLE fxr.tok_child (id int PRIMARY KEY, token_ref int, card_ref int)");
    await adminQuery("ALTER TABLE fxr.tok_child ADD CONSTRAINT tc_card_fk FOREIGN KEY (card_ref) REFERENCES fxr.tok (card_no); ALTER TABLE fxr.tok_child ADD CONSTRAINT tc_tok_fk FOREIGN KEY (token_ref) REFERENCES fxr.tok (id); GRANT SELECT ON fxr.tok, fxr.tok_child TO fx_reader");
    const out = await rels("fxr");
    // `card_ref`, `card_no` and `token_ref` all match the default pattern of hidden columns
    expect(names(out).filter((n) => n.startsWith("tc_"))).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/card_ref|card_no|token_ref|tc_card|tc_tok/);
    const shown = names(await rels("fxr", { redactDefaults: false })).filter((n) => n.startsWith("tc_"));
    expect(shown).toEqual(["tc_card_fk", "tc_tok_fk"]);
  });
  it("hostile table, column and constraint names come back as they are", async () => {
    const r = (await rels("fxr"))!.find((x) => x.from === `o"rd ers'--`);
    expect(r).toEqual({ name: `fk "x'; DROP TABLE cust; --`, from: `o"rd ers'--`, to: "cust", columns: [{ from: `c"ol`, to: "id" }], childIndexed: false });
    expect(await adminQuery("SELECT count(*)::int AS n FROM fxr.cust")).toEqual([{ n: 0 }]);
  });
});

// Security: a foreign key to a table or from a key column the role cannot read is not returned, and nothing mentions it.
describe("relations the role cannot read", () => {
  const ROLE = "fx_rel_limited";
  const PW = "test-only-rel";
  const url = () => `postgres://${ROLE}:${PW}@127.0.0.1:${port()}/${DATA_DB}`;
  beforeAll(async () => {
    await adminQuery(`DROP ROLE IF EXISTS ${ROLE}`);
    await adminQuery(`CREATE ROLE ${ROLE} LOGIN PASSWORD '${PW}'`);
  });
  afterAll(async () => {
    await adminQuery(`DROP OWNED BY ${ROLE}; DROP ROLE ${ROLE}`);
  });
  it("a parent table without privilege, and a key column without privilege", async () => {
    await adminQuery(`GRANT USAGE ON SCHEMA fxr TO ${ROLE}; GRANT SELECT ON fxr.ord, fxr.hid, fxr.cust TO ${ROLE}`);
    // `ord` references `card` (not granted): its relation is gone; `ord_cust_fk` stays
    let out = await rels("fxr", {}, url());
    expect(names(out).filter((n) => n.startsWith("ord_"))).toEqual(["ord_cust_fk"]);
    expect(JSON.stringify(out)).not.toMatch(/ord_card_fk|"card"/);
    // a key column that cannot be read, on either side
    await adminQuery(`REVOKE SELECT ON fxr.ord FROM ${ROLE}; GRANT SELECT (id, note) ON fxr.ord TO ${ROLE}`);
    out = await rels("fxr", {}, url());
    expect(names(out).filter((n) => n.startsWith("ord_"))).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/ord_cust_fk|cust_id/);
  });
});

describe("the caps", () => {
  it("returns 500 of 502 relations, in order", async () => {
    const parts = ["CREATE TABLE fxr_cap.p (id int PRIMARY KEY)"];
    for (let i = 0; i < 251; i++) {
      const n = String(i).padStart(3, "0");
      parts.push(`CREATE TABLE fxr_cap.c${n} (a int REFERENCES fxr_cap.p (id), b int REFERENCES fxr_cap.p (id))`);
    }
    parts.push("GRANT SELECT ON ALL TABLES IN SCHEMA fxr_cap TO fx_reader");
    await adminQuery(parts.join(";\n"));
    const out = (await rels("fxr_cap"))!;
    expect(out).toHaveLength(500);
    expect(out[0]).toMatchObject({ from: "c000" });
    expect(out.map((r) => `${r.from}.${r.name}`)).toEqual([...out.map((r) => `${r.from}.${r.name}`)].sort());
    expect(out[499]).toMatchObject({ from: "c249" });
  });
});

describe("what is sent", () => {
  it("adds two catalog statements in the same read-only transaction and reads no user table", async () => {
    const seen: string[] = [];
    const real = pg.Client.prototype.query as (...a: unknown[]) => unknown;
    const watch = vi.spyOn(pg.Client.prototype, "query").mockImplementation(function (this: unknown, ...args: unknown[]) {
      const first = args[0];
      seen.push(typeof first === "string" ? first : String((first as { text?: string })?.text));
      return real.apply(this, args) as never;
    } as never);
    try {
      const c = await open("fx");
      try {
        seen.length = 0;
        await adapter.introspect(c);
        const without = [...seen];
        seen.length = 0;
        await adapter.introspect(c, { relations: true });
        const withRel = [...seen];
        expect(withRel.length).toBe(without.length + 2);
        const added = withRel.filter((s) => !without.includes(s));
        expect(added).toHaveLength(2);
        expect(added[0]).toMatch(/pg_constraint/);
        expect(added[1]).toMatch(/pg_index/);
        for (const s of withRel) expect(s, s).not.toMatch(/\bfx\.|"fx"|FROM\s+(orders|customers|events)\b/);
        expect(withRel.some((x) => /^BEGIN READ ONLY/i.test(x))).toBe(true);
      } finally {
        await c.close();
      }
    } finally {
      watch.mockRestore();
    }
  });
});
