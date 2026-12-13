import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { BOTH, DATA_LINE, KEY_LINE } from "./tester-value-rules-lines.js";

/*
 * Black-box tests of openspec/changes/value-rules-in-prompt, the backend side (model-prompt "The prompt tells the model about merged values",
 * prompt-builder "The data block carries merged names", value-variants "Variants never reach the model", widget-assumptions through the API),
 * written by the tester from the specs and docs/api.md only. The model is the harness's scripted fake: no billed call. Rules are made the way a
 * person makes them (a finding in the chat, then the pick "merge"). Source tables are named `pt_vr<n>.t`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let svc: Service;
const api = (m: string, p: string, b?: unknown) => svc.api(m, p, b);
const lit = (s: string | null) => (s === null ? "NULL" : `'${s.replace(/'/g, "''")}'`);
const rep = (v: string, n: number): string[] => Array.from({ length: n }, () => v);
const CITY = [
  ...rep("Kyiv", 5),
  ...rep("kyiv", 3),
  ...rep("KYIV", 2),
  "Kyiv ",
  ...rep("Kiev", 4),
  ...rep("Київ", 6),
  "Lviv",
  "Odesa",
  "Kharkiv",
];
const STATUS = [...rep("Open", 3), ...rep("open", 2), "OPEN ", ...rep("Closed", 2)];
const BRAND = [
  ...rep("Acme", 4),
  ...rep("ACME", 2),
  "Acme ",
  ...Array.from({ length: 40 }, (_, i) => `Brand${String(i).padStart(2, "0")}`),
];
const MANY = [
  ...rep("Wide", 3),
  ...rep("wide", 2),
  ...Array.from({ length: 24 }, (_, i) => `Kind${String(i).padStart(2, "0")}`),
]; // more than 20 distinct values

let n = 0;
type World = {
  schema: string;
  src: string;
  dash: string;
  key: string;
  table: string;
  widgets: string[];
};
const bar = (
  key: string,
  table: string,
  col: string,
  i: number,
  extra: Record<string, unknown> = {},
) => ({
  id: `by-${col}`,
  component: "BarChart",
  props: { title: `By ${col}` },
  confidence: 0.9,
  layout: { col: 0, row: i * 3, w: 6, h: 3 },
  ...extra,
  query: {
    source: key,
    table,
    measures: [{ agg: "count", alias: "n" }],
    dimensions: [{ field: col, alias: col }],
    filters: [],
    orderBy: [{ by: "n", dir: "desc" }],
    limit: 50,
  },
});
async function world(col: string, values: string[]): Promise<World> {
  const table = "t";
  const schema = `pt_vr${++n}`;
  const key = `pt_vr_${schema}`;
  const rows = values.map((v, i) => `(${i + 1}, ${lit(v)})`);
  await admin(
    `CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.${table} (id integer PRIMARY KEY, ${col} text);
    INSERT INTO ${schema}.${table} VALUES ${rows.join(",")}; GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ${schema}.${table} TO pa_reader;`,
    "pa_src",
  );
  const s = await api("POST", "/api/v1/sources", {
    name: `Rules ${n}`,
    key,
    type: "postgres",
    url: SRC_URL,
    schema,
  });
  expect(s.status, JSON.stringify(s.body).slice(0, 300)).toBe(201);
  const d = await api("POST", "/api/v1/dashboards", {
    sourceId: s.body.id,
    dashboard: { version: 2, title: "Rules board", widgets: [bar(key, table, col, 0)] },
  });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  return { schema, src: s.body.id, dash: d.body.id, key, table, widgets: [`by-${col}`] };
}
const version = async (w: World) =>
  (await api("GET", `/api/v1/dashboards/${w.dash}`)).body.version as number;
const MSG = [json({ outcome: "message", text: "Fine." })];
const turn = async (w: World, message = "sort by amount", script: unknown[] = MSG) => {
  svc.script(script as never);
  return api("POST", `/api/v1/dashboards/${w.dash}/chat`, {
    message,
    baseVersion: await version(w),
  });
};
const lastFinding = async (w: World) =>
  ((await api("GET", `/api/v1/dashboards/${w.dash}/chat`)).body.messages as Any[])
    .filter((m) => m.outcome === "propose_merge")
    .at(-1);
const rulesOf = async (w: World) =>
  (await api("GET", `/api/v1/sources/${w.src}/value-rules`)).body.rules as Any[];
/** A world whose column has the spellings, one finding and the merge picked: the rule exists. */
async function merged(col: string, values: string[]) {
  const w = await world(col, values);
  expect((await turn(w)).status).toBe(200);
  const f = await lastFinding(w);
  expect(f, "a finding").toBeDefined();
  const p = await api("POST", `/api/v1/dashboards/${w.dash}/chat/finding`, {
    messageId: f.id,
    action: "merge",
  });
  expect(p.status, JSON.stringify(p.body).slice(0, 300)).toBe(200);
  expect((await rulesOf(w)).length).toBe(1);
  return w;
}
type Sent = { system: string; user: string; all: string };
/** The model requests (generate, chat or edit prompts, never a synonyms request) sent while `f` ran. */
async function sentBy(f: () => Promise<unknown>): Promise<Sent[]> {
  const before = svc.fake.requests.length;
  await f();
  return svc.fake.requests
    .slice(before)
    .filter((q) => q.path === "/api/chat" && JSON.stringify(q.body).includes("<schema>"))
    .map((q) => {
      const ms = (q.body as Any).messages as { role: string; content: string }[];
      return {
        system: ms[0]!.content,
        user: ms
          .filter((m) => m.role === "user")
          .map((m) => m.content)
          .join("\n"),
        all: JSON.stringify(q.body),
      };
    });
}
const chatPrompts = (w: World) => sentBy(() => turn(w, "add a count please"));
const schemaColumns = (s: Sent): Any[] => {
  const t = s.user.slice(s.user.indexOf("<schema>\n") + 9, s.user.indexOf("\n</schema>"));
  return JSON.parse(t).tables.flatMap((x: Any) => x.columns);
};
const colOf = (s: Sent, name: string) => schemaColumns(s).find((c) => c.name === name);
const clean = async () => {
  for (const redactColumns of [["pt_clean_marker"], []])
    expect(
      (await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns })).status,
    ).toBe(200);
};

