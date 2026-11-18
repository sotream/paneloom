import { DataError } from "../errors.js";
import type { Estimate, PlanNode } from "../types.js";

/** The longest answer of `EXPLAIN (FORMAT JSON)` that is read. */
export const MAX_PLAN_CHARS = 1024 * 1024;

const unavailable = (reason: "bad_json" | "missing_number" | "too_large") =>
  new DataError("estimate_unavailable", "The data source gave no usable estimate.", { details: { reason } });

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw unavailable("missing_number");
  return v;
};

/** True for a step that must hold all its input before it returns a row. */
const holds = (n: Raw): boolean =>
  n["Node Type"] === "Sort" || n["Node Type"] === "Hash" || n["Node Type"] === "Materialize" || n["Node Type"] === "WindowAgg" ||
  (n["Node Type"] === "Aggregate" && n["Strategy"] === "Hashed");

/** Turns the answer of `EXPLAIN (FORMAT JSON)` (text or parsed) into an `Estimate`. Pure; throws `estimate_unavailable` with `details.reason`. */
export function parsePlan(answer: unknown, withNodes = false): Estimate {
  let doc: unknown = answer;
  if (typeof answer === "string") {
    if (answer.length > MAX_PLAN_CHARS) throw unavailable("too_large");
    try {
      doc = JSON.parse(answer);
    } catch {
      throw unavailable("bad_json");
    }
  }
  const top = Array.isArray(doc) && isObj(doc[0]) ? doc[0]["Plan"] : undefined;
  if (!isObj(top)) throw unavailable("bad_json");
  const totalCost = num(top["Total Cost"]);
  const planRows = num(top["Plan Rows"]);
  let heldRows = 0;
  const nodes: PlanNode[] = [];
  const walk = (n: Raw, depth: number): void => {
    if (holds(n)) heldRows = Math.max(heldRows, num(n["Plan Rows"]));
    if (withNodes) {
      if (typeof n["Node Type"] !== "string") throw unavailable("bad_json");
      const node: PlanNode = { type: n["Node Type"], rows: num(n["Plan Rows"]), cost: num(n["Total Cost"]), depth };
      if (typeof n["Relation Name"] === "string") node.relation = n["Relation Name"];
      if (typeof n["Index Name"] === "string") node.index = n["Index Name"];
      if (n["Node Type"] === "Seq Scan") node.fullScan = true;
      nodes.push(node);
    }
    const kids = n["Plans"];
    if (Array.isArray(kids)) for (const k of kids) if (isObj(k)) walk(k, depth + 1);
  };
  walk(top, 0);
  return withNodes ? { totalCost, planRows, heldRows, nodes } : { totalCost, planRows, heldRows };
}
