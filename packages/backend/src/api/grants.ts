/**
 * Access core of per-resource-access (design 3, 5, 6, 8, 12): the level arithmetic, the table of needs per route, the
 * `Authorized` brand and the SQL predicate builders. Everything here is pure: no query is run, nothing imports the
 * store. The predicates name the tables of migration 0017 (`dashboard_grants`, `source_grants`, `dashboards.access`,
 * `dashboards.owner_id`, `dashboards.owner_kind`, `sources.access`); the routes use them in a later slice.
 */
import { ROLES, type AccessRole } from "../auth/roles.js";

export const DASHBOARD_LEVELS = ["view", "edit", "manage"] as const;
export type DashboardLevel = (typeof DASHBOARD_LEVELS)[number];
/** The one level of a source. */
export type SourceLevel = "use";
export type Level = DashboardLevel | SourceLevel;

/** Who asks. Structural on purpose: `Actor` (auth/roles.ts) fits it, and so does the creator of a job. */
export interface Principal {
  id: string;
  kind: string;
  role: AccessRole | string;
  groups?: readonly string[];
}

export interface Grant {
  kind: "user" | "group" | "token";
  id: string;
  level: Level;
}

/** What `levelOf` needs to know of a resource. `ownerId` is for dashboards only; a source has no owner. */
export interface ResourceFacts {
  access: "open" | "restricted";
  ownerId?: string | null;
  /** `user | token | static`; an owner is matched by kind and id (ids of the kinds are not disjoint). NULL: no owner. */
  ownerKind?: string | null;
  grants: readonly Grant[];
}

const dashRank = (l: Level): number => (DASHBOARD_LEVELS as readonly string[]).indexOf(l);
const known = (p: Principal): boolean => p.kind === "static" || p.kind === "token" || p.kind === "user";
/** `none`, a missing role and any string that is not a role rank as no role at all. */
const roleOf = (p: Principal): "viewer" | "editor" | "admin" | null => ((ROLES as readonly string[]).includes(p.role) ? (p.role as "viewer" | "editor" | "admin") : null);
const sees = (p: Principal): boolean => p.kind === "static" || roleOf(p) === "admin";
/** The kind of grant row a principal matches by id; a `job` or unknown kind matches none. */
const grantKind = (p: Principal): "user" | "token" | null => (p.kind === "user" ? "user" : p.kind === "token" ? "token" : null);
/** Only a person has groups (design 11). */
const groupsOf = (p: Principal): readonly string[] => (p.kind === "user" ? (p.groups ?? []) : []);
const grantMatches = (p: Principal, g: Grant): boolean => (g.kind === "group" ? groupsOf(p).includes(g.id) : g.kind === grantKind(p) && g.id === p.id);

/**
 * The level a principal holds on a dashboard, or null for none. The role is the ceiling: a grant never creates a
 * capability the role lacks. Admin and the static token have `manage` on everything; an unknown kind (and the `job`
 * actor, which never passes by itself) fails closed.
 */
export function levelOf(p: Principal, d: ResourceFacts): DashboardLevel | null {
  if (!known(p)) return null;
  const role = roleOf(p);
  if (sees(p)) return "manage";
  if (role === null) return null;
  const editorUp = role === "editor";
  if (editorUp && d.ownerId != null && d.ownerKind === p.kind && d.ownerId === p.id) return "manage";
  const cap: DashboardLevel = editorUp ? "manage" : "view";
  let best: DashboardLevel | null = d.access === "open" ? (editorUp ? "edit" : "view") : null;
  for (const g of d.grants) {
    if (g.level === "use" || dashRank(g.level) < 0 || !grantMatches(p, g)) continue;
    const l: DashboardLevel = dashRank(g.level) > dashRank(cap) ? cap : g.level;
    if (best === null || dashRank(l) > dashRank(best)) best = l;
  }
  return best;
}

/** The level on a source: `use` on an open source for any role, else a grant of `use`; admin and static always. */
export function sourceLevelOf(p: Principal, s: ResourceFacts): SourceLevel | null {
  if (!known(p)) return null;
  if (sees(p)) return "use";
  if (roleOf(p) === null) return null;
  return s.access === "open" || s.grants.some((g) => g.level === "use" && grantMatches(p, g)) ? "use" : null;
}