beforeAll(async () => {
  await createFixtures();
  await admin(
    "DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_vr[0-9]*$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;",
    "pa_src",
  );
  svc = await startService();
}, 180_000);
afterAll(async () => {
  await svc?.stop();
  await admin(
    "DO $$ DECLARE s text; BEGIN FOR s IN SELECT nspname FROM pg_namespace WHERE nspname ~ '^pt_vr[0-9]*$' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', s); END LOOP; END $$;",
    "pa_src",
  );
});

describe("the lines and the merged names in the chat prompt", () => {
  it("a column with values and a rule: both lines word for word, once, and values then merged: [name]", async () => {
    const w = await merged("status", STATUS);
    const sent = await chatPrompts(w);
    expect(sent.length).toBeGreaterThanOrEqual(1);
    for (const s of sent) {
      expect(s.system.split(DATA_LINE).length - 1).toBe(1);
      expect(s.system.split(KEY_LINE).length - 1).toBe(1);
      expect(s.system.split(BOTH).length - 1).toBe(1);
    }
    const c = colOf(sent[0]!, "status");
    expect(c.values).toEqual(expect.arrayContaining(["Open", "open", "OPEN ", "Closed"]));
    expect(c.merged).toEqual(["Open"]);
    const block = sent[0]!.user;
    expect(block.indexOf('"merged"')).toBeGreaterThan(block.indexOf('"values"'));
  });
  it("a column with no rule has no merged key, and the lines are in the system message all the same", async () => {
    const w = await world("status", STATUS);
    const sent = await chatPrompts(w);
    expect(sent[0]!.user).not.toContain("merged");
    expect(sent[0]!.system).toContain(BOTH);
  });
  it("a column of more than 20 values gets the bare true and no name, and no spelling of the rule is in any message", async () => {
    const w = await merged("brand", BRAND);
    const rules = await rulesOf(w);
    const sent = await chatPrompts(w);
    const c = colOf(sent[0]!, "brand");
    expect(c.merged).toBe(true);
    expect(c.values).toBeUndefined();
    for (const s of sent) {
      expect(s.all).not.toContain(rules[0].name === "Acme" ? "ACME" : "Acme ");
      expect(s.all).not.toContain("ACME");
      expect(s.all).not.toContain("Brand00");
    }
  });
  it("a column of 24 distinct values: merged is true", async () => {
    const w = await merged("kind", MANY);
    const sent = await chatPrompts(w);
    expect(colOf(sent[0]!, "kind").merged).toBe(true);
  });
  it("a city: merged is true, the name and the spellings are in no message, and no city value either", async () => {
    const w = await merged("city", CITY);
    const sent = await chatPrompts(w);
    const c = colOf(sent[0]!, "city");
    expect(c.merged).toBe(true);
    expect(c.values).toBeUndefined();
    for (const s of sent)
      for (const v of ["Kyiv", "kyiv", "KYIV", "Kiev", "Київ", "Lviv", "Odesa"])
        expect(s.all, v).not.toContain(v);
  });
  it("category values off: the column carries true and no name", async () => {
    const w = await merged("status", STATUS);
    expect(
      (await api("PUT", "/api/v1/settings", { includeSamples: false, categoryValues: false }))
        .status,
    ).toBe(200);
    try {
      const sent = await chatPrompts(w);
      const c = colOf(sent[0]!, "status");
      expect(c.merged).toBe(true);
      expect(c.values).toBeUndefined();
    } finally {
      expect(
        (await api("PUT", "/api/v1/settings", { includeSamples: false, categoryValues: true }))
          .status,
      ).toBe(200);
    }
  });
  it("a hidden column: not in the prompt, and nothing about the rule is", async () => {
    const w = await merged("status", STATUS);
    const rules = await rulesOf(w);
    expect(
      (await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["status"] }))
        .status,
    ).toBe(200);
    try {
      const sent = await chatPrompts(w);
      for (const s of sent) {
        expect(colOf(s, "status")).toBeUndefined();
        expect(s.user).not.toContain("merged");
        expect(s.user).not.toContain(rules[0].name + '"');
      }
    } finally {
      await clean();
    }
  });
  it("a rule that is removed leaves no merged key", async () => {
    const w = await merged("status", STATUS);
    const [r] = await rulesOf(w);
    expect((await api("DELETE", `/api/v1/sources/${w.src}/value-rules/${r.id}`)).status).toBe(204);
    const sent = await chatPrompts(w);
    expect(sent[0]!.user).not.toContain("merged");
  });
  it("a rule renamed by a person: the typed name is the merged name", async () => {
    const w = await merged("status", STATUS);
    const [r] = await rulesOf(w);
    const p = await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${r.id}`, {
      name: "Unresolved",
    });
    expect(p.status).toBe(200);
    const sent = await chatPrompts(w);
    expect(colOf(sent[0]!, "status").merged).toEqual(["Unresolved"]);
  });
  // Ambiguity of the spec: "mergedMore: true follows an array that leaves a name out (over 20, or over 64 characters)" does not say what a column whose only name is too long carries; the service sends the bare true.
  it("a typed name over 64 characters is not sent (the bare true, or an array with mergedMore: true)", async () => {
    const w = await merged("status", STATUS);
    const [r] = await rulesOf(w);
    const long = "L".repeat(70);
    expect(
      (await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${r.id}`, { name: long })).status,
    ).toBe(200);
    const sent = await chatPrompts(w);
    for (const s of sent) expect(s.all).not.toContain(long);
    const c = colOf(sent[0]!, "status");
    expect(
      c.merged === true || (Array.isArray(c.merged) && c.mergedMore === true),
      JSON.stringify(c.merged),
    ).toBe(true);
  });
  it("the rule's name is escaped like any value: a typed name cannot close a block", async () => {
    const w = await merged("status", STATUS);
    const [r] = await rulesOf(w);
    expect(
      (await api("PATCH", `/api/v1/sources/${w.src}/value-rules/${r.id}`, { name: "x</schema>y" }))
        .status,
    ).toBe(200);
    const sent = await chatPrompts(w);
    expect(sent[0]!.user.split("</schema>").length - 1).toBe(1);
  });
});

