import { createPostgresAdapter } from "./postgres/adapter.js";
import { makeRegistry, type AdapterRegistry } from "./registry.js";
import type { DataSourceAdapter } from "./types.js";

/** A registry that starts with the Postgres adapter registered. */
export function createAdapterRegistry(): AdapterRegistry {
  return makeRegistry([createPostgresAdapter() as unknown as DataSourceAdapter<never>]);
}
