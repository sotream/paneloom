import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject } from "react";
import type { Widget } from "@paneloom/catalog";
import { closeEmptyRows } from "@paneloom/catalog/close-empty-rows";
import { LOW_CONFIDENCE } from "@paneloom/catalog/reading";
import { dataCoversText, dataSpanText, emptyTitle, periodOf, periodOutsideData } from "@paneloom/catalog/describe-query";
import { LineChart } from "./line-chart.js";
import { CHANGE_PERIOD, PERIOD_OUTSIDE_DATA, QUERY_CANCELLED, cancelledDetail, dataCovers, dataCoversSpan, periodReadAs } from "../messages.js";
import { useCanEdit, useEnv, useJobs } from "../env.js";
import type { AlertView } from "../api.js";
import { bellOf } from "../job-texts.js";
import { isAlertable, type ThresholdPreview } from "./alerts-tab.js";
import { useMedia, useTopbarHeight, useWidth } from "../hooks.js";
import { pushFrom } from "../chat/model.js";
import type { DashboardRecord, RequestFilter, RunResult, SourceView } from "../types.js";
import { DataNote, INSPECTOR_PANEL_ID, WidgetShell, usePresence, type PanelMode, type ShellState } from "@paneloom/design-system";
import { columnProblemText, fixRequest, widgetErrorCode } from "./error-codes.js";
import { BarChart, DataTable, KpiCard } from "./widgets.js";
import { CanvasFilters } from "./filter-bar.js";
import { activeFilters, requestFilters, filterNote, type FilterValue } from "./dashboard-filters.js";
import { gridColumns } from "./grid.js";
import { dataNotes } from "./data-notes.js";
import { withAppliedPeriod } from "./effective.js";
import { periodText } from "./period.js";
import { WidgetInspector, type InspectorTab, type Selection } from "./inspector.js";
import { useRuns, type WState } from "./runs.js";
import { staggerSteps, useEnter, useHighlight } from "./motion.js";
import { ViewSwap } from "./view-swap.js";

type Rec = Pick<DashboardRecord, "id" | "version" | "dashboard">;

export interface DashboardCanvasProps {
  /** The dashboard to show; `id` and `version` are the stored ones. */
  record: Rec;
  /** Called when a manual save (Settings, a pin, a version restored from History) replaced the dashboard with a newer version. */
  onRecord?: (record: Rec) => void;
  /** The width in px the Ask AI panel takes beside the canvas (340, 48 collapsed, 0 as a sheet): the inspector sits beside the canvas only while the canvas keeps 960 px. */
  panelWidth?: number;
  /** The widget the chat is limited to (the card shows it as selected), and a click on a card, Show query or Edit reports one. */
  scopeId?: string | undefined;
  /** A click on a card, Show query or Edit reports the widget; a click on the empty canvas or Esc reports `undefined`: one selection, one chip. */
  onScope?: (widgetId: string | undefined) => void;
  /** The widget a summary row of the chat stands for while the pointer or keyboard focus is in the row: it is in `peek` (no wash). */
  hoverId?: string | undefined;
  /** The widgets the canvas shows in the `low_confidence` state now (they have a result): the chat rows of those show their assumption. */
  onLowChange?: (ids: ReadonlySet<string>) => void;
  /** Widgets a chat turn added or replaced: each is washed once it shows its data. A new object is a new turn. */
  washed?: { ids: string[] } | undefined;
  /** "Change" on an assumption of the Query tab: the sentence goes to the chat box, scoped to that widget. With `keep` (Ask AI to fix) text already in the box stays. */
  onAsk?: (widgetId: string, text: string, keep?: boolean) => void;
  /** Kept up to date with the dashboard filters that have a value, for the page's menu ("Copy for AI" on the whole dashboard); emptied when the canvas goes. */
  filtersRef?: { current: RequestFilter[] };
  /** `#/dashboards/<id>/alerts/<widgetId>[/<alertId>]`: that widget selected with its Alerts tab open (and that alert's form). */
  alertsLink?: { widgetId: string; alertId?: string } | undefined;
  /** The sources list the page already loaded: the Query tab's Source row is final on its first paint. */
  sourceList?: SourceView[] | undefined;
}