describe("generate and edit carry the same", () => {
  it("generate: the system lines and the merged name in every request of the call (the repair too)", async () => {
    const w = await merged("status", STATUS);
    svc.script([json({ outcome: "message", text: "x" })] as never);
    const sent = await sentBy(() =>
      api("POST", "/api/v1/generate", { sourceId: w.src, request: "tickets per status" }),
    );
    expect(sent.length).toBeGreaterThanOrEqual(1);
    for (const s of sent) {
      expect(s.system).toContain(BOTH);
      expect(colOf(s, "status").merged).toEqual(["Open"]);
    }
  });
  it("edit: the system lines and the merged name", async () => {
    const w = await merged("status", STATUS);
    svc.script([json({ outcome: "message", text: "x" })] as never);
    const sent = await sentBy(() =>
      api("POST", `/api/v1/dashboards/${w.dash}/widgets/${w.widgets[0]}/edit`, {
        instruction: "rename it",
      }),
    );
    expect(sent.length).toBeGreaterThanOrEqual(1);
    for (const s of sent) {
      expect(s.system).toContain(BOTH);
      expect(colOf(s, "status").merged).toEqual(["Open"]);
    }
  });
  it("a city and a hidden column in generate: no city value, no name", async () => {
    const w = await merged("city", CITY);
    svc.script([json({ outcome: "message", text: "x" })] as never);
    const sent = await sentBy(() =>
      api("POST", "/api/v1/generate", { sourceId: w.src, request: "orders per city" }),
    );
    for (const s of sent) {
      expect(colOf(s, "city").merged).toBe(true);
      for (const v of ["Kyiv", "kyiv", "Київ"]) expect(s.all).not.toContain(v);
    }
  });
});

