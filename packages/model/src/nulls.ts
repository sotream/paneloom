type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const omit = (o: Obj, key: string): Obj => {
  const { [key]: _drop, ...rest } = o;
  void _drop;
  return rest;
};

/**
 * What a model writes for "nothing" is read as no key: `"table": null` on a measure, a dimension or a condition, and `"joins": []` or
 * `"joins": null` on a query; with `bucket`, also `"bucket": null` on a dimension (a chat answer, where the prompt has always said so).
 * Any other value is left for the validator. A copy is returned when something changed, the same value otherwise.
 */
export function nullsOut<T>(widget: T, opts: { bucket?: boolean } = {}): T {
  const q = isObj(widget) ? widget["query"] : undefined;
  if (!isObj(q)) return widget;
  let query = q;
  if (query["joins"] === null || (Array.isArray(query["joins"]) && query["joins"].length === 0)) query = omit(query, "joins");
  for (const key of ["measures", "dimensions", "filters"] as const) {
    const list = query[key];
    if (!Array.isArray(list)) continue;
    const next = list.map((item: unknown) => {
      if (!isObj(item)) return item;
      let out = item;
      if (out["table"] === null) out = omit(out, "table");
      if (opts.bucket === true && key === "dimensions" && out["bucket"] === null) out = omit(out, "bucket");
      return out;
    });
    if (next.some((x, i) => x !== list[i])) query = { ...query, [key]: next };
  }
  return query === q ? widget : ({ ...(widget as Obj), query } as T);
}
