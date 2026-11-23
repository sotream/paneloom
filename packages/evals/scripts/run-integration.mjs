// Runs the integration tests against a PostgreSQL container that this script owns (scripts/pg-container.mjs removes it on every exit path).
import { fileURLToPath, URL } from "node:url";
import { removeContainer, runChild, startPostgres } from "./pg-container.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
let config = process.env.PA_EVALS_VITEST_CONFIG ?? "vitest.integration.config.ts";
if (args[0] === "--config") {
  config = args[1];
  args.splice(0, 2);
}

async function main() {
  const { name, port, password } = await startPostgres("pa-evals");
  const status = await runChild("vitest", ["run", "-c", config, ...args], {
    cwd: root,
    env: { ...process.env, PA_EVALS_CONTAINER: name, PA_EVALS_PORT: port, PA_EVALS_ADMIN_PASSWORD: password },
  });
  removeContainer();
  process.exit(status);
}

main().catch((err) => {
  console.error(`integration setup failed: ${err.message}`);
  removeContainer();
  process.exit(1);
});
