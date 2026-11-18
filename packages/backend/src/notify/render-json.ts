import type { Notice } from "./notice.js";

export type JsonOptions = { id: string; createdAt: Date; publicUrl?: string };

/** The webhook body: named fields of the notice only, nothing else. Bytes are stable for a retry. */
export function renderJson(n: Notice, o: JsonOptions): string {
  const dashboard: { id: string; title: string; url?: string } = { id: n.dashboard.id, title: n.dashboard.title };
  if (o.publicUrl !== undefined) dashboard.url = `${o.publicUrl.replace(/\/+$/, "")}/#/dashboards/${n.dashboard.id}`;
  const body: Record<string, unknown> = {
    id: o.id,
    type: n.event,
    createdAt: o.createdAt.toISOString(),
    test: n.test,
    job: { id: n.job.id, kind: n.job.kind, name: n.job.name },
    dashboard,
  };
  if (n.alert !== undefined) {
    body.alert = { operator: n.alert.operator, threshold: n.alert.threshold, state: n.alert.state, previousState: n.alert.previousState };
  }
  body.items = n.items.map((i) => {
    const item: Record<string, unknown> = { title: i.title, status: i.status, value: i.value, formatted: i.formatted };
    if (i.bucket !== undefined) item.bucket = i.bucket;
    return item;
  });
  return JSON.stringify(body);
}
