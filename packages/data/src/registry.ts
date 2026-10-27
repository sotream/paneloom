import { DataError } from "./errors.js";
import type { DataSourceAdapter } from "./types.js";

const TYPE = /^[a-z][a-z0-9_-]{0,31}$/;
const MEMBERS = ["connect", "introspect", "compile", "execute"] as const;

export type AdapterRegistry = {
  register(adapter: DataSourceAdapter<never>): void;
  get(type: string): DataSourceAdapter<never> | undefined;
  types(): string[];
};

export function makeRegistry(initial: DataSourceAdapter<never>[]): AdapterRegistry {
  const adapters = new Map<string, DataSourceAdapter<never>>();
  const registry: AdapterRegistry = {
    register(adapter) {
      const a = adapter as unknown as Record<string, unknown> | null;
      if (typeof a !== "object" || a === null || typeof a["type"] !== "string" || !TYPE.test(a["type"]))
        throw new DataError("invalid_config", "The adapter needs a valid type.");
      for (const m of MEMBERS)
        if (typeof a[m] !== "function") throw new DataError("invalid_config", `The adapter lacks ${m}.`);
      if (typeof a["capabilities"] !== "object" || a["capabilities"] === null)
        throw new DataError("invalid_config", "The adapter lacks capabilities.");
      if (adapters.has(a["type"])) throw new DataError("invalid_config", `The type ${a["type"]} is already registered.`);
      adapters.set(a["type"], adapter);
    },
    get: (type) => adapters.get(type),
    types: () => [...adapters.keys()],
  };
  for (const a of initial) registry.register(a);
  return registry;
}
