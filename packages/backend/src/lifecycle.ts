import { keyId } from "./crypto.js";
import net from "node:net";
import { buildApp, createState } from "./app.js";
import type { Config, JobsConfig } from "./config.js";
import { createProviderFromConfig } from "@paneloom/model";
import { createAdapterRegistry } from "@paneloom/data";
import { packageVersion } from "./api/index.js";
import { createReadinessCheck, withTransitionLog } from "./health.js";
import { OidcRuntime } from "./auth/oidc.js";
import { pgSessionStore } from "./auth/sessions.js";
import { TokenSessions } from "./auth/token-session.js";
import { SourcePools } from "./api/pools.js";
import { insertAudit } from "./api/access.js";
import { createLeaseStore, newReplicaId } from "./jobs/lease.js";
import { DeliveryWorker } from "./jobs/deliver.js";
import { createJobHandlers } from "./jobs/handlers.js";
import { Runner, type JobHandlers } from "./jobs/runner.js";
import { createLimits } from "./limits/index.js";
import { createLogger, redact, type Log } from "./logger.js";
import { Metrics, metricsServer } from "./metrics.js";
import { classify } from "./notify/address.js";
import { defaultMigrationsDir, loadMigrations, migrate } from "./store/migrate.js";
import { createPool } from "./store/pool.js";

