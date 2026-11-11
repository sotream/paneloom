import { useEffect, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { InspectorPanel, Tabs, type PanelMode } from "@paneloom/design-system";
import { useCan } from "../env.js";
import type { Dashboard, RunResult } from "../types.js";
import { periodText } from "./period.js";
import { QueryTab } from "./query-tab.js";
import { EditForm } from "./tools.js";

export type InspectorTab = "query" | "edit";
/** `opener` is the button the panel was opened from, to give focus back to it (a rename changes its name, so it is found by kind). */
export type Selection = { widgetId: string; tab: InspectorTab; opener: InspectorTab } | undefined;

const LABEL = { KpiCard: "KPI card", LineChart: "Line chart", BarChart: "Bar chart", DataTable: "Table", Filter: "Filter" } as const;
export const componentLabel = (c: Widget["component"]): string => LABEL[c];

export function WidgetInspector({
  dashboardId,
  version,
  dashboard,
  title,
  widget,
  result,
  tab,
  mode,
  onTab,
  onClose,
  onApplied,
  onGone,
}: {
  dashboardId: string;
  version: number;
  dashboard: Dashboard;
  title: string;
  widget: Widget;
  /** The last successful run of the widget, if there is one. */
  result?: RunResult | undefined;
  tab: InspectorTab;
  mode: PanelMode;
  onTab: (t: InspectorTab) => void;
  onClose: () => void;
  onApplied: (version: number, dashboard: Dashboard) => void;
  onGone: () => void;
}) {
  const editor = useCan("editor");
  // text for the Edit field, set by "Change" on an assumption; a new one makes a fresh form
  const [prefill, setPrefill] = useState<{ widgetId: string; text: string; n: number }>();
  // the prefilled text belongs to one visit of the Edit tab: leaving it, or another widget, drops it
  useEffect(() => {
    if (tab !== "edit") setPrefill(undefined);
  }, [tab]);
  const items = editor
    ? [{ id: "query", label: "Query" }, { id: "edit", label: "Edit" }]
    : [{ id: "query", label: "Query" }];
  const value = editor ? tab : "query";
  const mine = prefill?.widgetId === widget.id ? prefill : undefined;
  return (
    <InspectorPanel title={title} meta={`${componentLabel(widget.component)} · ${periodText(widget)}`} mode={mode} onClose={onClose}>
      <Tabs label={`${title} inspector`} items={items} value={value} onChange={(id) => onTab(id as InspectorTab)}>
        {value === "edit" ? (
          <EditForm
            key={`${widget.id}:${mine?.n ?? 0}`}
            dashboardId={dashboardId}
            widget={widget}
            initial={mine?.text ?? ""}
            onApplied={onApplied}
            onGone={onGone}
            onClose={onClose}
          />
        ) : (
          <QueryTab
            dashboardId={dashboardId}
            version={version}
            dashboard={dashboard}
            widget={widget}
            result={result}
            onChangeNote={(text) => {
              setPrefill({ widgetId: widget.id, text, n: (prefill?.n ?? 0) + 1 });
              onTab("edit");
            }}
            onSaved={onApplied}
            onConflict={onGone}
          />
        )}
      </Tabs>
    </InspectorPanel>
  );
}
