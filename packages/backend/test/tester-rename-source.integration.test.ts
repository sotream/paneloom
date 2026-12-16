import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box API tests of openspec/changes/rename-source (#1080): sources-api "A source can be renamed", "A rename touches the name only",
 * "Source names are not unique", "The key never changes"; audit-log "A renamed source is recorded", "A rename leaves no other trace".
 * Written from the specs only.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
const tok: Record<string, string> = {};
const as = (who: string) => ({ token: tok[who]! });
const patch = (id: string, body: unknown, who?: string) =>
  s.api("PATCH", `/api/v1/sources/${id}`, body, who ? as(who) : {});
const list = async () => (await s.api("GET", "/api/v1/sources")).body.sources ?? (await s.api("GET", "/api/v1/sources")).body;
const get = async (id: string) => (await list()).find((x: Any) => x.id === id);
const runs = async (kind = "settings") =>
  ((await s.api("GET", `/api/v1/runs?kind=${kind}&limit=200`)).body.runs ?? []) as Any[];
const renames = async () => (await runs()).filter((r) => String(r.text).startsWith("Renamed source "));
let n = 0;
const mk = async (name: string, key?: string) => {
  const r = await s.api("POST", "/api/v1/sources", { name, key: key ?? `rn_${++n}`, type: "postgres", url: SRC_URL, schema: "crm" });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body as Any;
};
const dash = async (src: Any, title: string) => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId: src.id,
    dashboard: {
      version: 2,
      title,
      widgets: [
        {
          id: "k1", component: "KpiCard", props: { title: "Count" }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 },
          query: { source: src.key, table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
        },
      ],
    },
  });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
