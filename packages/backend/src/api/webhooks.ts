import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { encryptSecret, keyringOf } from "../crypto.js";
import { sendWebhookTo } from "../jobs/deliver.js";
import { generateSecret, unseal, webhookAad } from "../notify/sign.js";
import { checkWebhookUrl, parseAllowedHosts } from "../notify/url.js";
import { audit } from "./access.js";
import { visibleJobs } from "./grants.js";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { ApiError, actorOf, bodyObject, invalid, isUuid, textField, type Issue } from "./util.js";

/** The most destinations; a rotation keeps the previous secret this long. */
export const WEBHOOKS_MAX = 20;
const OVERLAP = "24 hours";

type Row = {
  id: string; name: string; host: string; port: number; secret_rotated_at: Date | null; previous_secret_until: Date | null; previous_secret_ciphertext: string | null;
  created_by_kind: string | null; created_by_label: string | null; created_at: Date;
};
const iso = (d: Date | null): string | null => (d === null ? null : d.toISOString());

type UsedBy = { alerts: number; reports: number };
/** A destination as it is answered: never the URL, never a secret; only whether they are set. `usedBy` counts the caller's visible jobs only (alerts-ui design 2). */
const view = (r: Row, usedBy: UsedBy = { alerts: 0, reports: 0 }) => ({
  id: r.id, name: r.name, host: r.host, port: r.port, urlSet: true, secretSet: true, secretRotatedAt: iso(r.secret_rotated_at),
  previousSecretUntil: r.previous_secret_ciphertext !== null && r.previous_secret_until !== null && r.previous_secret_until > new Date() ? iso(r.previous_secret_until) : null,
  createdAt: r.created_at.toISOString(), createdBy: { kind: r.created_by_kind, label: r.created_by_label }, usedBy,
});
const COLUMNS = "id, name, host, port, secret_rotated_at, previous_secret_until, previous_secret_ciphertext, created_by_kind, created_by_label, created_at";

