import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { Dashboard } from "@paneloom/catalog";
import { createApi } from "../src/api.js";
import { DashboardCanvas } from "../src/canvas/index.js";
import { EnvContext } from "../src/env.js";
import { NO_RULES, ValueRulesContext, useValueRulesState, type ValueRulesState } from "../src/value-rules.js";
import type { ValueRuleView } from "../src/types.js";
import type { Role, RunResult, SourceView } from "../src/types.js";
import { D, fakeApi, memoryStorage, T, type Answer } from "./helpers.js";

export const MONTHS = [1, 2, 3, 4, 5, 6].map((n) => ({ month: `2026-0${n}-01T00:00:00.000Z`, lead_count: n * 10 }));
export const STAGES = ["new", "qualified", "won", "lost"].map((stage, i) => ({ stage, lead_count: (i + 1) * 5 }));
export const LEADS = Array.from({ length: 25 }, (_, i) => ({
  name: `Lead ${i + 1}`,
  stage: i % 2 ? "won" : "new",
  created: `2026-01-${String((i % 28) + 1).padStart(2, "0")}T10:00:00.000Z`,
}));

const result = (columns: RunResult["columns"], rows: Record<string, unknown>[], sql: string, extra: Partial<RunResult> = {}): RunResult => ({
  columns, rows, rowCount: rows.length, truncated: false, durationMs: 4, sql, params: [], ...extra,
});
const m = (alias: string) => ({ alias, kind: "measure" as const, type: "number" });
const d = (alias: string, type = "text") => ({ alias, kind: "dimension" as const, type });

export const RUN: Record<string, RunResult> = {
  "leads-total": result([m("lead_count")], [{ lead_count: 30 }], "SELECT count(*) AS lead_count FROM crm.leads"),
  "leads-per-month": result([d("month", "timestamp"), m("lead_count")], MONTHS, "SELECT 1"),
  "leads-by-stage": result([d("stage"), m("lead_count")], STAGES, "SELECT 2"),
  "recent-leads": result([d("name"), d("stage"), d("created", "timestamp")], LEADS, "SELECT 3"),
};

export const ok = (id: string): Answer => ({ body: RUN[id] });

export function answerAll(api: ReturnType<typeof fakeApi>, dashboardId = "d1", ids = Object.keys(RUN)) {
  for (const id of ids) api.on("POST", `/api/v1/dashboards/${dashboardId}/widgets/${id}/run`, () => ok(id));
}

/** matchMedia that answers min/max-width queries for a viewport of `width` px. */
export function viewport(width: number) {
  // jsdom measures nothing: the grid falls back to the window width
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  window.matchMedia = ((q: string) => {
    const min = /min-width:\s*(\d+)px/.exec(q);
    const max = /max-width:\s*(\d+)px/.exec(q);
    const matches = (min ? width >= Number(min[1]) : true) && (max ? width <= Number(max[1]) : true);
    return { matches, media: q, addEventListener: () => {}, removeEventListener: () => {} };
  }) as unknown as typeof window.matchMedia;
}

function RulesProvider({ read, onRules, children }: { read: () => Promise<{ rules: ValueRuleView[] }>; onRules?: ((s: ValueRulesState) => void) | undefined; children: ReactNode }) {
  const state = useValueRulesState("s1", read);
  onRules?.(state);
  return <ValueRulesContext.Provider value={state}>{children}</ValueRulesContext.Provider>;
}

type CanvasOptions = { dashboard?: Dashboard; version?: number; layoutRevision?: number; now?: () => number; onRecord?: (r: unknown) => void; onAsk?: (widgetId: string, text: string) => void; onScope?: (widgetId: string | undefined) => void; id?: string; role?: Role; heading?: boolean; sourceList?: SourceView[]; rules?: ValueRulesState; /** The rules as the page reads them (the Dashboard's own hook, with `rules` of the given list); `onRules` gets its state at every render. */ read?: () => Promise<{ rules: ValueRuleView[] }>; onRules?: (s: ValueRulesState) => void };

export function renderCanvas(api: ReturnType<typeof fakeApi>, o: CanvasOptions = {}) {
  const env = {
    api: createApi({ fetch: api.fetch, storage: memoryStorage({ "paneloom.token": T }), onUnauthorized: () => {} }),
    now: o.now ?? (() => Date.now()),
    navigate: () => {},
    replace: () => {},
    ...(o.role && { me: { kind: "user" as const, role: o.role, label: "Ada" } }),
  };
  const user = userEvent.setup();
  const tree = (p: CanvasOptions) => (
    <EnvContext.Provider value={env}>
      {p.heading && <h1 tabIndex={-1}>Overview</h1>}
      {p.read ? (
        <RulesProvider read={p.read} onRules={p.onRules}>
          <DashboardCanvas record={{ id: p.id ?? "d1", version: p.version ?? 3, ...(p.layoutRevision !== undefined && { layoutRevision: p.layoutRevision }), dashboard: p.dashboard ?? D }} onRecord={p.onRecord} onAsk={p.onAsk} onScope={p.onScope} sourceList={p.sourceList} />
        </RulesProvider>
      ) : (
        <ValueRulesContext.Provider value={p.rules ?? NO_RULES}>
          <DashboardCanvas record={{ id: p.id ?? "d1", version: p.version ?? 3, ...(p.layoutRevision !== undefined && { layoutRevision: p.layoutRevision }), dashboard: p.dashboard ?? D }} onRecord={p.onRecord} onAsk={p.onAsk} onScope={p.onScope} sourceList={p.sourceList} />
        </ValueRulesContext.Provider>
      )}
    </EnvContext.Provider>
  );
  const view = render(tree(o));
  /** The parent passes a newer record, as after a reload elsewhere. */
  const update = (p: CanvasOptions) => view.rerender(tree({ ...o, ...p }));
  return { user, update, ...view };
}
