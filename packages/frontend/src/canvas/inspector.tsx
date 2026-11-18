import { useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { InspectorPanel, Tabs, type PanelMode } from "@paneloom/design-system";
import { useCan } from "../env.js";
import type { Dashboard, Hints, RequestFilter, RunResult } from "../types.js";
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
  hints,
  filters,
  tab,
  mode,
  onTab,
  onClose,
  onAsk,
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
  /** Suggested SQL held with the widget's last answer (a run's, or a refusal's). */
  hints?: Hints | undefined;
  /** The dashboard filters with a value, sent with Copy for AI and Copy SQL. */
  filters?: RequestFilter[] | undefined;
  tab: InspectorTab;
  mode: PanelMode;
  onTab: (t: InspectorTab) => void;
  onClose: () => void;
  /** "Change" on an assumption: the sentence goes to the chat box. */
  onAsk: (text: string) => void;
  /** A manual save (Settings, a pin, Undo) went through. */
  onSaved: (version: number, dashboard: Dashboard) => void;
  onGone: () => void;
  /** "Change period" of the empty state: the Query tab focuses its Period row. */
  periodFocus?: { widgetId: string; n: number } | undefined;
}) {
  const editor = useCan("editor");
  // a Settings field to focus when the Edit tab opens ("Change" on the direction line of the Query tab)
  const [focus, setFocus] = useState<FocusRequest>();
  const items = editor
    ? [{ id: "query", label: "Query" }, { id: "edit", label: "Edit" }]
    : [{ id: "query", label: "Query" }];
  const value = editor ? tab : "query";
  return (
    <InspectorPanel title={title} meta={`${componentLabel(widget.component)} · ${periodText(withAppliedPeriod(widget, result))}`} mode={mode} onClose={onClose}>
      <Tabs label={`${title} inspector`} items={items} value={value} onChange={(id) => onTab(id as InspectorTab)}>
        {value === "edit" ? (
          <EditTab
            dashboardId={dashboardId}
            version={version}
            dashboard={dashboard}
            widget={widget}
            focus={focus}
            onSaved={onSaved}
            onGone={onGone}
          />
        ) : (
          <QueryTab
            dashboardId={dashboardId}
            version={version}
            widget={widget}
            result={result}
            {...(hints && { hints })}
            {...(filters && { filters })}
            {...(periodFocus?.widgetId === widget.id && { focusPeriod: periodFocus.n })}
            onChangeNote={onAsk}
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
