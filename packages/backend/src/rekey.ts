import pg from "pg";
import { insertAudit } from "./api/access.js";
import { decryptSecret, encryptSecret, keyId, sourceAad, storedKeyId, type Keyring } from "./crypto.js";
import type { Log } from "./logger.js";
import { webhookAad } from "./notify/sign.js";
import { APPLICATION_NAME } from "./store/pool.js";

/** Every column that holds a sealed value, with the additional data of its row. A new `*_ciphertext` column must be added here (a test fails when one is missing). */
export const SEALED_COLUMNS: readonly { table: string; column: string; aad: (id: string) => string }[] = [
  { table: "sources", column: "config_ciphertext", aad: (id) => sourceAad(id) },
  { table: "sources", column: "ca_ciphertext", aad: (id) => sourceAad(id, "ca") },
  { table: "webhook_destinations", column: "url_ciphertext", aad: (id) => webhookAad(id, "webhook-url") },
  { table: "webhook_destinations", column: "secret_ciphertext", aad: (id) => webhookAad(id, "webhook-secret") },
  { table: "webhook_destinations", column: "previous_secret_ciphertext", aad: (id) => webhookAad(id, "webhook-secret-prev") },
];

const PAGE = 100;
const LOCK_SQL = "SELECT pg_try_advisory_lock(hashtextextended('paneloom:rekey', 0)) AS ok";

export interface Counts { changed: number; current: number; unreadable: number; empty: number }
export interface RekeyOptions { databaseUrl: string; ring: Keyring; dryRun: boolean; log: Log; out: (s: string) => void; err: (s: string) => void }

const line = (label: string, c: Counts): string => `${label}: changed ${c.changed}, current ${c.current}, unreadable ${c.unreadable}, empty ${c.empty}\n`;

/**
 * Re-encrypts every sealed value under the current key as `v2.`, one row per transaction under FOR UPDATE.
 * Exit code: 0 all values are under the current key (after the run, or for a dry run before it), 1 otherwise.
 * Prints counts and the place (table, column, row id) of an unreadable value; never a value, a key or a URL.
 */
export async function rekey(o: RekeyOptions): Promise<number> {
  const { ring, dryRun, log } = o;
  const kid = keyId(ring.current);
  const client = new pg.Client({ connectionString: o.databaseUrl, application_name: APPLICATION_NAME, connectionTimeoutMillis: 10_000 });
  client.on("error", () => {});
  await client.connect();
  const started = Date.now();
  try {
    if (!(await client.query<{ ok: boolean }>(LOCK_SQL)).rows[0]?.ok) {
      o.err("paneloom: another rekey is running\n");
      return 1;
    }
    const total: Counts = { changed: 0, current: 0, unreadable: 0, empty: 0 };
    const bad: string[] = [];
    if (dryRun) o.out("dry run: nothing is written\n");
    for (const { table, column, aad } of SEALED_COLUMNS) {
      const c: Counts = { changed: 0, current: 0, unreadable: 0, empty: 0 };
      let last: string | null = null;
      for (;;) {
        const rows: { id: string }[] = (await client.query<{ id: string }>(`SELECT id FROM ${table} WHERE ($1::uuid IS NULL OR id > $1::uuid) ORDER BY id LIMIT ${PAGE}`, [last])).rows;
        if (rows.length === 0) break;
        for (const { id } of rows) {
          await client.query("BEGIN");
          try {
            const cur = (await client.query<{ v: string | null }>(`SELECT ${column} AS v FROM ${table} WHERE id = $1${dryRun ? "" : " FOR UPDATE"}`, [id])).rows[0];
            const v = cur?.v;
            if (v === undefined) {
              /* deleted since the page was read */
            } else if (v === null) c.empty++;
            else if (storedKeyId(v) === kid) c.current++;
            else {
              let plain: string | undefined;
              try {
                plain = decryptSecret(ring, aad(id), v);
              } catch {
                c.unreadable++;
                bad.push(`${table}.${column} ${id}`);
              }
              if (plain !== undefined) {
                if (!dryRun) await client.query(`UPDATE ${table} SET ${column} = $2 WHERE id = $1`, [id, encryptSecret(ring, aad(id), plain)]);
                c.changed++;
              }
            }
            await client.query("COMMIT");
          } catch (e) {
            await client.query("ROLLBACK").catch(() => undefined);
            throw e;
          }
        }
        last = rows[rows.length - 1]!.id;
      }
      o.out(line(`${table}.${column}`, c));
      for (const k of Object.keys(total) as (keyof Counts)[]) total[k] += c[k];
    }
    o.out(line("total", total));
    for (const b of bad) o.out(`unreadable: ${b}\n`);
    log.info({ ...total, dryRun, keyId: kid }, "rekey finished");
    if (!dryRun && (total.changed > 0 || total.unreadable > 0)) {
      try {
        await insertAudit(client, {
          kind: "settings", status: total.unreadable > 0 ? "failed" : "ok", durationMs: Date.now() - started, sourceId: null, dashboardId: null,
          text: `Credentials re-encrypted: ${total.changed} changed, ${total.unreadable} unreadable`, actor: { kind: "cli", label: "cli" },
        });
      } catch (e) {
        o.err(`values re-encrypted, audit entry not written: ${(e as Error).name}\n`);
        return 1;
      }
    }
    return total.unreadable > 0 || (dryRun && total.changed > 0) ? 1 : 0;
  } finally {
    await client.end().catch(() => undefined);
  }
}
