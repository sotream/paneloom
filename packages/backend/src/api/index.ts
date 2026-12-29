import { readFileSync } from "node:fs";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ApiDeps } from "./context.js";
import { addressKey, clientAddress, proxyWarning } from "../limits/address.js";
import { authenticate, csrfOk, deadSessionCookie, presentsCredential } from "../auth/index.js";
import { requiredRole, rank } from "../auth/roles.js";
import { tokenRoutes } from "./tokens.js";
import { csvReplaceRoutes } from "./csv-replace.js";
import { csvRoute, sourceRoutes, type Handler, type Route } from "./sources.js";
import { dashboardRoutes } from "./dashboards.js";
import { exportRoutes } from "./export.js";
import { chatRoutes } from "./chat.js";
import { findingRoutes } from "./findings.js";
import { rowFindingRoutes } from "./row-findings.js";
import { rowRuleRoutes } from "./row-rules.js";
import { generateRoutes } from "./generate.js";
import { openapi } from "./openapi.js";
import { runRoutes } from "./runs.js";
import { alertRoutes } from "./alerts.js";
import { reportRoutes } from "./reports.js";
import { grantRoutes } from "./grants-routes.js";
import { valueRuleRoutes } from "./value-rules.js";
import { webhookRoutes } from "./webhooks.js";

export const packageVersion = (): string =>
  (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version?: string }).version ?? "0.0.0";

declare module "fastify" {
  interface FastifyContextConfig {
    /** Set on the 405 answer for a method a url does not serve: it is no route of the API and needs no role. */
    methodStub?: boolean;
  }
}

/** "Run now" and "test send": one window per actor for all of them, taken before the body is read. */
const JOB_ACTIONS = new Set([
  "/api/v1/alerts/:id/run", "/api/v1/alerts/:id/test", "/api/v1/reports/:id/run", "/api/v1/reports/:id/test", "/api/v1/webhooks/:id/test",
]);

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
      if (r.config?.methodStub) return;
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

    const sourceUrl = (req: FastifyRequest): string | undefined => (req.method === "POST" ? req.routeOptions.url : undefined);

    // Authentication and throttling run before the body is read or any route logic.
    const proxyWarned = proxyWarning(log, limits);
    api.addHook("onRequest", async (req, reply) => {
      proxyWarned(req.socket.remoteAddress ?? "", headerOf(req, "x-forwarded-for"));
      // IPv6 is counted by its /64
      const address = addressKey(clientAddress(req.socket.remoteAddress ?? "", headerOf(req, "x-forwarded-for"), limits.trust));
      // an address over the failure limit is refused BEFORE any credential is compared, so it cannot keep guessing; only a request
      // that presents a credential is held back (a signed-out page load presents none) and only failed credentials count
      const failures = limits.authFailures;
      const presented = presentsCredential(req, deps.auth);
      if (failures && presented && failures.count(address) >= failures.limit) return refuse(reply, "auth_failures", failures, address, "unknown");
      const who = await authenticate(req, deps.auth);
      if (!who) {
        if (failures && presented) failures.add(address);
        // a cookie that is no longer valid is cleared, so the browser does not send it (and count a failure) on every reload
        const dead = deadSessionCookie(req, deps.auth);
        if (dead) reply.header("set-cookie", dead);
        return reply.code(401).header("www-authenticate", "Bearer").send({ error: "unauthorized" });
      }
      req.actor = who;
      // signed in, but no group maps to a role and there is no default: nothing is allowed
      if (who.role === "none") return reply.code(403).send({ error: "no_access", actor: { label: who.label }, ...(who.session ? { csrf: who.session.csrf } : {}) }); // the label is the public one (cut at "@"), for the No access screen; a cookie session gets its CSRF value to sign out
      const actor = who.id;
      if (limits.requests && !limits.requests.take(actor)) return refuse(reply, "requests", limits.requests, actor, actor);
      if (limits.model && isModelCall(req) && !limits.model.take(actor)) return refuse(reply, "model", limits.model, actor, actor);
      if (!csrfOk(req, who, deps.auth)) return reply.code(403).send({ error: "csrf" });
      if (req.routeOptions.config.methodStub) return; // the handler answers 405
      if (rank(who.role) < rank(requiredRole(req.method, req.routeOptions.url ?? ""))) return reply.code(403).send({ error: "forbidden" });
      // exports have their own window, checked before the body is read (a refused call spends no slot, budget unit or audit row)
      const url = sourceUrl(req);
      if (limits.export && url === "/api/v1/dashboards/:id/widgets/:widgetId/export" && !limits.export.take(actor)) return refuse(reply, "export", limits.export, actor, actor);
      // run now and test send share one window per actor (a refused call spends no slot, budget unit, send unit or audit row)
      if (limits.jobActions && url && JOB_ACTIONS.has(url) && !limits.jobActions.take(actor)) return refuse(reply, "job_action", limits.jobActions, actor, actor);
      // both open a connection to a host the caller names; only a test also counts in the window that all actors share, taken after the actor's own
      // (a request the actor's window refuses spends none of it, and registering a source is never held up by a flood of probes)
      if (limits.sourceTest && (url === "/api/v1/sources/test" || url === "/api/v1/sources") && !limits.sourceTest.take(actor)) return refuse(reply, "source_test", limits.sourceTest, actor, actor);
      if (limits.sourceTestGlobal && url === "/api/v1/sources/test" && !limits.sourceTestGlobal.take("all")) return refuse(reply, "source_test_global", limits.sourceTestGlobal, "all", actor);
    });

    const route: Route = (path, handlers) => {
      const allowed = Object.keys(handlers);
      for (const method of METHODS) {
        const h: Handler | undefined = (handlers as Record<string, Handler | undefined>)[method];
        api.route({
          method,
          url: path,
          ...(h ? {} : { config: { methodStub: true } }),
          handler:
            h ??
            (async (_req, reply) => reply.code(405).header("allow", allowed.join(", ")).send({ error: "method_not_allowed" })),
        });
      }
    };

    route("/api/v1/session", {
      GET: async (req) => {
        const a = req.actor!;
        return { ok: true, version, actor: { kind: a.kind, role: a.role, label: a.label }, expiresAt: a.expiresAt ?? null, ...(a.session ? { csrf: a.session.csrf } : {}) };
      },
    });
    tokenRoutes(api, deps, route);
    sourceRoutes(api, deps, route);
    valueRuleRoutes(api, deps, route);
    dashboardRoutes(api, deps, route);
    grantRoutes(api, deps, route);
    exportRoutes(api, deps, route);
    generateRoutes(api, deps, route);
    chatRoutes(api, deps, route);
    findingRoutes(api, deps, route);
    rowRuleRoutes(api, deps, route);
    rowFindingRoutes(api, deps, route);
    runRoutes(api, deps, route);
    webhookRoutes(api, deps, route);
    alertRoutes(api, deps, route);
    reportRoutes(api, deps, route);
    // /sources/csv takes the raw body, so it has its own encapsulated plugin; other methods answer 405.
    csvRoute(api, deps);
    csvReplaceRoutes(api, deps);
  });
  return registered;
}