const RETRY_MS = 3000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function installFatalHandlers(log: Log): void {
  const fatal = (err: unknown) => {
    log.fatal({ err: err instanceof Error ? { name: err.name } : { value: "non-error" } }, "fatal error");
    process.exit(1);
  };
  process.on("uncaughtException", fatal);
  process.on("unhandledRejection", fatal);
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** One startup warning when token mode (no roles) is reachable at a non-loopback PUBLIC_URL. */
export function warnTokenMode(config: Pick<Config, "authMode" | "publicUrl">, log: Pick<Log, "warn">): void {
  if (config.authMode !== "token" || !config.publicUrl) return;
  if (LOOPBACK.has(new URL(config.publicUrl).hostname.toLowerCase())) return;
  log.warn("Token mode has no roles: anyone with the token is an admin. Use AUTH_MODE=oidc for people.");
}

/** One startup warning each when mail can go in clear (`SMTP_TLS=none`) or to any address (`SMTP_ALLOWED_DOMAINS` empty). */
export function warnMail(jobs: Pick<JobsConfig, "smtp">, log: Pick<Log, "warn">): void {
  if (!jobs.smtp) return;
  if (jobs.smtp.tls === "none") log.warn("SMTP_TLS=none: mail, and the SMTP password when one is set, can cross the network in clear text. Use starttls or tls unless the relay is on a trusted network.");
  if (jobs.smtp.allowedDomains.length === 0) log.warn("SMTP_ALLOWED_DOMAINS is empty: any address may receive mail from an alert or a report.");
}

/**
 * Runs the service until a signal arrives. Resolves never; exits the process.
 * `handlers` fill the scheduler by job kind (a kind with none is never claimed); the default is the alert and report handlers (a test passes fakes).
 */
export async function serve(config: Config, handlers?: JobHandlers): Promise<void> {
  const log = createLogger(config.logLevel);
  installFatalHandlers(log);
  const secret = (s: string) => redact(s, config.databaseUrl);

  const migrationsDir = defaultMigrationsDir();
  const shipped = loadMigrations(migrationsDir).map((m) => m.version);
  const pool = createPool(config.databaseUrl);
  pool.on("error", (err) => log.warn({ reason: secret(err.message) },"store connection error"));

  log.info({ keyId: keyId(config.secretKey), ...(config.secretKeyPrevious ? { previousKeyId: keyId(config.secretKeyPrevious) } : {}) }, "secret key ids");

  const state = createState();
  const readiness = withTransitionLog(createReadinessCheck(pool, shipped), log);
  const provider = createProviderFromConfig(config.model);
  const version = packageVersion();
  const metrics = new Metrics(version);
  let oidc: OidcRuntime | undefined;
  if (config.oidc) {
    try {
      oidc = await OidcRuntime.discover(config.oidc, config.secretKey, pgSessionStore(pool));
    } catch (err) {
      process.stderr.write(`paneloom: invalid configuration\n  OIDC_ISSUER: discovery failed (${(err as Error).message})\n`);
      process.exit(1);
    }
    log.info({ issuer: config.oidc.issuer }, "oidc sign-in enabled");
    if (config.authToken !== "") log.warn("the static AUTH_TOKEN stays enabled as an admin credential");
  }
  warnTokenMode(config, log);
  warnMail(config.jobs, log);
  const tokens = config.authMode === "token" ? new TokenSessions({ publicUrl: config.publicUrl, sessionTtl: config.sessionTtl, staticToken: config.authToken }, config.secretKey, pgSessionStore(pool), pool) : undefined;
  const auth = { mode: config.authMode, staticToken: config.authToken, oidc, tokens, publicUrl: config.publicUrl, pool };
  const pools = new SourcePools();
  const api = { pool, config, log, provider, adapter: createAdapterRegistry(), pools, version, limits: createLimits(config, pool, log), metrics, auth };
  // HSTS only when the public address (`PUBLIC_URL`) is https
  const hsts = config.publicUrl?.startsWith("https://") === true;
  const app = buildApp({ log, readiness, state, api, metrics, hsts, ...(config.publicUrl ? { publicHost: new URL(config.publicUrl).host } : {}), ...(config.staticDir ? { staticDir: config.staticDir } : {}) });
  // the lease outlives a source query (QUERY_TIMEOUT) and its grace by 40 s; a fire's heartbeat extends it every third of its length
  const leaseMs = config.queryTimeoutMs + 60_000;
  const replicaId = newReplicaId();
  // running fires and sends count with the requests that decide when the process may exit
  const inflight = { begin: () => void state.inflight++, end: () => { state.inflight--; state.onIdle?.(); } };
  const jobHandlers = handlers ?? createJobHandlers(api);
  const runner = new Runner({
    store: createLeaseStore(pool, leaseMs), handlers: jobHandlers, replicaId, concurrency: config.jobs.scheduler.concurrency, graceMinutes: config.jobs.misfireGraceMinutes,
    heartbeatMs: leaseMs / 3, metrics, log,
    inflight,
    onPaused: (job, reason) => insertAudit(pool, {
      kind: "job", status: "ok", durationMs: 0, sourceId: null, dashboardId: job.row.dashboardId,
      text: reason === "access_lost" ? `Paused job ${job.kind}: access_lost` : `Paused ${job.kind} ${job.id}: enabled (${reason})`, actor: { id: `job:${job.id}`, kind: "job", role: "viewer", label: "scheduler" },
    }),
  });
  const worker = new DeliveryWorker({ api, owner: replicaId, jobs: config.jobs, ...(config.publicUrl ? { publicUrl: config.publicUrl } : {}) }, { inflight });
  const metricsListener = config.metricsPort ? metricsServer(metrics, pool) : undefined;

  try {
    // Listen on the raw server: app.listen() adds its own "Server listening at" log lines, and the only
    // line this service writes for it is `listening` below.
    await app.ready();
    await new Promise<void>((resolve, reject) => {
      app.server.once("error", reject);
      app.server.listen({ host: config.host, port: config.port }, () => {
        app.server.off("error", reject);
        resolve();
      });
    });
  } catch (err) {
    log.fatal({ err: { name: (err as Error).name, code: (err as { code?: string }).code } }, "cannot listen");
    process.exit(1);
  }
  log.info({ host: config.host, port: config.port }, "listening");
  if (metricsListener && config.metricsPort) {
    await new Promise<void>((resolve) => {
      metricsListener.once("error", (err) => {
        log.fatal({ err: { name: err.name, code: (err as { code?: string }).code } }, "cannot listen on the metrics port");
        process.exit(1);
      });
      metricsListener.listen({ host: config.metricsHost, port: config.metricsPort }, resolve);
    });
    log.info({ port: config.metricsPort }, "metrics listening");
    if (classify(config.metricsHost) !== "loopback") log.warn("metrics listener is not on loopback; keep METRICS_PORT inside your network");
  }

  // Start-up in the background: connect, optionally migrate, then mark started.
  void (async () => {
    while (!state.shuttingDown) {
      try {
        await pool.query("SELECT 1");
        if (config.autoMigrate) {
          await migrate({ databaseUrl: config.databaseUrl, dir: migrationsDir, log });
        }
        state.started = true;
        log.info("started");
        if (config.jobs.scheduler.enabled) {
          runner.start();
          worker.start();
          log.info({ concurrency: config.jobs.scheduler.concurrency, kinds: Object.keys(jobHandlers) }, "scheduler started");
        }
        return;
      } catch (err) {
        log.error({ reason: secret((err as Error).message) },"start-up step failed, retrying");
        await sleep(RETRY_MS);
      }
    }
  })();

  let stopping = false;
  const server = app.server;
  const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    state.shuttingDown = true;
    log.info({ signal }, "shutdown started");
    // stops claiming now; fires get most of the timeout, the rest is aborted and released before the process gives up
    void runner.stop(config.shutdownTimeout * 800);
    void worker.stop(config.shutdownTimeout * 800);
    // Stop listening only; keep already open connections so they can still be answered.
    net.Server.prototype.close.call(server);
    metricsListener?.close();

    const timer = setTimeout(() => {
      log.error("shutdown timeout");
      server.closeAllConnections();
      process.exit(1);
    }, config.shutdownTimeout * 1000);
    timer.unref();

    // Only idle connections are closed. A connection that has been accepted but is still sending its
    // request is not idle and is left alone, so it gets answered. We finish once no connection is left.
    let finishing = false;
    const finish = () => {
      if (finishing || state.inflight > 0) return;
      server.closeIdleConnections();
      server.getConnections((_err, open) => {
        if (finishing || state.inflight > 0 || open > 0) return;
        finishing = true;
        void (async () => {
          await Promise.race([Promise.all([pools.closeAll(), pool.end()]).catch(() => {}), sleep(1000)]);
          log.info("shutdown complete");
          process.exit(0);
        })();
      });
    };
    state.onIdle = finish;
    setInterval(finish, 100);
    finish();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}
