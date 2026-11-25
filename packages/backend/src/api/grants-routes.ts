/**
 * The grant routes of per-resource-access (design 9, 10, 16, 17; slice 1e-a): list, add or change, and revoke the grants of a dashboard and of a
 * source, `GET /people` and the two `PATCH .../access` (slice 1e-b: design 18, the lock order is the source row first, then the dashboard row). Every change writes its `access` audit entry in the same
 * transaction. Every error is a fixed sentence: no id, title or name of a resource is in it.
 */
import type { FastifyInstance } from "fastify";
import type { Grant, Principal } from "./grants.js";
import type pg from "pg";
import { insertAudit } from "./access.js";
import type { ApiDeps } from "./context.js";
import { DASHBOARD_LEVELS, effectiveLevelOf, levelOf, type Level } from "./grants.js";
import { STATIC_ACTOR } from "../auth/roles.js";
import type { Handler, Route } from "./sources.js";
import { jobsAtRisk } from "../jobs/lease.js";
import { dashboardView, findDashboard, findSource, sourceView } from "./store.js";
import { ApiError, bodyObject, invalid, isRecord, isUuid, publicLabel, type Issue } from "./util.js";

const KINDS = ["user", "group", "token"] as const;
type Kind = (typeof KINDS)[number];
const LEVELS: Record<"dashboard" | "source", readonly string[]> = { dashboard: DASHBOARD_LEVELS, source: ["use"] };
// control (C0 and C1), format (bidi overrides, zero-width) and the line and paragraph separators
const CONTROL = /[\p{Cc}\p{Cf}\u2028\u2029]/u;
const rank = (l: string): number => (DASHBOARD_LEVELS as readonly string[]).indexOf(l);
/** No grant above the caller's own level, and none at all below `manage` (design 9): explicit, not a side effect of the lookup. */
export const mayGrant = (have: string | null, want: string): boolean => have !== null && rank(have) >= rank("manage") && rank(want) >= 0 && rank(want) <= rank(have);
/** A principal that is the caller: their own user or token id, or a group they are in. */
const own = (me: { id: string; kind: string; groups?: readonly string[] }, kind: string, id: string): boolean =>
  kind === "group" ? (me.groups ?? []).includes(id) : kind === me.kind && id === me.id;
const NO_GRANT = () => new ApiError(404, "grant_not_found", "No such grant.");

type Row = { id: string; principal_kind: Kind; principal_id: string; label: string | null; level: string; created_at: Date; created_by_label: string | null; role: string | null; present: boolean };
/**
 * Why `effectiveLevel` differs from `level` (`limit`), from the same facts: absent when it does not, never on a group (no ceiling). `present` is false for a
 * person not in `people` and for a token that is revoked, expired or unknown; a present principal with no stored role is `unknown_role`.
 */
export const limitOf = (kind: string, present: boolean, role: string | null, level: string, effective: string | null): "role" | "unknown_role" | "inactive" | undefined => {
  if (kind === "group") return undefined;
  if (!present) return "inactive";
  if (role === null) return "unknown_role";
  return effective === level ? undefined : "role";
};
/** A grant row: `effectiveLevel` is the level after the role ceiling (`role` is the stored role of a person, the current one of a token, null when none). */
const grantView = (resource: "dashboard" | "source", r: Row, self = false) => {
  const effectiveLevel = effectiveLevelOf(resource, { id: r.principal_id, kind: r.principal_kind, role: r.role ?? "none" }, { kind: r.principal_kind, id: r.principal_id, level: r.level as Level });
  const limit = limitOf(r.principal_kind, r.present, r.role, r.level, effectiveLevel);
  return {
    id: r.id,
    principal: { kind: r.principal_kind, id: r.principal_id, label: r.principal_kind === "group" ? r.principal_id : (r.label ?? "") },
    level: r.level,
    effectiveLevel,
    ...(limit ? { limit } : {}),
    ...(self ? { self: true as const } : {}),
    createdAt: r.created_at.toISOString(),
    createdBy: { label: r.created_by_label ?? "" },
  };
};
/** The grant rows of one table with the label and the role of the principal: a person's stored role, a token's current role (none once revoked or expired). The caller adds the `WHERE`. */
const grantRows = (grants: string): string =>
  `SELECT g.id, g.principal_kind, g.principal_id, CASE WHEN g.principal_kind = 'user' THEN COALESCE(p.label, g.principal_label) ELSE g.principal_label END AS label, g.level, g.created_at, g.created_by_label,
          CASE g.principal_kind WHEN 'user' THEN p.role WHEN 'token' THEN t.role END AS role,
          CASE g.principal_kind WHEN 'user' THEN p.id IS NOT NULL WHEN 'token' THEN t.id IS NOT NULL ELSE TRUE END AS present
     FROM ${grants} g LEFT JOIN people p ON g.principal_kind = 'user' AND p.id = g.principal_id
          LEFT JOIN api_tokens t ON g.principal_kind = 'token' AND t.id::text = g.principal_id AND t.revoked_at IS NULL AND (t.expires_at IS NULL OR t.expires_at > now())`;

