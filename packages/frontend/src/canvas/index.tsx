import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { Dashboard, Widget } from "@paneloom/catalog";
import { layoutRows, moveWidget, resizeWidget, rowLines, toLayout, type ResizeChange, type Row } from "@paneloom/catalog/rows";
import { LOW_CONFIDENCE } from "@paneloom/catalog/reading";
import { dataCoversText, dataSpanText, emptyTitle, periodOf, periodOutsideData } from "@paneloom/catalog/describe-query";
import { LineChart } from "./line-chart.js";
import { CHANGE_PERIOD, LAYOUT_SAVE_FAILED, PERIOD_OUTSIDE_DATA, QUERY_CANCELLED, SETTINGS_CONFLICT, cancelledDetail, dataCovers, dataCoversSpan, periodReadAs } from "../messages.js";
import { ApiError } from "../api.js";
import { Notice } from "../ui/index.js";
import { useCanEdit, useEnv, useJobs } from "../env.js";
import type { AlertView } from "../api.js";
import { bellOf } from "../job-texts.js";
import { isAlertable, type ThresholdPreview } from "./alerts-tab.js";
import { useMedia, useTopbarHeight, useWidth } from "../hooks.js";
import { pushFrom } from "../chat/model.js";
import type { DashboardRecord, RequestFilter, RunResult, SourceView } from "../types.js";
import { INSPECTOR_PANEL_ID, MIN_BAR_ROWS_HEIGHT, MIN_LINE_PLOT, MIN_TABLE_SCROLL, MergedMarker, WidgetDragChip, WidgetShell, usePresence, type PanelMode, type ShellState } from "@paneloom/design-system";
import { columnProblemText, fixRequest, widgetErrorCode } from "./error-codes.js";
import { BarChart, DataTable, KpiCard } from "./widgets.js";
import { CanvasFilters } from "./filter-bar.js";
import { activeFilters, requestFilters, filterNote, type FilterValue } from "./dashboard-filters.js";
import { gridColumns } from "./grid.js";
import { dropPlaces, heightBounds, keyTarget, nearest, placeText, steps as dragSteps, widthBounds, type Box, type Drop } from "./arrange.js";
import { dataNotes } from "./data-notes.js";
import { Noted } from "./noted.js";
import { LOW_CONFIDENCE_HINT } from "./hint.js";
import { withAppliedPeriod } from "./effective.js";
import { periodText } from "./period.js";
import { WidgetInspector, type InspectorTab, type Selection } from "./inspector.js";
import { useRuns, type WState } from "./runs.js";
import { staggerSteps, useEnter, useHighlight, useInView } from "./motion.js";
import { reducedMotion } from "../screens/start-motion.js";
import { ViewSwap } from "./view-swap.js";
import { columnsRead, filteredRule, markerOf, useValueRules } from "../value-rules.js";

type Rec = Pick<DashboardRecord, "id" | "version" | "dashboard" | "layoutRevision">;
const rec = (r: DashboardRecord): Rec => ({ id: r.id, version: r.version, layoutRevision: r.layoutRevision ?? 0, dashboard: r.dashboard });
type Card = Exclude<Widget, { component: "Filter" }>;
/** The height of `h` rows with their gutters (canvas "Grid placement"). */
const rowsHeight = (h: number) => `calc(var(--layout-row-unit) * ${h} + var(--layout-gutter) * ${h - 1})`;
const sameRows = (a: readonly Row[], b: readonly Row[]) => JSON.stringify(a.map((r) => [r.ids, r.w, r.h])) === JSON.stringify(b.map((r) => [r.ids, r.w, r.h]));
const ARROWS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];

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
  washed?: { ids: string[]; /** The person scrolled the page while the turn ran: the canvas does not scroll to the change. */ scrolled?: boolean } | undefined;
  /** The Ask AI sheet of a narrow window is over the canvas: no wash plays under it. */
  covered?: boolean;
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

