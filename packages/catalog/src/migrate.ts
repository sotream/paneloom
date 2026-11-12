export const DASHBOARD_VERSION = 2;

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

type Obj = Record<string, unknown>;

// The props that version 2 accepts, frozen here so that a later change of the catalog cannot change this migration.
const V2_PROPS: Record<string, readonly string[]> = {
  BarChart: ["title", "yFormat", "categoryOrder", "summable", "top"],
  LineChart: ["title", "yFormat", "showLegend", "variant"],
  DataTable: ["title", "columns", "sort", "threshold", "variant"],
};
const V2_BAR_LIMIT = 50;
const V2_TABLE_COLUMNS = 8;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const pick = (o: Obj, keys: readonly string[]): Obj => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

function label(alias: string): string {
  const spaced = alias.replace(/_/g, " ");
  return (spaced.charAt(0).toUpperCase() + spaced.slice(1)).slice(0, 24);
}

function barChart(w: Obj, props: Obj, query: Obj): void {
  const dimensions = list(query["dimensions"]);
  if (dimensions.some((d) => d["bucket"] !== undefined)) {
    w["component"] = "LineChart";
    w["props"] = pick(props, ["title", "yFormat"]);
    return;
  }
  w["props"] = pick(props, ["title", "yFormat"]);
  const measures = Array.isArray(query["measures"]) ? query["measures"] : [];
  if (measures.length > 1) {
    const kept = measures.slice(0, 1);
    const dropped = new Set(measures.slice(1).map((m) => (isObj(m) ? m["alias"] : undefined)));
    query["measures"] = kept;
    if (Array.isArray(query["orderBy"])) query["orderBy"] = query["orderBy"].filter((o) => !(isObj(o) && dropped.has(o["by"])));
  }
  if (typeof query["limit"] === "number" && query["limit"] > V2_BAR_LIMIT) query["limit"] = V2_BAR_LIMIT;
}

function dataTable(w: Obj, props: Obj, query: Obj): void {
  const measures = list(query["measures"]);
  const dimensions = list(query["dimensions"]);
  const kind = new Map<string, "number" | "date" | "text">();
  for (const d of dimensions) if (typeof d["alias"] === "string") kind.set(d["alias"], d["bucket"] !== undefined ? "date" : "text");
  for (const m of measures) if (typeof m["alias"] === "string") kind.set(m["alias"], "number");
  const aliases = Array.isArray(props["columns"])
    ? props["columns"].filter((c): c is string => typeof c === "string")
    : [...measures, ...dimensions].map((x) => x["alias"]).filter((a): a is string => typeof a === "string");
  const kept = aliases.slice(0, V2_TABLE_COLUMNS);
  const next = pick(props, ["title", "variant"]);
  next["columns"] = kept.map((field, i) => ({ field, label: label(field), type: kind.get(field) ?? "text", priority: i < 3 ? 1 : i < 5 ? 2 : 3 }));
  const orderBy = Array.isArray(query["orderBy"]) ? query["orderBy"] : [];
  const first = orderBy.find((o) => isObj(o) && typeof o["by"] === "string" && kept.includes(o["by"]));
  if (isObj(first)) next["sort"] = { field: first["by"], direction: first["dir"] };
  w["props"] = next;
}

/** Version 1 to 2: the BarChart and DataTable contract. A migration never invents a delta, a threshold or a polarity. */
function oneToTwo(document: Obj): Obj {
  const widgets = Array.isArray(document["widgets"]) ? document["widgets"] : [];
  document["widgets"] = widgets.map((item) => {
    if (!isObj(item) || !isObj(item["props"]) || !isObj(item["query"])) return item;
    const w = item;
    const props = item["props"];
    const query = item["query"];
    if (w["component"] === "BarChart") barChart(w, props, query);
    else if (w["component"] === "DataTable") dataTable(w, props, query);
    else return w;
    const allowed = V2_PROPS[String(w["component"])] ?? [];
    if (Array.isArray(w["pinned"])) {
      const pinned = w["pinned"].filter((p) => typeof p !== "string" || !p.startsWith("/props/") || allowed.includes(p.slice(7).split("/")[0]!));
      if (pinned.length > 0) w["pinned"] = pinned;
      else delete w["pinned"];
    }
    return w;
  });
  return document;
}

/** Migrations shipped with the package. */
export const dashboardMigrations: readonly Migration[] = Object.freeze([{ from: 1, to: 2, up: oneToTwo }]);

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
