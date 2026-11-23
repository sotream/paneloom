import { randomBytes } from "node:crypto";
import { DataError } from "../errors.js";
import type mysql from "mysql2/promise";
import { bind, isMysqlConnection, readSession, SESSION_HARD_MS } from "../mysql/connection.js";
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

/** FOR TESTS ONLY: one MySQL statement through the real session setup, without the compiler and without the SQL check. */
async function unsafeExecuteMysql(
  conn: unknown,
  sql: string,
  params: unknown[] = [],
  options: { readOnlyTransaction?: boolean; commit?: boolean } = {},
): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
  return readSession(
    conn,
    { statementMs: 15_000, softMs: 15_000, hardMs: SESSION_HARD_MS, ...(options.commit === true && { commit: true }), readOnlyTransaction: options.readOnlyTransaction !== false },
    async (c) => {
      const [res] = params.length === 0 ? await c.query<mysql.RowDataPacket[]>(sql) : await c.execute<mysql.RowDataPacket[]>(sql, params.map(bind) as never);
      if (Array.isArray(res)) return { rows: res as Record<string, unknown>[], rowCount: res.length };
      return { rows: [], rowCount: Number((res as { affectedRows?: number }).affectedRows ?? 0) };
    },
  );
}