const versionsOf = async (id: string) => {
  const b = (await s.api("GET", `/api/v1/dashboards/${id}/versions`)).body;
  return (b.versions ?? b) as Any[];
};

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  for (const role of ["editor", "viewer"] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `rn-${role}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[role] = t.body.token;
  }
}, 180_000);
afterAll(async () => {
  await s?.stop();
});

describe("PATCH /sources/:id with name", () => {
  it("renames: 200 with the updated view, the key unchanged, GET /sources shows it", async () => {
    const src = await mk("sales_Q3", "sales_q3");
    const r = await patch(src.id, { name: "Sales Q4" });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.name).toBe("Sales Q4");
    expect(r.body.key).toBe("sales_q3");
    expect(r.body.id).toBe(src.id);
    expect((await get(src.id)).name).toBe("Sales Q4");
  });

  it("name and currency together both change", async () => {
    const src = await mk("Both");
    const r = await patch(src.id, { name: "Orders", currency: "EUR" });
    expect(r.status).toBe(200);
    expect(r.body.name).toBe("Orders");
    expect(r.body.currency).toBe("EUR");
  });

  it("the name is stored as sent", async () => {
    const src = await mk("Plain");
    const r = await patch(src.id, { name: "  Padded  " });
    expect(r.status).toBe(200);
    expect(r.body.name).toBe("  Padded  ");
  });

  it("{ key } is 400, and the key is unchanged; { name } and { currency } are 200", async () => {
    const src = await mk("Keyed", "keyed_src");
    const k = await patch(src.id, { key: "other" });
    expect(k.status).toBe(400);
    expect(k.body.error).toBe("invalid_request");
    expect((await patch(src.id, { name: "Other" })).status).toBe(200);
    expect((await patch(src.id, { currency: "EUR" })).status).toBe(200);
    expect((await get(src.id)).key).toBe("keyed_src");
  });

  it("{ name, key } is 400 and nothing is applied", async () => {
    const src = await mk("NoKey");
    expect((await patch(src.id, { name: "Changed", key: "x" })).status).toBe(400);
    expect((await get(src.id)).name).toBe("NoKey");
  });

  it("{} is 400 invalid_request; an unknown key is 400", async () => {
    const src = await mk("Empty");
    const r = await patch(src.id, {});
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("invalid_request");
    expect((await patch(src.id, { name: "Ok", bogus: 1 })).status).toBe(400);
    expect((await get(src.id)).name).toBe("Empty");
  });

  it.each([
    ["empty", ""],
    ["81 characters", "a".repeat(81)],
    ["a newline", "two\nlines"],
    ["a tab", "tab\there"],
    ["a NUL", "nul\u0000x"],
    ["a number", 5],
  ])("an invalid name (%s) is 400 at /name and nothing is applied, even with a currency", async (_l, name) => {
    const src = await mk("Valid name");
    for (const body of [{ name }, { name, currency: "EUR" }]) {
      const r = await patch(src.id, body);
      expect(r.status, JSON.stringify(r.body)).toBe(400);
      expect(JSON.stringify(r.body)).toContain("/name");
    }
    const after = await get(src.id);
    expect(after.name).toBe("Valid name");
    expect(after.currency ?? null).toBeNull();
  });

  it("80 characters is accepted", async () => {
    const src = await mk("Short");
    const name = "n".repeat(80);
    const r = await patch(src.id, { name });
    expect(r.status).toBe(200);
    expect(r.body.name).toBe(name);
  });

  it("an editor and a viewer get 403 and the name is unchanged", async () => {
    const src = await mk("Guarded");
    for (const who of ["editor", "viewer"]) {
      expect((await patch(src.id, { name: "Other" }, who)).status).toBe(403);
    }
    expect((await get(src.id)).name).toBe("Guarded");
  });

  it("an unknown id is 404 source_not_found", async () => {
    const r = await patch("00000000-0000-4000-8000-000000000000", { name: "Other" });
    expect(r.status).toBe(404);
    expect(r.body.error).toBe("source_not_found");
  });

  it("names are not unique: a second source takes a name another has, with different keys", async () => {
    const a = await mk("Shop orders");
    const b = await mk("Something else");
    const r = await patch(b.id, { name: "Shop orders" });
    expect(r.status).toBe(200);
    const [x, y] = [await get(a.id), await get(b.id)];
    expect(x.name).toBe("Shop orders");
    expect(y.name).toBe("Shop orders");
    expect(x.key).not.toBe(y.key);
  });
});

describe("the audit log", () => {
  it("a rename writes one settings entry 'Renamed source <old> to <new>' with the source id and no dashboard", async () => {
    const src = await mk("sales_Q3", "audit_src");
    const before = (await renames()).length;
    expect((await patch(src.id, { name: "Sales Q4" })).status).toBe(200);
    const rows = await renames();
    expect(rows.length).toBe(before + 1);
    const e = rows.find((r) => r.text === "Renamed source sales_Q3 to Sales Q4")!;
    expect(e, JSON.stringify(rows.map((r) => r.text))).toBeTruthy();
    expect(e.kind).toBe("settings");
    expect(e.sourceId).toBe(src.id);
    expect(e.status).toBe("ok");
    expect(e.durationMs).toBe(0);
    expect(e.dashboardId ?? null).toBeNull();
    expect(e.widgetId ?? null).toBeNull();
    expect(e.sql ?? null).toBeNull();
    expect(JSON.stringify(e)).not.toContain("audit_src");
    expect(JSON.stringify(e)).not.toContain(SRC_URL);
  });

  it("the same name: 200 and no entry; currency only: no rename entry; invalid and 403 and 404: none", async () => {
    const src = await mk("Stay");
    const before = (await renames()).length;
    expect((await patch(src.id, { name: "Stay" })).status).toBe(200);
    expect((await patch(src.id, { currency: "EUR" })).status).toBe(200);
    expect((await patch(src.id, { name: "" })).status).toBe(400);
    expect((await patch(src.id, { name: "X" }, "editor")).status).toBe(403);
    expect((await patch("00000000-0000-4000-8000-000000000000", { name: "X" })).status).toBe(404);
    expect((await renames()).length).toBe(before);
  });

  it("older entries keep the old name", async () => {
    const r = await s.api("POST", "/api/v1/sources", { name: "old_name", key: "old_name_k", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(r.status).toBe(201);
    const before = (await runs()).filter((e) => /old_name/.test(String(e.text)));
    expect(before.length).toBeGreaterThan(0);
    expect((await patch(r.body.id, { name: "new_name" })).status).toBe(200);
    const after = (await runs()).filter((e) => /old_name/.test(String(e.text)));
    for (const e of before) expect(after.find((x) => x.id === e.id)?.text).toBe(e.text);
  });
});

describe("a rename touches the name only", () => {
  it("dashboards of the source get no new version and keep working", async () => {
    const src = await mk("Used", "used_src");
    const ids = [await dash(src, "D1"), await dash(src, "D2"), await dash(src, "D3")];
    const before = await Promise.all(ids.map(async (id) => ({ v: (await versionsOf(id)).length, d: (await s.api("GET", `/api/v1/dashboards/${id}`)).body })));
    expect((await patch(src.id, { name: "Renamed used" })).status).toBe(200);
    for (const [i, id] of ids.entries()) {
      expect((await versionsOf(id)).length).toBe(before[i]!.v);
      const d = (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
      expect(d.version).toBe(before[i]!.d.version);
      expect(d.dashboard?.widgets?.[0]?.query?.source ?? d.widgets?.[0]?.query?.source).toBe("used_src");
      const data = await s.api("POST", `/api/v1/dashboards/${id}/widgets/k1/data`, {});
      expect(data.status, JSON.stringify(data.body).slice(0, 200)).toBeLessThan(500);
    }
    expect((await get(src.id)).dashboardCount).toBe(3);
  });
});
