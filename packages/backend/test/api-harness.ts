import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { startFakeOllama, type FakeOllama, type FakeReply } from "@paneloom/model/testing";
import { DATABASE_URL, freePort, resetDatabase, spawnCli, waitReady, withClient, type Proc } from "./helpers.js";

export const TOKEN = "integration-token-0123456789abcdef";
export const KEY = "0123456789abcdef".repeat(4);
export const fixture = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, `../../catalog/fixtures/${name}`), "utf8"));
export const D = fixture("v2/crm-overview.json") as { title: string; widgets: { id: string }[] };
/** The same dashboard as a version 1 document, as an older release stored it. */
export const D_V1 = fixture("v1/crm-overview.json") as { version: number; title: string; widgets: { id: string }[] };

const url = (user: string, password: string, db: string): string => {
  const u = new URL(DATABASE_URL);
  u.username = user;
  u.password = password;
  u.pathname = `/${db}`;
  // the source database is plain on the CI network (a service name, not `localhost`): the mode is not left to the default of a remote host
  u.searchParams.set("sslmode", "disable");
  return u.toString();
};
export const SRC_URL = url("pa_reader", "reader-test-only", "pa_src");
/** A role that can change data in the source (INSERT on one table) and the superuser of the test server (audit L4). */
export const WRITER_SRC_URL = url("pa_writer", "writer-src-test-only", "pa_src");
export const SUPER_SRC_URL = (() => {
  const u = new URL(DATABASE_URL);
  u.pathname = "/pa_src";
  u.searchParams.set("sslmode", "disable");
  return u.toString();
})();
/** Roles that can change data one way each, and one that can only create tables (audit L4). */
export const CHANGING_ROLES = ["pa_updater", "pa_deleter", "pa_truncater", "pa_filer", "pa_noinherit"] as const;
export const roleUrl = (role: string) => url(role, `${role}-test-only`, "pa_src");
export const CREATOR_SRC_URL = url("pa_creator", "pa_creator-test-only", "pa_src");
export const SANDBOX_WRITER = url("pa_sbw", "writer-test-only", "pa_sandbox");
export const SANDBOX_READER = url("pa_sbr", "sbreader-test-only", "pa_sandbox");

export const admin = async (sql: string, db?: string) => {
  const u = new URL(DATABASE_URL);
  if (db) u.pathname = `/${db}`;
  const c = new pg.Client({ connectionString: u.toString() });
  await c.connect();
  try {
    await c.query(sql);
  } finally {
    await c.end();
  }
};

/** Source database `pa_src` (schema crm, table leads, a slow view) and sandbox database `pa_sandbox`. */
export async function createFixtures(): Promise<void> {
  for (const db of ["pa_src", "pa_sandbox"]) await admin(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);
  for (const role of ["pa_reader", "pa_writer", "pa_creator", "pa_updater", "pa_deleter", "pa_truncater", "pa_filer", "pa_filegroup", "pa_noinherit", "pa_sbw", "pa_sbr"]) await admin(`DROP ROLE IF EXISTS ${role}`);
  await admin(`CREATE ROLE pa_reader LOGIN PASSWORD 'reader-test-only'`);
  await admin(`CREATE ROLE pa_writer LOGIN PASSWORD 'writer-src-test-only'`);
  for (const r of ["pa_creator", "pa_updater", "pa_deleter", "pa_truncater", "pa_filer", "pa_noinherit"])
    await admin(`CREATE ROLE ${r} LOGIN PASSWORD '${r}-test-only' ${r === "pa_noinherit" ? "NOINHERIT" : ""}`);
  await admin("CREATE ROLE pa_filegroup NOLOGIN; GRANT pg_read_server_files TO pa_filegroup; GRANT pa_filegroup TO pa_filer; GRANT pg_write_server_files TO pa_noinherit");
  await admin(`CREATE ROLE pa_sbw LOGIN PASSWORD 'writer-test-only'`);
  await admin(`CREATE ROLE pa_sbr LOGIN PASSWORD 'sbreader-test-only'`);
  await admin(`CREATE DATABASE pa_src`);
  await admin(`CREATE DATABASE pa_sandbox OWNER pa_sbw`);
  await admin(
    `CREATE SCHEMA crm;
     CREATE TABLE crm.leads (id integer PRIMARY KEY, name text, stage text, amount numeric, created_at timestamptz, closed boolean);
     INSERT INTO crm.leads
       SELECT g, 'CANARY-SAMPLE ' || g,
              (ARRAY['new','qualified','won','lost'])[1 + g % 4], g * 10,
              timestamptz '2026-01-15' + (g * interval '9 days'), g % 5 = 0
       FROM generate_series(1, 30) g;
     CREATE VIEW crm.slow AS SELECT g AS id FROM generate_series(1, 3) g WHERE (SELECT true FROM pg_sleep(6));
     GRANT USAGE ON SCHEMA crm TO pa_reader;
     GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_reader;
     GRANT USAGE ON SCHEMA crm TO pa_writer;
     GRANT SELECT, INSERT ON crm.leads TO pa_writer;
     GRANT USAGE ON SCHEMA crm TO pa_creator, pa_updater, pa_deleter, pa_truncater, pa_filer, pa_noinherit;
     GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_creator, pa_updater, pa_deleter, pa_truncater, pa_filer, pa_noinherit;
     GRANT CREATE ON SCHEMA crm TO pa_creator;
     GRANT UPDATE ON crm.leads TO pa_updater;
     GRANT DELETE ON crm.leads TO pa_deleter;
     GRANT TRUNCATE ON crm.leads TO pa_truncater;`,
    "pa_src",
  );
}

