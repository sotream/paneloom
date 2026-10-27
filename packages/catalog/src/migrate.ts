export const DASHBOARD_VERSION = 1;

export type Migration = { from: number; to: number; up(document: Record<string, unknown>): Record<string, unknown> };
export type MigrationResult =
  | { ok: true; value: Record<string, unknown>; from: number; to: number; steps: number }
  | {
      ok: false;
      error: {
        code: "not_an_object" | "missing_version" | "invalid_version" | "unsupported_version" | "no_migration_path" | "migration_failed";
        message: string;
        version?: number;
      };
    };

/** Migrations shipped with the package. Version 1 is the first version, so there are none yet. */
export const dashboardMigrations: readonly Migration[] = Object.freeze([]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function migrateDashboard(
  input: unknown,
  options: { migrations?: readonly Migration[]; target?: number } = {},
): MigrationResult {
  const migrations = options.migrations ?? dashboardMigrations;
  const target = options.target ?? DASHBOARD_VERSION;
  const byFrom = new Map<number, Migration>();
  for (const m of migrations) {
    if (m.to !== m.from + 1) throw new TypeError(`migration from ${m.from} to ${m.to}: "to" must be "from" + 1`);
    if (byFrom.has(m.from)) throw new TypeError(`two migrations start at version ${m.from}`);
    byFrom.set(m.from, m);
  }
  const fail = (code: Extract<MigrationResult, { ok: false }>["error"]["code"], message: string, version?: number): MigrationResult => ({
    ok: false,
    error: version === undefined ? { code, message } : { code, message, version },
  });

  try {
    if (!isPlainObject(input)) return fail("not_an_object", "A dashboard must be a JSON object.");
    if (!Object.hasOwn(input, "version")) return fail("missing_version", "The dashboard has no version.");
    const from = input["version"];
    if (typeof from !== "number" || !Number.isInteger(from) || from < 1)
      return fail("invalid_version", "The version must be a positive integer.");
    if (from > target) return fail("unsupported_version", `Version ${from} is newer than the supported ${target}.`, from);

    let doc: Record<string, unknown> = structuredClone(input);
    let steps = 0;
    for (let v = from; v < target; v++) {
      const m = byFrom.get(v);
      if (!m) return fail("no_migration_path", `No migration from version ${v}.`, v);
      let next: unknown;
      try {
        next = m.up(structuredClone(doc));
      } catch {
        return fail("migration_failed", `The migration from version ${v} failed.`, v);
      }
      if (!isPlainObject(next)) return fail("migration_failed", `The migration from version ${v} did not return an object.`, v);
      doc = { ...next, version: m.to };
      steps++;
    }
    return { ok: true, value: doc, from, to: target, steps };
  } catch {
    return fail("not_an_object", "The input could not be examined.");
  }
}
