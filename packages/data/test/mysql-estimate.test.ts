import { describe, expect, it } from "vitest";
import { DataError } from "../src/index.js";
import { parseMysqlEstimate } from "../src/mysql/estimate.js";
import { recordedJoinPlans } from "./fixtures/mysql-explain-joins.js";
import { mariadbGrouped, mariadbLimit, mariadbSorted, mysqlGrouped, mysqlLimit, mysqlSorted } from "./fixtures/mysql-explain.js";

const unavailable = (answer: unknown, flavor: "mysql" | "mariadb") => {
  try {
    parseMysqlEstimate(answer, flavor);
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    expect((e as DataError).code).toBe("estimate_unavailable");
    return (e as DataError).details?.["reason"];
  }
  throw new Error("expected estimate_unavailable");
};

describe("the MySQL mapping (synthetic fixtures)", () => {
  it("a sorted full table: the cost as a number and the rows of the sorted input held", () => {
    expect(parseMysqlEstimate(mysqlSorted, "mysql")).toEqual({ totalCost: 200.25, planRows: 1000, heldRows: 1000 });
  });
  it("a LIMIT 5 without a sort holds nothing", () => {
    expect(parseMysqlEstimate(mysqlLimit, "mysql")).toEqual({ totalCost: 1.25, planRows: 5, heldRows: 0 });
  });
  it("a grouped query holds its temporary table", () => {
    expect(parseMysqlEstimate(mysqlGrouped, "mysql").heldRows).toBe(1000);
  });
  it("the answer can be text, and nodes only when asked, with names only in nodes", () => {
    const r = parseMysqlEstimate(JSON.stringify(mysqlSorted), "mysql", true);
    expect(r.nodes).toEqual([{ type: "ALL", relation: "events", rows: 1000, cost: 200.25, depth: 1, fullScan: true }]);
    expect(JSON.stringify({ ...r, nodes: undefined })).not.toContain("events");
  });
  it("an answer that is not the expected one is unavailable", () => {
    expect(unavailable("not json", "mysql")).toBe("bad_json");
    expect(unavailable({}, "mysql")).toBe("bad_json");
    expect(unavailable({ query_block: { select_id: 1, message: "No tables used" } }, "mysql")).toBe("missing_number");
    expect(unavailable({ query_block: { cost_info: { query_cost: "many" }, table: { rows_produced_per_join: 1 } } }, "mysql")).toBe("missing_number");
    expect(unavailable({ query_block: { cost_info: { query_cost: "1" }, table: { rows_produced_per_join: -1 } } }, "mysql")).toBe("missing_number");
    expect(unavailable("x".repeat(1024 * 1024 + 1), "mysql")).toBe("too_large");
    expect(unavailable(undefined, "mysql")).toBe("bad_json");
  });
});

describe("the MariaDB mapping, rows only (synthetic fixtures)", () => {
  it("a sorted full table: no cost, and rows * filtered / 100 held", () => {
    const r = parseMysqlEstimate(mariadbSorted, "mariadb");
    expect(r).toEqual({ planRows: 250, heldRows: 250 });
    expect("totalCost" in r).toBe(false);
  });
  it("a LIMIT 5 holds nothing", () => {
    expect(parseMysqlEstimate(mariadbLimit, "mariadb")).toEqual({ planRows: 5, heldRows: 0 });
  });
  it("a temporary table holds the rows of the table in it", () => {
    expect(parseMysqlEstimate(mariadbGrouped, "mariadb").heldRows).toBe(250);
  });
  it("filtered is 100 when absent, and the rows round up", () => {
    expect(parseMysqlEstimate({ query_block: { table: { rows: 7, filtered: 33.3 } } }, "mariadb").planRows).toBe(3);
    expect(parseMysqlEstimate({ query_block: { table: { rows: 7 } } }, "mariadb").planRows).toBe(7);
    expect(parseMysqlEstimate({ query_block: { message: "no tables" } }, "mariadb")).toEqual({ planRows: 0, heldRows: 0 });
  });
  it("the nodes are the table blocks in plan order, with a placeholder cost", () => {
    expect(parseMysqlEstimate(mariadbSorted, "mariadb", true).nodes).toEqual([{ type: "ALL", relation: "events", rows: 250, cost: 0, depth: 1, fullScan: true }]);
  });
  it("a rows or filtered that is not a finite non-negative number, or no query_block, is unavailable; r_rows is never read", () => {
    expect(unavailable({ query_block: { table: { rows: "many" } } }, "mariadb")).toBe("missing_number");
    expect(unavailable({ query_block: { table: { rows: 10, filtered: -1 } } }, "mariadb")).toBe("missing_number");
    expect(unavailable({ query_block: { table: { rows: Infinity } } }, "mariadb")).toBe("missing_number");
    expect(unavailable({ table: {} }, "mariadb")).toBe("bad_json");
    expect(unavailable({ query_block: { table: { r_rows: 5 } } }, "mariadb")).toBe("missing_number");
  });
});

