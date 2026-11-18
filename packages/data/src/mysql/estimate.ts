import { DataError } from "../errors.js";
import type { Estimate, PlanNode } from "../types.js";

/** The longest answer of `EXPLAIN FORMAT=JSON` that is read. */
export const MAX_PLAN_CHARS = 1024 * 1024;
const MAX_DEPTH = 64;

const unavailable = (reason: "bad_json" | "missing_number" | "too_large") =>
  new DataError("estimate_unavailable", "The data source gave no usable estimate.", { details: { reason } });

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);

/** A finite, non-negative number, given as a number or as a numeric string (MySQL writes `query_cost` and `filtered` as strings). */
const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0) throw unavailable("missing_number");
  return n;
};

function document(answer: unknown): Raw {
  let doc: unknown = answer;
  if (typeof answer === "string") {
    if (answer.length > MAX_PLAN_CHARS) throw unavailable("too_large");
    try {
      doc = JSON.parse(answer);
    } catch {
      throw unavailable("bad_json");
    }
  } else if (Buffer.isBuffer(answer)) return document(answer.toString("utf8"));
  const block = isObj(doc) ? doc["query_block"] : undefined;
  if (!isObj(block)) throw unavailable("bad_json");
  return block;
}

type Op = { name: string; block: Raw };
const OPERATIONS = new Set(["ordering_operation", "grouping_operation", "duplicates_removal", "filesort", "temporary_table", "windowing", "buffer_result"]);

/** The `table` blocks of a plan in document order, each with the operation blocks it sits in and its depth (the number of those). */
function walk(node: unknown, ops: Op[], visit: (table: Raw, ops: Op[]) => void, level = 0): void {
  if (level > MAX_DEPTH) throw unavailable("too_large");
  if (Array.isArray(node)) {
    for (const x of node) walk(x, ops, visit, level + 1);
    return;
  }
  if (!isObj(node)) return;
  for (const [key, value] of Object.entries(node)) {
    if (!isObj(value) && !Array.isArray(value)) continue;
    if (key === "table" && isObj(value)) {
      visit(value, ops);
      // a table block can hold a derived table or a subquery: its own query block is read too
      for (const [k2, v2] of Object.entries(value)) if (k2 !== "cost_info" && k2 !== "used_columns") walk(v2, ops, visit, level + 1);
    } else walk(value, isObj(value) && OPERATIONS.has(key) ? [...ops, { name: key, block: value }] : ops, visit, level + 1);
  }
}

/**
 * MySQL 8: `query_block.cost_info.query_cost` is the cost; `planRows` is `rows_produced_per_join` of the last table in plan order; `heldRows` is the
 * largest `rows_produced_per_join` of a table inside an `ordering_operation` or `grouping_operation` that has `using_filesort` or
 * `using_temporary_table` true (0 when none). Names (tables, indexes) are only in `nodes`, which stays in the process.
 */
function mysqlEstimate(block: Raw, withNodes: boolean): Estimate {
  const totalCost = num(isObj(block["cost_info"]) ? block["cost_info"]["query_cost"] : undefined);
  let planRows = 0;
  let heldRows = 0;
  const nodes: PlanNode[] = [];
  walk(block, [], (t, ops) => {
    const produced = num(t["rows_produced_per_join"]);
    planRows = produced;
    if (ops.some((o) => (o.name === "ordering_operation" || o.name === "grouping_operation") && (o.block["using_filesort"] === true || o.block["using_temporary_table"] === true)))
      heldRows = Math.max(heldRows, produced);
    if (withNodes) {
      const cost = isObj(t["cost_info"]) ? num(t["cost_info"]["prefix_cost"] ?? 0) : 0;
      const node: PlanNode = { type: typeof t["access_type"] === "string" ? t["access_type"] : "table", rows: num(t["rows_examined_per_scan"] ?? produced), cost, depth: ops.length };
      if (typeof t["table_name"] === "string") node.relation = t["table_name"];
      if (typeof t["key"] === "string") node.index = t["key"];
      if (node.type === "ALL") node.fullScan = true; // a table read in full
      nodes.push(node);
    }
  });
  return withNodes ? { totalCost, planRows, heldRows, nodes } : { totalCost, planRows, heldRows };
}

/**
 * MariaDB, rows only (no cost is available): for each `table` block `rowsOut = ceil(rows * filtered / 100)` (`filtered` is 100 when absent);
 * `planRows` is that of the last table block, `heldRows` the largest among those inside a `filesort`, `temporary_table` or `duplicates_removal`
 * block (0 when none). `r_rows` and the other fields that exist only in an executed plan are never read.
 */
function mariadbEstimate(block: Raw, withNodes: boolean): Estimate {
  const HOLDERS = new Set(["filesort", "temporary_table", "duplicates_removal"]);
  let planRows = 0;
  let heldRows = 0;
  const nodes: PlanNode[] = [];
  walk(block, [], (t, ops) => {
    const rowsOut = Math.ceil((num(t["rows"]) * (t["filtered"] === undefined ? 100 : num(t["filtered"]))) / 100);
    planRows = rowsOut;
    if (ops.some((o) => HOLDERS.has(o.name))) heldRows = Math.max(heldRows, rowsOut);
    if (withNodes) {
      const node: PlanNode = { type: typeof t["access_type"] === "string" ? t["access_type"] : "table", rows: rowsOut, cost: 0, depth: ops.length }; // cost: a placeholder, nothing reads a MariaDB node's cost
      if (typeof t["table_name"] === "string") node.relation = t["table_name"];
      if (typeof t["key"] === "string") node.index = t["key"];
      if (node.type === "ALL") node.fullScan = true; // a table read in full
      nodes.push(node);
    }
  });
  return withNodes ? { planRows, heldRows, nodes } : { planRows, heldRows };
}

/** Turns the answer of `EXPLAIN FORMAT=JSON` (text or parsed) into an `Estimate`. Pure; throws `estimate_unavailable` with `details.reason`. */
export function parseMysqlEstimate(answer: unknown, flavor: "mysql" | "mariadb", withNodes = false): Estimate {
  const block = document(answer);
  return flavor === "mariadb" ? mariadbEstimate(block, withNodes) : mysqlEstimate(block, withNodes);
}