/**
 * What one grant gives its principal after the role ceiling (`effectiveLevel` of the grant lists): the grant's level, capped by what the role may hold on
 * the resource, by the same arithmetic as a request. A group has no ceiling of its own. `p` is the grant's principal: a user with its stored role, or a
 * token with its current role (`none` or null when it gives nothing).
 */
export function effectiveLevelOf(resource: "dashboard" | "source", p: Principal, g: Grant): Level | null {
  if (g.kind === "group") return g.level;
  if (p.kind !== "user" && p.kind !== "token") return null;
  const kind = p.kind as "user" | "token";
  if (resource === "source") return sourceLevelOf(p, { access: "restricted", grants: [{ kind, id: p.id, level: "use" }] });
  // the ceiling is what the role may hold: a grant of `manage` is capped to it by `levelOf`
  const ceiling = levelOf(p, { access: "restricted", grants: [{ kind, id: p.id, level: "manage" }] });
  if (ceiling === null) return null;
  return meets(ceiling, g.level as DashboardLevel) ? (g.level as DashboardLevel) : ceiling;
}

export const meets = (have: DashboardLevel | null, need: DashboardLevel): boolean => have !== null && dashRank(have) >= dashRank(need);

/**
 * The creator of a job, live (design 8, corrections 2.1): the same arithmetic as a request, shared by the claim and
 * Test. `role` is what the caller read: the current `api_tokens.role` for a token, the stored `created_by_role` for a
 * person (NULL is no role, below `editor`), ignored for `static` (admin). A NULL kind and the kind `job` fail closed.
 */
export function creatorLevel(c: { id: string | null; kind: string | null; role: string | null; groups?: readonly string[] }, d: ResourceFacts): DashboardLevel | null {
  if (c.id === null || c.kind === null) return null;
  return levelOf({ id: c.id, kind: c.kind, role: c.kind === "static" ? "admin" : (c.role ?? "none"), groups: c.groups }, d);
}

/** A row that the access lookup returned. Only the lookup (store.ts) calls `authorize`. */
declare const authorizedBrand: unique symbol;
export type Authorized<T> = T & { readonly [authorizedBrand]: { readonly level: Level } };
/** A type-level brand: nothing is added to the row at runtime. */
export const authorize = <T>(row: T): Authorized<T> => row as Authorized<T>;

/**
 * A row loaded with no actor behind the lookup: the scheduler's loader, whose own check is the claim (design 8). Not `Authorized`: a route cannot
 * pass it where a person's level is needed, and `executeWidget` takes it only by name (`Runnable`).
 */
declare const jobLoadedBrand: unique symbol;
export type JobLoaded<T> = T & { readonly [jobLoadedBrand]: true };
export const jobLoaded = <T>(row: T): JobLoaded<T> => row as JobLoaded<T>;
/** What `executeWidget` accepts: a row a person was authorized on, or one the scheduler loaded after its claim check. */
export type Runnable<T> = Authorized<T> | JobLoaded<T>;

// ---------------------------------------------------------------------------------------------------------------
// The table of needs (design 12). Keys are those of PERMISSIONS (auth/roles.ts); a test keeps every `:id` route in it.

export type Need =
  /** The level on the dashboard of the route; `use` when the source grant is needed as well (design 4). */
  | { on: "dashboard"; level: DashboardLevel; use?: true }
  /** The level on the source of the route (`use`); admin-only routes still pass the lookup as admin. */
  | { on: "source"; level: SourceLevel }
  /** The job's dashboard, at `edit`. */
  | { on: "job"; level: "edit" }
  /** No resource of this change (API tokens, webhook destinations: global and admin-managed). */
  | { on: "none" };

const D = (level: DashboardLevel, use?: true): Need => (use ? { on: "dashboard", level, use } : { on: "dashboard", level });
const S: Need = { on: "source", level: "use" };
const J: Need = { on: "job", level: "edit" };
const N: Need = { on: "none" };

