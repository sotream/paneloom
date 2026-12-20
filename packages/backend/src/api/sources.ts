import { randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { deriveSourceKey } from "@paneloom/catalog";
import { describeEgress, describeSynonymEgress, modelNameOf } from "@paneloom/model";
import { DataError, dropDataset, loadCsv, type Connection, type SessionInfo } from "@paneloom/data";
import { encryptSecret, keyringOf, sourceAad } from "../crypto.js";
import { rank, SAMPLES_ROLE, type Actor } from "../auth/roles.js";
import { parseAllowedHosts } from "../notify/url.js";
import { audit, inTransaction, insertAudit, introspect, introspectWithVariants, pluginOf, reasonOf, withSource, type Unreachable } from "./access.js";
import { signalCache } from "./signals-cache.js";
import { synonymCache } from "./synonyms.js";
import { assertSourceHost, readConnection } from "./connection.js";
import { adapterFor, type ApiDeps, type SourceRow } from "./context.js";
import { visibleDashboards, visibleJobs, visibleSources } from "./grants.js";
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

/** The source type as the app labels it (`engineLabel` of the frontend): MariaDB by its flavor, never a host or a file name. */
const typeLabel = (type: string, flavor: string | null): string => (type === "postgres" ? "PostgreSQL" : type === "csv" ? "CSV" : flavor === "mariadb" ? "MariaDB" : "MySQL");

const isUniqueViolation = (err: unknown): boolean => (err as { code?: string }).code === "23505";

const ROLE_WRITABLE = "This database user can change data. Use a read-only role.";
const ROLE_UNVERIFIED = "Paneloom could not confirm that this database user can only read. Use an account with direct grants and no roles.";

/** The account check through the adapter's interface; an adapter with no `describeSession` cannot be checked, so its source is refused. */
async function sessionOf(deps: ApiDeps, source: Pick<SourceRow, "type">, conn: Connection): Promise<SessionInfo> {
  const adapter = adapterFor(deps, source);
  if (adapter.describeSession === undefined) throw new ApiError(422, "source_role_writable", ROLE_UNVERIFIED);
  return adapter.describeSession(conn);
}
const assertReadOnly = (info: SessionInfo): void => {
  if (info.roleCanChangeData) throw new ApiError(422, "source_role_writable", info.roleUnverified === true ? ROLE_UNVERIFIED : ROLE_WRITABLE);
};

/**
 * A source role that can change data is refused: the database layer of the read-only guarantee needs a role that cannot (audit L4).
 * Returns the warnings of a role that can only create tables (`CREATE` on the schema or the database): the source connects.
 */
async function assertReadOnlyRole(deps: ApiDeps, row: SourceRow, onUnreachable: Unreachable): Promise<{ warnings: { code: string; schema: string }[]; flavor: "mysql" | "mariadb" | null }> {
  return withSource(
    deps,
    row,
    async (conn) => {
      let info: SessionInfo;
      try {
        info = await sessionOf(deps, row, conn);
      } catch (err) {
        if (err instanceof DataError) throw onUnreachable();
        throw err;
      }
      assertReadOnly(info);
      const flavor = info.flavor === "mysql" || info.flavor === "mariadb" ? info.flavor : null;
      return { warnings: info.roleCanCreate ? [{ code: "role_can_create", schema: row.pg_schema ?? "public" }] : [], flavor };
    },
    onUnreachable,
  );
}

async function keyTaken(deps: ApiDeps, key: string): Promise<boolean> {
  const { rowCount } = await deps.pool.query("SELECT 1 FROM sources WHERE key = $1", [key]);
  return (rowCount ?? 0) > 0;
}

const KEY_TAKEN = () => new ApiError(409, "source_key_taken", "A source with this key exists.");

/**
 * Runs `insert` with the key of the source: the explicit one, or one derived from the name against the keys in use. A derived key that another
 * request took first (the unique index refuses it) is derived again, at most 5 times in all; an explicit one that is taken is `409`.
 */
async function insertWithKey(deps: ApiDeps, explicit: string | undefined, name: string, insert: (key: string) => Promise<void>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const key = explicit ?? deriveSourceKey(name, (await deps.pool.query<{ key: string }>("SELECT key FROM sources")).rows.map((r) => r.key));
    try {
      return await insert(key);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      if (explicit !== undefined || attempt >= 5) throw KEY_TAKEN();
    }
  }
}

