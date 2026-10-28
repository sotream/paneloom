import { readFileSync } from "node:fs";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { sameSecret } from "../crypto.js";
import type { ApiDeps } from "./context.js";
import { csvRoute, sourceRoutes, type Handler, type Route } from "./sources.js";
import { dashboardRoutes } from "./dashboards.js";
import { generateRoutes } from "./generate.js";
import { openapi } from "./openapi.js";
import { runRoutes } from "./runs.js";

export const packageVersion = (): string =>
  (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version?: string }).version ?? "0.0.0";

const METHODS = ["DELETE", "GET", "OPTIONS", "PATCH", "POST", "PUT"] as const;

function authorized(req: FastifyRequest, token: string): boolean {
  const h = req.headers.authorization;
  const m = typeof h === "string" ? /^bearer ([^\s]+)$/i.exec(h) : null;
  return m !== null && sameSecret(m[1]!, token);
}

/** Registers every `/api/v1` route. The token check runs on the request, before the body is read. */
export function registerApi(app: FastifyInstance, deps: ApiDeps): void {
  const version = deps.version;

  // The document is the one open API route.
  app.get("/api/v1/openapi.json", async () => openapi(version));
  app.route({
    method: ["DELETE", "OPTIONS", "PATCH", "POST", "PUT"],
    url: "/api/v1/openapi.json",
    handler: async (_req: FastifyRequest, reply: FastifyReply) => reply.code(405).header("allow", "GET").send({ error: "method_not_allowed" }),
  });

  void app.register(async (api) => {
    api.addHook("onRequest", async (req, reply) => {
      if (!authorized(req, deps.config.authToken)) {
        return reply.code(401).header("www-authenticate", "Bearer").send({ error: "unauthorized" });
      }
    });

    const route: Route = (path, handlers) => {
      const allowed = Object.keys(handlers);
      for (const method of METHODS) {
        const h: Handler | undefined = (handlers as Record<string, Handler | undefined>)[method];
        api.route({
          method,
          url: path,
          handler:
            h ??
            (async (_req, reply) => reply.code(405).header("allow", allowed.join(", ")).send({ error: "method_not_allowed" })),
        });
      }
    };

    route("/api/v1/session", { GET: async () => ({ ok: true, version }) });
    sourceRoutes(api, deps, route);
    dashboardRoutes(api, deps, route);
    generateRoutes(api, deps, route);
    runRoutes(api, deps, route);
    // /sources/csv takes the raw body, so it has its own encapsulated plugin; other methods answer 405.
    csvRoute(api, deps);
  });
}
