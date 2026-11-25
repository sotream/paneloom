import type { GrantLimit, PrincipalKind } from "../types.js";

/**
 * The caption under a grant's name (access-screens, "Role captions"): why a level gives less than it says, from `limit`, else what the principal is.
 * `owner` is the owner's row, whose `role` limit with no level at all means "No access with their role".
 */
export function captionOf(row: { kind: PrincipalKind | "static"; limit?: GrantLimit; effectiveLevel?: string | null; owner?: boolean }): string | undefined {
  const { kind, limit } = row;
  if (limit === "role") return row.owner && row.effectiveLevel === null ? "No access with their role" : "Limited to view by their role";
  if (limit === "unknown_role") return "Role unknown until they sign in again";
  if (limit === "inactive") return kind === "token" ? "Revoked or expired token" : "Not signed in yet";
  if (kind === "group") return "Group";
  if (kind === "token") return "API token";
  return undefined;
}
