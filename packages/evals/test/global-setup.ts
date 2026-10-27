import pg from "pg";
import { DB, WRITER_PASSWORD } from "./env.js";

/** Started by scripts/run-integration.mjs, which owns the container: only the roles and the database are made here. */
export default async function setup(): Promise<() => void> {
  const port = process.env["PA_EVALS_PORT"];
  const password = process.env["PA_EVALS_ADMIN_PASSWORD"];
  if (!process.env["PA_EVALS_CONTAINER"] || !port || !password) {
    const message = "the integration tests must be started with pnpm --filter @paneloom/evals test:integration (it starts the PostgreSQL container)";
    console.error(`integration setup failed: ${message}`);
    throw new Error(message);
  }
  const deadline = Date.now() + 60_000;
  for (;;) {
    const c = new pg.Client({ host: "127.0.0.1", port: Number(port), user: "postgres", password, database: "postgres" });
    try {
      await c.connect();
      await c.query(`CREATE ROLE ev_writer LOGIN PASSWORD '${WRITER_PASSWORD}'`);
      await c.query(`CREATE DATABASE ${DB} OWNER ev_writer`);
      await c.end();
      break;
    } catch (err) {
      await c.end().catch(() => undefined);
      if (Date.now() > deadline) throw err;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return () => undefined;
}
