import { randomUUID } from "node:crypto";
import Fastify, { LogController, type FastifyBaseLogger, type FastifyReply } from "fastify";
import { readinessBody, type ReadinessCheck } from "./health.js";
import { registerApi } from "./api/index.js";
import { registerAuthRoutes } from "./auth/routes.js";
import { registerStatic } from "./static.js";
import type { ApiDeps } from "./api/context.js";
import { ApiError, SecretError } from "./api/util.js";
import type { Metrics } from "./metrics.js";
import type { Actor } from "./auth/roles.js";
import { formatTraceparent, newSpanId, newTraceId, parseTraceparent } from "./trace.js";
import type { Log } from "./logger.js";

export interface AppState {
  started: boolean;
  shuttingDown: boolean;
  inflight: number;
  /** Called whenever a request finishes; lifecycle uses it to finish a pending shutdown. */
  onIdle?: () => void;
}

declare module "fastify" {
  interface FastifyRequest {
    /** W3C trace id of the request: the caller's when its `traceparent` is valid, else a new one. */
    traceId: string;
    traceFlags: string;
    /** Who made the request; set once the API has authenticated it. */
    actor: Actor | null;
  }
}

export const createState = (): AppState => ({ started: false, shuttingDown: false, inflight: 0 });

const PROBES = ["/livez", "/readyz", "/startupz"];
/** What a JSON answer needs: it is never a page, so nothing may load or frame it. The app page sets its own, in `static.ts`. */
const JSON_CSP = "default-src 'none'; frame-ancestors 'none'";
const HSTS = "max-age=31536000";
const pathOf = (url: string): string => url.split("?")[0] ?? url;

/**
 * Whether the `Host` header names this service: a loopback name (any port), or the host of PUBLIC_URL (`publicHost`, as in
 * `new URL(publicUrl).host`). DNS rebinding sends the attacker's own name, so it never matches.
 */
export function hostAllowed(header: string | undefined, publicHost?: string): boolean {
  const h = header?.toLowerCase();
  if (!h) return false;
  if (publicHost !== undefined && h === publicHost.toLowerCase()) return true;
  const name = h.startsWith("[") ? h.slice(0, h.indexOf("]") + 1) : (h.split(":")[0] ?? "");
  return name === "localhost" || name === "127.0.0.1" || name === "[::1]";
}