export const titleOf = (w: Widget) => [("label" in w.props ? w.props.label : w.props.title)].find((t) => typeof t === "string" && t !== "") ?? { KpiCard: "KPI", LineChart: "Line chart", BarChart: "Bar chart", DataTable: "Table", Filter: "Filter" }[w.component];

const byPosition = (a: Widget, b: Widget) => a.layout.row - b.layout.row || a.layout.col - b.layout.col;

export function DashboardCanvas({ record, onRecord, panelWidth = 0, scopeId, onScope, hoverId, onLowChange, washed, onAsk, filtersRef, alertsLink, sourceList }: DashboardCanvasProps) {
  const { api } = useEnv();
  const [low, setLow] = useState<ReadonlySet<string>>(new Set());
  const reportLow = (id: string, on: boolean) => setLow((prev) => (prev.has(id) === on ? prev : new Set(on ? [...prev, id] : [...prev].filter((x) => x !== id))));
  useEffect(() => onLowChange?.(low), [low]);
  // the alerts of the dashboard (editor or admin with edit on it): the bells and the Alerts tab read one list, read again after any alert change
  const jobsRole = useJobs();
  const canEdit = useCanEdit();
  const jobs = jobsRole && canEdit;
  const [alerts, setAlerts] = useState<{ list?: AlertView[]; failed: boolean }>({ failed: false });
  const [preview, setPreview] = useState<ThresholdPreview>();
  const [cur, setCur] = useState<Rec>(record);
  // The parent passing another dashboard, or a newer version of this one, replaces what is shown.
  if (record.id !== cur.id || record.version > cur.version) setCur(record);
  const [filters, setFilters] = useState<Record<string, FilterValue>>({});
  // The inspector goes by the width of the window and of the chat panel: beside the canvas while it keeps CANVAS_MIN px (600: the six-column grid), else over it (floating, not modal); a sheet on a phone.
  // The grid goes by the width of the canvas itself.
  const roomy = useMedia(`(min-width: ${pushFrom(panelWidth)}px)`);
  const tablet = useMedia("(min-width: 640px)");
  const mode: PanelMode = !tablet ? "sheet" : roomy ? "push" : "overlay";
  const layoutRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const columns = gridColumns(useWidth(canvasRef) || window.innerWidth);
  const [selection, setSelection] = useState<Selection>();
  // "Change period" on an empty widget: the Query tab opens and its Period row takes focus (a new `n` asks again)
  const [periodFocus, setPeriodFocus] = useState<{ widgetId: string; n: number }>();
  // where focus goes once the panel is gone (a modal sheet would pull it back while it is still mounted)
  const restore = useRef<(() => HTMLElement | null | undefined) | undefined>(undefined);

  // the inspector starts under the (sticky) app header
  const topbar = useTopbarHeight();

  // Beside the canvas the grid reflows (the canvas narrows, 12 columns become 6): once that has settled, the selected widget is brought into view, scrolling no more than it takes.
  useEffect(() => {
    if (!selection || mode !== "push") return;
    const slow = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--motion-duration-slow")) || 0;
    const id = selection.widgetId;
    const t = setTimeout(() => layoutRef.current?.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: "nearest" }), slow + 50);
    return () => clearTimeout(t);
  }, [selection?.widgetId, mode]);

  const widgets = [...cur.dashboard.widgets].sort(byPosition);
  const filterWidgets = widgets.filter((w): w is Extract<Widget, { component: "Filter" }> => w.component === "Filter");
  const active = activeFilters(filterWidgets, filters);
  const { states, retry, cancel } = useRuns(cur.id, widgets, active);
  if (filtersRef) filtersRef.current = requestFilters(active);
  useEffect(() => () => void (filtersRef && (filtersRef.current = [])), [filtersRef]);

  const selected = selection && widgets.find((w) => w.id === selection.widgetId);
  const loadAlerts = async (signal?: AbortSignal) => {
    try {
      const list = await api.listAlerts(signal, cur.id);
      if (!signal?.aborted) setAlerts({ list, failed: false });
    } catch {
      if (!signal?.aborted) setAlerts((a) => ({ ...a, failed: true }));
    }
  };
  useEffect(() => {
    if (!jobs) return setAlerts({ failed: false });
    const c = new AbortController();
    void loadAlerts(c.signal);
    return () => c.abort();
  }, [jobs, cur.id]);
  // a deep link: the widget selected with its Alerts tab (an unknown widget, or one with no Alerts tab, selects nothing)
  const link = alertsLink && `${alertsLink.widgetId}/${alertsLink.alertId ?? ""}`;
  useEffect(() => {
    if (!alertsLink || !jobs) return;
    const w = widgets.find((x) => x.id === alertsLink.widgetId);
    if (!w || !isAlertable(w)) return;
    onScope?.(w.id);
    setSelection({ widgetId: w.id, tab: "alerts", opener: "alerts", ...(alertsLink.alertId && { alertId: alertsLink.alertId }) });
  }, [link, jobs]);
  /** The tab a widget opens on when the selection moves to it: the Alerts tab only where the widget has one. */
  const tabFor = (w: Widget, t: InspectorTab): InspectorTab => (t === "alerts" && !(jobs && isAlertable(w)) ? "query" : t);

  // Motion. Widgets that became ready in the same render stagger in layout order; a widget keeps its step, a later one starts at 0.
  const steps = useRef(new Map<string, number>());
  steps.current = staggerSteps(widgets.filter((w) => w.component !== "Filter" && states[w.id]?.status === "ready").map((w) => w.id), steps.current);
  // a widget changed through the chat is washed once it shows its new data
  const [changed, setChanged] = useState<Record<string, number>>({});
  const bump = (ids: string[]) => setChanged((c) => ({ ...c, ...Object.fromEntries(ids.map((i) => [i, (c[i] ?? 0) + 1])) }));
  useEffect(() => {
    if (washed) bump(washed.ids);
  }, [washed]);
  // the inspector stays mounted, inert, while it leaves, and shows what it showed
  const panel = usePresence<HTMLDivElement>(!!(selected && selection));
  const lastPanel = useRef<{ selected: Widget; selection: NonNullable<Selection> }>(undefined);
  if (selected && selection) lastPanel.current = { selected, selection };
  const shownPanel = selected && selection ? { selected, selection } : lastPanel.current;
  const openerOf = (s: NonNullable<Selection>) =>
    [...(layoutRef.current?.querySelectorAll<HTMLElement>(`[data-widget-id="${CSS.escape(s.widgetId)}"] .pl-shell__actions button, [data-widget-id="${CSS.escape(s.widgetId)}"] [data-edit-filter]`) ?? [])].find((b) =>
      (b.getAttribute("aria-label") ?? "").startsWith(s.opener === "query" ? "Show query" : s.opener === "alerts" ? "Alerts:" : "Edit"),
    ) ?? layoutRef.current?.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(s.widgetId)}"] [data-edit-filter]`) ?? undefined;
  function close() {
    if (selection) restore.current = () => openerOf(selection);
    setSelection(undefined);
  }
  function open(w: Widget, kind: InspectorTab) {
    onScope?.(w.id);
    if (!selection) setSelection({ widgetId: w.id, tab: kind, opener: kind });
    else if (selection.widgetId !== w.id) setSelection({ widgetId: w.id, tab: kind === "alerts" ? kind : tabFor(w, selection.tab), opener: kind });
    else if (selection.tab === kind) close();
    else setSelection({ ...selection, tab: kind, opener: kind });
  }
  function openPeriod(w: Widget) {
    setSelection({ widgetId: w.id, tab: "query", opener: "query" });
    setPeriodFocus({ widgetId: w.id, n: (periodFocus?.n ?? 0) + 1 });
  }
  // The selection and the chip are one state (`scopeId`): when it is cleared from outside (the chip's ×) the inspector goes with it.
  const wasScoped = useRef(scopeId);
  useEffect(() => {
    if (wasScoped.current && !scopeId && selection) close();
    wasScoped.current = scopeId;
    // `close` only reads `selection`
  }, [scopeId]);
  // Esc clears the selection (the inspector closes on the same key); a dialog, a menu or a list that has focus keeps its own Esc.
  const marked = scopeId ?? selection?.widgetId;
  useEffect(() => {
    if (!marked) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.activeElement?.closest('[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]')) return;
      onScope?.(undefined);
      setSelection(undefined);
    };
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [marked, onScope]);
  // A click on the empty canvas (the page around and between the cards, nothing that does a job of its own) clears the selection.
  useEffect(() => {
    if (!marked) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target;
      if (t instanceof Element && EMPTY.some((c) => t.classList.contains(c))) {
        onScope?.(undefined);
        close();
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
    // `close` only reads `selection`
  }, [marked, onScope, selection]);
  function select(w: Widget) {
    onScope?.(w.id);
    if (selection && selection.widgetId !== w.id) setSelection({ widgetId: w.id, tab: tabFor(w, selection.tab), opener: selection.opener });
  }
  useEffect(() => {
    if (selection && !selected) {
      // the widget is gone (an edit, an undo, a delete elsewhere): close, and focus goes to the heading
      restore.current = () => document.querySelector<HTMLElement>("h1");
      setSelection(undefined);
    }
  }, [selection, selected]);
  useEffect(() => {
    if (selection || !restore.current) return;
    restore.current()?.focus();
    restore.current = undefined;
  }, [selection]);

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
  // The grid does not draw the Filters (the bar does). Every row no drawn widget covers closes, when drawing only (`closeEmptyRows`).
  const cards = widgets.filter((w) => w.component !== "Filter");
  const drawnRow = new Map(closeEmptyRows(cards).map((w) => [w.id, w.layout.row]));

  const gridStyle: CSSProperties = {
    display: "grid",
    gridTemplateColumns: columns === 12 ? "repeat(var(--layout-columns), minmax(0, 1fr))" : columns === 6 ? "repeat(6, minmax(0, 1fr))" : "minmax(0, 1fr)",
    // rows grow to fit their content; the row unit is the minimum
    gridAutoRows: columns === 12 ? "minmax(var(--layout-row-unit), auto)" : "auto",
    gap: "var(--layout-gutter)",
  };
  const placement = (w: Widget): CSSProperties => {
    const { col, row, w: cw, h } = w.layout;
    // the height of h rows with their gutters, at every column count (the spec of canvas "Grid placement")
    const min = `calc(var(--layout-row-unit) * ${h} + var(--layout-gutter) * ${h - 1})`;
    return columns === 12
      ? { gridColumn: `${col + 1} / span ${cw}`, gridRow: `${(drawnRow.get(w.id) ?? row) + 1} / span ${h}` }
      : { gridColumn: columns === 6 ? `span ${Math.min(6, Math.ceil(cw / 2))}` : "span 1", minHeight: min };
  };

  return (
    <div className={`canvas-layout${selected && mode === "push" ? " canvas-layout--push" : ""}`} ref={layoutRef}>
    <div className="canvas" ref={canvasRef}>
      <CanvasFilters
        filters={filterWidgets}
        widgets={widgets}
        states={states}
        values={filters}
        active={active}
        onValue={(id, v) => setFilters({ ...filters, [id]: v })}
        onReset={() => setFilters({})}
        onEdit={(f) => open(f, "edit")}
        peekId={hoverId}
      />
      <div className="canvas-grid" style={gridStyle}>
        {cards.map((w) => {
          const state = states[w.id];
          return (
            <WidgetFrame
              key={w.id}
              widget={w}
              state={state}
              note={filterNote(state?.filtersInfo, active)}
              step={steps.current.get(w.id) ?? 0}
              highlight={changed[w.id] ?? 0}
              style={placement(w)}
              selected={selection?.widgetId === w.id}
              marked={marked === w.id}
              peek={hoverId === w.id}
              onLow={reportLow}
              tab={selection?.tab}
              {...(jobs && isAlertable(w) && { bell: bellOf((alerts.list ?? []).filter((a) => a.widgetId === w.id)) })}
              onOpen={(kind) => open(w, kind)}
              onChangePeriod={() => openPeriod(w)}
              onSelect={() => select(w)}
              onFix={(text) => {
                // the inspector does not open, and one that is open closes (focus goes to the chat box)
                select(w);
                setSelection(undefined);
                onAsk?.(w.id, text, true);
              }}
              onRetry={() => retry(w.id)}
              onCancel={() => cancel(w.id)}
              renderBody={(result, table, setTable, drawn) => {
                // the server already applied the dashboard filters: an empty result under a filter is said here, not by the shell's period text
                if (result.rows.length === 0) return <p>No data for this widget.</p>;
                const notes = dataNotes(w, result);
                const noted = (body: React.ReactNode, fill = false) => {
                  const inner = (
                    <>
                      {body}
                      {notes.length > 0 && (
                        <div className="data-notes">
                          {notes.map((n) => (
                            <DataNote key={n} summary={n} />
                          ))}
                        </div>
                      )}
                    </>
                  );
                  return fill ? <div className="noted--fill">{inner}</div> : inner;
                };
                switch (w.component) {
                  case "KpiCard":
                    return <KpiCard widget={w} result={result} note={notes[0]} />;
                  case "LineChart":
                    return (
                      <ViewSwap table={table}>
                        {(t) => noted(<LineChart widget={w} result={result} table={t} drawn={drawn} {...(preview?.widgetId === w.id && selection?.widgetId === w.id && selection.tab === "alerts" && { threshold: preview })} />, true)}
                      </ViewSwap>
                    );
                  case "BarChart":
                    return <ViewSwap table={table}>{(t) => noted(<BarChart widget={w} result={result} table={t} onTable={setTable} drawn={drawn} />)}</ViewSwap>;
                  default:
                    return noted(<DataTable key={JSON.stringify(w.props)} widget={w as Extract<Widget, { component: "DataTable" }>} result={result} />);
                }
              }}
            />
          );
        })}
      </div>
    </div>
    {panel.mounted && shownPanel && (
      <div className={`inspector-slot inspector-slot--${mode}`} style={mode === "sheet" ? undefined : { top: topbar }} ref={panel.ref} data-state={panel.state} inert={panel.state === "closed"} onAnimationEnd={panel.onAnimationEnd}>
      <WidgetInspector
        dashboardId={cur.id}
        version={cur.version}
        dashboard={cur.dashboard}
        title={titleOf(shownPanel.selected)}
        widget={shownPanel.selected}
        result={states[shownPanel.selected.id]?.result}
        hints={states[shownPanel.selected.id]?.hints ?? states[shownPanel.selected.id]?.result?.hints}
        filters={requestFilters(active)}
        tab={shownPanel.selection.tab}
        mode={mode}
        onTab={(t) => selection && setSelection({ widgetId: selection.widgetId, tab: t, opener: t })}
        onClose={close}
        onAsk={(text) => {
          // a sheet over the page would hide the chat box
          if (mode === "sheet") close();
          onAsk?.(shownPanel.selected.id, text);
        }}
        onSaved={(version, dashboard) => replace({ id: cur.id, version, dashboard })}
        onGone={() => void reload()}
        periodFocus={periodFocus}
        sourceList={sourceList}
        {...(jobs && {
          alerts: {
            list: alerts.list,
            failed: alerts.failed,
            reload: () => loadAlerts(),
            openId: shownPanel.selection.alertId,
            onPreview: setPreview,
          },
        })}
      />
      </div>
    )}
    </div>
  );
}

