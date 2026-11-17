import { readFileSync } from "node:fs";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ApiDeps } from "./context.js";
import { clientAddress } from "../limits/address.js";
import { authenticate, csrfOk } from "../auth/index.js";
import { requiredRole, rank } from "../auth/roles.js";
import { tokenRoutes } from "./tokens.js";
import { csvReplaceRoutes } from "./csv-replace.js";
import { csvRoute, sourceRoutes, type Handler, type Route } from "./sources.js";
import { dashboardRoutes } from "./dashboards.js";
import { chatRoutes } from "./chat.js";
import { generateRoutes } from "./generate.js";
import { openapi } from "./openapi.js";
import { runRoutes } from "./runs.js";

export const packageVersion = (): string =>
  (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version?: string }).version ?? "0.0.0";

const METHODS = ["DELETE", "GET", "OPTIONS", "PATCH", "POST", "PUT"] as const;

const headerOf = (req: FastifyRequest, name: string): string | undefined => {
  const v = req.headers[name];
  return typeof v === "string" ? v : undefined;
};

/** Registers every `/api/v1` route. The token check runs on the request, before the body is read. */
/** Registers the API and returns the `METHOD url` of every route it registered (filled once the app is ready). */
export function registerApi(app: FastifyInstance, deps: ApiDeps): string[] {
  const registered: string[] = [];
  const version = deps.version;

  // The document is the one open API route.
  app.get("/api/v1/openapi.json", async () => openapi(version));
  app.route({
    method: ["DELETE", "OPTIONS", "PATCH", "POST", "PUT"],
    url: "/api/v1/openapi.json",
    handler: async (_req: FastifyRequest, reply: FastifyReply) => reply.code(405).header("allow", "GET").send({ error: "method_not_allowed" }),
  });

  void app.register(async (api) => {
    api.addHook("onRoute", (r) => {
      for (const m of Array.isArray(r.method) ? r.method : [r.method]) registered.push(`${m} ${r.url}`);
    });
    const { limits, metrics, log } = deps;
    const refuse = (reply: FastifyReply, name: string, window: { retryAfter(key: string): number }, key: string, actor: string) => {
      metrics.rateLimited(name);
      log.warn({ limit: name, actor }, "rate limited");
      return reply.code(429).header("retry-after", String(window.retryAfter(key))).send({ error: "rate_limited" });
    };
    const isModelCall = (req: FastifyRequest): boolean =>
      req.method === "POST" && ["/api/v1/generate", "/api/v1/dashboards/:id/widgets/:widgetId/edit", "/api/v1/dashboards/:id/chat"].includes(req.routeOptions.url ?? "");

    // Throttling and authentication run before the body is read or any route logic.
    api.addHook("onRequest", async (req, reply) => {
      const address = clientAddress(req.socket.remoteAddress ?? "", headerOf(req, "x-forwarded-for"), limits.trust);
      const failures = limits.authFailures;
      if (failures && failures.count(address) >= failures.limit) return refuse(reply, "auth_failures", failures, address, "unknown");
      const who = await authenticate(req, deps.auth);
      if (!who) {
        failures?.add(address);
        return reply.code(401).header("www-authenticate", "Bearer").send({ error: "unauthorized" });
      }
      req.actor = who;
      const actor = who.id;
      if (limits.requests && !limits.requests.take(actor)) return refuse(reply, "requests", limits.requests, actor, actor);
      if (limits.model && isModelCall(req) && !limits.model.take(actor)) return refuse(reply, "model", limits.model, actor, actor);
      if (!csrfOk(req, who, deps.auth)) return reply.code(403).send({ error: "csrf" });
      const needed = requiredRole(req.method, req.routeOptions.url ?? "");
      if (needed !== undefined && rank(who.role) < rank(needed)) return reply.code(403).send({ error: "forbidden" });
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

    route("/api/v1/session", {
      GET: async (req) => {
        const a = req.actor!;
        return { ok: true, version, actor: { kind: a.kind, role: a.role, label: a.label }, ...(a.session ? { csrf: a.session.csrf } : {}) };
      },
    });
    tokenRoutes(api, deps, route);
    sourceRoutes(api, deps, route);
    dashboardRoutes(api, deps, route);
    generateRoutes(api, deps, route);
    chatRoutes(api, deps, route);
    runRoutes(api, deps, route);
    // /sources/csv takes the raw body, so it has its own encapsulated plugin; other methods answer 405.
    csvRoute(api, deps);
    csvReplaceRoutes(api, deps);
  });
  return registered;
}