describe("fullScan on plans recorded from the real servers", () => {
  for (const [name, flavor] of [["mysql84", "mysql"], ["mariadb118", "mariadb"], ["mariadb1011", "mariadb"]] as const) {
    const plans = recordedJoinPlans[name];
    it(`${plans.version}: the child read in full is marked, the parent read by its key and a point lookup are not`, () => {
      const joined = parseMysqlEstimate(plans.joinAll, flavor, true).nodes!;
      expect(joined.filter((n) => n.fullScan).map((n) => [n.relation, n.rows])).toEqual([["orders", 3000]]);
      expect(joined.find((n) => n.relation === "customers")).not.toHaveProperty("fullScan");
      expect(parseMysqlEstimate(plans.byKey, flavor, true).nodes!.some((n) => n.fullScan)).toBe(false);
    });
    it(`${plans.version}: without nodes the estimate is what it was, with no name in it`, () => {
      const plain = parseMysqlEstimate(plans.joinAll, flavor);
      expect(plain).not.toHaveProperty("nodes");
      expect(JSON.stringify(plain)).not.toMatch(/orders|customers/);
    });
  }
  it("the MariaDB mapping gives the same estimate for the plans of 10.11 and of 11.8 (11.8 adds cost and loops fields, which are never read), with the grouped join holding its rows", () => {
    for (const plan of ["joinAll", "byKey"] as const) {
      const a = parseMysqlEstimate(recordedJoinPlans.mariadb1011[plan], "mariadb");
      expect(parseMysqlEstimate(recordedJoinPlans.mariadb118[plan], "mariadb"), plan).toEqual(a);
      expect(a).not.toHaveProperty("totalCost");
    }
    expect(parseMysqlEstimate(recordedJoinPlans.mariadb1011.joinAll, "mariadb").heldRows).toBeGreaterThan(0);
    expect(parseMysqlEstimate(recordedJoinPlans.mariadb1011.byKey, "mariadb").heldRows).toBe(0);
    expect(parseMysqlEstimate(recordedJoinPlans.mysql84.joinAll, "mysql").totalCost).toBeGreaterThan(0);
  });
  it("only access_type ALL is a full scan: a full index scan, a range and a ref are not", () => {
    const block = (access: string) => ({ query_block: { select_id: 1, cost_info: { query_cost: "1.0" }, table: { table_name: "t", access_type: access, rows_examined_per_scan: 10, rows_produced_per_join: 10, cost_info: { prefix_cost: "1.0" } } } });
    for (const [access, expected] of [["ALL", true], ["index", false], ["range", false], ["ref", false], ["eq_ref", false], ["const", false]] as const)
      expect(parseMysqlEstimate(block(access), "mysql", true).nodes![0]!.fullScan === true, access).toBe(expected);
  });
});