function WidgetFrame({
  widget,
  state,
  note,
  step,
  highlight,
  style,
  selected,
  marked,
  peek,
  onLow,
  tab,
  bell,
  renderBody,
  onOpen,
  onChangePeriod,
  onSelect,
  onFix,
  onRetry,
  onCancel,
}: {
  widget: Widget;
  state: WState | undefined;
  /** "Not filtered by Stage" and its reasons, for the header. */
  note: { text: string; reasons: string[] } | undefined;
  /** The stagger step (0 to 4) of the first appearance of the content. */
  step: number;
  /** How many times this widget was changed through the chat (the wash plays once the new data is shown). */
  highlight: number;
  style: CSSProperties;
  /** This widget is the one the inspector shows. */
  selected: boolean;
  /** This widget is the selected one: the chip shows it, the chat is limited to it and the inspector (when open) is on it. */
  marked: boolean;
  /** A summary row of the chat that stands for this widget has the pointer or keyboard focus. */
  peek: boolean;
  /** Reports whether this widget is in the `low_confidence` state (kept current; false when it goes). */
  onLow: (id: string, on: boolean) => void;
  tab: InspectorTab | undefined;
  /** The AlertBell (the widget has an alert): its state and label. */
  bell?: { state: "ok" | "triggered" | "error"; label: string } | undefined;
  renderBody: (result: RunResult, table: boolean, setTable: (table: boolean) => void, drawn: MutableRefObject<boolean>) => React.ReactNode;
  onOpen: (kind: InspectorTab) => void;
  /** "Change period" of the empty state: opens the Query tab at the Period row. */
  onChangePeriod: () => void;
  /** A click on the card, outside its action buttons. */
  onSelect: () => void;
  /** "Ask AI to fix": selects the widget and puts the request in the chat box (not sent). */
  onFix: (text: string) => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const title = titleOf(widget);
  const editor = useCanEdit();
  const [table, setTable] = useState(false);
  // view state, not stored: has the first draw of this widget's chart played
  const drawn = useRef(false);
  const result = state?.status === "ready" ? state.result : undefined;
  const low = widget.component !== "Filter" && widget.confidence !== undefined && widget.confidence < LOW_CONFIDENCE;
  const cancelled = state?.status === "cancelled";
  const failure = state?.status === "error" ? widgetErrorCode(state.code, state.httpStatus, state.tooExpensive) : undefined;
  // a column that is missing or changed says so, with "Ask AI to fix" for who may edit and no action for who may not; every other failure keeps the general state
  const column = state?.status === "error" && state.columnProblem ? columnProblemText(state.columnProblem) : undefined;
  const shown = withAppliedPeriod(widget, result);
  const covers = result?.dataBounds?.min && result.dataBounds.max ? dataCoversText(result.dataBounds.min, result.dataBounds.max) : undefined;
  // the chosen period lies wholly outside the table's dates: said plainly, centred, with the data's bounds
  const period = periodOf(shown.query);
  const bounds = result?.dataBounds?.min && result.dataBounds.max ? { min: result.dataBounds.min, max: result.dataBounds.max } : undefined;
  const span = bounds && dataSpanText(bounds.min, bounds.max);
  // a date filter that replaced the period: the period is the filter's, not the widget's to change
  const filterPeriod = result?.dashboardFilters?.applied.find((a) => a.period)?.period;
  // a range wholly outside the data is the empty state even where the run returned a row (a count over no rows is a 0): the bounds say it
  const outsideByFilter = !!result && !cancelled && widget.component !== "Filter" && !!filterPeriod && !!bounds && periodOutsideData(filterPeriod, bounds.min, bounds.max);
  // an empty run is the shell's own state; a result that a dashboard filter emptied is not (it stays inline in the body)
  // (a date range that replaced the period is not one of those: the period outside the data is the shell's empty state)
  const empty = outsideByFilter || (!!result && result.rowCount === 0 && !cancelled && widget.component !== "Filter" && !result.dashboardFilters?.applied.some((a) => !a.period));
  const shell: ShellState = cancelled ? "empty" : !state || state.status === "loading" ? (state?.slow ? "slow" : "loading") : failure ? "error" : empty ? "empty" : low && result ? "low_confidence" : "ready";
  const outside = empty && !!period && !!bounds && !!span && periodOutsideData(period, bounds.min, bounds.max);
  // The shell has no cancelled state: a cancelled widget is its centred empty state, with Retry as its action.
  const body =
    result && !cancelled ? (
      <>
        {renderBody(result, table, setTable, drawn)}
        {result.truncated && <p className="help">{`Showing the first ${result.rowCount} rows. The source has more.`}</p>}
      </>
    ) : undefined;
  const isLow = shell === "low_confidence";
  useEffect(() => {
    onLow(widget.id, isLow);
    return () => onLow(widget.id, false);
    // the callback is the canvas's setter
  }, [widget.id, isLow]);
  const enter = useEnter(!!body && (shell === "ready" || shell === "low_confidence"));
  const wash = useHighlight(highlight, enter !== undefined);
  return (
    <section aria-label={title} style={style} className="widget" data-widget-id={widget.id} onClick={(e) => !(e.target as Element).closest(INTERACTIVE) && onSelect()}>
      <WidgetShell
        state={shell}
        title={title}
        {...((widget.component === "LineChart" || widget.component === "BarChart") && result && !empty && !cancelled && { tableToggle: { table, chart: widget.component, onClick: () => setTable(!table) } })}
        {...(period && widget.component !== "Filter" && { period: periodText(shown) })}
        {...(note && { filterNote: note })}
        columns={widget.layout.w}
        hasQuery
        queryOpen={selected && tab === "query"}
        inspectorId={INSPECTOR_PANEL_ID}
        showQueryLabel={`Show query for ${title}`}
        canEdit={editor}
        editLabel={`Edit ${title}`}
        selected={marked}
        peek={peek}
        editExpanded={selected && tab === "edit"}
        {...(bell && { showAlert: true, alertBell: { ...bell, expanded: selected && tab === "alerts", onClick: () => onOpen("alerts") } })}
        onShowQuery={() => onOpen("query")}
        onEdit={() => onOpen("edit")}
        onRetry={onRetry}
        onCancel={onCancel}
        {...((failure?.code === "E_QUERY_TOO_EXPENSIVE" || column) && { errorAction: editor ? { label: "Ask AI to fix", onClick: () => onFix(fixRequest(column ? state?.columnProblem : undefined)) } : null })}
        {...(failure && !column && { ...(widget.layout.h > 2 && { errorCode: failure.code }), errorMessage: failure.sentence })}
        {...(column && { errorTitle: column.title, errorMessage: column.text })}
        {...(cancelled && { emptyTitle: QUERY_CANCELLED, emptyDetail: cancelledDetail(state?.elapsedMs), emptyCentred: true, emptyAction: { label: "Retry", onClick: onRetry } })}
        {...(empty && { emptyTitle: outside ? PERIOD_OUTSIDE_DATA : emptyTitle(shown.query) })}
        {...(empty && outside && span && { emptyDetail: widget.periodReading ? `${dataCoversSpan(span)} ${periodReadAs(widget.periodReading.said, widget.periodReading.chose)}` : dataCoversSpan(span), emptyCentred: true })}
        {...(empty && !outside && covers && { emptyDetail: dataCovers(covers) })}
        {...(empty && !!filterPeriod && { emptyAction: null })}
        {...(empty && period && !filterPeriod && { emptyAction: { label: CHANGE_PERIOD, onClick: onChangePeriod } })}
        hint={LOW_CONFIDENCE_HINT}
        {...(enter && { appear: enter, staggerIndex: step })}
        {...(wash.phase && { highlight: wash.phase, onHighlightEnd: wash.onEnd })}
        body={body}
      />
    </section>
  );
}

/** The elements that are the empty canvas when they are the target of a click: the canvas and its grid, and the page around them. */
const EMPTY = ["canvas-layout", "canvas", "canvas-grid", "screen", "dash-page", "shell", "route-view"];

/** A click on these does its own job (Retry, a filter, a sort, Show query, Edit); only the card itself switches the inspector. */
const INTERACTIVE = "button, input, select, textarea, a, label, [role=tab], [role=option]";

const LOW_CONFIDENCE_HINT = "Low confidence. The model was unsure about this widget. Check the query before relying on it.";