/** `{ principal: { kind, id }, level }`, closed: any other key, kind or level is a 400. A blank id is refused (a blank group name would match a blank claim value). */
function readGrant(body: unknown, levels: readonly string[]): { kind: Kind; id: string; level: string } {
  const b = bodyObject(body, ["principal", "level"], ["principal", "level"]);
  const issues: Issue[] = [];
  const p = b["principal"];
  let kind: Kind = "user";
  let id = "";
  if (!isRecord(p)) issues.push({ path: "/principal", message: "Must be an object." });
  else {
    for (const k of Object.keys(p)) if (k !== "kind" && k !== "id") issues.push({ path: `/principal/${k}`, message: "Unknown key." });
    if (typeof p["kind"] !== "string" || !(KINDS as readonly string[]).includes(p["kind"])) issues.push({ path: "/principal/kind", message: "Must be user, group or token." });
    else kind = p["kind"] as Kind;
    const max = kind === "group" ? 100 : 200;
    if (typeof p["id"] !== "string" || p["id"].trim() !== p["id"] || p["id"] === "" || p["id"].length > max || CONTROL.test(p["id"]) || (kind === "token" && !isUuid(p["id"])))
      issues.push({ path: "/principal/id", message: `Must be a string of at most ${max} characters, with no control characters and no space at either end${kind === "token" ? ", the id of a token" : ""}.` });
    else id = p["id"];
  }
  if (typeof b["level"] !== "string" || !levels.includes(b["level"])) issues.push({ path: "/level", message: `Must be ${levels.join(", ")}.` });
  if (issues.length > 0) throw invalid(issues);
  return { kind, id, level: b["level"] as string };
}

