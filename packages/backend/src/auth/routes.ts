import type { FastifyInstance } from "fastify";
import type { ApiDeps } from "../api/context.js";
import { getSettings } from "../api/store.js";
import { upsertPerson } from "./people.js";

/** `/auth/config` is open in both modes; the sign-in flow exists only in `oidc` mode. */
export function registerAuthRoutes(app: FastifyInstance, deps: ApiDeps): void {
  const oidc = deps.auth.oidc;
  app.get("/auth/config", async () => (oidc ? { mode: "oidc", providerName: oidc.config.providerName } : { mode: "token" }));
  app.route({ method: ["DELETE", "PATCH", "POST", "PUT"], url: "/auth/config", handler: async (_req, reply) => reply.code(405).header("allow", "GET").send({ error: "method_not_allowed" }) });
  deps.auth.tokens?.register(app, deps);
  oidc?.register(app, deps.log, (id, label, role, groups) => upsertPerson(deps.pool, id, label, role, groups), async () => (await getSettings(deps.pool)).rpLogout, deps);
}
