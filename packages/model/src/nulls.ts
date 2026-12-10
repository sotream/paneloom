type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const omit = (o: Obj, key: string): Obj => {
  const { [key]: _drop, ...rest } = o;
  void _drop;
  return rest;
};

/**
 * What a model writes for "nothing" is read as no key: `"table": null` on a measure, a dimension or a condition, `"bucket": null` on a
 * dimension, `"field": null` on a measure, `"value": null` on an `is_null` or `is_not_null` condition, and `"joins": []` or
 * `"joins": null` on a query, and `"via": null` on a join (a join without `via` is the same as one with `"via": null`: no name is given). Any other value is left for the validator. A copy is returned when something changed, the same value otherwise.
 */
export function nullsOut<T>(widget: T): T {
  const q = isObj(widget) ? widget["query"] : undefined;
  if (!isObj(q)) return widget;
  let query = q;
  if (query["joins"] === null || (Array.isArray(query["joins"]) && query["joins"].length === 0)) query = omit(query, "joins");
  if (Array.isArray(query["joins"])) {
    const joins = query["joins"];
    const next = joins.map((j: unknown) => (isObj(j) && j["via"] === null ? omit(j, "via") : j));
    if (next.some((x, i) => x !== joins[i])) query = { ...query, joins: next };
  }
  for (const key of ["measures", "dimensions", "filters"] as const) {
    const list = query[key];
    if (!Array.isArray(list)) continue;
    const next = list.map((item: unknown) => {
      if (!isObj(item)) return item;
      let out = item;
      if (out["table"] === null) out = omit(out, "table");
      if (key === "dimensions" && out["bucket"] === null) out = omit(out, "bucket");
      if (key === "measures" && out["field"] === null) out = omit(out, "field");
      if (key === "filters" && out["value"] === null && (out["op"] === "is_null" || out["op"] === "is_not_null")) out = omit(out, "value");
      return out;
    });
    if (next.some((x, i) => x !== list[i])) query = { ...query, [key]: next };
  }
  return query === q ? widget : ({ ...(widget as Obj), query } as T);
}
