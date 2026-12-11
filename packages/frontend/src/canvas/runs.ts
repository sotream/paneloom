import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { ApiError, isAbort, parseHints } from "../api.js";
import { useEnv } from "../env.js";
import type { DashboardFilters, Hints, RunResult } from "../types.js";
import { columnProblemOf, type ColumnProblem } from "./error-codes.js";
import { relevantFilters, requestFilters, structuralSkips, type ActiveFilter } from "./dashboard-filters.js";

export const MAX_RUNS = 4;
export const SLOW_MS = 3000;
/** A change of a dashboard filter runs the widgets again this long after the last change. */
export const FILTER_DEBOUNCE_MS = 300;

export interface WState {
  status: "loading" | "ready" | "error" | "cancelled";
  /** Set when the call started; queued widgets have none. */
  startedAt?: number;
  /** The value-rule revision the widget's run started with: a result of an older one is not shown (the rules changed after it was asked for). */
  rev?: number;
  slow?: boolean;
  /** A cancelled run: how long it had been going, so the card can say "You stopped it after 4 s.". Absent when it had not started. */
  elapsedMs?: number;
  result?: RunResult;
  code?: string;
  /** The HTTP status of a failed run, so a 429 shows the rate-limit code. */
  httpStatus?: number;
  /** `reason`, `estimated` and `limit` of a `query_too_expensive` answer, for its sentence. */
  tooExpensive?: { reason?: unknown; estimated?: unknown; limit?: unknown };
  /** `problem`, `column`, `received` and `allowed` of a `query_rejected` answer that names a column (missing or changed); no cell. */
  columnProblem?: ColumnProblem;
  /** The suggested SQL of a `query_too_expensive` refusal; gone when the widget runs again. */
  hints?: Hints;
  /** What the last answer said about the dashboard filters; kept while the widget runs again. */
  filtersInfo?: DashboardFilters;
}

/** What a run depends on; a layout or confidence change does not run the widget again. */
const keyOf = (w: Widget) => JSON.stringify([w.component, w.props, w.query]);

/**
 * Runs the widgets of a dashboard, at most MAX_RUNS at a time in the order given, each with its own state.
 * A widget whose definition is unchanged keeps its state when the widget list changes; a new id aborts all.
 */