export function grantRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;
  /** Everything the two resources differ in; the routes below are one code path. */
  const R = {
    dashboard: { grants: "dashboard_grants", col: "dashboard_id", noun: "dashboard" },
    source: { grants: "source_grants", col: "source_id", noun: "source" },
  } as const;
  type Kinded = keyof typeof R;

  /** Looks the resource up as the route needs (a dashboard at `manage`, a source at `use`: admin-only by the permission table). */
  const lookup = async (kind: Kinded, id: string, actor: Principal | null) =>
    kind === "dashboard"
      ? ((d) => ({ id: d.id, name: d.title, mode: d.access, level: d.level!, sourceId: d.source_id, ownerKind: d.owner_kind, ownerId: d.owner_id }))(await findDashboard(pool, id, { actor, need: "manage" }))
      : ((s) => ({ id: s.id, name: s.name, mode: s.access ?? "open", level: "use" as Level, sourceId: s.id, ownerKind: null, ownerId: null }))(await findSource(pool, id, { actor, need: "use" }));

  /**
   * The owner of a dashboard, by the rule of a request (`levelOf` with the real mode and grants). The owner's groups are not known to this route, so they
   * are left out. The static token is admin. A person not in `people` or a token that is not live has no role for the rule; `role` is what is stored.
   */
  const ownerOf = async (d: { mode: string; ownerKind: string | null; ownerId: string | null }, grants: readonly Grant[], me: { id: string; kind: string }) => {
    if (d.ownerKind === null || d.ownerId === null) return null;
    let label: string;
    let stored: string | null;
    let present = true;
    if (d.ownerKind === "static") {
      label = STATIC_ACTOR.label;
      stored = STATIC_ACTOR.role;
    } else if (d.ownerKind === "user") {
      const row = (await pool.query<{ label: string; role: string | null }>("SELECT label, role FROM people WHERE id = $1", [d.ownerId])).rows[0];
      present = row !== undefined;
      label = row?.label ?? "";
      stored = row?.role ?? null;
    } else {
      const row = (await pool.query<{ name: string; role: string | null; live: boolean }>(
        "SELECT name, role, revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()) AS live FROM api_tokens WHERE id::text = $1",
        [d.ownerId],
      )).rows[0];
      present = row?.live === true;
      label = row?.name ?? "";
      stored = row?.role ?? null;
    }
    const role = present ? stored : null;
    const effectiveLevel = levelOf({ id: d.ownerId, kind: d.ownerKind, role: role ?? "none" }, { access: d.mode as "open" | "restricted", ownerId: d.ownerId, ownerKind: d.ownerKind, grants });
    const limit = limitOf(d.ownerKind, present, stored, "manage", effectiveLevel);
    return { principal: { kind: d.ownerKind, id: d.ownerId, label }, role: stored, effectiveLevel, ...(limit ? { limit } : {}), ...(d.ownerKind === me.kind && d.ownerId === me.id ? { self: true as const } : {}) };
  };

  const list = (kind: Kinded): Handler => async (req) => {
    const res = await lookup(kind, (req.params as { id: string }).id, req.actor);
    const { rows } = await pool.query<Row>(`${grantRows(R[kind].grants)} WHERE g.${R[kind].col} = $1 ORDER BY g.created_at, g.id`, [res.id]);
    const me = req.actor!;
    // `self`: the caller's own grant (a group they are in too), from the request alone, so no id leaves the server
    const grants = rows.map((r) => grantView(kind, r, own(me, r.principal_kind, r.principal_id)));
    if (kind === "source") return { mode: res.mode, grants };
    const real = rows.map((r): Grant => ({ kind: r.principal_kind, id: r.principal_id, level: r.level as Level }));
    return { mode: res.mode, owner: await ownerOf(res, real, me), grants };
  };

  /** The one transaction of a change: the grant change and its audit entry commit together or not at all. */
  async function inTx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const out = await fn(client);
      await client.query("COMMIT");
      return out;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  for (const kind of ["dashboard", "source"] as const) {
    const base = `/api/v1/${kind}s/:id/grants`;
    route(base, {
      GET: list(kind),
      POST: async (req, reply) => {
        // the body is read first: it depends on the body alone, so it is no oracle for a hidden id
        const want = readGrant(req.body, LEVELS[kind]);
        const me = req.actor!;
        // a token grant on a dashboard is admin only, decided before any lookup: no answer tells whether a token exists. The POST answer is one grant and has no `owner`; a token's label is in the grant list, which a `manage` holder reads
        if (kind === "dashboard" && want.kind === "token" && me.role !== "admin") throw new ApiError(403, "forbidden");
        const res = await lookup(kind, (req.params as { id: string }).id, req.actor);
        // no grant above one's own level, none to oneself or to a group one is in (nobody changes their own grant)
        if (kind === "dashboard" && !mayGrant(res.level, want.level)) throw new ApiError(403, "forbidden");
        if (own(me, want.kind, want.id)) throw new ApiError(403, "forbidden");
        let label: string | null = want.kind === "group" ? want.id : null;
        if (want.kind === "user") label = (await pool.query<{ label: string }>("SELECT label FROM people WHERE id = $1", [want.id])).rows[0]?.label ?? null;
        if (want.kind === "token") {
          const t = await pool.query<{ name: string }>("SELECT name FROM api_tokens WHERE id = $1", [want.id]);
          if (!t.rows[0]) throw invalid([{ path: "/principal/id", message: "Must be the id of a token." }]);
          label = t.rows[0].name;
        }
        const started = performance.now();
        const out = await inTx(async (c) => {
          let r;
          try {
            r = await c.query<Row & { inserted: boolean }>(
              `INSERT INTO ${R[kind].grants} (${R[kind].col}, principal_kind, principal_id, principal_label, level, created_by_id, created_by_label)
               VALUES ($1, $2, $3, $4, $5, $6, $7)
               ON CONFLICT (${R[kind].col}, principal_kind, principal_id)
               DO UPDATE SET level = EXCLUDED.level, principal_label = EXCLUDED.principal_label, updated_at = clock_timestamp()
               RETURNING id, principal_kind, principal_id, principal_label AS label, level, created_at, created_by_label, (xmax = 0) AS inserted`,
              [res.id, want.kind, want.id, label, want.level, me.id, publicLabel(me.label)],
            );
          } catch (err) {
            // the resource was deleted between the lookup and the insert
            if ((err as { code?: string }).code === "23503") throw new ApiError(404, kind === "dashboard" ? "dashboard_not_found" : "source_not_found", `No such ${kind}.`);
            throw err;
          }
          const row = r.rows[0]!;
          const who = `${want.kind} ${label || want.kind}`;
          const text = row.inserted ? `Granted ${want.level} on ${kind} ${res.name} to ${who}` : `Changed ${res.name} for ${who} to ${want.level}`;
          await insertAudit(c, { kind: "access", status: "ok", durationMs: performance.now() - started, sourceId: res.sourceId, dashboardId: kind === "dashboard" ? res.id : null, text, traceId: req.traceId, actor: req.actor });
          // the same row as `GET`, with the role of the principal
          const full = (await c.query<Row>(`${grantRows(R[kind].grants)} WHERE g.id = $1`, [row.id])).rows[0]!;
          return { row: full, inserted: row.inserted };
        });
        return reply.code(out.inserted ? 201 : 200).send(grantView(kind, out.row));
      },
    });
    route(`${base}/:grantId`, {
      DELETE: async (req, reply) => {
        const { id, grantId } = req.params as { id: string; grantId: string };
        const res = await lookup(kind, id, req.actor);
        if (!isUuid(grantId)) throw NO_GRANT();
        // a grant of another resource is looked up by both ids, so it is the same 404 as an unknown one
        const found = await pool.query<{ principal_kind: Kind; principal_id: string; level: string; label: string | null }>(
          `SELECT principal_kind, principal_id, level, principal_label AS label FROM ${R[kind].grants} WHERE id = $1 AND ${R[kind].col} = $2`,
          [grantId, res.id],
        );
        const g = found.rows[0];
        if (!g) throw NO_GRANT();
        const me = req.actor!;
        // nobody changes their own grant, and the owner is not revocable
        if (own(me, g.principal_kind, g.principal_id)) throw new ApiError(403, "forbidden");
        if (res.ownerId !== null && g.principal_kind === res.ownerKind && g.principal_id === res.ownerId) throw new ApiError(403, "forbidden");
        const label = g.principal_kind === "group" ? g.principal_id : ((g.principal_kind === "user" ? (await pool.query<{ label: string }>("SELECT label FROM people WHERE id = $1", [g.principal_id])).rows[0]?.label : undefined) ?? g.label);
        const started = performance.now();
        await inTx(async (c) => {
          const gone = await c.query(`DELETE FROM ${R[kind].grants} WHERE id = $1`, [grantId]);
          if (gone.rowCount === 0) throw NO_GRANT();
          await insertAudit(c, { kind: "access", status: "ok", durationMs: performance.now() - started, sourceId: res.sourceId, dashboardId: kind === "dashboard" ? res.id : null, text: `Revoked ${g.level} on ${kind} ${res.name} from ${g.principal_kind} ${label || g.principal_kind}`, traceId: req.traceId, actor: req.actor });
        });
        return reply.code(204).send();
      },
    });
  }

  const MODES = ["open", "restricted"];
  const readMode = (b: Record<string, unknown>): "open" | "restricted" => {
    if (typeof b["mode"] !== "string" || !MODES.includes(b["mode"])) throw invalid([{ path: "/mode", message: "Must be open or restricted." }]);
    return b["mode"] as "open" | "restricted";
  };

  route("/api/v1/dashboards/:id/access", {
    PATCH: async (req) => {
      const mode = readMode(bodyObject(req.body, ["mode"], ["mode"]));
      const res = await lookup("dashboard", (req.params as { id: string }).id, req.actor);
      const started = performance.now();
      let sourceId = res.sourceId;
      for (let attempt = 0; ; attempt++) {
        const moved = await inTx(async (c) => {
          // design 18: the source row first (only to open: restricting never needs it), then the dashboard row; a move meanwhile is re-read once
          if (mode === "open") {
            const src = (await c.query<{ access: string }>("SELECT access FROM sources WHERE id = $1 FOR SHARE", [sourceId])).rows[0];
            const d = (await c.query<{ source_id: string }>(`SELECT source_id FROM dashboards WHERE id = $1${src ? " FOR UPDATE" : ""}`, [res.id])).rows[0];
            // the source is gone and the dashboard with it (or it was moved off a source that was then deleted: re-read once)
            if (!d) throw new ApiError(404, "dashboard_not_found", "No such dashboard.");
            if (!src && d.source_id === sourceId) throw new ApiError(404, "dashboard_not_found", "No such dashboard.");
            if (d.source_id !== sourceId) {
              sourceId = d.source_id;
              return true;
            }
            if (src?.access === "restricted") throw new ApiError(409, "source_restricted", "The source of this dashboard is restricted.");
          }
          const cur = (await c.query<{ access: string; title: string; source_id: string }>("SELECT access, title, source_id FROM dashboards WHERE id = $1 FOR UPDATE", [res.id])).rows[0];
          if (!cur) throw new ApiError(404, "dashboard_not_found", "No such dashboard.");
          if (cur.access !== mode) {
            await c.query("UPDATE dashboards SET access = $2 WHERE id = $1", [res.id, mode]);
            await insertAudit(c, { kind: "access", status: "ok", durationMs: performance.now() - started, sourceId: cur.source_id, dashboardId: res.id, text: `Set dashboard ${cur.title} to ${mode}`, traceId: req.traceId, actor: req.actor });
          }
          return false;
        });
        if (!moved) break;
        if (attempt >= 1) throw new ApiError(409, "dashboard_moved", "The dashboard changed source meanwhile; try again.");
      }
      return dashboardView(await findDashboard(pool, res.id, { actor: req.actor, need: "view" }));
    },
  });

  route("/api/v1/sources/:id/access", {
    PATCH: async (req) => {
      const b = bodyObject(req.body, ["mode", "restrictDashboards"], ["mode"]);
      const mode = readMode(b);
      const all = b["restrictDashboards"];
      if (all !== undefined && typeof all !== "boolean") throw invalid([{ path: "/restrictDashboards", message: "Must be true or false." }]);
      const src = await lookup("source", (req.params as { id: string }).id, req.actor);
      const started = performance.now();
      const entry = { kind: "access", status: "ok", sourceId: src.id, traceId: req.traceId, actor: req.actor } as const;
      await inTx(async (c) => {
        // design 18: this row FOR UPDATE first, then the open dashboards in id order
        const cur = (await c.query<{ access: string }>("SELECT access FROM sources WHERE id = $1 FOR UPDATE", [src.id])).rows[0];
        if (!cur) throw new ApiError(404, "source_not_found", "No such source.");
        if (mode === "restricted") {
          const open = (await c.query<{ id: string; title: string }>("SELECT id, title FROM dashboards WHERE source_id = $1 AND access = 'open' ORDER BY id FOR UPDATE", [src.id])).rows;
          if (open.length > 0 && all !== true) {
            const risk = await jobsAtRisk(c, open.map((d) => d.id));
            throw new ApiError(409, "dashboards_open", "Dashboards of this source are open.", {
              dashboards: open.map((d) => ({ id: d.id, title: d.title, jobs: risk.get(d.id) ?? 0 })),
              jobs: [...risk.values()].reduce((a, n) => a + n, 0),
            });
          }
          if (open.length > 0) await c.query("UPDATE dashboards SET access = 'restricted' WHERE id = ANY($1::uuid[])", [open.map((d) => d.id)]);
          for (const d of open) await insertAudit(c, { ...entry, durationMs: performance.now() - started, dashboardId: d.id, text: `Set dashboard ${d.title} to restricted` });
        }
        if (cur.access !== mode) {
          await c.query("UPDATE sources SET access = $2 WHERE id = $1", [src.id, mode]);
          await insertAudit(c, { ...entry, durationMs: performance.now() - started, dashboardId: null, text: `Set source ${src.name} to ${mode}` });
        }
      });
      return { ...sourceView(await findSource(pool, src.id, { actor: req.actor, need: "use" })), access: { mode, level: "admin" } };
    },
  });

  route("/api/v1/people", {
    GET: async (req) => {
      const q = (req.query as Record<string, unknown>)["q"];
      if (q !== undefined && (typeof q !== "string" || q.length > 80 || CONTROL.test(q))) throw invalid([{ path: "/q", message: "Must be a string of at most 80 characters without control characters." }]);
      // id, label and the stored role only; never an email address (none is stored); at most 20 rows
      const { rows } = await pool.query<{ id: string; label: string; role: string | null }>(
        "SELECT id, label, role FROM people WHERE ($1::text IS NULL OR label ILIKE '%' || replace(replace(replace($1, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%') ORDER BY label, id LIMIT 20",
        [q === undefined || q === "" ? null : q],
      );
      return { people: rows.map((r) => ({ id: r.id, label: r.label, role: r.role ?? null })) };
    },
  });
}
