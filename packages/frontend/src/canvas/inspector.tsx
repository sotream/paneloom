import { useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { InspectorPanel, Tabs, type PanelMode } from "@paneloom/design-system";
import { useCanEdit } from "../env.js";
import type { Dashboard, Hints, RequestFilter, RunResult, SourceView } from "../types.js";
import { periodText } from "./period.js";
import { withAppliedPeriod } from "./effective.js";
import { QueryTab } from "./query-tab.js";
import { EditTab } from "./edit-tab.js";
import type { FocusRequest } from "./settings.js";
import { AlertsTab, isAlertable, type ThresholdPreview } from "./alerts-tab.js";
import type { AlertView } from "../api.js";

export type InspectorTab = "query" | "edit" | "alerts";
/** The alerts of the dashboard, for the Alerts tab; absent where the caller has no Alerts tab (a viewer, a level below `edit`). */
export type InspectorAlerts = {
  list: AlertView[] | undefined;
  failed: boolean;
  reload: () => Promise<void>;
  /** The alert whose form a deep link opens. */
  openId?: string | undefined;
  onPreview: (p: ThresholdPreview | undefined) => void;
};
/** `opener` is the button the panel was opened from, to give focus back to it (a rename changes its name, so it is found by kind). */
export type Selection = { widgetId: string; tab: InspectorTab; opener: InspectorTab; alertId?: string } | undefined;

const LABEL = { KpiCard: "KPI card", LineChart: "Line chart", BarChart: "Bar chart", DataTable: "Table", Filter: "Filter" } as const;
export const componentLabel = (c: Widget["component"]): string => LABEL[c];

export function WidgetInspector({
  dashboardId,
  version,
  layoutRevision,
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
  alerts,
  sourceList,
}: {
  dashboardId: string;
  version: number;
  /** The layout revision of `version` the canvas shows (widget-rows): a save sends it, so it never puts back a layout another editor saved. */
  layoutRevision?: number | undefined;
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
  alerts?: InspectorAlerts | undefined;
  sourceList?: SourceView[] | undefined;
}) {
  const editor = useCanEdit();
  // a Settings field to focus when the Edit tab opens ("Change" on the direction line of the Query tab)
  const [focus, setFocus] = useState<FocusRequest>();
  // the Alerts tab: a KPI card or a line chart, for an editor or an admin with `edit` on the dashboard
  const showAlertsTab = editor && !!alerts && isAlertable(widget);
  const items = [{ id: "query", label: "Query" }, ...(editor ? [{ id: "edit", label: "Edit" }] : []), ...(showAlertsTab ? [{ id: "alerts", label: "Alerts" }] : [])];
  const value = !editor || (tab === "alerts" && !showAlertsTab) ? "query" : tab;
  return (
    <InspectorPanel title={title} meta={`${componentLabel(widget.component)} · ${periodText(withAppliedPeriod(widget, result))}`} mode={mode} onClose={onClose}>
      <Tabs label={`${title} inspector`} items={items} value={value} onChange={(id) => onTab(id as InspectorTab)}>
        {value === "alerts" && alerts && isAlertable(widget) ? (
          <AlertsTab
            key={widget.id}
            dashboardId={dashboardId}
            widget={widget}
            title={title}
            result={result}
            alerts={alerts.list?.filter((a) => a.widgetId === widget.id)}
            failed={alerts.failed}
            openId={alerts.openId}
            onChanged={alerts.reload}
            onRetry={() => void alerts.reload()}
            onPreview={alerts.onPreview}
          />
        ) : value === "edit" ? (
          <EditTab
            dashboardId={dashboardId}
            version={version}
            layoutRevision={layoutRevision}
            dashboard={dashboard}
            widget={widget}
            title={title}
            alerts={isAlertable(widget) ? alerts?.list : undefined}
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
            {...(sourceList && { sourceList })}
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
