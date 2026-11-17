import { randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { describeEgress, modelNameOf } from "@paneloom/model";
import { DataError, dropDataset, loadCsv, type PostgresConnection } from "@paneloom/data";
import { encryptSecret } from "../crypto.js";
import { rank, SAMPLES_ROLE } from "../auth/roles.js";
import { audit, insertAudit, introspect, withSource } from "./access.js";
import type { ApiDeps, SourceRow } from "./context.js";
import { findSource, getSettings, sourceView } from "./store.js";
import { ApiError, bodyObject, invalid, SOURCE_KEY, textField, type Issue } from "./util.js";

/** The currencies this runtime formats (ISO 4217 alphabetic codes). */
const CURRENCIES = new Set(Intl.supportedValuesOf("currency"));

/** An optional currency: undefined, null (none) or a code the runtime knows; anything else is an issue at `path`. */
function readCurrency(value: unknown, path: string, issues: Issue[]): string | null | undefined {
  if (value === undefined || value === null) return value;
  if (typeof value === "string" && /^[A-Z]{3}$/.test(value) && CURRENCIES.has(value)) return value;
  issues.push({ path, message: "Must be an ISO 4217 currency code such as USD, or null." });
  return undefined;
}

const isUniqueViolation = (err: unknown): boolean => (err as { code?: string }).code === "23505";

function validUrl(v: unknown): v is string {
  if (typeof v !== "string") return false;
  try {
    const u = new URL(v);
    return (u.protocol === "postgres:" || u.protocol === "postgresql:") && (u.hostname !== "" || (u.searchParams.get("host") ?? "") !== "");
  } catch {
    return false;
  }
}

const ROLE_WRITABLE = "This database user can change data. Use a read-only role.";

/**
 * A source role that can change data is refused: the database layer of the read-only guarantee needs a role that cannot (audit L4).
 * Returns the warnings of a role that can only create tables (`CREATE` on the schema or the database): the source connects.
 */
async function assertReadOnlyRole(deps: ApiDeps, row: SourceRow, onUnreachable: () => ApiError): Promise<{ code: string; schema: string }[]> {
  return withSource(
    deps,
    row,
    async (conn) => {
      let info: Awaited<ReturnType<PostgresConnection["describeSession"]>>;
      try {
        info = await (conn as PostgresConnection).describeSession();
      } catch (err) {
        if (err instanceof DataError) throw onUnreachable();
        throw err;
      }
      if (info.roleCanChangeData) throw new ApiError(422, "source_role_writable", ROLE_WRITABLE);
      return info.roleCanCreate ? [{ code: "role_can_create", schema: row.pg_schema ?? "public" }] : [];
    },
    onUnreachable,
  );
}

async function keyTaken(deps: ApiDeps, key: string): Promise<boolean> {
  const { rowCount } = await deps.pool.query("SELECT 1 FROM sources WHERE key = $1", [key]);
  return (rowCount ?? 0) > 0;
}

export function sourceRoutes(app: FastifyInstance, deps: ApiDeps, route: Route): void {
  route("/api/v1/sources", {
    GET: async () => {
      const { rows } = await deps.pool.query<SourceRow>("SELECT * FROM sources ORDER BY created_at, id");
      return { sources: rows.map(sourceView) };
    },
    POST: async (req, reply) => {
      const body = bodyObject(req.body, ["key", "name", "type", "url", "schema", "currency"], ["key", "name", "type", "url"]);
      const issues: Issue[] = [];
      const currency = readCurrency(body["currency"], "/currency", issues) ?? null;
      const key = textField(body, "key", 1, 32, issues);
      if (key !== "" && !SOURCE_KEY.test(key)) issues.push({ path: "/key", message: "Must match ^[a-z][a-z0-9_]{0,31}$." });
      const name = textField(body, "name", 1, 80, issues);
      if (body["type"] !== "postgres") issues.push({ path: "/type", message: 'Must be "postgres".' });
      if (!validUrl(body["url"])) issues.push({ path: "/url", message: "Must be a postgres:// or postgresql:// URL." });
      let schema = "public";
      if (body["schema"] !== undefined) {
        const s = body["schema"];
        if (typeof s !== "string" || s.length < 1 || s.length > 63 || s.includes("\0")) issues.push({ path: "/schema", message: "Must be a string of 1 to 63 characters." });
        else schema = s;
      }
      if (issues.length > 0) throw invalid(issues);
      if (await keyTaken(deps, key)) throw new ApiError(409, "source_key_taken", "A source with this key exists.");
      const id = randomUUID();
      const url = body["url"] as string;
      const row = {
        id, key, name, type: "postgres", config_ciphertext: encryptSecret(deps.config.secretKey, id, url), pg_schema: schema,
        dataset_id: null, dataset: null, currency, created_at: new Date(),
      } satisfies SourceRow;
      // proves the connection and the schema before anything is stored
      const unreachable = () => new ApiError(422, "source_unreachable", "The data source could not be reached.");
      let warnings: Awaited<ReturnType<typeof assertReadOnlyRole>>;
      try {
        await introspect(deps, row, {}, unreachable);
        warnings = await assertReadOnlyRole(deps, row, unreachable);
      } catch (err) {
        await deps.pools.drop(id); // a refused source keeps no pool
        throw err;
      }
      try {
        await deps.pool.query(
          "INSERT INTO sources (id, key, name, type, config_ciphertext, pg_schema, currency) VALUES ($1, $2, $3, 'postgres', $4, $5, $6)",
          [id, key, name, row.config_ciphertext, schema, currency],
        );
      } catch (err) {
        await deps.pools.drop(id); // the connection that proved the source belongs to nothing
        if (isUniqueViolation(err)) throw new ApiError(409, "source_key_taken", "A source with this key exists.");
        throw err;
      }
      // returned once, not stored (a stored flag needs a migration)
      return reply.code(201).send({ ...sourceView(await findSource(deps.pool, id)), ...(warnings.length > 0 && { warnings }) });
    },
  });

  route("/api/v1/sources/:id", {
    GET: async (req) => sourceView(await findSource(deps.pool, (req.params as { id: string }).id)),
    // the one field of a source that can change: the currency its widgets format money values with
    PATCH: async (req) => {
      const source = await findSource(deps.pool, (req.params as { id: string }).id);
      const body = bodyObject(req.body, ["currency"], ["currency"]);
      const issues: Issue[] = [];
      const currency = readCurrency(body["currency"], "/currency", issues);
      if (issues.length > 0 || currency === undefined) throw invalid(issues.length > 0 ? issues : [{ path: "/currency", message: "Required." }]);
      await deps.pool.query("UPDATE sources SET currency = $2 WHERE id = $1", [source.id, currency]);
      deps.log.info({ sourceId: source.id, currency, actor: req.actor?.id }, "source currency changed");
      return sourceView(await findSource(deps.pool, source.id));
    },
    DELETE: async (req, reply) => {
      const source = await findSource(deps.pool, (req.params as { id: string }).id);
      const raw = (req.query as Record<string, unknown>)["dashboards"];
      if (raw !== undefined && (typeof raw !== "string" || !/^[0-9]{1,9}$/.test(raw))) throw invalid([{ path: "/dashboards", message: "Must be the number of dashboards you were shown." }]);
      const confirmed = raw === undefined ? undefined : Number(raw);
      const started = performance.now();
      const entry = { sourceId: source.id, traceId: req.traceId, actor: req.actor } as const;
      const client = await deps.pool.connect();
      try {
        await client.query("BEGIN");
        // the row lock makes a dashboard created meanwhile wait (its insert takes a share lock on the source)
        const locked = await client.query("SELECT 1 FROM sources WHERE id = $1 FOR UPDATE", [source.id]);
        if (locked.rowCount === 0) throw new ApiError(404, "source_not_found", "No such source.");
        const { rows } = await client.query<{ id: string; title: string }>("SELECT id, title FROM dashboards WHERE source_id = $1 ORDER BY updated_at DESC, id", [source.id]);
        if (rows.length > 0 && confirmed === undefined) throw new ApiError(409, "source_in_use", "Dashboards use this source.");
        if (rows.length > 0 && confirmed !== rows.length) throw new ApiError(409, "dashboards_changed", "The dashboards of this source changed.", { dashboards: rows });
        await client.query("DELETE FROM dashboards WHERE source_id = $1", [source.id]);
        await client.query("DELETE FROM sources WHERE id = $1", [source.id]);
        const durationMs = performance.now() - started;
        await insertAudit(client, { ...entry, kind: "delete", status: "ok", durationMs, dashboardId: null, text: `Deleted source ${source.name} with ${rows.length} ${rows.length === 1 ? "dashboard" : "dashboards"}` });
        for (const d of rows) await insertAudit(client, { ...entry, kind: "delete", status: "ok", durationMs, dashboardId: d.id, text: `Deleted dashboard ${d.title}` });
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        // an unexpected failure is recorded for the source; a refusal (ApiError) deleted nothing and is not
        if (!(err instanceof ApiError)) await audit(deps, { ...entry, kind: "delete", status: "error", durationMs: performance.now() - started, dashboardId: null, text: `Deleting source ${source.name} failed` });
        throw err;
      } finally {
        client.release();
      }
      await deps.pools.drop(source.id);
      // after the commit and idempotent: a failure leaves an orphan dataset, never a dashboard without data
      if (source.type === "csv" && source.dataset_id && deps.config.sandbox) {
        await dropDataset(deps.config.sandbox.writerUrl, source.dataset_id).catch((err: unknown) => {
          if (!(err instanceof DataError && err.code === "dataset_not_found"))
            deps.log.error({ sourceId: source.id, datasetId: source.dataset_id, err: { name: (err as Error).name } }, "source deleted but its dataset could not be dropped");
        });
      }
      return reply.code(204).send();
    },
  });

  route("/api/v1/sources/:id/schema", {
    GET: async (req) => {
      const source = await findSource(deps.pool, (req.params as { id: string }).id);
      const raw = (req.query as Record<string, unknown>)["samples"];
      let samples = 0;
      if (raw !== undefined) {
        if (typeof raw !== "string" || !/^[0-9]$/.test(raw) || Number(raw) > 5) throw invalid([{ path: "/samples", message: "Must be an integer from 0 to 5." }]);
        samples = Number(raw);
      }
      // sample values are raw rows: an editor or an admin only, and only when "send samples" is on, as for the model; hidden columns never
      if (samples > 0 && rank(req.actor!.role) < rank(SAMPLES_ROLE)) throw new ApiError(403, "forbidden");
      const settings = await getSettings(deps.pool);
      return introspect(deps, source, { samples: settings.includeSamples ? samples : 0, redactColumns: settings.redactColumns });
    },
  });

  route("/api/v1/settings", {
    GET: async () => settingsBody(deps),
    PUT: async (req) => {
      const body = bodyObject(req.body, ["includeSamples", "redactColumns", "categoryValues"], ["includeSamples", "redactColumns"]);
      const issues: Issue[] = [];
      if (typeof body["includeSamples"] !== "boolean") issues.push({ path: "/includeSamples", message: "Must be a boolean." });
      if (body["categoryValues"] !== undefined && typeof body["categoryValues"] !== "boolean") issues.push({ path: "/categoryValues", message: "Must be a boolean." });
      const cols = body["redactColumns"];
      // eslint-disable-next-line no-control-regex
      const bad = new RegExp("[\\u0000-\\u001F\\u007F]");
      if (!Array.isArray(cols) || cols.length > 100 || cols.some((c) => typeof c !== "string" || c.length < 1 || c.length > 128 || bad.test(c)))
        issues.push({ path: "/redactColumns", message: "Must be at most 100 strings of 1 to 128 characters without control characters." });
      if (issues.length > 0) throw invalid(issues);
      await deps.pool.query("UPDATE settings SET include_samples = $1, redact_columns = $2, category_values = COALESCE($3, category_values) WHERE id = 1", [body["includeSamples"], JSON.stringify(cols), body["categoryValues"] ?? null]);
      return settingsBody(deps);
    },
  });
}

async function settingsBody(deps: ApiDeps) {
  const s = await getSettings(deps.pool);
  const egress = describeEgress(deps.provider, { includeSamples: s.includeSamples, categoryValues: s.categoryValues });
  return {
    includeSamples: s.includeSamples,
    redactColumns: s.redactColumns,
    categoryValues: s.categoryValues,
    model: {
      provider: egress.provider,
      location: egress.location,
      target: egress.target,
      categories: egress.categories,
      allowRemote: deps.config.model.allowRemote,
      model: modelNameOf(deps.config.model),
    },
  };
}

export type Handler = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
export type Route = (path: string, handlers: Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Handler>>) => void;

/** The answer for a loader error of the CSV upload. Every code but two is `422 csv_invalid` with `reason` (the code) and `row` (1-based, header is 1); never a cell. */
export function csvUploadError(err: DataError): ApiError {
  if (err.code === "csv_too_large") return new ApiError(413, "payload_too_large", "The file is too large.");
  if (err.code === "connection_failed") return new ApiError(503, "csv_disabled", "The sandbox database is not available.");
  const row = err.details?.["row"];
  return new ApiError(422, "csv_invalid", `The file was rejected (${err.code}).`, { reason: err.code, ...(typeof row === "number" ? { row } : {}) });
}

let csvBusy = false;
/**
 * The one CSV slot of this process (a replica): a file is held in memory while it is parsed and loaded, so only one load runs at a
 * time. Returns the release function, or throws `429 csv_busy` when a load is running. Every route that loads a file takes it.
 */
export function takeCsvSlot(): () => void {
  if (csvBusy) throw new ApiError(429, "csv_busy", "Another CSV file is being loaded. Try again in a moment.");
  csvBusy = true;
  return () => {
    csvBusy = false;
  };
}

/** `POST /api/v1/sources/csv`: the raw body is the file. */
export function csvRoute(app: FastifyInstance, deps: ApiDeps): void {
  void app.register(async (csv) => {
    csv.removeAllContentTypeParsers();
    csv.addContentTypeParser(["text/csv", "text/tab-separated-values"], (_req, payload, done) => done(null, payload));
    csv.route({
      method: "POST",
      url: "/api/v1/sources/csv",
      handler: async (req, reply) => {
        const { sandbox } = deps.config;
        if (!sandbox) throw new ApiError(503, "csv_disabled", "CSV upload is not configured.");
        const q = req.query as Record<string, unknown>;
        const issues: Issue[] = [];
        const key = typeof q["key"] === "string" ? q["key"] : "";
        const name = typeof q["name"] === "string" ? q["name"] : "";
        if (!SOURCE_KEY.test(key)) issues.push({ path: "/key", message: "Must match ^[a-z][a-z0-9_]{0,31}$." });
        // eslint-disable-next-line no-control-regex
        if (name.length < 1 || name.length > 80 || new RegExp("[\\u0000-\\u001F\\u007F]").test(name)) issues.push({ path: "/name", message: "Must be a string of 1 to 80 characters without control characters." });
        const rawCurrency = q["currency"];
        const currency = readCurrency(rawCurrency === "" ? undefined : rawCurrency, "/currency", issues) ?? null;
        if (issues.length > 0) throw invalid(issues);
        // one upload at a time per replica (audit M1): the second gets 429 at once and its body is never read
        const release = takeCsvSlot();
        try {
          if (await keyTaken(deps, key)) throw new ApiError(409, "source_key_taken", "A source with this key exists.");
          const filename = req.headers["x-paneloom-filename"];
          const datasetId = `d${randomBytes(8).toString("hex")}`;
          let loaded;
          try {
            loaded = await loadCsv({
              writerUrl: sandbox.writerUrl,
              datasetId,
              input: req.body as AsyncIterable<Uint8Array>,
              ...(typeof filename === "string" ? { filename } : {}),
              grantTo: decodeURIComponent(new URL(sandbox.readerUrl).username),
            });
          } catch (err) {
            if (err instanceof DataError) {
              throw csvUploadError(err);
            }
            throw err;
          }
          const id = randomUUID();
          const dataset = { table: loaded.table, rowCount: loaded.rowCount, columns: loaded.columns.map((c) => ({ name: c.name, type: c.logicalType })) };
          try {
            await deps.pool.query(
              "INSERT INTO sources (id, key, name, type, dataset_id, dataset, currency) VALUES ($1, $2, $3, 'csv', $4, $5, $6)",
              [id, key, name, datasetId, JSON.stringify(dataset), currency],
            );
          } catch (err) {
            await dropDataset(sandbox.writerUrl, datasetId).catch(() => undefined);
            if ((err as { code?: string }).code === "23505") throw new ApiError(409, "source_key_taken", "A source with this key exists.");
            throw err;
          }
          return reply.code(201).send(sourceView(await findSource(deps.pool, id)));
        } finally {
          release();
        }
      },
    });
  });
}
