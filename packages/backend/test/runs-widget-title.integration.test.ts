import { afterEach, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, startService, type Service } from "./api-harness.js";

// audit-log "An entry names its widget": the title is read from the dashboard's current version when the log is read.
let svc: Service | undefined;
afterEach(async () => {
  await svc?.stop();
  svc = undefined;
});

type Entry = { kind: string; widgetId?: string; widgetTitle?: string; dashboardId: string | null };

describe("GET /api/v1/runs widgetTitle", () => {
  it("follows the current version, and is left out when the widget or the dashboard is gone", async () => {
    await createFixtures();
    svc = await startService();
    const api = svc.api.bind(svc);
    const src = await api("POST", "/api/v1/sources", crmBody);
    const dash = await api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: D });
    const id = dash.body.id as string;
    const w = D.widgets[0]!.id;
    expect((await api("POST", `/api/v1/dashboards/${id}/widgets/${w}/run`, {})).status).toBe(200);
    const runs = async () => ((await api("GET", "/api/v1/runs?kind=run")).body.runs as Entry[]);
    expect(await runs()).toEqual([expect.objectContaining({ widgetId: w, widgetTitle: "Leads" })]);

    // renamed: the new title
    const doc = JSON.parse(JSON.stringify(D)) as typeof D & { widgets: { id: string; props: { title: string } }[] };
    doc.widgets[0]!.props.title = "Leads this month";
    expect((await api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: doc })).status).toBe(200);
    expect((await runs())[0]).toMatchObject({ widgetId: w, widgetTitle: "Leads this month" });

    // widget removed: the id stays, the title goes
    const fewer = { ...doc, widgets: doc.widgets.filter((x) => x.id !== w) };
    expect((await api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 2, dashboard: fewer })).status).toBe(200);
    const gone = (await runs())[0]!;
    expect(gone.widgetId).toBe(w);
    expect("widgetTitle" in gone).toBe(false);

    // dashboard deleted: the same
    expect((await api("DELETE", `/api/v1/dashboards/${id}`)).status).toBe(204);
    const orphan = (await runs())[0]!;
    expect(orphan.widgetId).toBe(w);
    expect("widgetTitle" in orphan).toBe(false);
  });
});
