import pg from "pg";
import { DataError } from "../errors.js";
import { resolveLimits, scanCsv, type CsvAnalysis, type CsvColumn, type CsvLimits } from "./analyze.js";
import { isReservedIdentifier, sanitizeIdentifier } from "./sanitize.js";

export type LoadCsvOptions = {
  writerUrl: string;
  datasetId: string;
  input: Uint8Array | AsyncIterable<Uint8Array>;
  tableName?: string;
  filename?: string;
  delimiter?: string;
  limits?: Partial<CsvLimits>;
  grantTo?: string;
};
export type LoadCsvResult = {
  datasetId: string;
  namespace: string;
  table: string;
  rowCount: number;
  encoding: CsvAnalysis["encoding"];
  delimiter: string;
  columns: CsvColumn[];
};

const MARKER = "paneloom:csv-sandbox";
const DATASET_ID = /^[a-z][a-z0-9_]{0,31}$/;
const ROLE = /^[a-z_][a-z0-9_]{0,62}$/;
const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

function checkId(datasetId: unknown): string {
  if (typeof datasetId !== "string" || !DATASET_ID.test(datasetId)) throw new DataError("invalid_dataset_id", "The dataset id is not valid.");
  return datasetId;
}

async function connectWriter(writerUrl: unknown): Promise<pg.Client> {
  let u: URL;
  try {
    u = new URL(String(writerUrl));
  } catch {
    throw new DataError("invalid_config", "The writer url is not a valid URL.");
  }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") throw new DataError("invalid_config", "The writer url must use the postgres scheme.");
  for (const k of [...u.searchParams.keys()]) if (!["sslmode", "host"].includes(k)) u.searchParams.delete(k);
  const client = new pg.Client({ connectionString: u.toString(), application_name: "paneloom-sandbox-loader", connectionTimeoutMillis: 10_000 });
  client.on("error", () => undefined);
  try {
    await client.connect();
  } catch {
    throw new DataError("connection_failed", "Could not connect to the sandbox database.");
  }
  return client;
}

function mapDb(err: unknown): DataError {
  if (err instanceof DataError) return err;
  const code = (err as { code?: unknown } | null)?.code;
  if (code === "42501") return new DataError("permission_denied", "The writer role has no permission for this.", { sqlState: "42501" });
  if (typeof code === "string" && /^(?=.*[0-9])[0-9A-Z]{5}$/.test(code)) return new DataError("execution_failed", "The sandbox database rejected the statement.", { sqlState: code });
  return new DataError("connection_failed", "The sandbox database connection failed.");
}

