import { randomBytes } from "node:crypto";
import { DataError } from "../errors.js";
import { isMysqlConnection, unsafeExecute as unsafeExecuteMysql } from "../mysql/connection.js";
import { isPostgresConnection, mapPgError, withTransaction } from "../postgres/connection.js";
import type { Connection } from "../types.js";

/**
 * FOR TESTS ONLY. Runs one statement on a Postgres or MySQL connection (chosen by its `adapterType`) through the adapter's real session setup, without
 * the compiler and without `assertSingleSelect`, so the lower read-only layers can be tested on their own.
 */
export async function unsafeExecuteForTests(
  connection: Connection,
  sql: string,
  params: unknown[] = [],
  options: { readOnlyTransaction?: boolean; commit?: boolean } = {},
): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
  if (isMysqlConnection(connection)) return unsafeExecuteMysql(connection, sql, params, options);
  if (!isPostgresConnection(connection)) throw new DataError("invalid_config", "The connection is not a Postgres or MySQL connection.");
  const mode = options.readOnlyTransaction === false ? "READ WRITE" : "READ ONLY";
  try {
    return await withTransaction(
      connection,
      mode,
      async (client) => {
        // a name forces the extended protocol, so more than one statement is refused by the server
        const r = await client.query({ name: `pa_unsafe_${randomBytes(6).toString("hex")}`, text: sql, values: params });
        return { rows: r.rows as Record<string, unknown>[], rowCount: r.rowCount ?? 0 };
      },
      options.commit === true,
    );
  } catch (err) {
    throw mapPgError(err);
  }
}
