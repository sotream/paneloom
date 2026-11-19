import type pg from "pg";

/** The directory of the grant picker (design 10): an id and the display label (already cut at "@" by `labelOf`), never an email address. */
export async function upsertPerson(pool: pg.Pool, id: string, label: string): Promise<void> {
  await pool.query(
    "INSERT INTO people (id, label) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label, last_seen_at = clock_timestamp()",
    [id, label],
  );
}

const TEN_MINUTES = 600_000;
/** A bearer JWT writes its person at most once in 10 minutes per id (ponytail: per process, an in-memory map; a restart or a second replica writes once more, which is harmless). */
const lastWritten = new Map<string, number>();
export async function touchPerson(pool: pg.Pool, id: string, label: string, now = Date.now()): Promise<void> {
  const at = lastWritten.get(id);
  if (at !== undefined && now - at < TEN_MINUTES) return;
  lastWritten.set(id, now);
  if (lastWritten.size > 10_000) for (const [k, t] of lastWritten) if (now - t >= TEN_MINUTES) lastWritten.delete(k);
  try {
    await upsertPerson(pool, id, label);
  } catch {
    lastWritten.delete(id); // a failed write is tried again at the next request; it never fails the request
  }
}
