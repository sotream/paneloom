import { useEffect, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { InspectorPanel, Tabs, type PanelMode } from "@paneloom/design-system";
import { useCan } from "../env.js";
import type { Dashboard, RequestFilter, RunResult } from "../types.js";
import { periodText } from "./period.js";
import { withAppliedPeriod } from "./effective.js";
import { QueryTab } from "./query-tab.js";
import { EditTab } from "./edit-tab.js";
import type { FocusRequest } from "./settings.js";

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
  filters,
  tab,
  mode,
  onTab,
  onClose,
  onApplied,
  onSaved,
  onGone,
  periodFocus,
}: {
  dashboardId: string;
  version: number;
  dashboard: Dashboard;
  title: string;
  widget: Widget;
  /** The last successful run of the widget, if there is one. */
  result?: RunResult | undefined;
  /** The dashboard filters with a value, sent with Copy for AI and Copy SQL. */
  filters?: RequestFilter[] | undefined;
  tab: InspectorTab;
  mode: PanelMode;
  onTab: (t: InspectorTab) => void;
  onClose: () => void;
  onApplied: (version: number, dashboard: Dashboard) => void;
  /** A manual save (Settings, a pin, Undo) went through. */
  onSaved: (version: number, dashboard: Dashboard) => void;
  onGone: () => void;
  /** "Change period" of the empty state: the Query tab focuses its Period row. */
  periodFocus?: { widgetId: string; n: number } | undefined;
}) {
  const editor = useCan("editor");
  // text for the Edit field, set by "Change" on an assumption; a new one makes a fresh form
  const [prefill, setPrefill] = useState<{ widgetId: string; text: string; n: number }>();
  // a Settings field to focus when the Edit tab opens ("Change" on the direction line of the Query tab)
  const [focus, setFocus] = useState<FocusRequest>();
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
    <InspectorPanel title={title} meta={`${componentLabel(widget.component)} · ${periodText(withAppliedPeriod(widget, result))}`} mode={mode} onClose={onClose}>
      <Tabs label={`${title} inspector`} items={items} value={value} onChange={(id) => onTab(id as InspectorTab)}>
        {value === "edit" ? (
          <EditTab
            formKey={`${widget.id}:${mine?.n ?? 0}`}
            dashboardId={dashboardId}
            version={version}
            dashboard={dashboard}
            widget={widget}
            initial={mine?.text ?? ""}
            focus={focus}
            onApplied={onApplied}
            onSaved={onSaved}
            onGone={onGone}
          />
        ) : (
          <QueryTab
            dashboardId={dashboardId}
            version={version}
            widget={widget}
            result={result}
            {...(filters && { filters })}
            {...(periodFocus?.widgetId === widget.id && { focusPeriod: periodFocus.n })}
            onChangeNote={(text) => {
              setPrefill({ widgetId: widget.id, text, n: (prefill?.n ?? 0) + 1 });
              onTab("edit");
            }}
            onChangeField={(field) => {
              setFocus({ widgetId: widget.id, field, n: (focus?.n ?? 0) + 1 });
              onTab("edit");
            }}
          />
        )}
      </Tabs>
    </InspectorPanel>
  );
}