export function DashboardCanvas({ record, onRecord, panelWidth = 0, scopeId, onScope, hoverId, onLowChange, washed, covered, onAsk, filtersRef, alertsLink, sourceList }: DashboardCanvasProps) {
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
  /** The record last stored on the server, for a layout save to go back to when it fails. */
  const saved = useRef<Rec>(record);
  // The parent passing another dashboard, a newer version of this one, or a newer layout of the same version (another editor's layout save, read again after a
  // conflict elsewhere) replaces what is shown: a move is then based on the layout the server has.
  if (record.id !== cur.id || record.version > cur.version || (record.version === cur.version && (record.layoutRevision ?? 0) > (cur.layoutRevision ?? 0))) {
    saved.current = record;
    setCur(record);
  }
  const [filters, setFilters] = useState<Record<string, FilterValue>>({});
  // The inspector goes by the width of the window and of the chat panel: beside the canvas while it keeps CANVAS_MIN px (600: the six-column grid), else over it (floating, not modal); a sheet on a phone.
  // The grid goes by the width of the canvas itself.
  const roomy = useMedia(`(min-width: ${pushFrom(panelWidth)}px)`);
  const tablet = useMedia("(min-width: 640px)");
  const mode: PanelMode = !tablet ? "sheet" : roomy ? "push" : "overlay";
  const layoutRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const width = useWidth(canvasRef) || window.innerWidth;
  const columns = gridColumns(width);
  // moving and resizing by hand: an editor on a canvas of 600 px or more; the pointer only with a mouse or a trackpad
  const fine = useMedia("(hover: hover) and (pointer: fine)");
  const arrange = canEdit && columns === 12;
  const [selection, setSelection] = useState<Selection>();
  // "Change period" on an empty widget: the Query tab opens and its Period row takes focus (a new `n` asks again)
  const [periodFocus, setPeriodFocus] = useState<{ widgetId: string; n: number }>();
  // where focus goes once the panel is gone (a modal sheet would pull it back while it is still mounted)
  const restore = useRef<(() => HTMLElement | null | undefined) | undefined>(undefined);

  // the inspector starts under the (sticky) app header
  const topbar = useTopbarHeight();

  // Beside the canvas the rows are drawn again (the canvas narrows, a row may take two lines): once that has settled, the selected widget is brought into view, scrolling no more than it takes.
  useEffect(() => {
    if (!selection || mode !== "push") return;
    // the token is written in seconds (".32s") or milliseconds
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--motion-duration-slow").trim();
    const slow = (parseFloat(raw) || 0) * (/\d\s*s$/.test(raw) && !raw.endsWith("ms") ? 1000 : 1);
    const id = selection.widgetId;
    const t = setTimeout(() => layoutRef.current?.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: "nearest" }), slow + 50);
    return () => clearTimeout(t);
  }, [selection?.widgetId, mode]);

  const widgets = [...cur.dashboard.widgets].sort(byPosition);
  const filterWidgets = widgets.filter((w): w is Extract<Widget, { component: "Filter" }> => w.component === "Filter");
  const active = activeFilters(filterWidgets, filters);
  const rules = useValueRules();
  const { states: runStates, retry, cancel } = useRuns(cur.id, widgets, active, (w) => columnsRead(w.query).reduce((n, c) => n + rules.revision(c.table, c.column), rules.revision(w.query.table, "*")));
  // the runs start with the page, at once; what they answered paints when the rules are known too, so no marker comes to a value that was already shown
  // a result of an older revision (the rules changed after it was asked for) is not painted either: the person never sees the old values without their marker
  const states = useMemo(() => {
    const revOf = (id: string) => { const w = widgets.find((x) => x.id === id); return w ? columnsRead(w.query).reduce((n, c) => n + rules.revision(c.table, c.column), rules.revision(w.query.table, "*")) : 0; };
    return Object.fromEntries(Object.entries(runStates).map(([k, s]) => [k, s.status === "ready" && (!rules.ready || (s.rev !== undefined && s.rev !== revOf(k))) ? { status: "loading" as const, ...(s.startedAt !== undefined && { startedAt: s.startedAt }) } : s]));
  }, [runStates, rules, widgets]);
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
    if (!washed) return;
    bump(washed.ids);
    if (washed.scrolled) return;
    // to the topmost changed card, else (only filters changed) to the filter bar; `nearest` does nothing for a widget wholly in view
    const target = widgets.filter((w) => washed.ids.includes(w.id)).sort((a, b) => Number(a.component === "Filter") - Number(b.component === "Filter") || byPosition(a, b))[0];
    if (target) layoutRef.current?.querySelector(`[data-widget-id="${CSS.escape(target.id)}"]`)?.scrollIntoView?.({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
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
      if (!noClick.current && t instanceof Element && EMPTY.some((c) => t.classList.contains(c))) {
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
    saved.current = r;
    setCur(r);
    onRecord?.(r);
  };
  async function reload() {
    try {
      const r = await api.getDashboard(cur.id);
      replace(rec(r));
    } catch {
      // the next action will show the failure
    }
  }
  // The rows do not draw the Filters (the bar does); rows follow one another, so no empty row is drawn (layout-rules "Rows of a layout").
  const cards = widgets.filter((w): w is Card => w.component !== "Filter");
  const stored = useMemo(() => layoutRows(cur.dashboard.widgets.filter((w): w is Card => w.component !== "Filter")), [cur.dashboard]);
  /** The rows while a resize follows the pointer. */
  const [live, setLive] = useState<Row<Card>[]>();
  const rows = live ?? stored;
  const drawn = rows.flatMap((r, ri) => {
    const lines = rowLines(r, width);
    return lines.map((line) => ({ row: ri, line, several: lines.length > 1 }));
  });
  const lineOf = new Map(drawn.flatMap((d) => d.line.ids.map((id) => [id, d] as const)));
  const linesRef = useRef(drawn);
  linesRef.current = drawn;
  const gridRef = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState<{ tone: "warning" | "error"; text: string }>();
  const [said, setSaid] = useState("");

  // ---- saving: one layout save at a time, each with the revision of the answer before; a change made meanwhile goes after it
  const saving = useRef<{ busy: boolean; next?: Dashboard | undefined }>({ busy: false });
  const layoutsOf = (d: Dashboard) => Object.fromEntries(d.widgets.map((w) => [w.id, w.layout]));
  async function persist(d: Dashboard) {
    const q = saving.current;
    if (q.busy) {
      q.next = d;
      return;
    }
    q.busy = true;
    try {
      for (let doc: Dashboard | undefined = d; doc; ) {
        q.next = undefined;
        const sent: Dashboard = doc;
        const r = await api.saveLayout(cur.id, saved.current, layoutsOf(sent));
        saved.current = rec(r);
        doc = q.next;
        // the answer is drawn only when nothing newer is on the screen (a keyboard step waiting for its 500 ms, or a change made while this save was on its way):
        // drawing it then would step the layout back and forward again
        if (!doc && later.current.timer === undefined && latest.current === sent) replace(saved.current);
      }
    } catch (e) {
      q.next = undefined;
      if (e instanceof ApiError && e.status === 409) {
        await reload();
        setNote({ tone: "warning", text: SETTINGS_CONFLICT });
      } else {
        setCur(saved.current);
        setNote({ tone: "error", text: LAYOUT_SAVE_FAILED });
      }
    } finally {
      q.busy = false;
    }
  }
  const later = useRef<{ timer?: ReturnType<typeof setTimeout>; doc?: Dashboard }>({});
  /** The layout last drawn by a move or a resize. */
  const latest = useRef<Dashboard>(undefined);
  useEffect(() => () => {
    // a keyboard change still waiting for its 500 ms is saved when the canvas goes
    const l = later.current;
    if (l.timer !== undefined && l.doc) {
      clearTimeout(l.timer);
      void persist(l.doc);
    }
  }, []);
  /** Draws the rows at once and saves them: on release (`now`) or 500 ms after the last key. Adds no version and runs no query. */
  function commit(next: Row<Card>[], when: "now" | "later") {
    setLive(undefined);
    if (sameRows(next, stored)) return;
    const by = new Map(toLayout(next, cur.dashboard.widgets.filter((w) => w.component === "Filter")).map((w) => [w.id, w.layout]));
    const dashboard = { ...cur.dashboard, widgets: cur.dashboard.widgets.map((w) => ({ ...w, layout: by.get(w.id) ?? w.layout })) as Widget[] };
    setCur({ ...cur, dashboard });
    latest.current = dashboard;
    setNote(undefined);
    const l = later.current;
    if (l.timer !== undefined) clearTimeout(l.timer);
    l.timer = undefined;
    if (when === "now") return void persist(dashboard);
    l.doc = dashboard;
    l.timer = setTimeout(() => {
      l.timer = undefined;
      void persist(dashboard);
    }, 500);
  }

  // ---- moving by pointer: a 4 px threshold, the chip, the empty place, the drop line; Escape or a release outside changes nothing
  const [drag, setDrag] = useState<{ id: string; drop?: Drop | undefined }>();
  const chipAt = useRef("");
  const chipRef = useRef<HTMLDivElement>(null);
  const noClick = useRef(false);
  const boxOf = (id: string): Box | undefined => gridRef.current?.querySelector(`[data-widget-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
  function startMove(w: Card, e: ReactPointerEvent<HTMLElement>) {
    if (!arrange || !fine || e.button !== 0 || e.pointerType === "touch") return;
    const [x0, y0] = [e.clientX, e.clientY];
    const start = rows;
    let places: Drop[] | undefined;
    let drop: Drop | undefined;
    const place = (ev: PointerEvent) => (chipAt.current = `translate(${ev.clientX + 12}px, ${ev.clientY + 12}px)`);
    const move = (ev: PointerEvent) => {
      if (!places) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
        // the places are read once: nothing moves on the canvas while the pointer does
        const c = gridRef.current!.getBoundingClientRect();
        places = dropPlaces(start, linesRef.current.map((d) => ({ row: d.row, ids: d.line.ids })), boxOf, c, w.id);
        place(ev);
        setDrag({ id: w.id });
      }
      place(ev);
      if (chipRef.current) chipRef.current.style.transform = chipAt.current;
      const c = gridRef.current!.getBoundingClientRect();
      const inside = ev.clientX >= c.left - 24 && ev.clientX <= c.right + 24 && ev.clientY >= c.top - 24 && ev.clientY <= c.bottom + 24;
      const next = inside ? nearest(places, ev.clientX - c.left, ev.clientY - c.top) : undefined;
      if (next?.key !== drop?.key) {
        drop = next;
        setDrag({ id: w.id, drop: next });
      }
    };
    const end = (apply: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", esc, true);
      if (!places) return;
      noClick.current = true;
      setTimeout(() => (noClick.current = false));
      setDrag(undefined);
      if (apply && drop) commit(moveWidget(start, w.id, drop.target), "now");
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const esc = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      end(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", esc, true);
  }

  // ---- resizing by the corner and the gutters: whole columns and rows, the rows follow the pointer, Escape cancels, the release saves
  function startResize(id: string, e: ReactPointerEvent<HTMLElement>, by: "corner" | "w" | "h") {
    if (!arrange || !fine || e.button !== 0 || e.pointerType === "touch") return;
    // not stopped: an open menu or popover closes on this press
    e.preventDefault();
    const [x0, y0] = [e.clientX, e.clientY];
    const start = rows;
    const r = start.find((x) => x.ids.includes(id))!;
    const d = lineOf.get(id);
    const heightOnly = by === "h" || !!d?.several || r.ids.indexOf(id) === r.ids.length - 1;
    let last = start;
    // a press with no movement is a click (on a gutter it clears the selection, as the empty canvas does)
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      moved = true;
      const { dw, dh } = dragSteps(ev.clientX - x0, ev.clientY - y0, width);
      const next = resizeWidget(start, id, { dw: heightOnly ? 0 : dw, dh: by === "w" ? 0 : dh });
      if (sameRows(next, last)) return;
      last = next;
      setLive(next);
    };
    const end = (apply: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", esc, true);
      if (!moved) return;
      noClick.current = true;
      setTimeout(() => (noClick.current = false));
      if (apply) commit(last, "now");
      else setLive(undefined);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const esc = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      end(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", esc, true);
  }
  const reset = (id: string, what: ResizeChange) => commit(resizeWidget(rows, id, what), "now");

  // ---- the keyboard: the grip's arrows and the separators; the focus stays on the grip, the move is said in the live region
  const focusGrip = useRef<string>(undefined);
  useLayoutEffect(() => {
    const id = focusGrip.current;
    if (!id) return;
    focusGrip.current = undefined;
    const g = gridRef.current?.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(id)}"] .pl-shell__grip`);
    if (g && document.activeElement !== g) g.focus();
  });
  function keyMove(w: Card, e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (!ARROWS.includes(e.key)) return;
    e.preventDefault();
    const t = keyTarget(rows, w.id, e.key);
    if (!t) return;
    const next = moveWidget(rows, w.id, t);
    focusGrip.current = w.id;
    commit(next, "later");
    setSaid(placeText(next, w.id, titleOf(w)));
  }
  function keySize(id: string, e: ReactKeyboardEvent<HTMLElement>, what: "w" | "h") {
    const step: Record<string, ResizeChange> =
      what === "w" ? { ArrowLeft: { dw: -1 }, ArrowRight: { dw: 1 }, Enter: { reset: "w" } } : { ArrowUp: { dh: -1 }, ArrowDown: { dh: 1 }, Enter: { reset: "h" } };
    const change = step[e.key];
    if (!change) return;
    e.preventDefault();
    commit(resizeWidget(rows, id, change), "later");
  }

  /** The gutter right of a widget of a row drawn in one line: the width of it and its right neighbour. */
  const widthGutter = (r: Row<Card>, i: number) => {
    const b = widthBounds(r, i);
    const [left, right] = [r.widgets[i]!, r.widgets[i + 1]!];
    return (
      <div
        key={`w:${left.id}`}
        className="canvas-gutter canvas-gutter--w"
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={`Width of ${titleOf(left)} and ${titleOf(right)}`}
        aria-valuenow={b.now}
        aria-valuemin={b.min}
        aria-valuemax={b.max}
        aria-valuetext={`${b.now} of 12 columns`}
        onPointerDown={(e) => startResize(left.id, e, "w")}
        onDoubleClick={() => reset(left.id, { reset: "w" })}
        onKeyDown={(e) => keySize(left.id, e, "w")}
      />
    );
  };
  // the items of the rows, in reading order: the widgets of each line, a break between lines, the height gutter under each row
  const items: ReactNode[] = [];
  drawn.forEach((d, n) => {
    const r = rows[d.row]!;
    d.line.ids.forEach((id, k) => {
      const w = r.widgets[r.ids.indexOf(id)]!;
      items.push(frame(w, { flex: `${d.line.w[k]} 1 0`, height: rowsHeight(d.line.h) }, d.line.h));
      if (arrange && !d.several && k < d.line.ids.length - 1) items.push(widthGutter(r, r.ids.indexOf(id)));
    });
    const lastOfRow = drawn[n + 1]?.row !== d.row;
    if (lastOfRow && arrange) {
      const b = heightBounds(r);
      items.push(
        <div
          key={`h:${r.ids[0]}`}
          className="canvas-gutter canvas-gutter--h"
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label={`Height of row ${d.row + 1}`}
          aria-valuenow={b.now}
          aria-valuemin={b.min}
          aria-valuemax={b.max}
          aria-valuetext={`${b.now} rows`}
          onPointerDown={(e) => startResize(r.ids[0]!, e, "h")}
          onDoubleClick={() => reset(r.ids[0]!, { reset: "h" })}
          onKeyDown={(e) => keySize(r.ids[0]!, e, "h")}
        />,
      );
    } else if (n < drawn.length - 1) items.push(<div key={`b:${d.line.ids[0]}`} className="canvas-break" aria-hidden="true" />);
  });

  function frame(w: Card, style: CSSProperties, h: number): ReactNode {
    const state = states[w.id];
    const r = rows.find((x) => x.ids.includes(w.id))!;
    const heightOnly = !!lineOf.get(w.id)?.several || r.ids[r.ids.length - 1] === w.id;
    return (
            <WidgetFrame
              key={w.id}
              widget={w}
              state={state}
              note={filterNote(state?.filtersInfo, active)}
              step={steps.current.get(w.id) ?? 0}
              highlight={changed[w.id] ?? 0}
              covered={covered === true}
              style={style}
              drawnRows={h}
              placeholder={drag?.id === w.id}
              hand={
                arrange
                  ? {
                      canMove: true,
                      moveLabel: `Move ${titleOf(w)}`,
                      onMoveStart: (e) => startMove(w, e),
                      onMoveKeyDown: (e) => keyMove(w, e),
                      dragging: drag?.id === w.id,
                      ...(fine && { canResize: true, resizeCursor: heightOnly ? "ns-resize" : "nwse-resize", onResizeStart: (e) => startResize(w.id, e, "corner") }),
                    }
                  : undefined
              }
              selected={selection?.widgetId === w.id}
              marked={marked === w.id}
              peek={hoverId === w.id}
              onLow={reportLow}
              tab={selection?.tab}
              {...(jobs && isAlertable(w) && { bell: bellOf((alerts.list ?? []).filter((a) => a.widgetId === w.id)) })}
              onOpen={(kind) => open(w, kind)}
              onChangePeriod={() => openPeriod(w)}
              onSelect={() => !noClick.current && select(w)}
              onFix={(text) => {
                // the inspector does not open, and one that is open closes (focus goes to the chat box)
                select(w);
                setSelection(undefined);
                onAsk?.(w.id, text, true);
              }}
              onRetry={() => retry(w.id)}
              onCancel={() => cancel(w.id)}
              renderBody={(result, table, setTable, drawnOnce, shellLow) => {
                // the server already applied the dashboard filters: an empty result under a filter is said here, not by the shell's period text
                if (result.rows.length === 0) return <p>No data for this widget.</p>;
                const notes = dataNotes(w, result);
                const noted = (body: React.ReactNode, min: number) => <Noted notes={notes} min={min}>{body}</Noted>;
                switch (w.component) {
                  case "KpiCard":
                    return <KpiCard widget={w} result={result} lowConfidence={shellLow} drawnRows={h} />;
                  case "LineChart":
                    return (
                      <ViewSwap table={table}>
                        {(t) => noted(<LineChart widget={w} result={result} table={t} drawn={drawnOnce} {...(preview?.widgetId === w.id && selection?.widgetId === w.id && selection.tab === "alerts" && { threshold: preview })} />, t ? MIN_TABLE_SCROLL : MIN_LINE_PLOT)}
                      </ViewSwap>
                    );
                  case "BarChart":
                    return <ViewSwap table={table}>{(t) => noted(<BarChart widget={w} result={result} table={t} onTable={setTable} drawn={drawnOnce} />, t ? MIN_TABLE_SCROLL : MIN_BAR_ROWS_HEIGHT)}</ViewSwap>;
                  default:
                    return <DataTable key={JSON.stringify(w.props)} widget={w as Extract<Widget, { component: "DataTable" }>} result={result} notes={notes} />;
                }
              }}
            />
    );
  }
  const dragged = drag && cards.find((w) => w.id === drag.id);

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
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      <div className="canvas-grid" ref={gridRef}>
        {items}
        {drag?.drop && <div className="canvas-drop-line" aria-hidden="true" style={{ left: drag.drop.line.x, top: drag.drop.line.y, width: drag.drop.line.w, height: drag.drop.line.h }} />}
      </div>
      <p className="canvas-sr" aria-live="polite">{said}</p>
      {dragged && (
        <div className="canvas-drag-chip" ref={chipRef} style={{ transform: chipAt.current }}>
          <WidgetDragChip title={titleOf(dragged)} component={dragged.component} />
        </div>
      )}
    </div>
    {panel.mounted && shownPanel && (
      <div className={`inspector-slot inspector-slot--${mode}`} style={mode === "sheet" ? undefined : { top: topbar }} ref={panel.ref} data-state={panel.state} inert={panel.state === "closed"} onAnimationEnd={panel.onAnimationEnd}>
      <WidgetInspector
        dashboardId={cur.id}
        version={cur.version}
        layoutRevision={cur.layoutRevision}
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
        onSaved={(version, dashboard) => replace({ id: cur.id, version, layoutRevision: 0, dashboard })}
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
  covered,
  style,
  drawnRows,
  placeholder,
  hand,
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
  covered: boolean;
  style: CSSProperties;
  /** The height the widget is drawn at, which can differ from its stored one. */
  drawnRows: number;
  /** The widget is being moved: its place stays as an empty box. */
  placeholder?: boolean;
  /** Moving and resizing by hand (an editor on a canvas of 600 px or more): the props of the shell's grip and corner. */
  hand?:
    | {
        canMove: boolean;
        moveLabel: string;
        onMoveStart: (e: ReactPointerEvent<HTMLElement>) => void;
        onMoveKeyDown: (e: ReactKeyboardEvent<HTMLButtonElement>) => void;
        dragging: boolean;
        canResize?: boolean;
        resizeCursor?: "nwse-resize" | "ns-resize";
        onResizeStart?: (e: ReactPointerEvent<HTMLElement>) => void;
      }
    | undefined;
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
  renderBody: (result: RunResult, table: boolean, setTable: (table: boolean) => void, drawn: MutableRefObject<boolean>, low: boolean) => React.ReactNode;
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
  const { rules, sourceId, me } = useValueRules();
  const [table, setTable] = useState(false);
  // view state, not stored: has the first draw of this widget's chart played
  const drawn = useRef(false);
  const result = state?.status === "ready" ? state.result : undefined;
  const low = widget.component !== "Filter" && widget.confidence !== undefined && widget.confidence < LOW_CONFIDENCE;
  const cancelled = state?.status === "cancelled";
  // a card that shows a number only has no per-value label: the marker sits next to its title when its query filters on a value a rule made
  const kpiMarker = widget.component === "KpiCard" && result && !cancelled ? markerOf(filteredRule(widget.query, rules), { me, sourceId }) : undefined;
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
        {renderBody(result, table, setTable, drawn, shell === "low_confidence")}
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
  const section = useRef<HTMLElement>(null);
  const inView = useInView(section);
  const wash = useHighlight(highlight, enter !== undefined && inView && !covered);
  return (
    <section ref={section} aria-label={title} style={style} className={placeholder ? "widget widget--placeholder" : "widget"} data-widget-id={widget.id} onClick={(e) => !(e.target as Element).closest(INTERACTIVE) && onSelect()}>
      <WidgetShell
        {...hand}
        state={shell}
        title={title}
        {...(kpiMarker && { marker: <MergedMarker {...kpiMarker} /> })}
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
        {...(failure && !column && { ...(widget.layout.h > 2 && drawnRows > 2 && { errorCode: failure.code }), errorMessage: failure.sentence })}
        {...(column && { errorTitle: column.title, errorMessage: column.text })}
        {...(cancelled && { emptyTitle: QUERY_CANCELLED, emptyDetail: cancelledDetail(state?.elapsedMs), emptyCentred: true, emptyAction: { label: "Retry", onClick: onRetry } })}
        {...(empty && { emptyTitle: outside ? PERIOD_OUTSIDE_DATA : emptyTitle(shown.query) })}
        {...(empty && outside && span && { emptyDetail: widget.periodReading ? `${dataCoversSpan(span)} ${periodReadAs(widget.periodReading.said, widget.periodReading.chose)}` : dataCoversSpan(span), emptyCentred: true })}
        {...(empty && !outside && covers && { emptyDetail: dataCovers(covers) })}
        {...(empty && !!filterPeriod && { emptyAction: null })}
        {...(empty && period && !filterPeriod && { emptyAction: { label: CHANGE_PERIOD, onClick: onChangePeriod } })}
        {...((widget.component !== "KpiCard" || !result || result.rows.length === 0) && { hint: LOW_CONFIDENCE_HINT })}
        {...(enter && { appear: enter, staggerIndex: step })}
        {...(wash.phase && { highlight: wash.phase, onHighlightEnd: wash.onEnd })}
        body={body}
      />
    </section>
  );
}

/** The elements that are the empty canvas when they are the target of a click: the canvas and its grid, and the page around them. */
const EMPTY = ["canvas-layout", "canvas", "canvas-grid", "canvas-break", "canvas-gutter", "screen", "dash-page", "shell", "route-view"];

/** A click on these does its own job (Retry, a filter, a sort, Show query, Edit); only the card itself switches the inspector. */
const INTERACTIVE = "button, input, select, textarea, a, label, [role=tab], [role=option]";