export type Service = {
  port: number;
  /** The metrics port chosen for `{metricsPort}` in the env; 0 when the env does not use the placeholder. */
  metricsPort: number;
  proc: Proc;
  fake: FakeOllama;
  /**
   * Answers of the fake model, in order; the last one repeats. With a `marker`, only requests whose body contains it take these answers:
   * a request of an earlier test that reaches the fake late (a slow machine) then cannot take the first answer of this one.
   */
  script: (replies: FakeReply[], marker?: string) => void;
  api: (method: string, path: string, body?: unknown, init?: { token?: string | null; headers?: Record<string, string>; raw?: string }) => Promise<{ status: number; body: Any; headers: Headers }>;
  stop: () => Promise<void>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export const json = (x: unknown): FakeReply => ({ content: JSON.stringify(x) });

export async function startService(env: Record<string, string | undefined> = {}, opts: { reset?: boolean; readyMs?: number } = {}): Promise<Service> {
  if (opts.reset !== false) await resetDatabase();
  let queue: FakeReply[] = [json(D)];
  let calls = 0;
  const marked = new Map<string, { replies: FakeReply[]; calls: number }>();
  const fake = await startFakeOllama({
    reply: (rec) => {
      const body = JSON.stringify(rec.body);
      for (const [marker, m] of marked) if (body.includes(marker)) return m.replies[Math.min(m.calls++, m.replies.length - 1)]!;
      return queue[Math.min(calls++, queue.length - 1)]!;
    },
  });
  let port = 0;
  let metricsPort = 0;
  const wantsMetrics = Object.values(env).some((v) => v?.includes("{metricsPort}"));
  let proc!: Proc;
  // a port freed by freePort() can be taken by another process before the service listens (several test runs share the machine): then the service says so and exits, and is started again on another port
  for (let attempt = 1; ; attempt++) {
    port = await freePort();
    // allocated per attempt next to the main port, so a retry takes a new pair
    if (wantsMetrics) do metricsPort = await freePort(); while (metricsPort === port);
    const full: Record<string, string> = {
      DATABASE_URL, PORT: String(port), AUTO_MIGRATE: "true", AUTH_TOKEN: TOKEN, SECRET_KEY: KEY,
      SANDBOX_WRITER_URL: SANDBOX_WRITER, SANDBOX_READER_URL: SANDBOX_READER, OLLAMA_HOST: fake.url, OLLAMA_MODEL: "m", LOG_LEVEL: "info",
      // the shared suites send many requests and bad tokens from one address: only the limits tests turn these on
      RATE_LIMIT_REQUESTS: "0", RATE_LIMIT_MODEL: "0", RATE_LIMIT_AUTH_FAILURES: "0", RATE_LIMIT_SOURCE_TEST: "0", RATE_LIMIT_SOURCE_TEST_GLOBAL: "0",
    };
    for (const [k, v] of Object.entries(env)) {
      if (v === undefined) delete full[k];
      else full[k] = v.replaceAll("{port}", String(port)).replaceAll("{metricsPort}", String(metricsPort));
    }
    proc = spawnCli(["serve"], full);
    try {
      await waitReady(proc, async () => (await fetch(`http://127.0.0.1:${port}/readyz`, { signal: AbortSignal.timeout(2000) })).status === 200, opts.readyMs === undefined ? {} : { idleMs: opts.readyMs, capMs: opts.readyMs });
      break;
    } catch (err) {
      proc.child.kill("SIGKILL");
      await proc.exit;
      if (attempt < 3 && (proc.stdout().includes('"cannot listen"') || (wantsMetrics && proc.stdout().includes("cannot listen on the metrics port")))) continue;
      // a service that never became ready is not left running
      await fake.close();
      throw err;
    }
  }
  const api: Service["api"] = async (method, path, body, init = {}) => {
    const headers: Record<string, string> = { ...(init.headers ?? {}) };
    if (init.token !== null) headers["authorization"] = `Bearer ${init.token ?? TOKEN}`;
    let payload: string | undefined;
    if (init.raw !== undefined) payload = init.raw;
    else if (body !== undefined) {
      payload = JSON.stringify(body);
      headers["content-type"] ??= "application/json";
    }
    const res = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers, ...(payload !== undefined ? { body: payload } : {}) });
    const text = await res.text();
    const parse = (): unknown => {
      try {
        return text === "" ? null : JSON.parse(text);
      } catch {
        return text;
      }
    };
    return { status: res.status, body: parse(), headers: res.headers };
  };
  return {
    port, metricsPort, proc, fake, api,
    script: (replies, marker) => {
      if (marker) return void marked.set(marker, { replies, calls: 0 });
      queue = replies;
      calls = 0;
    },
    stop: async () => {
      proc.child.kill("SIGKILL");
      await proc.exit;
      await fake.close();
    },
  };
}

export const crmBody = { key: "crm", name: "CRM", type: "postgres", url: SRC_URL, schema: "crm" };

export const activeSourceQueries = (): Promise<number> =>
  withClient(async (c) => {
    const r = await c.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE application_name = 'paneloom-source' AND state = 'active' AND datname = 'pa_src'");
    return r.rows[0].n as number;
  });
