// Guard.nodes on MySQL and MariaDB against real servers (fk-joins group 9): the passed event and a refusal carry the nodes of the one estimate, a table read in full is
// marked, a lookup by key is not, and without `nodes` the event and the details are what they were. Skipped when MYSQL_TEST_URL and MARIADB_TEST_URL are not set (mysql-env.ts).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataError, createMysqlAdapter, defaultLimits, type Connection, type GuardEvent, type Limits, type PlanNode, type Schema } from "../src/index.js";
import { READER, seedFixture, servers } from "./mysql-env.js";

const adapter = createMysqlAdapter();
const Q = (over: object) => ({ source: "x", table: "orders", joins: [{ table: "customers" }], measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });
const grouped = Q({ measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "revenue", dir: "desc" }] });
const byKey = Q({ dimensions: [{ field: "amount", alias: "amount" }], filters: [{ field: "id", op: "eq", value: 5 }] });

for (const server of servers) {
  describe(`guard.nodes on ${server.label}`, () => {
    let conn: Connection;
    let schema: Schema;
    beforeAll(async () => {
      await seedFixture(server);
      conn = await adapter.connect({ url: READER(server), schema: "fx" });
      schema = await adapter.introspect(conn, { relations: true });
    });
    afterAll(async () => {
      await conn?.close();
    });
    const compile = (spec: object) => adapter.compile(spec, schema);
    const limits = (maxRows: number, nodes?: boolean): Limits => ({ ...defaultLimits, guard: { maxCost: 0, maxRows, explainTimeoutMs: 3000, ...(nodes !== undefined && { nodes }) } });
    const fullScans = (nodes: PlanNode[] | undefined) => (nodes ?? []).filter((n) => n.fullScan === true).map((n) => n.relation);

    it("the passed event carries the nodes of the one estimate, with the child read in full marked (a 3-row parent may be read in full too: the plans of larger tables are recorded in the unit test)", async () => {
      const events: GuardEvent[] = [];
      await adapter.execute(conn, compile(grouped), { ...limits(1e9, true), onGuard: (e) => events.push(e) });
      expect(events).toHaveLength(1);
      const nodes = (events[0] as { nodes?: PlanNode[] }).nodes;
      expect(fullScans(nodes)).toContain("orders");
      expect(nodes!.every((n) => n.fullScan === undefined || n.fullScan === true)).toBe(true);
    });
    it("a lookup by the primary key is not a full scan", async () => {
      const events: GuardEvent[] = [];
      await adapter.execute(conn, compile(byKey), { ...limits(1e9, true), onGuard: (e) => events.push(e) });
      expect(fullScans((events[0] as { nodes?: PlanNode[] }).nodes)).toEqual([]);
    });
    it("a refusal carries the nodes in its details, and its numbers are those of a refusal without them", async () => {
      const fail = async (l: Limits) => {
        try {
          await adapter.execute(conn, compile(grouped), l);
        } catch (e) {
          return e as DataError;
        }
        throw new Error("expected a refusal");
      };
      const plain = await fail(limits(1));
      const withNodes = await fail(limits(1, true));
      expect(withNodes.code).toBe("too_expensive");
      const { nodes, ...rest } = withNodes.details as Record<string, unknown>;
      expect(rest).toEqual(plain.details);
      expect(plain.details).not.toHaveProperty("nodes");
      expect(fullScans(nodes as PlanNode[])).toContain("orders");
    });
    it("without nodes the event is exactly {result: passed}; a non-boolean is invalid_limits", async () => {
      const events: GuardEvent[] = [];
      await adapter.execute(conn, compile(grouped), { ...limits(1e9), onGuard: (e) => events.push(e) });
      expect(events).toEqual([{ result: "passed" }]);
      const bad = { ...defaultLimits, guard: { maxCost: 0, maxRows: 1, explainTimeoutMs: 3000, nodes: "yes" } } as unknown as Limits;
      await expect(adapter.execute(conn, compile(grouped), bad)).rejects.toMatchObject({ code: "invalid_limits" });
    });
  });
}

if (servers.length === 0) it.skip("MySQL guard nodes: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
