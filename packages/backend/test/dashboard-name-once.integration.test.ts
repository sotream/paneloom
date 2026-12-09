/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";

// dashboard-name-once (#943): AI names a dashboard once; a restore keeps the name; Undo of a chat rename brings it back.
let svc: Service;
let sourceId: string;
const dash = D as unknown as { title: string; widgets: any[] };
const clone = <T>(v: T): T => structuredClone(v);
const HINT = "To rename the dashboard, tell me the exact name, like “Rename this to Sales”, or use the pencil.";
const chat = (id: string, message: string, baseVersion: number) => svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion });
const answer = (widgets: unknown[], more: Record<string, unknown> = {}) => json({ outcome: "changes", text: "Done.", widgets, ...more });
const make = async (title: string, widgets: any[] = []) => (await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title, widgets } })).body.id as string;
const titleOf = async (id: string) => (await svc.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.title as string;
const total = () => ({ ...clone(dash.widgets[0]), id: "total", props: { title: "Total", format: "number" } });

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  sourceId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("the name is set once by AI", () => {
  it("a named draft keeps its name with the first widget", async () => {
    const id = await make("Nina test");
    svc.script([answer([total()], { title: "Revenue overview" })]);
    const r = await chat(id, "Revenue per month", 1);
    expect([r.body.outcome, r.body.dashboard.title, await titleOf(id)]).toEqual(["changes", "Nina test", "Nina test"]);
  });

  it("an unnamed dashboard is named by its first widget, and then not again", async () => {
    const id = await make("Untitled dashboard");
    svc.script([answer([total()], { title: "Revenue overview" })]);
    expect((await chat(id, "Revenue", 1)).body.dashboard.title).toBe("Revenue overview");
    svc.script([answer([{ ...total(), props: { title: "Total 2", format: "number" } }], { title: "Monthly revenue" })]);
    expect((await chat(id, "Change the total", 2)).body.dashboard.title).toBe("Revenue overview");
    expect(await titleOf(id)).toBe("Revenue overview");
  });

  it("rename by asking applies when the message and the answer both name it", async () => {
    const id = await make("Revenue overview", [total()]);
    svc.script([answer([total()], { title: "Sales", text: "Renamed the dashboard to Sales." })]);
    const r = await chat(id, "Rename this to “Sales”", 1);
    expect([r.body.dashboard.title, r.body.assistant.text]).toEqual(["Sales", "Renamed the dashboard to Sales."]);
  });

  it("a title the person did not ask for is dropped and the widgets are kept", async () => {
    const id = await make("Sales", [total()]);
    svc.script([answer([{ ...total(), id: "second", layout: { ...total().layout, row: 20 } }], { title: "Orders by region", text: "Added a bar chart of orders by region." })]);
    const r = await chat(id, "Add a bar chart of orders", 1);
    expect([r.body.outcome, r.body.dashboard.title, r.body.dashboard.widgets.length]).toEqual(["changes", "Sales", 2]);
  });

  it("a rename the message does not spell out becomes the fixed message and no version", async () => {
    const id = await make("Revenue overview", [total()]);
    svc.script([answer([total()], { title: "Sales", text: "Renamed the dashboard to Sales." })]);
    const r = await chat(id, "Call it something shorter", 1);
    expect([r.body.outcome, r.body.assistant.text, r.body.version, await titleOf(id)]).toEqual(["message", HINT, 1, "Revenue overview"]);
    expect((await svc.api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions).toHaveLength(1);
  });
});

describe("restore and Undo", () => {
  async function renamed() {
    const id = await make("Revenue overview", [total()]);
    svc.script([answer([total()], { title: "Sales", text: "Renamed the dashboard to Sales." })]);
    expect((await chat(id, "Rename this to Sales", 1)).body.dashboard.title).toBe("Sales");
    return id;
  }
  it("a restore keeps the current name", async () => {
    const id = await renamed();
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 });
    expect([r.status, r.body.dashboard.title]).toEqual([200, "Sales"]);
  });
  it("Undo of a chat rename brings the earlier name back", async () => {
    const id = await renamed();
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1, undoTurn: true });
    expect(r.body.dashboard.title).toBe("Revenue overview");
  });
  it("Undo of the turn that AI named keeps AI's name", async () => {
    const id = await make("Untitled dashboard");
    svc.script([answer([total()], { title: "Revenue overview" })]);
    await chat(id, "Revenue", 1);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1, undoTurn: true });
    expect([r.body.dashboard.widgets, r.body.dashboard.title]).toEqual([[], "Revenue overview"]);
  });
  it("undoTurn on a save keeps the current name; a bad undoTurn is 400", async () => {
    const id = await make("A", [total()]);
    await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: { version: 2, title: "B", widgets: [total()] } });
    expect((await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1, undoTurn: true })).body.dashboard.title).toBe("B");
    expect((await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1, undoTurn: "yes" })).status).toBe(400);
  });
});
