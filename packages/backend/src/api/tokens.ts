import type { FastifyInstance } from "fastify";
import { isRole, rank } from "../auth/roles.js";
import { inTransaction, insertAudit } from "./access.js";
import { newApiToken } from "../auth/tokens.js";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { ApiError, bodyObject, invalid, isUuid, pageOf, pageRows, textField, type Issue } from "./util.js";

const DAY_MS = 86_400_000;
/** The expiry of a token whose request has no `expiresInDays`. */
export const DEFAULT_EXPIRY_DAYS = 90;

/**
 * The expiry of a new token: `days` from now; none asked is 90 days, or the minting credential's own expiry (`cap`) when that is earlier; `neverExpires` is none.
 * Throws `expires_after_parent` when the result outlives `cap`.
 */
export function tokenExpiry(days: number | undefined, never: boolean, cap: Date | null, now: number = Date.now()): Date | null {
  let expires: Date | null = never ? null : new Date(now + (days ?? DEFAULT_EXPIRY_DAYS) * DAY_MS);
  if (cap !== null && days === undefined && !never && expires !== null && expires > cap) expires = cap;
  if (cap !== null && (expires === null || expires > cap)) throw new ApiError(400, "expires_after_parent", "This token expires on " + cap.toISOString() + ", so it cannot create a token that lasts longer. Choose a shorter expiry.", { maxExpiresAt: cap.toISOString() });
  return expires;
}
const view = (r: Record<string, unknown>) => ({
  id: r["id"], name: r["name"], role: r["role"], createdBy: r["created_by"],
  createdAt: (r["created_at"] as Date).toISOString(),
  expiresAt: r["expires_at"] === null ? null : (r["expires_at"] as Date).toISOString(),
  lastUsedAt: r["last_used_at"] === null ? null : (r["last_used_at"] as Date).toISOString(),
  revokedAt: r["revoked_at"] === null ? null : (r["revoked_at"] as Date).toISOString(),
});

export function tokenRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;

  route("/api/v1/tokens", {
    GET: async (req) => {
      const page = pageOf(req.query);
      const { rows } = await pool.query("SELECT * FROM api_tokens ORDER BY created_at DESC, id LIMIT $1 OFFSET $2", [page.limit + 1, page.offset]);
      const p = pageRows(rows, page);
      return { tokens: p.rows.map(view), next: p.next };
    },
    POST: async (req, reply) => {
      const body = bodyObject(req.body, ["name", "role", "expiresInDays", "neverExpires"], ["name", "role"]);
      const issues: Issue[] = [];
      const name = textField(body, "name", 1, 80, issues);
      const role = body["role"];
      if (!isRole(role)) issues.push({ path: "/role", message: "Must be viewer, editor or admin." });
      const days = body["expiresInDays"];
      if (days !== undefined && (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 365)) issues.push({ path: "/expiresInDays", message: "Must be an integer from 1 to 365." });
      const neverRaw = body["neverExpires"];
      if (neverRaw !== undefined && neverRaw !== true) issues.push({ path: "/neverExpires", message: "Must be true. Leave it out for an expiry." });
      else if (neverRaw === true && days !== undefined) issues.push({ path: "/neverExpires", message: "Send either neverExpires or expiresInDays, not both." });
      if (issues.length > 0 || !isRole(role)) throw invalid(issues);
      const actor = req.actor!;
      if (rank(role) > rank(actor.role)) throw new ApiError(403, "forbidden");
      const { token, hash } = newApiToken();
      // an actor with an expiry (a bearer API token or a bearer JWT; not a cookie session or the static token, on purpose) cannot mint one that outlives it; no expiry asked = 90 days or its own, the earlier
      const expires = tokenExpiry(typeof days === "number" ? days : undefined, neverRaw === true, actor.expiresAt ?? null);
      // the entry names the token and its role, never the value, the hash or the id
      const rows = await inTransaction(pool, async (c) => {
        const r = await c.query("INSERT INTO api_tokens (name, role, token_hash, created_by, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING *", [name, role, hash, actor.id, expires]);
        await insertAudit(c, { kind: "access", status: "ok", durationMs: 0, sourceId: null, dashboardId: null, text: `Created token ${name} (${role})`, traceId: req.traceId, actor });
        return r.rows;
      });
      deps.log.info({ role, actor: actor.id }, "api token created");
      return reply.code(201).send({ ...view(rows[0]), token });
    },
  });

  route("/api/v1/tokens/:id", {
    DELETE: async (req, reply) => {
      const id = (req.params as { id: string }).id;
      if (!isUuid(id)) throw new ApiError(404, "token_not_found", "No such token.");
      await inTransaction(pool, async (c) => {
        // the old value of revoked_at tells a first revoke from a repeated one (204 both, one entry)
        const { rows } = await c.query("SELECT name, role, revoked_at FROM api_tokens WHERE id = $1 FOR UPDATE", [id]);
        if (rows.length === 0) throw new ApiError(404, "token_not_found", "No such token.");
        if (rows[0].revoked_at !== null) return;
        await c.query("UPDATE api_tokens SET revoked_at = now() WHERE id = $1", [id]);
        await insertAudit(c, { kind: "access", status: "ok", durationMs: 0, sourceId: null, dashboardId: null, text: `Revoked token ${rows[0].name} (${rows[0].role})`, traceId: req.traceId, actor: req.actor });
      });
      deps.log.info({ actor: req.actor!.id }, "api token revoked");
      return reply.code(204).send();
    },
  });
}
