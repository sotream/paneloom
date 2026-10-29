import { useState, useId, type CSSProperties } from "react";
import type { Widget } from "@paneloom/catalog";
import { BarChart, LineChart } from "../charts/Charts.js";
import { useCan, useEnv } from "../env.js";
import { useMedia } from "../hooks.js";
import type { DashboardRecord, RunResult } from "../types.js";
import { Badge, Button, Notice, Skeleton } from "../ui/index.js";
import { DataTable, FilterControl, KpiCard, narrow, type FilterValue } from "./widgets.js";
import { EditForm, QueryView } from "./tools.js";
import { useRuns, type WState } from "./runs.js";

type Rec = Pick<DashboardRecord, "id" | "version" | "dashboard">;

export interface DashboardCanvasProps {
  /** The dashboard to show; `id` and `version` are the stored ones. */
  record: Rec;
  /** Called when an edit or an undo replaced the dashboard with a newer version. */
  onRecord?: (record: Rec) => void;
}

const titleOf = (w: Widget) => ("label" in w.props ? w.props.label : w.props.title) ?? { KpiCard: "KPI", LineChart: "Line chart", BarChart: "Bar chart", DataTable: "Data table", Filter: "Filter" }[w.component];

const RUN_ERRORS: Record<string, string> = {
  query_timeout: "The query took too long.",
  source_unreachable: "The data source could not be reached.",
  query_rejected: "This query can't be run on the source as it is. Try editing the widget.",
};

const byPosition = (a: Widget, b: Widget) => a.layout.row - b.layout.row || a.layout.col - b.layout.col;