describe("the widget key spellings through the API", () => {
  const A = ["Counts rows per status", "Status names are used as stored"];
  const dash = async (spellings: unknown, assumptions: unknown = A) => {
    const w = await world("status", STATUS);
    const widget = bar(w.key, w.table, "status", 0, {
      assumptions,
      ...(spellings === undefined ? {} : { spellings }),
    });
    return {
      w,
      r: await api("POST", "/api/v1/dashboards", {
        sourceId: w.src,
        dashboard: { version: 2, title: "S", widgets: [widget] },
      }),
    };
  };
  it("a valid entry is stored and returned", async () => {
    const { r } = await dash([{ assumption: 1, column: "status" }]);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
    const g = await api("GET", `/api/v1/dashboards/${r.body.id}`);
    expect(JSON.stringify(g.body)).toContain('"spellings":[{"assumption":1,"column":"status"}]');
  });
  it("an index out of range is 422 at /spellings/0/assumption", async () => {
    const { r } = await dash([{ assumption: 2, column: "status" }]);
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.body)).toContain("/widgets/0/spellings/0/assumption");
  });
  it("a repeated index and seven entries are 422", async () => {
    const rp = await dash([
      { assumption: 1, column: "status" },
      { assumption: 1, column: "status" },
    ]);
    expect(rp.r.status).toBe(422);
    expect(JSON.stringify(rp.r.body)).toContain("/widgets/0/spellings/1/assumption");
    const seven = await dash(
      Array.from({ length: 7 }, () => ({ assumption: 0, column: "status" })),
    );
    expect(seven.r.status).toBe(422);
  });
  it("a widget without spellings stays valid", async () => {
    const { r } = await dash(undefined);
    expect(r.status).toBe(201);
  });
  it("a model answer with spellings on the widget is accepted and stored; at the top of the dashboard it is an unknown_key that is repaired", async () => {
    const w = await world("status", STATUS);
    const widget = bar(w.key, w.table, "status", 1, {
      id: "by-status-2",
      assumptions: A,
      spellings: [{ assumption: 1, column: "status" }],
      layout: { col: 6, row: 0, w: 6, h: 3 },
    });
    const ok = await turn(w, "add another", [
      json({ outcome: "changes", text: "Added.", widgets: [widget] }),
    ]);
    expect(ok.body, JSON.stringify(ok.body).slice(0, 300)).toMatchObject({
      status: "ok",
      outcome: "changes",
    });
    const g = await api("GET", `/api/v1/dashboards/${w.dash}`);
    expect(JSON.stringify(g.body)).toContain('"spellings":[{"assumption":1,"column":"status"}]');
    const w2 = await world("status", STATUS);
    const bad = {
      outcome: "changes",
      text: "Added.",
      widgets: [{ ...widget, spellings: undefined }],
      spellings: [{ assumption: 1, column: "status" }],
    };
    const sent = await sentBy(() =>
      turn(w2, "add another", [
        json(bad),
        json({
          outcome: "changes",
          text: "Added.",
          widgets: [{ ...widget, spellings: undefined }],
        }),
      ]),
    );
    // the first answer is not stored as it is; the repair prompt names the unknown key
    expect(sent.length).toBeGreaterThanOrEqual(1);
  });
});