const P = "/api/v1";
export const NEEDS: Record<string, Need> = {
  [`GET ${P}/sources/:id`]: S,
  [`GET ${P}/sources/:id/schema`]: S,
  [`GET ${P}/sources/:id/suggestions`]: S,
  [`PUT ${P}/sources/:id/csv`]: S,
  [`POST ${P}/sources/:id/csv/preview`]: S,
  [`PATCH ${P}/sources/:id`]: S,
  [`DELETE ${P}/sources/:id`]: S,
  [`GET ${P}/sources/:id/job-counts`]: S,
  [`GET ${P}/sources/:id/value-rules`]: S,
  [`PATCH ${P}/sources/:id/value-rules/:ruleId`]: S,
  [`DELETE ${P}/sources/:id/value-rules/:ruleId`]: S,
  [`GET ${P}/sources/:id/value-rules/:ruleId/merge-options`]: S,
  [`POST ${P}/sources/:id/value-rules/:ruleId/merge`]: S,
  [`POST ${P}/sources/:id/value-rules/:ruleId/unmerge`]: S,
  [`GET ${P}/sources/:id/row-rules`]: S,
  [`DELETE ${P}/sources/:id/row-rules/:ruleId`]: S,
  [`GET ${P}/dashboards/:id`]: D("view"),
  [`GET ${P}/dashboards/:id/chat`]: D("view", true),
  [`GET ${P}/dashboards/:id/versions`]: D("view"),
  [`GET ${P}/dashboards/:id/versions/:version`]: D("view"),
  [`POST ${P}/dashboards/:id/widgets/:widgetId/run`]: D("view"),
  [`GET ${P}/dashboards/:id/widgets/:widgetId/choices`]: D("view"),
  [`POST ${P}/dashboards/:id/widgets/:widgetId/copy`]: D("view"),
  [`POST ${P}/dashboards/:id/widgets/:widgetId/export`]: D("view"),
  [`PUT ${P}/dashboards/:id`]: D("edit", true),
  // a move or a resize reads no source (widget-rows)
  [`PUT ${P}/dashboards/:id/layout`]: D("edit"),
  [`DELETE ${P}/dashboards/:id`]: D("edit"),
  [`GET ${P}/dashboards/:id/job-counts`]: D("edit"),
  [`POST ${P}/dashboards/:id/revert`]: D("edit"),
  [`POST ${P}/dashboards/:id/source`]: D("edit", true),
  [`POST ${P}/dashboards/:id/widgets/:widgetId/edit`]: D("edit", true),
  [`POST ${P}/dashboards/:id/chat`]: D("edit", true),
  // a pick on a finding stores rules of the source, so it needs use on it
  [`POST ${P}/dashboards/:id/chat/finding`]: D("edit", true),
  [`POST ${P}/dashboards/:id/chat/rows`]: D("edit", true),
  [`GET ${P}/dashboards/:id/chat/rows/:messageId`]: D("edit", true),
  // the routes this change adds (design 9, 17)
  [`GET ${P}/dashboards/:id/grants`]: D("manage"),
  [`POST ${P}/dashboards/:id/grants`]: D("manage"),
  [`DELETE ${P}/dashboards/:id/grants/:grantId`]: D("manage"),
  [`PATCH ${P}/dashboards/:id/access`]: D("manage"),
  [`GET ${P}/sources/:id/grants`]: S,
  [`POST ${P}/sources/:id/grants`]: S,
  [`DELETE ${P}/sources/:id/grants/:grantId`]: S,
  [`PATCH ${P}/sources/:id/access`]: S,
  [`GET ${P}/alerts/:id`]: J,
  [`PATCH ${P}/alerts/:id`]: J,
  [`DELETE ${P}/alerts/:id`]: J,
  [`POST ${P}/alerts/:id/run`]: J,
  [`POST ${P}/alerts/:id/test`]: J,
  [`GET ${P}/alerts/:id/runs`]: J,
  [`GET ${P}/reports/:id`]: J,
  [`PATCH ${P}/reports/:id`]: J,
  [`DELETE ${P}/reports/:id`]: J,
  [`POST ${P}/reports/:id/run`]: J,
  [`POST ${P}/reports/:id/test`]: J,
  [`GET ${P}/reports/:id/runs`]: J,
  [`GET ${P}/people`]: N,
  [`DELETE ${P}/tokens/:id`]: N,
  [`GET ${P}/webhooks/:id`]: N,
  [`PATCH ${P}/webhooks/:id`]: N,
  [`DELETE ${P}/webhooks/:id`]: N,
  [`POST ${P}/webhooks/:id/rotate`]: N,
  [`POST ${P}/webhooks/:id/test`]: N,
};

// ---------------------------------------------------------------------------------------------------------------
// SQL predicate builders. Each returns text and the parameters it uses, numbered from `from` (default 1), so a route
// concatenates them with its own. The alias is the one the route gives the table. Nothing is interpolated but the
// alias and a parameter number; every value is a parameter.

