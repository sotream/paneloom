import type { Widget } from "@paneloom/catalog";
import { queryDetails } from "@paneloom/catalog/describe-query";
import { InspectorPanel, Tabs, type PanelMode } from "@paneloom/design-system";
import { useCan } from "../env.js";
import type { Dashboard, RunResult } from "../types.js";
import { Notice } from "../ui/index.js";
import { EditForm } from "./tools.js";

export type InspectorTab = "query" | "edit";
/** `opener` is the button the panel was opened from, to give focus back to it (a rename changes its name, so it is found by kind). */
export type Selection = { widgetId: string; tab: InspectorTab; opener: InspectorTab } | undefined;

const LABEL = { KpiCard: "KPI card", LineChart: "Line chart", BarChart: "Bar chart", DataTable: "Table", Filter: "Filter" } as const;
export const componentLabel = (c: Widget["component"]): string => LABEL[c];

/** The period of a query as one phrase, or "All time". `queryDetails` writes each period as `period: <field> from <a> to <b>`. */
export function periodText(widget: Widget): string {
  const p = queryDetails(widget.query).period;
  return p === null ? "All time" : p.split("; ").map((x) => x.replace(/^period: /, "")).join("; ");
}

export function WidgetInspector({
  dashboardId,
  title,
  widget,
  tab,
  mode,
  onTab,
  onClose,
  onApplied,
  onGone,
}: {
  dashboardId: string;
  title: string;
  widget: Widget;
  /** Set when the widget has a run result; the Query tab will use it. */
  result?: RunResult;
  tab: InspectorTab;
  mode: PanelMode;
  onTab: (t: InspectorTab) => void;
  onClose: () => void;
  onApplied: (version: number, dashboard: Dashboard) => void;
  onGone: () => void;
}) {
  const editor = useCan("editor");
  const items = editor
    ? [{ id: "query", label: "Query" }, { id: "edit", label: "Edit" }]
    : [{ id: "query", label: "Query" }];
  const value = editor ? tab : "query";
  return (
    <InspectorPanel title={title} meta={`${componentLabel(widget.component)} · ${periodText(widget)}`} mode={mode} onClose={onClose}>
      <Tabs label={`${title} inspector`} items={items} value={value} onChange={(id) => onTab(id as InspectorTab)}>
        {value === "edit" ? (
          <EditForm
            key={widget.id}
            dashboardId={dashboardId}
            widget={widget}
            onApplied={onApplied}
            onGone={onGone}
            onClose={onClose}
          />
        ) : (
          <Notice tone="info">The query of this widget shows here.</Notice>
        )}
      </Tabs>
    </InspectorPanel>
  );
}