export function buildApp(opts: { log: Log; readiness: ReadinessCheck; state: AppState; api?: ApiDeps; staticDir?: string; metrics?: Metrics; publicHost?: string; hsts?: boolean }) {
  const { log, readiness, state } = opts;
  /** On every answer: no sniffing, and when the public address is https, HSTS (a browser ignores it over plain http). */
  const baseHeaders = (reply: FastifyReply) => {
    reply.header("x-content-type-options", "nosniff");
    if (opts.hsts) reply.header("strict-transport-security", HSTS);
  };
  const app = Fastify({
    loggerInstance: log as unknown as FastifyBaseLogger,
    logController: new LogController({ disableRequestLogging: true }),
    return503OnClosing: false,
    // Node answers 400 to a request without Host before any hook runs; the Host hook answers 421 (probes: 200)
    http: { requireHostHeader: false },
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    // Raised before the hooks run (malformed URL and similar): add what the hooks would have added.
    frameworkErrors: (_err, req, reply) => {
      const res = reply as unknown as FastifyReply;
      const path = pathOf(req.url ?? "");
      baseHeaders(res);
      void res
        .code(400)
        .header("x-request-id", req.id)
        .header("cache-control", "no-store")
        .header("content-security-policy", JSON_CSP)
        .send({ error: "bad_request" });
      log.info(
        { reqId: req.id, method: req.method, path, statusCode: 400, durationMs: 0 },
        "request completed",
      );
    },
  });

  // the API speaks JSON only: no text/plain body parser (415 instead)
  app.removeContentTypeParser("text/plain");

  app.decorateRequest("traceId", "");
  app.decorateRequest("traceFlags", "");
  app.decorateRequest("actor", null);

  app.addHook("onRequest", (req, reply, done) => {
    const incoming = parseTraceparent(req.headers["traceparent"]);
    req.traceId = incoming?.traceId ?? newTraceId();
    req.traceFlags = incoming?.flags ?? "01";
    reply.header("traceparent", formatTraceparent(req.traceId, newSpanId(), req.traceFlags));
    req.log = req.log.child({ traceId: req.traceId });
    state.inflight++;
    let counted = true;
    reply.raw.once("close", () => {
      if (!counted) return;
      counted = false;
      state.inflight--;
      state.onIdle?.();
    });
    reply.header("x-request-id", req.id);
    reply.header("cache-control", "no-store");
    baseHeaders(reply);
    // 421 for a Host that is not ours; the probes are exempt (the orchestrator calls a pod by its IP)
    if (!PROBES.includes(pathOf(req.url)) && !hostAllowed(req.headers.host, opts.publicHost)) {
      void reply.code(421).send({ error: "misdirected_request" });
      return;
    }
    done();
  });

  app.addHook("onSend", (_req, reply, payload, done) => {
    if (state.shuttingDown) reply.header("connection", "close");
    if (String(reply.getHeader("content-type") ?? "").startsWith("application/json")) reply.header("content-security-policy", JSON_CSP);
    done(null, payload);
  });

  app.addHook("onResponse", (req, reply, done) => {
    const path = pathOf(req.url);
    const statusCode = reply.statusCode;
    const level = PROBES.includes(path) ? "debug" : statusCode >= 500 ? "error" : "info";
    log[level](
      {
        reqId: req.id,
        traceId: req.traceId,
        method: req.method,
        path,
        statusCode,
        durationMs: Math.round(reply.elapsedTime * 1000) / 1000,
      },
      "request completed",
    );
    opts.metrics?.http(req.method, req.routeOptions?.url ?? "unmatched", statusCode, reply.elapsedTime / 1000);
    done();
  });

  const methodNotAllowed = async (_req: unknown, reply: FastifyReply) =>
    reply.code(405).header("allow", "GET, HEAD").send({ error: "method_not_allowed" });
  for (const url of PROBES) {
    app.route({
      method: ["DELETE", "OPTIONS", "PATCH", "POST", "PUT"],
      url,
      handler: methodNotAllowed,
    });
  }

  app.get("/livez", async () => ({ status: "ok" }));

  app.get("/startupz", async (_req, reply) =>
    state.started
      ? { status: "started" }
      : reply.code(503).send({ status: "starting" }),
  );

  app.get("/readyz", async (_req, reply) => {
    if (state.shuttingDown) return reply.code(503).send({ status: "shutting_down" });
    const { status, body } = readinessBody(await readiness());
    return reply.code(status).send(body);
  });

  const routes = opts.api ? registerApi(app, opts.api) : [];
  if (opts.api) registerAuthRoutes(app, opts.api);
  if (opts.staticDir) registerStatic(app, opts.staticDir);

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: "not_found" }));

  app.setErrorHandler((err: Error, req, reply) => {
    if (err instanceof ApiError) {
      // a refusal for access (a 404 of a lookup, a 403 by level): counted and logged with the actor and the route template, never the id asked for, and it writes no audit row
      const resource = err.code === "dashboard_not_found" ? "dashboard" : err.code === "source_not_found" ? "source" : err.code === "grant_not_found" || err.code === "forbidden" ? (req.routeOptions.url ?? "").startsWith("/api/v1/sources") ? "source" : (req.routeOptions.url ?? "").startsWith("/api/v1/dashboards") ? "dashboard" : undefined : undefined;
      if (resource && opts.api && (err.status === 404 || err.status === 403)) {
        opts.api.metrics.accessDenied(resource, req.method === "GET" || req.method === "HEAD" ? "read" : "write");
        req.log.info({ actor: req.actor?.id, route: req.routeOptions.url, status: err.status }, "access refused");
      }
      const { message } = err;
      for (const [k, v] of Object.entries(err.headers)) reply.header(k, v);
      return reply.code(err.status).send({ error: err.code, ...(message !== err.code ? { message } : {}), ...err.extra });
    }
    if (err instanceof SecretError) {
      req.log.error({ reqId: req.id, sourceId: err.sourceId }, "secret_decrypt_failed");
      return reply.code(500).send({ error: "internal_error" });
    }
    const code = (err as { statusCode?: number }).statusCode;
    if (code !== undefined && code >= 400 && code < 500) {
      if (!pathOf(req.url).startsWith("/api/")) return reply.code(code).send({ error: "bad_request" });
      if (code === 413) return reply.code(413).send({ error: "payload_too_large" });
      if (code === 415) return reply.code(415).send({ error: "unsupported_media_type" });
      return reply.code(400).send({ error: "invalid_request" });
    }
    req.log.error({ reqId: req.id, err: { name: err.name } }, "unhandled error");
    return reply.code(500).send({ error: "internal_error" });
  });

  return Object.assign(app, { apiRoutes: routes });
}
