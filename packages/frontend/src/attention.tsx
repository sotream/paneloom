import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useEnv, useJobs } from "./env.js";

/** What needs a person, as counts of enabled jobs: the alerts triggered or in error (`alerts`) and the reports in error (`reports`). */
export type Attention = { alerts: number; reports: number };

type Ctx = { counts?: Attention; refresh: () => void };
// without a provider (a screen on its own) there are no counts and nothing to refresh
const AttentionContext = createContext<Ctx>({ refresh: () => {} });

/** The label a count is read with: "1 needs attention", "<n> need attention" (nav-count-badge). */
export const needLabel = (n: number): string => (n === 1 ? "1 needs attention" : `${n} need attention`);

/** The one attention count: what the Alerts item and the Menu button show. */
export const attentionOf = (c?: Attention): number => (c?.alerts ?? 0) + (c?.reports ?? 0);

const EVERY_MS = 60_000;

/**
 * Reads the attention counts for an editor or an admin (`useJobs`): on open, every 60 s while the document is visible, and when it becomes visible again.
 * `refresh` reads them again (the Alerts page calls it after a pause, resume, delete or run). A failed read keeps the last counts. A viewer makes no request.
 */
export function AttentionProvider({ children }: { children: ReactNode }) {
  const { api } = useEnv();
  const jobs = useJobs();
  const [counts, setCounts] = useState<Attention>();
  // each read takes a number; only the latest read may write, so overlapping reads cannot resolve out of order
  const seq = useRef(0);
  const refresh = useCallback(() => {
    if (!jobs) return;
    const mine = ++seq.current;
    // the first page of each filter (limit 100): a list's length is its count, and 100 or more shows "99+"
    const q = { enabled: "true", limit: 100 };
    Promise.all([
      api.request<{ alerts?: unknown[] }>("GET", "/alerts", { query: { ...q, state: "triggered" } }),
      api.request<{ alerts?: unknown[] }>("GET", "/alerts", { query: { ...q, state: "error" } }),
      api.request<{ reports?: unknown[] }>("GET", "/reports", { query: { ...q, state: "error" } }),
    ]).then(
      ([t, e, r]) => {
        if (mine === seq.current) setCounts({ alerts: (t.alerts?.length ?? 0) + (e.alerts?.length ?? 0), reports: r.reports?.length ?? 0 });
      },
      () => {},
    );
  }, [api, jobs]);

  useEffect(() => {
    // no counts for a viewer, or after a sign-out or a change of role: a new person never sees the previous counts
    if (!jobs) {
      seq.current++;
      setCounts(undefined);
      return;
    }
    // on open only while the document is visible; a hidden tab reads when it becomes visible
    if (document.visibilityState === "visible") refresh();
    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = window.setInterval(tick, EVERY_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      // the cancelled state: a read still in flight when this effect ends (unmount, sign-out, role change) is not applied
      seq.current++;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [jobs, refresh]);

  const value = useMemo(() => ({ counts, refresh }), [counts, refresh]);
  return <AttentionContext.Provider value={value}>{children}</AttentionContext.Provider>;
}

export const useAttention = (): Ctx => useContext(AttentionContext);
