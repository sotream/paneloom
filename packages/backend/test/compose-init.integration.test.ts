import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The init script of the Compose quick start (deploy/postgres-init), run by a real PostgreSQL container of its own.
// Needs Docker; without it the test is skipped (CI covers the same roles in scripts/smoke-compose.sh).
const POSTGRES_IMAGE = "postgres:19-alpine@sha256:cac45fb483caee3668946088a1c0532db89d5285c28dbfeac889b4068296e06f";
const docker = (...args: string[]) => spawnSync("docker", args, { encoding: "utf8" });
const hasDocker = docker("info").status === 0;
const name = `pa-hard-${randomBytes(3).toString("hex")}`;
const init = resolve(import.meta.dirname, "../../../deploy/postgres-init");
const APP = "app-secret";
const WRITER = "writer-secret";
const READER = "reader-secret";
let port = "";

const url = (user: string, pw: string, db: string) => `postgres://${user}:${pw}@127.0.0.1:${port}/${db}`;
async function as<T>(user: string, pw: string, db: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: url(user, pw, db) });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

describe.skipIf(!hasDocker)("compose postgres init script", () => {
  beforeAll(async () => {
    const run = docker(
      "run", "-d", "--rm", "--name", name, "-p", "127.0.0.1::5432",
      "-e", "POSTGRES_USER=paneloom", "-e", `POSTGRES_PASSWORD=${APP}`, "-e", "POSTGRES_DB=paneloom",
      "-e", `SANDBOX_WRITER_PASSWORD=${WRITER}`, "-e", `SANDBOX_READER_PASSWORD=${READER}`,
      "-v", `${init}:/docker-entrypoint-initdb.d:ro`, POSTGRES_IMAGE,
    );
    expect(run.status, run.stderr).toBe(0);
    port = (docker("port", name, "5432/tcp").stdout.split("\n")[0] ?? "").split(":").pop() ?? "";
    // the final server (not the temporary one of the init phase) answers over TCP once the init scripts are done
    for (let i = 0; i < 90; i++) {
      try {
        await as("paneloom", APP, "paneloom", (c) => c.query("SELECT 1"));
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    throw new Error(`postgres did not become ready: ${docker("logs", name).stderr.slice(-400)}`);
  });
  afterAll(() => {
    docker("rm", "-f", "-v", name);
  });

  it("lets the writer create a schema and a table, and the reader only select", async () => {
    await as("paneloom_sandbox_writer", WRITER, "paneloom_sandbox", async (c) => {
      await c.query("CREATE SCHEMA csv_t");
      await c.query("CREATE TABLE csv_t.items (x int)");
      await c.query("INSERT INTO csv_t.items VALUES (1)");
      // what the CSV loader does for the reader (grantTo)
      await c.query("GRANT USAGE ON SCHEMA csv_t TO paneloom_sandbox_reader");
      await c.query("GRANT SELECT ON TABLE csv_t.items TO paneloom_sandbox_reader");
    });
    await as("paneloom_sandbox_reader", READER, "paneloom_sandbox", async (c) => {
      expect((await c.query("SELECT x FROM csv_t.items")).rows).toEqual([{ x: 1 }]);
      await expect(c.query("CREATE TABLE csv_t.nope (x int)")).rejects.toThrow();
      await expect(c.query("INSERT INTO csv_t.items VALUES (2)")).rejects.toThrow();
      await expect(c.query("CREATE SCHEMA nope")).rejects.toThrow();
    });
  });

  it("keeps both roles out of the application database", async () => {
    for (const [user, pw] of [["paneloom_sandbox_writer", WRITER], ["paneloom_sandbox_reader", READER]] as const) {
      await expect(as(user, pw, "paneloom", (c) => c.query("SELECT 1"))).rejects.toThrow(/permission denied/);
    }
  });
});
