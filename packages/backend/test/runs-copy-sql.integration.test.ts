import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { TOKEN, crmBody, createFixtures, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// audit-log "A run entry carries the SQL to copy": computed on read, `sql` unchanged, absent without `sql`.
let svc: Service | undefined;
afterEach(async () => {
  await svc?.stop();
  svc = undefined;
});

type Entry = { text?: string; kind: string; sql?: string; copySql?: string };

async function put(sourceId: string | null, kind: string, text: string, sql: string | null, params: unknown[] | null) {
  await withClient((c) =>
    c.query("INSERT INTO audit (id, kind, status, duration_ms, source_id, text, sql, params) VALUES ($1, $2, 'ok', 1, $3, $4, $5, $6)", [
      randomUUID(), kind, sourceId, text, sql, params === null ? null : JSON.stringify(params),
    ]),
  );
}

describe("GET /api/v1/runs copySql", () => {
  it("fills the values in by the source's dialect, leaves sql alone, and is absent without sql", async () => {
    await createFixtures();
    svc = await startService();
    const api = svc.api.bind(svc);
    const pg = await api("POST", "/api/v1/sources", crmBody);
    const csv = await fetch(`http://127.0.0.1:${svc.port}/api/v1/sources/csv?key=cp&name=cp`, {
      method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "text/csv", connection: "close" }, body: "a,b\nx,1\ny,2\n",
    });
    expect(csv.status).toBe(201);
    const csvId = ((await csv.json()) as { id: string }).id;

    const quoted = 'SELECT "month" FROM "crm"."leads" WHERE "name" = $1 AND "day" >= $2 AND "plan" = ANY($3) LIMIT $4';
    await put(pg.body.id, "run", "pg", quoted, ["O'Neil", "2026-02-01", ["a", "b"], 10]);
    await put(csvId, "run", "csv", 'SELECT "a" FROM "csv_ab12cd34"."t" WHERE "a" = $1', ["x"]);
    await put(randomUUID(), "run", "gone-pg", 'SELECT "a" FROM "crm"."t" WHERE "a" = $1', ["x"]);
    await put(randomUUID(), "run", "gone-csv", 'SELECT "a" FROM "csv_ab12cd34"."t" WHERE "a" = $1', ["x"]);
    await put(randomUUID(), "run", "gone-mysql", "SELECT `a` FROM `shop`.`t` WHERE `a` = ?", ["x"]);
    await put(null, "chat", "chat", null, null);

    const runs = (await api("GET", "/api/v1/runs?limit=50")).body.runs as Entry[];
    const by = (t: string) => runs.find((r) => r.text === t)!;
    expect(by("pg").sql).toBe(quoted);
    expect(by("pg").copySql).toContain(`"name" = 'O''Neil'`);
    expect(by("pg").copySql).toContain(`"day" >= '2026-02-01'`);
    expect(by("pg").copySql).toContain("IN ('a', 'b')");
    expect(by("pg").copySql).toContain("LIMIT 10");
    expect(by("pg").copySql).not.toMatch(/\$\d/);
    expect(by("csv").sql).toBe('SELECT "a" FROM "csv_ab12cd34"."t" WHERE "a" = $1');
    expect(by("csv").copySql).toContain('FROM "t"');
    expect(by("csv").copySql).toContain(`'x'`);
    expect(by("gone-pg").copySql).toContain('"crm"."t"');
    expect(by("gone-csv").copySql).toContain('FROM "t"');
    expect(by("gone-mysql").sql).toBe("SELECT `a` FROM `shop`.`t` WHERE `a` = ?");
    expect(by("gone-mysql").copySql).toContain("`shop`.`t`");
    expect(by("gone-mysql").copySql).toContain("'x'");
    expect(by("gone-mysql").copySql).not.toContain("?");
    expect("copySql" in by("chat")).toBe(false);
  });
});
