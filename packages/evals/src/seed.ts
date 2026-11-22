import { readFileSync } from "node:fs";
import pg from "pg";
import { EvalError } from "./errors.js";

const MARKER = "paneloom:eval-seed";
const DATASETS = ["crm", "infra", "helpdesk", "shop", "erp", "enterprise"] as const;
const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

function dataset(name: unknown): (typeof DATASETS)[number] {
  if (!(DATASETS as readonly unknown[]).includes(name)) throw new EvalError("invalid_dataset", "The dataset must be crm, infra, helpdesk, shop, erp or enterprise.");
  return name as (typeof DATASETS)[number];
}

async function connect(databaseUrl: string): Promise<pg.Client> {
  let u: URL;
  try {
    u = new URL(databaseUrl);
  } catch {
    throw new EvalError("connection_failed", "The database url is not valid.");
  }
  for (const k of [...u.searchParams.keys()]) if (!["sslmode", "host"].includes(k)) u.searchParams.delete(k);
  const client = new pg.Client({ connectionString: u.toString(), application_name: "paneloom-eval-seed", connectionTimeoutMillis: 10_000 });
  client.on("error", () => undefined);
  try {
    await client.connect();
  } catch {
    throw new EvalError("connection_failed", "Could not connect to the database.");
  }
  return client;
}

async function commentOf(client: pg.Client, schema: string): Promise<{ exists: boolean; ours: boolean }> {
  const { rows } = await client.query<{ c: string | null }>("SELECT obj_description(oid, 'pg_namespace') AS c FROM pg_namespace WHERE nspname = $1", [schema]);
  return { exists: rows.length > 0, ours: rows[0]?.c === MARKER };
}

/** Loads a seed into the schema eval_<dataset>. Only a schema that carries the marker comment is ever replaced. */
export async function loadSeed(databaseUrl: string, name: string): Promise<void> {
  const ds = dataset(name);
  const schema = `eval_${ds}`;
  const sql = readFileSync(new URL(`../seeds/${ds}.sql`, import.meta.url), "utf8");
  const client = await connect(databaseUrl);
  try {
    const internal = await client.query("SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'schema_migrations'");
    if (internal.rows.length > 0) throw new EvalError("sandbox_is_internal_store", "This database is the internal store, not a sandbox.");
    await client.query("BEGIN");
    try {
      const c = await commentOf(client, schema);
      if (c.exists && !c.ours) throw new EvalError("schema_not_ours", `The schema ${schema} exists and was not created by the eval harness.`);
      if (c.exists) await client.query(`DROP SCHEMA ${quote(schema)} CASCADE`);
      await client.query(`CREATE SCHEMA ${quote(schema)}`);
      await client.query(`COMMENT ON SCHEMA ${quote(schema)} IS '${MARKER}'`);
      await client.query(`SET LOCAL search_path = ${quote(schema)}`);
      await client.query(sql);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    }
  } catch (err) {
    if (err instanceof EvalError) throw err;
    throw new EvalError("execution_failed", "Loading the seed failed.");
  } finally {
    await client.end().catch(() => undefined);
  }
}

/** Drops eval_<dataset> if it carries the marker; a missing schema is fine, a foreign one is refused. */
export async function dropSeed(databaseUrl: string, name: string): Promise<void> {
  const ds = dataset(name);
  const schema = `eval_${ds}`;
  const client = await connect(databaseUrl);
  try {
    const c = await commentOf(client, schema);
    if (!c.exists) return;
    if (!c.ours) throw new EvalError("schema_not_ours", `The schema ${schema} was not created by the eval harness.`);
    await client.query(`DROP SCHEMA ${quote(schema)} CASCADE`);
  } catch (err) {
    if (err instanceof EvalError) throw err;
    throw new EvalError("execution_failed", "Dropping the seed failed.");
  } finally {
    await client.end().catch(() => undefined);
  }
}

export const seedDatasets = DATASETS;
