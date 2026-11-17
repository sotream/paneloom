/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";

// Security audit M2, end to end with a scripted model and fake data: hidden columns (`ssn` by its name, `email` by Settings) are not in the
// prompt, cannot be put in a dashboard by the model or by hand, and a stored widget that reads one is refused at the run.
let svc: Service;
let sourceId: string;
const clone = <T>(v: T): T => structuredClone(v);
const dash = D as unknown as { title: string; widgets: any[] };
const settings = (redactColumns: string[]) => svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns });
const prompts = () => JSON.stringify(svc.fake.requests.filter((q) => q.path === "/api/chat").map((q) => q.body));

const contacts = (fields = ["email", "ssn"], id = "contacts") => {
  const w = clone(dash.widgets[3]);
  w.id = id;
  w.layout = { ...w.layout, row: id === "contacts" ? 20 : w.layout.row };
  w.props = { title: "Contacts", columns: fields.map((f) => ({ field: f, label: f, type: "text", priority: 1 })) };
  w.query = { ...w.query, dimensions: fields.map((f) => ({ field: f, alias: f })), orderBy: [], limit: 10000 };
  return w;
};
const withContacts = (fields?: string[]) => ({ ...clone(dash), widgets: [...clone(dash).widgets.slice(0, 3), contacts(fields)] });

beforeAll(async () => {
  await createFixtures();
  await admin(
    `ALTER TABLE crm.leads ADD COLUMN email text, ADD COLUMN ssn text;
     UPDATE crm.leads SET email = 'person' || id || '@example.test', ssn = '000-00-' || lpad(id::text, 4, '0');
     GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_reader;`,
    "pa_src",
  );
  svc = await startService();
  sourceId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
  expect((await settings(["email"])).status).toBe(200);
});
afterAll(async () => {
  await svc?.stop();
});

describe("a hidden column never reaches the model and cannot be queried through its answer", () => {
  it("generate: the prompt has neither name, and the scripted DataTable over them is not kept", async () => {
    svc.script([json(withContacts())]);
    const r = await svc.api("POST", "/api/v1/generate", { sourceId, request: "Show the leads" });
    expect(r.status).toBe(200);
    expect(r.body.status).not.toBe("ok");
    // a partial result keeps the widgets that validate; the one over the hidden columns is not among them
    const kept = r.body.dashboardId ? (await svc.api("GET", `/api/v1/dashboards/${r.body.dashboardId}`)).body.dashboard.widgets : [];
    expect(JSON.stringify(kept)).not.toMatch(/email|ssn/);
    for (const name of ["email", "ssn"]) expect(prompts()).not.toContain(`\\"name\\":\\"${name}\\"`);
    expect(prompts()).toContain("created_at");
  });

  it("edit and chat: the same answer is refused", async () => {
    const id = (await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: dash })).body.id as string;
    svc.script([json(contacts(["email", "ssn"], "recent-leads"))]);
    const e = await svc.api("POST", `/api/v1/dashboards/${id}/widgets/recent-leads/edit`, { instruction: "Show contact details" });
    expect(e.body.status).toBe("failed");
    svc.script([json({ outcome: "changes", text: "Done.", widgets: [contacts()] })]);
    const c = await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "Show contact details", baseVersion: 1 });
    expect(c.body.outcome).not.toBe("changes");
    expect((await svc.api("GET", `/api/v1/dashboards/${id}`)).body.version).toBe(1);
  });

  it("a hand save over a hidden column is an unknown column (the default pattern and the Settings list)", async () => {
    for (const fields of [["ssn"], ["email"]]) {
      const r = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: withContacts(fields) });
      expect([r.status, r.body.error]).toEqual([422, "invalid_dashboard"]);
      expect(JSON.stringify(r.body.issues)).toContain("unknown_column");
    }
  });

  it("a stored widget over a column that became hidden is refused at the run, and runs again when the column is shown", async () => {
    await settings([]);
    const stored = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: withContacts(["email"]) });
    expect(stored.status).toBe(201);
    const run = () => svc.api("POST", `/api/v1/dashboards/${stored.body.id}/widgets/contacts/run`);
    expect((await run()).status).toBe(200);
    await settings(["email"]);
    const refused = await run();
    expect([refused.status, refused.body.error, refused.body.message]).toEqual([422, "query_rejected", "The query was rejected (column_hidden)."]);
    expect(JSON.stringify(refused.body)).not.toContain("example.test");
    await settings([]);
    expect((await run()).status).toBe(200);
  });
});
