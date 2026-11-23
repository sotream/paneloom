// Black-box: the loaded AdventureWorks database as the read-only role (flattening counts, read-only role, check-only loadSeed on it).
// Runs through `pnpm --filter @paneloom/evals test:aw`, which loads the database and sets PANELOOM_EVAL_DATABASE_URL.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadSeed } from "../src/index.js";

const url = process.env["PANELOOM_EVAL_DATABASE_URL"] ?? "";
const c = new pg.Client({ connectionString: url });
const one = async (sql: string) => Number(Object.values((await c.query(sql)).rows[0] as Record<string, unknown>)[0]);
beforeAll(async () => { expect(url, "run through test:aw").not.toBe(""); await c.connect(); });
afterAll(async () => { await c.end(); });

describe("flattened, with relations intact", () => {
  it("68 tables, 19 views, 2 materialized views, 90 foreign keys in eval_adventureworks", async () => {
    const k = async (kind: string) => one(`SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'eval_adventureworks' AND c.relkind = '${kind}'`);
    expect(await k("r")).toBe(68);
    expect(await k("v")).toBe(19);
    expect(await k("m")).toBe(2);
    expect(await one(`SELECT count(*) FROM pg_constraint k JOIN pg_namespace n ON n.oid = k.connamespace WHERE n.nspname = 'eval_adventureworks' AND k.contype = 'f'`)).toBe(90);
  });
  it("the shorthand schemas pe, hr, pr, pu, sa do not exist; the schema has the marker comment", async () => {
    const r = await c.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('pe','hr','pr','pu','sa')`);
    expect(r.rows).toEqual([]);
    const m = await c.query(`SELECT obj_description(oid, 'pg_namespace') AS d FROM pg_namespace WHERE nspname = 'eval_adventureworks'`);
    expect(m.rows[0].d).toBe("paneloom:eval-seed");
  });
  it("row counts: salesorderheader 31465, vemployeedepartment 290", async () => {
    expect(await one("SELECT count(*) FROM eval_adventureworks.salesorderheader")).toBe(31465);
    expect(await one("SELECT count(*) FROM eval_adventureworks.vemployeedepartment")).toBe(290);
  });
  it("loadSeed(url, adventureworks) checks only and resolves on the loaded database", async () => {
    await expect(loadSeed(url, "adventureworks" as never)).resolves.not.toThrow();
  });
});

describe("the reader role is read-only", () => {
  it("INSERT into a table of the schema fails with permission denied", async () => {
    await expect(c.query("INSERT INTO eval_adventureworks.department (departmentid, name, groupname) VALUES (9999, 'x', 'y')")).rejects.toThrow(/permission denied/i);
  });
  it("UPDATE, DELETE, TRUNCATE, CREATE TABLE in the schema and DDL elsewhere fail", async () => {
    for (const sql of [
      "UPDATE eval_adventureworks.department SET name = 'x'",
      "DELETE FROM eval_adventureworks.department",
      "TRUNCATE eval_adventureworks.department",
      "CREATE TABLE eval_adventureworks.zz_probe (a int)",
      "CREATE TABLE public.zz_probe (a int)",
      "DROP TABLE eval_adventureworks.department",
    ]) await expect(c.query(sql), sql).rejects.toThrow(/permission denied|must be owner|read-only/i);
    expect(await one("SELECT count(*) FROM eval_adventureworks.department")).toBeGreaterThan(0);
  });
  it("SELECT works on a table, a view and a materialized view", async () => {
    expect(await one("SELECT count(*) FROM eval_adventureworks.department")).toBe(16);
    expect(await one("SELECT count(*) FROM eval_adventureworks.vemployeedepartment")).toBe(290);
    const mv = await c.query("SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'eval_adventureworks' AND c.relkind = 'm' LIMIT 1");
    await c.query(`SELECT 1 FROM eval_adventureworks."${mv.rows[0].relname}" LIMIT 1`);
  });
  it("the role is not a superuser and cannot create roles or databases", async () => {
    const r = await c.query("SELECT rolsuper, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = current_user");
    expect(r.rows[0]).toEqual({ rolsuper: false, rolcreaterole: false, rolcreatedb: false });
  });
});