export function useRuns(dashboardId: string, widgets: Widget[], filters: readonly ActiveFilter[] = [], revision: (w: Widget) => number = () => 0) {
  const { api, now } = useEnv();
  const [states, setStates] = useState<Record<string, WState>>({});
  const live = useRef(new Map<string, { key: string; ctl?: AbortController }>());
  const queue = useRef<string[]>([]);
  const active = useRef(0);
  const gen = useRef(0);
  const latest = useRef({ dashboardId, widgets, api, now });
  latest.current = { dashboardId, widgets, api, now };
  // how many times a value rule of a column the widget reads changed: a rule is not in the widget, so its change is a reason to run it again
  const revised = useRef(revision);
  revised.current = revision;

  // The filters widgets run with: the choices, after the last change has been quiet for FILTER_DEBOUNCE_MS (the first value at once).
  const filtersKey = JSON.stringify(filters);
  const [settled, setSettled] = useState(filtersKey);
  useEffect(() => {
    if (filtersKey === settled) return;
    const t = setTimeout(() => setSettled(filtersKey), FILTER_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [filtersKey, settled]);
  const applied = useRef<ActiveFilter[]>(filters.slice());
  const settledFilters = useMemo(() => JSON.parse(settled) as ActiveFilter[], [settled]);
  applied.current = settledFilters;
  /** Per widget: the filters it is known to skip whatever the value (no column, hidden). */
  const skips = useRef(new Map<string, Set<string>>());
  /** What a widget's run depends on: its definition and the settled filters that apply to it. */
  const runKey = (w: Widget) => JSON.stringify([keyOf(w), revised.current(w), relevantFilters(w.id, w.component === "Filter", applied.current, skips.current.get(w.id) ?? new Set()).map((f) => [f.filterId, f.value])]);

  const patch = useCallback((id: string, p: WState | ((s: WState | undefined) => WState)) => {
    setStates((s) => ({ ...s, [id]: typeof p === "function" ? p(s[id]) : p }));
  }, []);

  const pump = useCallback(() => {
    while (active.current < MAX_RUNS) {
      const id = queue.current.shift();
      if (id === undefined) return;
      const entry = live.current.get(id);
      if (!entry || entry.ctl) continue;
      const ctl = new AbortController();
      entry.ctl = ctl;
      const g = gen.current;
      active.current++;
      const w0 = latest.current.widgets.find((x) => x.id === id);
      const rev = w0 ? revised.current(w0) : 0;
      patch(id, { status: "loading", startedAt: latest.current.now() });
      latest.current.api
        .runWidget(latest.current.dashboardId, id, ctl.signal, requestFilters(applied.current))
        .then(
          (result) => {
            if (g !== gen.current || live.current.get(id)?.ctl !== ctl) return;
            // a widget that cannot take a filter whatever its value is not run again for it
            skips.current.set(id, structuralSkips(result.dashboardFilters));
            const w = latest.current.widgets.find((x) => x.id === id);
            if (w && entry) entry.key = runKey(w);
            patch(id, { status: "ready", result, rev, ...(result.dashboardFilters && { filtersInfo: result.dashboardFilters }) });
          },
          (e: unknown) => {
            if (g !== gen.current || live.current.get(id)?.ctl !== ctl || isAbort(e)) return;
            patch(id, (s) => ({ status: "error", code: e instanceof ApiError ? e.code : undefined, httpStatus: e instanceof ApiError ? e.status : undefined, ...(e instanceof ApiError && e.code === "query_too_expensive" && { tooExpensive: { reason: e.body?.["reason"], estimated: e.body?.["estimated"], limit: e.body?.["limit"] } }), ...(e instanceof ApiError && e.code === "query_rejected" && columnProblemOf(e.body) && { columnProblem: columnProblemOf(e.body)! }), ...(e instanceof ApiError && e.code === "query_too_expensive" && parseHints(e.body?.["hints"]) && { hints: parseHints(e.body?.["hints"])! }), ...(s?.filtersInfo && { filtersInfo: s.filtersInfo }) }));
          },
        )
        .finally(() => {
          if (g !== gen.current) return;
          active.current--;
          pump();
        });
    }
  }, [patch]);

  const enqueue = useCallback(
    (id: string, key: string) => {
      live.current.get(id)?.ctl?.abort();
      live.current.set(id, { key });
      patch(id, (s) => ({ status: "loading", ...(s?.filtersInfo && { filtersInfo: s.filtersInfo }) }));
      queue.current.push(id);
    },
    [patch],
  );

  // A different dashboard: abort everything and forget it.
  useEffect(
    () => () => {
      gen.current++;
      for (const e of live.current.values()) e.ctl?.abort();
      live.current.clear();
      queue.current = [];
      active.current = 0;
      setStates({});
    },
    [dashboardId],
  );

  const signature = widgets.map((w) => `${w.id}:${runKey(w)}`).join("|");
  useEffect(() => {
    const ids = new Set(widgets.map((w) => w.id));
    for (const [id, e] of live.current) {
      if (!ids.has(id)) {
        e.ctl?.abort();
        live.current.delete(id);
        setStates((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== id)));
      }
    }
    for (const w of widgets) {
      const e = live.current.get(w.id);
      if (!e || e.key !== runKey(w)) enqueue(w.id, runKey(w));
    }
    queue.current = queue.current.filter((id) => ids.has(id));
    pump();
  }, [dashboardId, signature]);

  const waiting = Object.values(states).some((s) => s.status === "loading" && s.startedAt !== undefined && !s.slow);
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => {
      const at = now();
      setStates((s) => {
        let changed = false;
        const next = Object.fromEntries(
          Object.entries(s).map(([id, w]) => {
            if (w.status === "loading" && w.startedAt !== undefined && !w.slow && at - w.startedAt >= SLOW_MS) {
              changed = true;
              return [id, { ...w, slow: true }];
            }
            return [id, w];
          }),
        );
        return changed ? next : s;
      });
    }, 250);
    return () => clearInterval(t);
  }, [waiting, now]);

  const retry = useCallback(
    (id: string) => {
      const w = latest.current.widgets.find((x) => x.id === id);
      if (!w) return;
      enqueue(id, runKey(w));
      pump();
    },
    [enqueue, pump],
  );

  const cancel = useCallback(
    (id: string) => {
      live.current.get(id)?.ctl?.abort();
      const at = latest.current.now();
      patch(id, (s) => ({ status: "cancelled", ...(s?.startedAt !== undefined && { elapsedMs: at - s.startedAt }) }));
    },
    [patch],
  );

  return { states, retry, cancel };
}
