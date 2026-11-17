import { DataError } from "./errors.js";
import type { Capabilities } from "./types.js";

/** `requested` as a frozen copy when it is a subset of `all` (lists, and a feature only where `all` has it); otherwise `invalid_config`. */
export function capabilitiesSubset(requested: unknown, all: Capabilities, adapterName: string): Capabilities {
  const bad = () => new DataError("invalid_config", `The capabilities must be a subset of those of the ${adapterName} adapter.`);
  if (typeof requested !== "object" || requested === null) throw bad();
  const r = requested as Capabilities;
  const list = (v: unknown, allowed: readonly string[]) => {
    if (!Array.isArray(v) || !v.every((x) => typeof x === "string" && allowed.includes(x))) throw bad();
    return [...v] as string[];
  };
  const f = r.features as Capabilities["features"] | undefined;
  if (typeof f !== "object" || f === null) throw bad();
  const feat = (k: keyof Capabilities["features"]) => {
    if (typeof f[k] !== "boolean" || (f[k] && !all.features[k])) throw bad();
    return f[k];
  };
  return Object.freeze({
    aggregations: list(r.aggregations, all.aggregations),
    operators: list(r.operators, all.operators),
    buckets: list(r.buckets, all.buckets),
    features: Object.freeze({ ilike: feat("ilike"), percentile: feat("percentile"), windowFunctions: feat("windowFunctions") }),
  }) as Capabilities;
}