async function readInput(input: LoadCsvOptions["input"], maxBytes: number): Promise<Uint8Array> {
  if (input instanceof Uint8Array) return input;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of input) {
    total += chunk.length;
    if (total > maxBytes) throw new DataError("csv_too_large", "The file is larger than the limit.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function tableNameOf(o: LoadCsvOptions): string {
  // a name that already is an identifier is kept as it is, so a reload can reuse the table name of an earlier load
  if (o.tableName !== undefined) return /^[a-z][a-z0-9_]{0,62}$/.test(o.tableName) && !isReservedIdentifier(o.tableName) ? o.tableName : sanitizeIdentifier(o.tableName);
  if (o.filename !== undefined) {
    const base = o.filename.slice(Math.max(o.filename.lastIndexOf("/"), o.filename.lastIndexOf("\\")) + 1);
    const dot = base.lastIndexOf(".");
    return sanitizeIdentifier(dot > 0 ? base.slice(0, dot) : base);
  }
  return "data";
}

export type PreviewCsvOptions = Pick<LoadCsvOptions, "input" | "delimiter" | "limits">;

/** What `loadCsv` would load, without a database: the same reading, limits and errors; no cell is returned. */
export async function previewCsv(o: PreviewCsvOptions): Promise<Pick<LoadCsvResult, "rowCount" | "encoding" | "delimiter" | "columns">> {
  const limits = resolveLimits(o.limits);
  const bytes = await readInput(o.input, limits.maxBytes);
  const options: { delimiter?: string; limits: Partial<CsvLimits> } = { limits };
  if (o.delimiter !== undefined) options.delimiter = o.delimiter;
  const { rowCount, encoding, delimiter, columns } = await scanCsv(bytes, options);
  return { rowCount, encoding, delimiter, columns };
}

export async function loadCsv(o: LoadCsvOptions): Promise<LoadCsvResult> {
  const datasetId = checkId(o.datasetId);
  if (o.grantTo !== undefined && (typeof o.grantTo !== "string" || !ROLE.test(o.grantTo))) throw new DataError("invalid_config", "grantTo is not a valid role name.");
  const limits = resolveLimits(o.limits);
  const bytes = await readInput(o.input, limits.maxBytes);
  const options: { delimiter?: string; limits: Partial<CsvLimits> } = { limits };
  if (o.delimiter !== undefined) options.delimiter = o.delimiter;
  const analysis = await scanCsv(bytes, options);
  const table = tableNameOf(o);
  const namespace = `csv_${datasetId}`;

  const client = await connectWriter(o.writerUrl);
  try {
    await client.query("BEGIN");
    try {
      const internal = await client.query("SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'schema_migrations'");
      if (internal.rows.length > 0) throw new DataError("sandbox_is_internal_store", "This database is the internal store, not a sandbox.");
      const existing = await client.query("SELECT 1 FROM pg_namespace WHERE nspname = $1", [namespace]);
      if (existing.rows.length > 0) throw new DataError("dataset_exists", "A dataset with this id exists.");
      await client.query("SET LOCAL TIME ZONE 'UTC'");
      await client.query(`CREATE SCHEMA ${quote(namespace)}`);
      await client.query(`COMMENT ON SCHEMA ${quote(namespace)} IS '${MARKER}'`);
      const columns = analysis.columns.map((c) => `${quote(c.name)} ${c.type}`).join(", ");
      const target = `${quote(namespace)}.${quote(table)}`;
      await client.query(`CREATE TABLE ${target} (${columns})`);
      const width = analysis.columns.length;
      const batch = Math.max(1, Math.floor(60_000 / width));
      const names = analysis.columns.map((c) => quote(c.name)).join(", ");
      const insert = async (part: (string | null)[][]) => {
        const values = part.map((_, r) => `(${Array.from({ length: width }, (_, c) => `$${r * width + c + 1}`).join(", ")})`).join(", ");
        await client.query(`INSERT INTO ${target} (${names}) VALUES ${values}`, part.flat());
      };
      // the rows are parsed a second time here, one batch at a time: the file is never held as rows
      let part: (string | null)[][] = [];
      for (const row of analysis.rows()) {
        part.push(row);
        if (part.length >= batch) {
          await insert(part);
          part = [];
        }
      }
      if (part.length > 0) await insert(part);
      if (o.grantTo !== undefined) {
        await client.query(`GRANT USAGE ON SCHEMA ${quote(namespace)} TO ${quote(o.grantTo)}`);
        await client.query(`GRANT SELECT ON TABLE ${target} TO ${quote(o.grantTo)}`);
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw mapDb(err);
    }
  } finally {
    await client.end().catch(() => undefined);
  }
  return { datasetId, namespace, table, rowCount: analysis.rowCount, encoding: analysis.encoding, delimiter: analysis.delimiter, columns: analysis.columns };
}

export async function dropDataset(writerUrl: string, datasetId: string): Promise<void> {
  const id = checkId(datasetId);
  const namespace = `csv_${id}`;
  const client = await connectWriter(writerUrl);
  try {
    const { rows } = await client.query<{ c: string | null }>("SELECT obj_description(oid, 'pg_namespace') AS c FROM pg_namespace WHERE nspname = $1", [namespace]);
    if (rows.length === 0 || rows[0]!.c !== MARKER) throw new DataError("dataset_not_found", "No such dataset.");
    await client.query(`DROP SCHEMA ${quote(namespace)} CASCADE`);
  } catch (err) {
    throw mapDb(err);
  } finally {
    await client.end().catch(() => undefined);
  }
}
