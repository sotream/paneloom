import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pg from "pg";

export const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
const CLI = resolve(import.meta.dirname, "../dist/cli.js");

export async function withClient<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: DATABASE_URL });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

export const resetDatabase = () =>
  withClient((c) => c.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"));

/**
 * A free port below the ranges the systems give to outgoing connections (Linux from 32768, macOS from 49152). A port from
 * `listen(0)` is in that range, so a database connection could take it before the service listened (EADDRINUSE in CI).
 */
export const freePort = async (): Promise<number> => {
  for (;;) {
    const port = 20_000 + Math.floor(Math.random() * 12_000);
    const s = net.createServer();
    const free = await new Promise<boolean>((r) => {
      s.once("error", () => r(false));
      s.listen(port, () => r(true));
    });
    if (!free) continue;
    s.close();
    await once(s, "close");
    return port;
  }
};

export interface Proc {
  child: ChildProcess;
  stdout: () => string;
  stderr: () => string;
  exit: Promise<number | null>;
  startedAt: number;
}

/** A copy of the compiled backend with its own migrations directory. Returns the cli path. */
export function appWithMigrations(files: Record<string, string>): string {
  const base = resolve(import.meta.dirname, "..");
  const dir = mkdtempSync(join(tmpdir(), "paneloom-app-"));
  cpSync(join(base, "dist"), join(dir, "dist"), { recursive: true });
  cpSync(join(base, "package.json"), join(dir, "package.json"));
  symlinkSync(join(base, "node_modules"), join(dir, "node_modules"));
  mkdirSync(join(dir, "migrations"));
  for (const [name, sql] of Object.entries(files)) writeFileSync(join(dir, "migrations", name), sql);
  return join(dir, "dist/cli.js");
}

export const baselineSql = () => readFileSync(resolve(import.meta.dirname, "../migrations/0001_baseline.sql"), "utf8");

export function spawnCli(args: string[], env: Record<string, string>, cli = CLI, cwd?: string): Proc {
  const child = spawn("node", [cli, ...args], {
    cwd,
    env: { PATH: process.env.PATH ?? "", AUTH_TOKEN: "helper-token-0123456789abcdef", SECRET_KEY: "0123456789abcdef".repeat(4), ...env },
  });
  let out = "";
  let err = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (err += d));
  const exit = new Promise<number | null>((r) => child.on("exit", (code) => r(code)));
  return { child, stdout: () => out, stderr: () => err, exit, startedAt: Date.now() };
}

export const lines = (p: Proc) =>
  p
    .stdout()
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);

export async function waitFor<T>(fn: () => Promise<T | undefined | false>, ms = 15000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn().catch(() => undefined);
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 200));
  }
}

/**
 * Waits until `probe` is true for a service process. A slow start-up is not a failed one: the wait goes on while the process
 * writes output, and fails after `idleMs` without any, or at once when the process has exited (with what it wrote), or at `capMs`.
 */
export async function waitReady(proc: Proc, probe: () => Promise<boolean>, { idleMs = 15000, capMs = 120000 } = {}): Promise<void> {
  const start = Date.now();
  let seen = -1;
  let last = start;
  const said = () => `\nstdout: ${proc.stdout().slice(-1500)}\nstderr: ${proc.stderr().slice(-1500)}`;
  for (;;) {
    if (proc.child.exitCode !== null || proc.child.signalCode !== null) throw new Error(`the service exited (${proc.child.exitCode ?? proc.child.signalCode}) before it was ready${said()}`);
    if (await probe().catch(() => false)) return;
    const now = Date.now();
    const size = proc.stdout().length + proc.stderr().length;
    if (size !== seen) [seen, last] = [size, now];
    if (now - last > idleMs) throw new Error(`the service wrote nothing for ${idleMs} ms and is not ready${said()}`);
    if (now - start > capMs) throw new Error(`the service was not ready after ${capMs} ms${said()}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

export const get = async (port: number, path: string) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
};

/** A TCP forwarder to the test database: `stop()` drops every connection and refuses new ones, `start()` accepts again. */
export function dbProxy(port: number) {
  const target = new URL(DATABASE_URL);
  const sockets = new Set<net.Socket>();
  let server: net.Server | undefined;
  return {
    start: async () => {
      server = net.createServer((client) => {
        const upstream = net.connect(Number(target.port || 5432), target.hostname);
        for (const s of [client, upstream]) {
          sockets.add(s);
          s.on("close", () => sockets.delete(s));
          s.on("error", () => s.destroy());
        }
        client.pipe(upstream);
        upstream.pipe(client);
      });
      server.listen(port, "127.0.0.1");
      await once(server, "listening");
    },
    stop: async () => {
      sockets.forEach((s) => s.destroy());
      const closed = server && once(server, "close");
      server?.close();
      await closed;
      server = undefined;
    },
    /** DATABASE_URL of the test database, reached through the proxy. */
    url: () => {
      const u = new URL(DATABASE_URL);
      u.hostname = "127.0.0.1";
      u.port = String(port);
      return u.toString();
    },
  };
}

/** The versions every migration in migrations/ stores in schema_migrations, from the file names (0014_x.sql is 14): the lists after a migrate are derived, never typed. */
export const migrationVersions = (): number[] =>
  readdirSync(resolve(import.meta.dirname, "../migrations")).filter((f) => /^\d+_.*\.sql$/.test(f)).map((f) => parseInt(f, 10)).sort((a, b) => a - b);
