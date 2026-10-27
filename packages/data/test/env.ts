// Reference environment (RE) of the data-testing spec: names, test-only passwords and URL builders.
export const PASSWORDS = {
  fx_owner: "test-only-fx-owner",
  fx_reader: "test-only-fx-reader",
  sb_writer: "test-only-sb-writer",
  sb_reader: "test-only-sb-reader",
} as const;

export function port(): string {
  const p = process.env["PA_DATA_PORT"];
  if (!p) throw new Error("the integration tests need the global setup (run them with pnpm --filter @paneloom/data test:integration)");
  return p;
}
export const adminPassword = (): string => process.env["PA_DATA_ADMIN_PASSWORD"] ?? "";

export const url = (role: keyof typeof PASSWORDS, db: string) =>
  `postgres://${role}:${PASSWORDS[role]}@127.0.0.1:${port()}/${db}`;
export const adminUrl = (db = "postgres") => `postgres://postgres:${adminPassword()}@127.0.0.1:${port()}/${db}`;

export const DATA_DB = "paneloom_data_test";
export const SANDBOX_DB = "paneloom_sandbox_test";
export const OWNER_URL = () => url("fx_owner", DATA_DB);
export const READER_URL = () => url("fx_reader", DATA_DB);
export const WRITER_URL = () => url("sb_writer", SANDBOX_DB);
export const SB_READER_URL = () => url("sb_reader", SANDBOX_DB);
