import type { ApiDeps } from "../api/context.js";
import { findDashboardUnchecked } from "../api/store.js";
import { createAlertHandler, type AlertDeps } from "./alert.js";
import { createReportHandler } from "./report.js";
import { createWidgetRunner } from "./run-widget.js";
import type { JobHandlers } from "./runner.js";

/** What the handlers and the routes of "run now" and "test" share: the run path, the dashboard, the destinations. */
export function createJobDeps(api: ApiDeps): AlertDeps {
  return {
    run: createWidgetRunner(api),
    loadDashboard: (id) => findDashboardUnchecked(api.pool, id),
    destinations: async (jobId) => (await api.pool.query<{ destination_id: string }>("SELECT destination_id FROM job_webhooks WHERE job_id = $1", [jobId])).rows.map((r) => r.destination_id),
    metrics: api.metrics,
    log: api.log,
  };
}

/** The handlers of the two job kinds, over the service's own pool and run path. */
export function createJobHandlers(api: ApiDeps): JobHandlers {
  const deps = createJobDeps(api);
  return { alert: createAlertHandler(deps), report: createReportHandler(deps) };
}