export interface Fragment {
  sql: string;
  params: unknown[];
}
/** The alias is the one thing interpolated into the text: the type narrows it, this is the runtime guard. */
function checkAlias(alias: string): void {
  if (!/^[a-z]{1,4}$/.test(alias)) throw new Error("bad SQL alias");
}
const FALSE: Fragment = { sql: "FALSE", params: [] };
const TRUE: Fragment = { sql: "TRUE", params: [] };

/** `principal` clause shared by both grant tables: the principal's own row or one of its groups. */
function principalSql(p: Principal, from: number): Fragment | null {
  const parts: string[] = [];
  const params: unknown[] = [];
  const gk = grantKind(p);
  if (gk) {
    parts.push(`(g.principal_kind = $${from + params.length} AND g.principal_id = $${from + params.length + 1})`);
    params.push(gk, p.id);
  }
  const groups = groupsOf(p);
  if (groups.length) {
    parts.push(`(g.principal_kind = 'group' AND g.principal_id = ANY($${from + params.length}::text[]))`);
    params.push([...groups]);
  }
  return parts.length ? { sql: `(${parts.join(" OR ")})`, params } : null;
}

/** Dashboards of `alias` that `p` holds at least `need` on (`view` for lists and lookups, `edit` for job lists). */
export function visibleDashboards(p: Principal, need: DashboardLevel = "view", alias: "d" | "jd" = "d", from = 1): Fragment {
  checkAlias(alias);
  if (!known(p)) return FALSE;
  if (sees(p)) return TRUE;
  const role = roleOf(p);
  if (role === null) return FALSE;
  const editorUp = role === "editor";
  const branches: string[] = [];
  const params: unknown[] = [];
  const at = () => from + params.length;
  // open: the role gives view (viewer) or edit (editor)
  if (dashRank(editorUp ? "edit" : "view") >= dashRank(need)) branches.push(`${alias}.access = 'open'`);
  if (editorUp) {
    branches.push(`(${alias}.owner_kind = $${at()} AND ${alias}.owner_id = $${at() + 1})`);
    params.push(p.kind, p.id);
  }
  // restricted: a grant at the need or above, and the role's cap must reach the need too
  if (dashRank(editorUp ? "manage" : "view") >= dashRank(need)) {
    const who = principalSql(p, at() + 1);
    if (who) {
      const levels = DASHBOARD_LEVELS.filter((l) => dashRank(l) >= dashRank(need));
      branches.push(`EXISTS (SELECT 1 FROM dashboard_grants g WHERE g.dashboard_id = ${alias}.id AND g.level = ANY($${at()}::text[]) AND ${who.sql})`);
      params.push(levels, ...who.params);
    }
  }
  // COALESCE: a NULL owner makes `owner_kind = $n` NULL, and NOT of NULL is NULL: the predicate is always exactly true or false, in a WHERE and in a select list
  return branches.length ? { sql: `COALESCE((${branches.join(" OR ")}), FALSE)`, params } : FALSE;
}

/** Sources of `alias` that `p` may use: open, or a `use` grant. */
export function visibleSources(p: Principal, alias: "s" = "s", from = 1): Fragment {
  checkAlias(alias);
  if (!known(p)) return FALSE;
  if (sees(p)) return TRUE;
  if (roleOf(p) === null) return FALSE;
  const who = principalSql(p, from);
  if (!who) return { sql: `COALESCE(${alias}.access = 'open', FALSE)`, params: [] };
  return { sql: `COALESCE((${alias}.access = 'open' OR EXISTS (SELECT 1 FROM source_grants g WHERE g.source_id = ${alias}.id AND g.level = 'use' AND ${who.sql})), FALSE)`, params: who.params };
}

/** Jobs of `alias` whose dashboard `p` holds `edit` on (design 8, 12; a `view` holder sees none). */
export function visibleJobs(p: Principal, alias: "j" = "j", from = 1): Fragment {
  checkAlias(alias);
  const d = visibleDashboards(p, "edit", "jd", from);
  if (d === FALSE) return FALSE;
  if (d === TRUE) return TRUE;
  return { sql: `EXISTS (SELECT 1 FROM dashboards jd WHERE jd.id = ${alias}.dashboard_id AND ${d.sql})`, params: d.params };
}