/** The keys that only the registration of a source has: `name`, `key` (optional) and `currency`. */
function commonKeys() {
  const got = { name: "", key: undefined as string | undefined, currency: null as string | null };
  const read = (body: Record<string, unknown>, issues: Issue[]) => {
    got.currency = readCurrency(body["currency"], "/currency", issues) ?? null;
    if (body["key"] !== undefined) {
      const key = textField(body, "key", 1, 32, issues);
      if (key !== "" && !SOURCE_KEY.test(key)) issues.push({ path: "/key", message: "Must match ^[a-z][a-z0-9_]{0,31}$." });
      got.key = key;
    }
    if (body["name"] === undefined) issues.push({ path: "/name", message: "Required." });
    else got.name = textField(body, "name", 1, 80, issues);
  };
  return { got, read };
}

/** `422 source_unreachable` with the reason and, for `auth_unsupported` when the adapter named it, the plugin; nothing else of the connection. */
const unreachable422: Unreachable = (reason, plugin) =>
  new ApiError(422, "source_unreachable", "The data source could not be reached.", { reason: reason ?? "other", ...(plugin !== undefined ? { plugin } : {}) });

/** `{ estimate: false }` when the cost guard is on and the adapter of the type cannot estimate; undefined otherwise. */
export function capabilitiesOf(deps: ApiDeps, source: Pick<SourceRow, "type">): { estimate: false } | undefined {
  const g = deps.config.queryGuard;
  if (g.maxCost === 0 && g.maxEstimatedRows === 0) return undefined;
  try {
    return adapterFor(deps, source).estimate === undefined ? { estimate: false } : undefined;
  } catch {
    return undefined; // no adapter to ask: say nothing
  }
}

/** The view of a source, with `capabilities` as `capabilitiesOf` says. */
const viewOf = (deps: ApiDeps, row: SourceRow) => sourceView(row, capabilitiesOf(deps, row));

/** The probe of `POST /sources/test` ends, connection closed, within this time. */
const PROBE_DEADLINE_MS = 20_000;

