import { spawnSync } from "node:child_process";

if (!process.env.TEST_DATABASE_URL) {
  console.error("TEST_DATABASE_URL is required for integration tests (a PostgreSQL 16+ URL).");
  process.exit(1);
}
const r = spawnSync("pnpm", ["--filter", "@paneloom/backend", "test:integration"], {
  stdio: "inherit",
});
process.exit(r.status ?? 1);
