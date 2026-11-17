export const ROLES = ["viewer", "editor", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const rank = (r: Role): number => ROLES.indexOf(r);
export const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as readonly string[]).includes(v);

/** Who made a request. `id` is the static token, a token id, or a hash of issuer and subject. */
export interface Actor {
  id: string;
  kind: "static" | "token" | "user";
  role: Role;
  label: string;
  /** Set for cookie sessions: the CSRF value the browser must send back. */
  session?: { csrf: string };
  /** Set for bearer API tokens (null: never) and bearer JWTs (their `exp`): a token minted by this actor cannot outlive it. Cookie sessions and the static token leave it unset, uncapped on purpose. */
  expiresAt?: Date | null;
}

export const STATIC_ACTOR: Actor = { id: "static", kind: "static", role: "admin", label: "static token" };

const V: Role = "viewer";
const E: Role = "editor";
const A: Role = "admin";

/** The minimum role of every route. A route that is missing here is treated as admin-only; a test keeps this complete. */
export const PERMISSIONS: Record<string, Role> = {
  "GET /api/v1/session": V,
  "GET /api/v1/sources": V,
  "GET /api/v1/sources/:id": V,
  "GET /api/v1/sources/:id/schema": V,
  "GET /api/v1/settings": V,
  "GET /api/v1/dashboards": V,
  "GET /api/v1/dashboards/:id": V,
  "GET /api/v1/dashboards/:id/chat": V,
  "GET /api/v1/sources/:id/suggestions": V,
  "GET /api/v1/dashboards/:id/versions": V,
  "GET /api/v1/dashboards/:id/versions/:version": V,
  "POST /api/v1/dashboards/:id/widgets/:widgetId/run": V,
  "GET /api/v1/dashboards/:id/widgets/:widgetId/choices": V,
  "POST /api/v1/dashboards/:id/widgets/:widgetId/copy": V,
  "POST /api/v1/dashboards": E,
  "PUT /api/v1/dashboards/:id": E,
  "DELETE /api/v1/dashboards/:id": E,
  "POST /api/v1/dashboards/:id/revert": E,
  "POST /api/v1/dashboards/:id/widgets/:widgetId/edit": E,
  "POST /api/v1/dashboards/:id/chat": E,
  "POST /api/v1/generate": E,
  "POST /api/v1/sources": A,
  "POST /api/v1/sources/csv": A,
  "PATCH /api/v1/sources/:id": A,
  "DELETE /api/v1/sources/:id": A,
  "PUT /api/v1/settings": A,
  "GET /api/v1/runs": A,
  "GET /api/v1/tokens": A,
  "POST /api/v1/tokens": A,
  "DELETE /api/v1/tokens/:id": A,
};

/**
 * The role a request needs. `undefined` means the route exists for other methods only, so the handler
 * answers 405 and no role applies. An unknown route needs admin.
 */
export function requiredRole(method: string, url: string): Role | undefined {
  // HEAD runs the GET handler, so it needs the GET role
  const exact = PERMISSIONS[`${method === "HEAD" ? "GET" : method} ${url}`];
  if (exact !== undefined) return exact;
  const known = Object.keys(PERMISSIONS).some((k) => k.endsWith(` ${url}`));
  return known ? undefined : A;
}