export function sourceRoutes(app: FastifyInstance, deps: ApiDeps, route: Route): void {
  route("/api/v1/sources", {
    GET: async (req) => {
      // visible rows only, predicate in the WHERE; the count is over the dashboards the actor sees, so it cannot tell a hidden one
      const vs = req.actor === null ? { sql: "FALSE", params: [] as unknown[] } : visibleSources(req.actor, "s", 1);
      const vd = req.actor === null ? { sql: "FALSE", params: [] as unknown[] } : visibleDashboards(req.actor, "view", "d", 1);
      const { rows } = await deps.pool.query<SourceRow>(`SELECT * FROM sources s WHERE ${vs.sql} ORDER BY s.created_at, s.id`, vs.params);
      const counts = await deps.pool.query<{ source_id: string; n: number }>(`SELECT d.source_id, count(*)::int AS n FROM dashboards d WHERE ${vd.sql} GROUP BY d.source_id`, vd.params);
      const byId = new Map(counts.rows.map((c) => [c.source_id, c.n]));
      return { sources: rows.map((r) => ({ ...viewOf(deps, r), restricted: r.access === "restricted", dashboardCount: byId.get(r.id) ?? 0 })) };
    },
    POST: async (req, reply) => {
      const common = commonKeys();
      const { connection, type, host } = readConnection(req.body, "register", common.read);
      await assertSourceHost(host, deps.config.sourceAllowedNetworks);
      const { name, key, currency } = common.got;
      if (key !== undefined && (await keyTaken(deps, key))) throw KEY_TAKEN();
      const id = randomUUID();
      const secretKey = keyringOf(deps.config);
      const row = {
        id, key: key ?? deriveSourceKey(name), name, type, flavor: null, config_ciphertext: encryptSecret(secretKey, sourceAad(id), connection.url),
        ca_ciphertext: connection.ca === undefined ? null : encryptSecret(secretKey, sourceAad(id, "ca"), connection.ca), role_warnings: null,
        pg_schema: connection.schema, dataset_id: null, dataset: null, currency, created_at: new Date(),
      } satisfies SourceRow;
      // proves the connection and the schema before anything is stored; the answer names the reason and nothing of the connection
      let warnings: { code: string; schema: string }[];
      let flavor: SourceRow["flavor"];
      let tableCount: number;
      try {
        tableCount = (await introspect(deps, row, {}, unreachable422)).tables.length;
        ({ warnings, flavor } = await assertReadOnlyRole(deps, row, unreachable422));
        await insertWithKey(deps, key, name, async (k) => {
          await inTransaction(deps.pool, async (c) => {
            await c.query(
              "INSERT INTO sources (id, key, name, type, flavor, config_ciphertext, ca_ciphertext, role_warnings, pg_schema, currency, access, table_count) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
              [id, k, name, type, flavor, row.config_ciphertext, row.ca_ciphertext, warnings.length > 0 ? JSON.stringify(warnings) : null, connection.schema, currency, deps.config.resourceAccessDefault, tableCount],
            );
            await insertAudit(c, { kind: "settings", status: "ok", durationMs: 0, sourceId: id, dashboardId: null, text: `Added source ${name} (${typeLabel(type, flavor)})`, traceId: req.traceId, actor: req.actor });
          });
        });
      } catch (err) {
        await deps.pools.drop(id); // a refused source, or one that was not stored, keeps no pool
        throw err;
      }
      return reply.code(201).send(viewOf(deps, await findSource(deps.pool, id, { actor: req.actor, need: "use" })));
    },
  });

  // Tries a connection and stores nothing: no row, no audit entry, no secret. One info line holds the actor, the outcome, the reason and the time,
  // never the host, port, user, database, password, certificate or URL.
  route("/api/v1/sources/test", {
    POST: async (req) => {
      const { connection, type, host } = readConnection(req.body, "test");
      await assertSourceHost(host, deps.config.sourceAllowedNetworks);
      const started = performance.now();
      const done = (ok: boolean, reason?: string) => deps.log.info({ actor: req.actor?.id, ok, ...(reason ? { reason } : {}), durationMs: Math.round(performance.now() - started) }, "source test");
      const unreachable = unreachable422;
      const state: { conn?: Connection; late?: boolean } = {};
      const work = (async () => {
        let conn: Connection;
        try {
          conn = await adapterFor(deps, { type }).connect(connection);
        } catch (err) {
          if (err instanceof DataError) throw unreachable(reasonOf(err), pluginOf(err));
          throw err;
        }
        state.conn = conn;
        try {
          if (state.late) throw unreachable("other");
          const schema = await adapterFor(deps, { type }).introspect(conn);
          // the same refusal as a registration: a role that can change data is not tested as if it could be used
          assertReadOnly(await sessionOf(deps, { type }, conn));
          const capabilities = capabilitiesOf(deps, { type });
          return { ok: true, tables: schema.tables.length, ...(schema.truncated ? { truncated: true } : {}), ...(capabilities ? { capabilities } : {}) };
        } catch (err) {
          if (err instanceof DataError) throw unreachable(reasonOf(err), pluginOf(err));
          throw err;
        } finally {
          await conn.close().catch(() => undefined);
        }
      })();
      work.catch(() => undefined);
      let timer: NodeJS.Timeout | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          state.late = true;
          state.conn?.destroy?.(); // a stalled session never answers a polite close
          void state.conn?.close().catch(() => undefined);
          reject(unreachable("other"));
        }, PROBE_DEADLINE_MS);
      });
      try {
        const result = await Promise.race([work, deadline]);
        done(true);
        return result;
      } catch (err) {
        done(false, err instanceof ApiError && typeof err.extra["reason"] === "string" ? err.extra["reason"] : undefined);
        throw err;
      } finally {
        clearTimeout(timer);
      }
    },
  });

  route("/api/v1/sources/:id", {
    GET: async (req) => {
      const row = await findSource(deps.pool, (req.params as { id: string }).id, { actor: req.actor, need: "use" });
      // the caller's own level: `admin` for an admin and the static token, else `use`; never the list of grants
      return { ...viewOf(deps, row), access: { mode: row.access, level: req.actor!.role === "admin" ? "admin" : "use" } };
    },
    // what of a source can change: its name (the key never does) and the currency its widgets format money values with
    PATCH: async (req) => {
      const source = await findSource(deps.pool, (req.params as { id: string }).id, { actor: req.actor, need: "use" });
      const body = bodyObject(req.body, ["name", "currency"], []);
      const issues: Issue[] = [];
      const currency = readCurrency(body["currency"], "/currency", issues);
      const name = body["name"] === undefined ? undefined : textField(body, "name", 1, 80, issues);
      if (issues.length > 0 || (currency === undefined && name === undefined)) throw invalid(issues.length > 0 ? issues : [{ path: "", message: "Send name, currency or both." }]);
      let renamedFrom: string | null = null;
      await inTransaction(deps.pool, async (c) => {
        const old = (await c.query<{ name: string }>("SELECT name FROM sources WHERE id = $1 FOR UPDATE", [source.id])).rows[0]?.name;
        if (name !== undefined && old !== undefined && name !== old) {
          await c.query("UPDATE sources SET name = $2 WHERE id = $1", [source.id, name]);
          await insertAudit(c, { kind: "settings", status: "ok", durationMs: 0, sourceId: source.id, dashboardId: null, text: `Renamed source ${old} to ${name}`, traceId: req.traceId, actor: req.actor });
          renamedFrom = old;
        }
        if (currency !== undefined) await c.query("UPDATE sources SET currency = $2 WHERE id = $1", [source.id, currency]);
      });
      if (currency !== undefined) {
        signalCache.drop(source.id);
        deps.log.info({ sourceId: source.id, currency, actor: req.actor?.id }, "source currency changed");
      }
      if (renamedFrom !== null) deps.log.info({ sourceId: source.id, actor: req.actor?.id }, "source renamed");
      return viewOf(deps, await findSource(deps.pool, source.id, { actor: req.actor, need: "use" }));
    },
    DELETE: async (req, reply) => {
      const source = await findSource(deps.pool, (req.params as { id: string }).id, { actor: req.actor, need: "use" });
      const raw = (req.query as Record<string, unknown>)["dashboards"];
      if (raw !== undefined && (typeof raw !== "string" || !/^[0-9]{1,9}$/.test(raw))) throw invalid([{ path: "/dashboards", message: "Must be the number of dashboards you were shown." }]);
      const confirmed = raw === undefined ? undefined : Number(raw);
      const started = performance.now();
      const entry = { sourceId: source.id, traceId: req.traceId, actor: req.actor } as const;
      const client = await deps.pool.connect();
      // the dataset of the locked row: a file replaced while this waited has a new one
      let datasetId = source.dataset_id;
      try {
        await client.query("BEGIN");
        // the row lock serializes deletes of this source; a dashboard create takes FOR SHARE on this row (design 18) and waits for this commit, so none is created meanwhile
        const locked = await client.query("SELECT dataset_id FROM sources WHERE id = $1 FOR UPDATE", [source.id]);
        if (locked.rowCount === 0) throw new ApiError(404, "source_not_found", "No such source.");
        datasetId = locked.rows[0].dataset_id;
        // `hidden` (the predicate is NULL-safe, grants.ts): a dashboard of this source the caller cannot see (the delete would cascade to it); an admin sees all
        const v = visibleDashboards(req.actor!, "view", "d", 2);
        const { rows: all } = await client.query<{ id: string; title: string; hidden: boolean }>(`SELECT d.id, d.title, ${v.sql} IS NOT TRUE AS hidden FROM dashboards d WHERE d.source_id = $1 ORDER BY d.updated_at DESC, d.id`, [source.id, ...v.params]);
        // no list and no count of a hidden dashboard, and no delete: the caller cannot confirm what they cannot see
        if (all.some((r) => r.hidden)) throw new ApiError(409, "source_in_use", "Dashboards use this source.");
        const rows = all.map(({ id, title }) => ({ id, title }));
        if (rows.length > 0 && confirmed === undefined) throw new ApiError(409, "source_in_use", "Dashboards use this source.");
        if (rows.length > 0 && confirmed !== rows.length) throw new ApiError(409, "dashboards_changed", "The dashboards of this source changed.", { dashboards: rows });
        await client.query("DELETE FROM dashboards WHERE id = ANY($1::uuid[])", [rows.map((r) => r.id)]);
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
      signalCache.drop(source.id);
      synonymCache.drop(source.id);
      // after the commit and idempotent: a failure leaves an orphan dataset, never a dashboard without data
      if (source.type === "csv" && datasetId && deps.config.sandbox) {
        await dropDataset(deps.config.sandbox.writerUrl, datasetId).catch((err: unknown) => {
          if (!(err instanceof DataError && err.code === "dataset_not_found"))
            deps.log.error({ sourceId: source.id, datasetId, err: { name: (err as Error).name } }, "source deleted but its dataset could not be dropped");
        });
      }
      return reply.code(204).send();
    },
  });

  // the notice of the delete dialog: the jobs of the dashboards of this source, with the predicate of `GET /alerts` and `GET /reports` (an admin sees all); read-only, no audit row
  route("/api/v1/sources/:id/job-counts", {
    GET: async (req) => {
      const source = await findSource(deps.pool, (req.params as { id: string }).id, { actor: req.actor, need: "use" });
      const v = visibleJobs(req.actor!, "j", 2);
      const { rows } = await deps.pool.query<{ kind: string; n: string }>(`SELECT j.kind, count(*) AS n FROM jobs j JOIN dashboards d ON d.id = j.dashboard_id WHERE d.source_id = $1 AND ${v.sql} GROUP BY j.kind`, [source.id, ...v.params]);
      const of = (k: string) => Number(rows.find((r) => r.kind === k)?.n ?? 0);
      return { alerts: of("alert"), reports: of("report") };
    },
  });

  route("/api/v1/sources/:id/schema", {
    GET: async (req) => {
      const source = await findSource(deps.pool, (req.params as { id: string }).id, { actor: req.actor, need: "use" });
      const query = req.query as Record<string, unknown>;
      const raw = query["samples"];
      let samples = 0;
      if (raw !== undefined) {
        if (typeof raw !== "string" || !/^[0-9]$/.test(raw) || Number(raw) > 5) throw invalid([{ path: "/samples", message: "Must be an integer from 0 to 5." }]);
        samples = Number(raw);
      }
      // `variants=1` (value-variants): groups of raw values, read from the same cache as the data checks; the value of the parameter is 1 or nothing
      const variants = query["variants"] !== undefined;
      if (variants && query["variants"] !== "1") throw invalid([{ path: "/variants", message: "Must be 1." }]);
      // sample values and variants are raw rows: an editor or an admin only, and the samples only when "send samples" is on, as for the model; hidden columns never
      if ((samples > 0 || variants) && rank(req.actor!.role) < rank(SAMPLES_ROLE)) throw new ApiError(403, "forbidden");
      const settings = await getSettings(deps.pool);
      if (!variants) {
        signalCache.drop(source.id); // the refresh of the source screen
        return introspect(deps, source, { samples: settings.includeSamples ? samples : 0, redactColumns: settings.redactColumns });
      }
      return introspectWithVariants(deps, source, { samples: settings.includeSamples ? samples : 0, redactColumns: settings.redactColumns });
    },
  });

  route("/api/v1/settings", {
    GET: async (req) => settingsBody(deps, req.actor),
    PUT: async (req) => {
      const body = bodyObject(req.body, ["includeSamples", "redactColumns", "categoryValues", "qualitySignals", ...(deps.auth.oidc ? ["rpLogout"] : [])], ["includeSamples"]);
      const issues: Issue[] = [];
      if (typeof body["includeSamples"] !== "boolean") issues.push({ path: "/includeSamples", message: "Must be a boolean." });
      if (body["categoryValues"] !== undefined && typeof body["categoryValues"] !== "boolean") issues.push({ path: "/categoryValues", message: "Must be a boolean." });
      if (body["qualitySignals"] !== undefined && typeof body["qualitySignals"] !== "boolean") issues.push({ path: "/qualitySignals", message: "Must be a boolean." });
      if (body["rpLogout"] !== undefined && typeof body["rpLogout"] !== "boolean") issues.push({ path: "/rpLogout", message: "Must be a boolean." });
      const cols = body["redactColumns"];
      // eslint-disable-next-line no-control-regex
      const bad = new RegExp("[\\u0000-\\u001F\\u007F]");
      // omitted: the stored list stays (a privacy switch of a Settings tab opened before the list changed must not bring an old one back)
      if (cols !== undefined && (!Array.isArray(cols) || cols.length > 100 || cols.some((c) => typeof c !== "string" || c.length < 1 || c.length > 128 || bad.test(c))))
        issues.push({ path: "/redactColumns", message: "Must be at most 100 strings of 1 to 128 characters without control characters." });
      if (issues.length > 0) throw invalid(issues);
      // one transaction: the row lock makes "the stored value changed" true for this call, and each change has its entry or none does
      const { before, after } = await inTransaction(deps.pool, async (c) => {
        await c.query("SELECT 1 FROM settings WHERE id = 1 FOR UPDATE");
        const was = await getSettings(c);
        await c.query("UPDATE settings SET include_samples = $1, redact_columns = COALESCE($2, redact_columns), category_values = COALESCE($3, category_values), quality_signals = COALESCE($4, quality_signals), rp_logout = COALESCE($5, rp_logout) WHERE id = 1", [body["includeSamples"], cols === undefined ? null : JSON.stringify(cols), body["categoryValues"] ?? null, body["qualitySignals"] ?? null, body["rpLogout"] ?? null]);
        const now = await getSettings(c);
        const texts: string[] = [];
        const sw = (label: string, a: boolean, b: boolean) => { if (a !== b) texts.push(`${label}: ${b ? "on" : "off"}`); };
        sw("Sample values", was.includeSamples, now.includeSamples);
        sw("Category values", was.categoryValues, now.categoryValues);
        sw("Row counts and data checks", was.qualitySignals, now.qualitySignals);
        sw("Sign out at the provider", was.rpLogout, now.rpLogout);
        // names or patterns as the admin wrote them, never a value
        for (const e of new Set(now.redactColumns)) if (!was.redactColumns.includes(e)) texts.push(`Column ${e} hidden`);
        for (const e of new Set(was.redactColumns)) if (!now.redactColumns.includes(e)) texts.push(`Column ${e} no longer hidden`);
        for (const text of texts) await insertAudit(c, { kind: "settings", status: "ok", durationMs: 0, sourceId: null, dashboardId: null, text, traceId: req.traceId, actor: req.actor });
        return { before: was, after: now };
      });
      // the cached data checks hold for the settings they were computed with
      if (after.qualitySignals !== before.qualitySignals || after.categoryValues !== before.categoryValues || JSON.stringify(after.redactColumns) !== JSON.stringify(before.redactColumns)) signalCache.clear();
      if (after.categoryValues !== before.categoryValues || JSON.stringify(after.redactColumns) !== JSON.stringify(before.redactColumns)) synonymCache.clear();
      return settingsBody(deps, req.actor);
    },
  });
}