export function webhookRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const { pool, config } = deps;
  const key = keyringOf(config);
  const hosts = (): { host: string; port: number }[] => {
    const p = parseAllowedHosts(config.jobs.webhook.allowedHosts.join(","));
    return p.ok ? p.hosts : [];
  };
  const find = async (id: string): Promise<Row> => {
    const { rows } = isUuid(id) ? await pool.query<Row>(`SELECT ${COLUMNS} FROM webhook_destinations WHERE id = $1`, [id]) : { rows: [] as Row[] };
    if (!rows[0]) throw new ApiError(404, "webhook_not_found", "No such webhook destination.");
    return rows[0];
  };
  /** The URL rules at save time (the same check runs again at every send). */
  const checkUrl = (url: unknown): { url: string; host: string; port: number } => {
    if (config.jobs.webhook.allowedHosts.length === 0) throw new ApiError(422, "channel_unavailable", "Webhooks are not available on this server.", { channel: "webhook" });
    if (typeof url !== "string" || url === "") throw invalid([{ path: "/url", message: "Must be a URL." }]);
    const c = checkWebhookUrl(url, hosts());
    if (!c.ok) throw new ApiError(422, "webhook_blocked", "The URL is not allowed.", { reason: c.reason });
    return { url, host: c.host, port: c.port };
  };
  /**
   * The jobs of each kind attached to each destination that the caller sees at `edit`, through `visibleJobs` (the predicate of `GET /alerts` and `GET /reports`):
   * a job on a dashboard hidden from the caller is not counted, so a count never tells that it exists. Counts only: no job id, no name; never a 404 or 403.
   */
  const usedBy = async (req: FastifyRequest, ids: string[]): Promise<Map<string, UsedBy>> => {
    const vis = req.actor ? visibleJobs(req.actor, "j", 2) : { sql: "FALSE", params: [] as unknown[] };
    const { rows } = await pool.query<{ id: string; alerts: string; reports: string }>(
      `SELECT w.destination_id AS id, count(*) FILTER (WHERE j.kind = 'alert') AS alerts, count(*) FILTER (WHERE j.kind = 'report') AS reports
         FROM job_webhooks w JOIN jobs j ON j.id = w.job_id WHERE w.destination_id = ANY($1::uuid[]) AND ${vis.sql} GROUP BY w.destination_id`,
      [ids, ...vis.params],
    );
    return new Map(rows.map((r) => [r.id, { alerts: Number(r.alerts), reports: Number(r.reports) }]));
  };
  const viewFor = async (req: FastifyRequest, r: Row) => view(r, (await usedBy(req, [r.id])).get(r.id));
  const record = (req: FastifyRequest, text: string, kind: "job" | "notify" = "job", status = "ok") =>
    audit(deps, { kind, status, durationMs: 0, sourceId: null, dashboardId: null, text, traceId: req.traceId, actor: req.actor });

  route("/api/v1/webhooks", {
    GET: async (req) => {
      const { rows } = await pool.query<Row>(`SELECT ${COLUMNS} FROM webhook_destinations ORDER BY name`);
      const used = await usedBy(req, rows.map((r) => r.id));
      return { webhooks: rows.map((r) => view(r, used.get(r.id))) };
    },
    POST: async (req, reply) => {
      const body = bodyObject(req.body, ["name", "url"], ["name", "url"]);
      const issues: Issue[] = [];
      const name = textField(body, "name", 1, 80, issues);
      if (issues.length > 0) throw invalid(issues);
      const target = checkUrl(body["url"]);
      const id = randomUUID();
      const secret = generateSecret();
      const actor = actorOf(req);
      // the count and the insert are one statement, so two creations at the limit cannot both pass
      const { rows } = await pool.query<Row>(
        `INSERT INTO webhook_destinations (id, name, url_ciphertext, host, port, secret_ciphertext, created_by_id, created_by_kind, created_by_label)
         SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9 WHERE (SELECT count(*) FROM webhook_destinations) < $10
         ON CONFLICT (name) DO NOTHING RETURNING ${COLUMNS}`,
        [id, name, encryptSecret(key, webhookAad(id, "webhook-url"), target.url), target.host, target.port, encryptSecret(key, webhookAad(id, "webhook-secret"), secret), req.actor?.id ?? null, actor?.kind ?? null, actor?.label ?? null, WEBHOOKS_MAX],
      );
      if (!rows[0]) {
        const taken = await pool.query("SELECT 1 FROM webhook_destinations WHERE name = $1", [name]);
        throw taken.rowCount ? new ApiError(409, "webhook_name_taken", "A destination has this name.") : new ApiError(409, "webhooks_limit", `At most ${WEBHOOKS_MAX} destinations.`);
      }
      await record(req, `Created webhook ${id}`);
      return reply.code(201).send({ ...view(rows[0]), secret });
    },
  });

  route("/api/v1/webhooks/:id", {
    GET: async (req) => viewFor(req, await find((req.params as { id: string }).id)),
    PATCH: async (req) => {
      const row = await find((req.params as { id: string }).id);
      const body = bodyObject(req.body, ["name", "url"], []);
      if (body["name"] === undefined && body["url"] === undefined) throw invalid([{ path: "", message: "Give name, url or both." }]);
      const issues: Issue[] = [];
      const name = body["name"] === undefined ? undefined : textField(body, "name", 1, 80, issues);
      if (issues.length > 0) throw invalid(issues);
      const target = body["url"] === undefined ? undefined : checkUrl(body["url"]);
      try {
        const { rows } = await pool.query<Row>(
          `UPDATE webhook_destinations SET name = COALESCE($2, name), url_ciphertext = COALESCE($3, url_ciphertext), host = COALESCE($4, host), port = COALESCE($5, port), updated_at = clock_timestamp()
            WHERE id = $1 RETURNING ${COLUMNS}`,
          [row.id, name ?? null, target ? encryptSecret(key, webhookAad(row.id, "webhook-url"), target.url) : null, target?.host ?? null, target?.port ?? null],
        );
        await record(req, `Updated webhook ${row.id}: ${[name !== undefined && "name", target && "url"].filter(Boolean).join(", ")}`);
        return await viewFor(req, rows[0]!);
      } catch (err) {
        if ((err as { code?: string }).code === "23505") throw new ApiError(409, "webhook_name_taken", "A destination has this name.");
        throw err;
      }
    },
    DELETE: async (req, reply) => {
      const row = await find((req.params as { id: string }).id);
      // admin only (the role table): an admin sees every job, so the names leak nothing (alerts-ui design 2)
      const jobsUsing = async () =>
        (await pool.query<{ id: string; kind: string; name: string }>(
          "SELECT w.job_id AS id, j.kind, j.name FROM job_webhooks w JOIN jobs j ON j.id = w.job_id WHERE w.destination_id = $1 ORDER BY w.job_id", [row.id],
        )).rows.map((r) => ({ id: r.id, kind: r.kind, name: r.name }));
      const inUse = (jobs: { id: string; kind: string; name: string }[]) => new ApiError(409, "webhook_in_use", "Jobs use this destination.", { jobIds: jobs.map((j) => j.id), jobs });
      const used = await jobsUsing();
      if (used.length) throw inUse(used);
      try {
        await pool.query("DELETE FROM webhook_destinations WHERE id = $1", [row.id]);
      } catch (err) {
        // a job attached it meanwhile: ON DELETE RESTRICT raises 23001 (restrict_violation; 23503 is NO ACTION's). Read the jobs again, so the refusal names them as the pre-check does
        const code = (err as { code?: string }).code;
        if (code === "23001" || code === "23503") throw inUse(await jobsUsing());
        throw err;
      }
      await record(req, `Deleted webhook ${row.id}`);
      return reply.code(204).send();
    },
  });

  route("/api/v1/webhooks/:id/rotate", {
    POST: async (req) => {
      const row = await find((req.params as { id: string }).id);
      const secret = generateSecret();
      // the present secret becomes the previous one for 24 hours (sealed for that column); one that does not open (another SECRET_KEY) is dropped: a rotation is the fix
      const { rows: cur } = await pool.query<{ secret_ciphertext: string }>("SELECT secret_ciphertext FROM webhook_destinations WHERE id = $1", [row.id]);
      const old = unseal(key, row.id, "webhook-secret", cur[0]!.secret_ciphertext);
      const { rows } = await pool.query<Row>(
        `UPDATE webhook_destinations SET secret_ciphertext = $2, previous_secret_ciphertext = $3, previous_secret_until = CASE WHEN $3::text IS NULL THEN NULL ELSE now() + interval '${OVERLAP}' END,
                secret_rotated_at = now(), updated_at = clock_timestamp() WHERE id = $1 RETURNING ${COLUMNS}`,
        [row.id, encryptSecret(key, webhookAad(row.id, "webhook-secret"), secret), old.ok ? encryptSecret(key, webhookAad(row.id, "webhook-secret-prev"), old.value) : null],
      );
      await record(req, `Rotated webhook ${row.id}`);
      return { ...(await viewFor(req, rows[0]!)), secret };
    },
  });

  route("/api/v1/webhooks/:id/test", {
    POST: async (req) => {
      const row = await find((req.params as { id: string }).id);
      const id = randomUUID();
      const body = JSON.stringify({ id, type: "test", test: true, createdAt: new Date().toISOString(), name: row.name });
      const a = await sendWebhookTo({ api: deps, jobs: config.jobs, ...(config.publicUrl ? { publicUrl: config.publicUrl } : {}), ...(deps.senders ? { senders: deps.senders } : {}) }, { destId: row.id, id, body });
      const status = a.type === "sent" ? "sent" : a.type === "failed" && a.status === "blocked" ? "blocked" : "failed";
      const cls = a.type === "sent" ? "2xx" : a.class;
      await record(req, `webhook test: ${cls}, attempt 1`, "notify", status === "sent" ? "ok" : status);
      // `blocked` names the rule (a fixed word), never the address
      return { status, class: a.type === "failed" && a.status === "blocked" && a.class !== "limit" ? "blocked" : cls, ...(status === "blocked" || a.type === "dropped" ? { reason: cls } : {}) };
    },
  });
}
