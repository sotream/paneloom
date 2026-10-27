// Reference environment of the evals integration tests: one writer role and one database.
export const WRITER_PASSWORD = "test-only-ev-writer";
export const DB = "paneloom_eval_test";

export function port(): string {
  const p = process.env["PA_EVALS_PORT"];
  if (!p) throw new Error("the integration tests need the runner (pnpm --filter @paneloom/evals test:integration)");
  return p;
}
export const adminPassword = (): string => process.env["PA_EVALS_ADMIN_PASSWORD"] ?? "";
export const writerUrl = (db = DB) => `postgres://ev_writer:${WRITER_PASSWORD}@127.0.0.1:${port()}/${db}`;
export const adminUrl = (db = "postgres") => `postgres://postgres:${adminPassword()}@127.0.0.1:${port()}/${db}`;