/**
 * What the server can send, for the job forms (alerts-ui design 3): an editor or an admin only, as every job route. No SMTP host, port, user, password or sender,
 * no webhook URL or secret: the allowed domains and hosts are deploy settings the forms show anyway.
 */
function jobsBlock(deps: ApiDeps) {
  const { smtp, webhook, minPeriodMinutes } = deps.config.jobs;
  const hosts = parseAllowedHosts(webhook.allowedHosts.join(","));
  return {
    email: { available: smtp !== undefined, allowedDomains: smtp?.allowedDomains ?? [] },
    webhooks: { available: webhook.allowedHosts.length > 0, allowedHosts: hosts.ok ? hosts.hosts.map((h) => (h.port === 443 ? h.host : `${h.host}:${h.port}`)) : [] },
    minPeriodMinutes,
  };
}

async function settingsBody(deps: ApiDeps, actor: Actor | null) {
  const s = await getSettings(deps.pool);
  const isAdmin = actor !== null && rank(actor.role) >= rank("admin");
  const egress = describeEgress(deps.provider, { includeSamples: s.includeSamples, categoryValues: s.categoryValues, qualitySignals: s.qualitySignals });
  return {
    includeSamples: s.includeSamples,
    // the hidden-column list names what an admin chose to hide: an admin only (settings-redact-role); redaction itself is unchanged
    ...(actor && rank(actor.role) >= rank("admin") ? { redactColumns: s.redactColumns } : {}),
    // the count for every role, never the names (those are an admin's): `*.email` is one entry, the built-in pattern adds none
    redactColumnsCount: s.redactColumns.length,
    categoryValues: s.categoryValues,
    // the line "City names" follows the category-values setting (`value-synonyms`); what the synonym request sends and where is its own description, `describeEgress` is unchanged
    // its `target` is the same place as the model's: an admin's only
    cityNames: { sent: s.categoryValues, ...(({ target, ...rest }) => (isAdmin ? { ...rest, target } : rest))(describeSynonymEgress(deps.provider)) },
    qualitySignals: s.qualitySignals,
    // the sign-out setting: an admin in oidc mode only; neither key exists in token mode
    ...(deps.auth.oidc && actor && rank(actor.role) >= rank("admin") ? { rpLogout: s.rpLogout, rpLogoutAvailable: deps.auth.oidc.endpoints.endSession !== undefined } : {}),
    model: {
      provider: egress.provider,
      location: egress.location,
      // the place of the model is an admin's (settings-target-admin): the key is absent for the other roles
      ...(actor && rank(actor.role) >= rank("admin") ? { target: egress.target } : {}),
      categories: egress.categories,
      allowRemote: deps.config.model.allowRemote,
      model: modelNameOf(deps.config.model),
    },
    ...(actor && rank(actor.role) >= rank("editor") ? { jobs: jobsBlock(deps) } : {}),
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
        // `key` is optional: when it is absent the server derives it from the name
        const key = q["key"] === undefined ? undefined : typeof q["key"] === "string" ? q["key"] : "";
        const name = typeof q["name"] === "string" ? q["name"] : "";
        if (key !== undefined && !SOURCE_KEY.test(key)) issues.push({ path: "/key", message: "Must match ^[a-z][a-z0-9_]{0,31}$." });
        // eslint-disable-next-line no-control-regex
        if (name.length < 1 || name.length > 80 || new RegExp("[\\u0000-\\u001F\\u007F]").test(name)) issues.push({ path: "/name", message: "Must be a string of 1 to 80 characters without control characters." });
        const rawCurrency = q["currency"];
        const currency = readCurrency(rawCurrency === "" ? undefined : rawCurrency, "/currency", issues) ?? null;
        if (issues.length > 0) throw invalid(issues);
        // one upload at a time per replica (audit M1): the second gets 429 at once and its body is never read
        const release = takeCsvSlot();
        try {
          if (key !== undefined && (await keyTaken(deps, key))) throw KEY_TAKEN();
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
            await insertWithKey(deps, key, name, async (k) => {
              await inTransaction(deps.pool, async (c) => {
                await c.query(
                  "INSERT INTO sources (id, key, name, type, dataset_id, dataset, currency, access) VALUES ($1, $2, $3, 'csv', $4, $5, $6, $7)",
                  [id, k, name, datasetId, JSON.stringify(dataset), currency, deps.config.resourceAccessDefault],
                );
                await insertAudit(c, { kind: "settings", status: "ok", durationMs: 0, sourceId: id, dashboardId: null, text: `Added source ${name} (CSV)`, traceId: req.traceId, actor: req.actor });
              });
            });
          } catch (err) {
            await dropDataset(sandbox.writerUrl, datasetId).catch(() => undefined);
            throw err;
          }
          return reply.code(201).send(sourceView(await findSource(deps.pool, id, { actor: req.actor, need: "use" })));
        } finally {
          release();
        }
      },
    });
  });
}