export function DashboardCanvas({ record, onRecord }: DashboardCanvasProps) {
  const { api } = useEnv();
  const [cur, setCur] = useState<Rec>(record);
  // The parent passing another dashboard, or a newer version of this one, replaces what is shown.
  if (record.id !== cur.id || record.version > cur.version) setCur(record);
  const [undo, setUndo] = useState<{ dashboardId: string; beforeVersion: number }>();
  const [note, setNote] = useState<{ tone: "info" | "danger"; text: string }>();
  const [filters, setFilters] = useState<Record<string, FilterValue>>({});
  const wide = useMedia("(min-width: 1024px)");
  const tablet = useMedia("(min-width: 640px)");

  const widgets = [...cur.dashboard.widgets].sort(byPosition);
  const { states, retry, cancel } = useRuns(cur.id, widgets);

  const replace = (r: Rec) => {
    setCur(r);
    onRecord?.(r);
  };
  async function reload() {
    try {
      const r = await api.getDashboard(cur.id);
      replace({ id: r.id, version: r.version, dashboard: r.dashboard });
    } catch {
      // the next action will show the failure
    }
  }
  async function revert() {
    if (!undo || undo.dashboardId !== cur.id) return;
    setNote(undefined);
    try {
      const r = await api.revert(cur.id, undo.beforeVersion);
      replace({ id: r.id, version: r.version, dashboard: r.dashboard });
      setUndo(undefined);
      setNote({ tone: "info", text: "Change undone." });
    } catch {
      setNote({ tone: "danger", text: "The change could not be undone." });
    }
  }

  const filterWidgets = widgets.filter((w): w is Extract<Widget, { component: "Filter" }> => w.component === "Filter");
  const aliasOf = (w: Widget) => w.query.dimensions[0]?.alias ?? "";
  const targetsOf = (f: (typeof filterWidgets)[number]) =>
    widgets.filter((w) => w.component !== "Filter" && w.id !== f.id && (f.props.targets ? f.props.targets.includes(w.id) : true));
  const hasColumn = (w: Widget, alias: string) => !!states[w.id]?.result?.columns.some((c) => c.alias === alias);

  function rowsFor(w: Widget, result: RunResult): RunResult {
    let rows = result.rows;
    for (const f of filterWidgets) {
      const alias = aliasOf(f);
      if (targetsOf(f).some((t) => t.id === w.id) && result.columns.some((c) => c.alias === alias)) {
        rows = narrow(rows, alias, f.props.control, filters[f.id]);
      }
    }
    return rows === result.rows ? result : { ...result, rows };
  }

  const gridStyle: CSSProperties = {
    display: "grid",
    gridTemplateColumns: wide ? "repeat(var(--layout-columns), minmax(0, 1fr))" : tablet ? "repeat(6, minmax(0, 1fr))" : "minmax(0, 1fr)",
    // rows grow to fit their content; the row unit is the minimum
    gridAutoRows: wide ? "minmax(var(--layout-row-unit), auto)" : "auto",
    gap: "var(--layout-gutter)",
  };
  const placement = (w: Widget): CSSProperties => {
    const { col, row, w: cw, h } = w.layout;
    const min = `calc(var(--layout-row-unit) * ${h})`;
    return wide
      ? { gridColumn: `${col + 1} / span ${cw}`, gridRow: `${row + 1} / span ${h}` }
      : { gridColumn: tablet ? `span ${Math.min(6, Math.ceil(cw / 2))}` : "span 1", minHeight: min };
  };

  return (
    <div className="canvas">
      <div className="canvas-toolbar">
        <div role="status">{note?.tone === "info" ? note.text : null}</div>
        {undo?.dashboardId === cur.id && (
          <Button onClick={() => void revert()}>Undo last change</Button>
        )}
      </div>
      {note?.tone === "danger" && <Notice tone="danger">{note.text}</Notice>}
      <div className="canvas-grid" style={gridStyle}>
        {widgets.map((w) => {
          const filter = w.component === "Filter" ? w : undefined;
          const state = states[w.id];
          const targets = filter ? targetsOf(filter) : [];
          const alias = aliasOf(w);
          const applicable = targets.filter((t) => hasColumn(t, alias));
          return (
            <WidgetFrame
              key={w.id}
              widget={w}
              state={state}
              style={placement(w)}
              dashboardId={cur.id}
              onRetry={() => retry(w.id)}
              onCancel={() => cancel(w.id)}
              onApplied={(version, dashboard) => {
                setUndo({ dashboardId: cur.id, beforeVersion: cur.version });
                setNote({ tone: "info", text: "Widget updated." });
                replace({ id: cur.id, version, dashboard });
              }}
              onGone={() => void reload()}
              renderBody={(result) => {
                if (filter) {
                  const values = [...new Set(result.rows.map((r) => String(r[alias])))];
                  return (
                    <FilterControl
                      widget={filter}
                      values={values}
                      value={filters[w.id]}
                      onChange={(v) => setFilters({ ...filters, [w.id]: v })}
                      applies={applicable.length}
                      total={targets.length}
                      partial={applicable.some((t) => states[t.id]?.result?.truncated)}
                    />
                  );
                }
                const shown = rowsFor(w, result);
                if (shown.rows.length === 0) return <p>No data for this widget.</p>;
                switch (w.component) {
                  case "KpiCard":
                    return <KpiCard widget={w} result={shown} />;
                  case "LineChart":
                    return <LineChart widget={w} result={shown} />;
                  case "BarChart":
                    return <BarChart widget={w} result={shown} />;
                  default:
                    return <DataTable widget={w as Extract<Widget, { component: "DataTable" }>} result={shown} />;
                }
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

function WidgetFrame({
  widget,
  state,
  style,
  dashboardId,
  renderBody,
  onRetry,
  onCancel,
  onApplied,
  onGone,
}: {
  widget: Widget;
  state: WState | undefined;
  style: CSSProperties;
  dashboardId: string;
  renderBody: (result: RunResult) => React.ReactNode;
  onRetry: () => void;
  onCancel: () => void;
  onApplied: (version: number, dashboard: Rec["dashboard"]) => void;
  onGone: () => void;
}) {
  const id = useId();
  const title = titleOf(widget);
  const [query, setQuery] = useState(false);
  const [edit, setEdit] = useState(false);
  const editor = useCan("editor");
  const result = state?.status === "ready" ? state.result : undefined;
  const low = widget.confidence !== undefined && widget.confidence < 0.6;
  return (
    <section aria-labelledby={id} style={style} className="widget">
      <header className="widget-head">
        <h2 id={id}>{title}</h2>
        {low && <Badge description="The model was unsure about this widget. Check the query before relying on it.">Low confidence</Badge>}
        <div className="widget-tools">
          <Button variant="link" aria-label={`Show query of ${title}`} aria-expanded={query && !!result} disabled={!result} onClick={() => setQuery(!query)}>
            Show query
          </Button>
          {editor && (
            <Button variant="link" aria-label={`Edit ${title} with AI`} aria-expanded={edit} onClick={() => setEdit(!edit)}>
              Edit with AI
            </Button>
          )}
        </div>
      </header>
      {edit && (
        <EditForm
          dashboardId={dashboardId}
          widget={widget}
          onApplied={(v, d) => {
            setEdit(false);
            onApplied(v, d);
          }}
          onGone={onGone}
          onClose={() => setEdit(false)}
        />
      )}
      {query && result && <QueryView title={title} result={result} />}
      <div className="widget-body">
        {(!state || state.status === "loading") && (
          <>
            <Skeleton />
            {state?.slow && (
              <div className="actions">
                <span>Still running...</span>
                <Button onClick={onCancel}>Cancel</Button>
              </div>
            )}
          </>
        )}
        {state?.status === "cancelled" && (
          <div className="actions">
            <span>Cancelled.</span>
            <Button onClick={onRetry}>Retry</Button>
          </div>
        )}
        {state?.status === "error" && (
          <>
            <Notice tone="danger">{(state.code && RUN_ERRORS[state.code]) || "This widget could not load."}</Notice>
            <Button onClick={onRetry}>Retry</Button>
          </>
        )}
        {result && renderBody(result)}
        {result?.truncated && <p className="help">{`Showing the first ${result.rowCount} rows. The source has more.`}</p>}
      </div>
    </section>
  );
}
