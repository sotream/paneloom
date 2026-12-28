export const ROLES = ["viewer", "editor", "admin"] as const;
export type Role = (typeof ROLES)[number];
/** What a signed-in account can hold: a role, or `none` (no group mapped and no default): the API answers 403 `no_access` to everything. */
export type AccessRole = Role | "none";
export const rank = (r: AccessRole): number => ROLES.indexOf(r as Role);
export const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as readonly string[]).includes(v);

/** Who made a request. `id` is the static token, a token id, or a hash of issuer and subject. */
export interface Actor {
  id: string;
  kind: "static" | "token" | "user" | "job";
  role: AccessRole;
  label: string;
  /** The groups of a person of the identity provider (capped, sorted, deduplicated); unset for tokens and the static token. */
  groups?: string[];
  /** Set for cookie sessions: the CSRF value the browser must send back. */
  session?: { csrf: string };
  /** Set for bearer API tokens (null: never) and bearer JWTs (their `exp`): a token minted by this actor cannot outlive it. Cookie sessions and the static token leave it unset, uncapped on purpose. */
  expiresAt?: Date | null;
}

export const STATIC_ACTOR: Actor = { id: "static", kind: "static", role: "admin", label: "static token" };

const V: Role = "viewer";
const E: Role = "editor";
const A: Role = "admin";

/** The minimum role to ask for sample values with `GET /sources/:id/schema?samples=n` (n above 0). */
export const SAMPLES_ROLE: Role = E;

/**
 * The routes of alerts, reports and webhook destinations (change alerts-and-reports), merged into `PERMISSIONS` below.
 */
export const JOB_PERMISSIONS: Record<string, Role> = {
  "GET /api/v1/alerts": E,
  "POST /api/v1/alerts": E,
  "GET /api/v1/alerts/:id": E,
  "PATCH /api/v1/alerts/:id": E,
  "DELETE /api/v1/alerts/:id": E,
  "POST /api/v1/alerts/:id/run": E,
  "POST /api/v1/alerts/:id/test": E,
  "GET /api/v1/alerts/:id/runs": E,
  "GET /api/v1/reports": E,
  "POST /api/v1/reports": E,
  "GET /api/v1/reports/:id": E,
  "PATCH /api/v1/reports/:id": E,
  "DELETE /api/v1/reports/:id": E,
  "POST /api/v1/reports/:id/run": E,
  "POST /api/v1/reports/:id/test": E,
  "GET /api/v1/reports/:id/runs": E,
  "GET /api/v1/webhooks": E,
  "GET /api/v1/webhooks/:id": E,
  "POST /api/v1/webhooks": A,
  "PATCH /api/v1/webhooks/:id": A,
  "DELETE /api/v1/webhooks/:id": A,
  "POST /api/v1/webhooks/:id/rotate": A,
  "POST /api/v1/webhooks/:id/test": A,
};

/** The minimum role of every route and method. A pair that is missing here needs admin; a test keeps this complete. */
export const PERMISSIONS: Record<string, Role> = {
  "GET /api/v1/session": V,
  "GET /api/v1/sources": V,
  "GET /api/v1/sources/:id": V,
  "GET /api/v1/sources/:id/schema": V,
  // the spellings of a rule are on a widget's popover, so a viewer reads them; changing a rule needs an editor
  "GET /api/v1/sources/:id/value-rules": V,
  "PATCH /api/v1/sources/:id/value-rules/:ruleId": E,
  "DELETE /api/v1/sources/:id/value-rules/:ruleId": E,
  "GET /api/v1/sources/:id/value-rules/:ruleId/merge-options": E,
  "POST /api/v1/sources/:id/value-rules/:ruleId/merge": E,
  "POST /api/v1/sources/:id/value-rules/:ruleId/unmerge": E,
  "GET /api/v1/settings": V,
  "GET /api/v1/dashboards": V,
  "GET /api/v1/dashboards/:id": V,
  "GET /api/v1/dashboards/:id/chat": V,
  "GET /api/v1/sources/:id/row-rules": V,
  "DELETE /api/v1/sources/:id/row-rules/:ruleId": E,
  "GET /api/v1/sources/:id/suggestions": V,
  "GET /api/v1/dashboards/:id/versions": V,
  "GET /api/v1/dashboards/:id/versions/:version": V,
  "POST /api/v1/dashboards/:id/widgets/:widgetId/run": V,
  "GET /api/v1/dashboards/:id/widgets/:widgetId/choices": V,
  "POST /api/v1/dashboards/:id/widgets/:widgetId/copy": V,
  // a viewer already gets these rows from the run route (same query, cap, hidden-column refusal, slots and budget); an export that returns more must raise this to editor
  "POST /api/v1/dashboards/:id/widgets/:widgetId/export": V,
  "POST /api/v1/dashboards": E,
  "PUT /api/v1/dashboards/:id": E,
  "PUT /api/v1/dashboards/:id/layout": E,
  "DELETE /api/v1/dashboards/:id": E,
  "GET /api/v1/dashboards/:id/job-counts": E,
  "POST /api/v1/dashboards/:id/revert": E,
  "POST /api/v1/dashboards/:id/source": E,
  "POST /api/v1/dashboards/:id/widgets/:widgetId/edit": E,
  "POST /api/v1/dashboards/:id/chat": E,
  "POST /api/v1/dashboards/:id/chat/finding": E,
  "POST /api/v1/dashboards/:id/chat/rows": E,
  "GET /api/v1/dashboards/:id/chat/rows/:messageId": E,
  "POST /api/v1/generate": E,
  // the grants of a dashboard need `manage` on it by the table of needs (grants.ts); a source's are admin only; the role is checked first
  "GET /api/v1/dashboards/:id/grants": E,
  "POST /api/v1/dashboards/:id/grants": E,
  "DELETE /api/v1/dashboards/:id/grants/:grantId": E,
  "PATCH /api/v1/dashboards/:id/access": E,
  "PATCH /api/v1/sources/:id/access": A,
  "GET /api/v1/sources/:id/grants": A,
  "POST /api/v1/sources/:id/grants": A,
  "DELETE /api/v1/sources/:id/grants/:grantId": A,
  "GET /api/v1/people": E,
  "POST /api/v1/sources": A,
  "POST /api/v1/sources/test": A,
  "POST /api/v1/sources/csv": A,
  "PUT /api/v1/sources/:id/csv": A,
  "POST /api/v1/sources/:id/csv/preview": A,
  "PATCH /api/v1/sources/:id": A,
  "DELETE /api/v1/sources/:id": A,
  "GET /api/v1/sources/:id/job-counts": A,
  "PUT /api/v1/settings": A,
  "GET /api/v1/runs": A,
  "GET /api/v1/tokens": A,
  "POST /api/v1/tokens": A,
  "DELETE /api/v1/tokens/:id": A,
  ...JOB_PERMISSIONS,
};


/**
 * The role a request needs: the row of the method and url, else admin (fail closed). The one request that needs no
 * role is a method the url does not serve; the router marks those 405 answers itself and skips this call for them.
 */
export function requiredRole(method: string, url: string): Role {
  // HEAD runs the GET handler, so it needs the GET role
  const key = `${method === "HEAD" ? "GET" : method} ${url}`;
  return PERMISSIONS[key] ?? A;
}
