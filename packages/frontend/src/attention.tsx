import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useEnv, useJobs } from "./env.js";

/** What needs a person, as counts of enabled jobs: the alerts triggered or in error (`alerts`) and the reports in error (`reports`). */
export type Attention = { alerts: number; reports: number };

type Ctx = { counts?: Attention; refresh: () => void };
// without a provider (a screen on its own) there are no counts and nothing to refresh
const AttentionContext = createContext<Ctx>({ refresh: () => {} });

/** The label a count is read with: "1 needs attention", "<n> need attention" (nav-count-badge). */
export const needLabel = (n: number): string => (n === 1 ? "1 needs attention" : `${n} need attention`);

const EVERY_MS = 60_000;

/**
 * Reads the attention counts for an editor or an admin (`useJobs`): on open, every 60 s while the document is visible, and when it becomes visible again.
 * `refresh` reads them again (the Alerts page calls it after a pause, resume, delete or run). A failed read keeps the last counts. A viewer makes no request.
 */
export function AttentionProvider({ children }: { children: ReactNode }) {
  const { api } = useEnv();
  const jobs = useJobs();
  const [counts, setCounts] = useState<Attention>();
  const refresh = useCallback(() => {
    if (!jobs) return;
    // the first page of each filter (limit 100): a list's length is its count, and 100 or more shows "99+"
    const q = { enabled: "true", limit: 100 };
    Promise.all([
      api.request<{ alerts?: unknown[] }>("GET", "/alerts", { query: { ...q, state: "triggered" } }),
      api.request<{ alerts?: unknown[] }>("GET", "/alerts", { query: { ...q, state: "error" } }),
      api.request<{ reports?: unknown[] }>("GET", "/reports", { query: { ...q, state: "error" } }),
    ]).then(
      ([t, e, r]) => setCounts({ alerts: (t.alerts?.length ?? 0) + (e.alerts?.length ?? 0), reports: r.reports?.length ?? 0 }),
      () => {},
    );
  }, [api, jobs]);

  useEffect(() => {
    if (!jobs) return;
    refresh();
    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = window.setInterval(tick, EVERY_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [jobs, refresh]);

  const value = useMemo(() => ({ counts, refresh }), [counts, refresh]);
  return <AttentionContext.Provider value={value}>{children}</AttentionContext.Provider>;
}

export const useAttention = (): Ctx => useContext(AttentionContext);
