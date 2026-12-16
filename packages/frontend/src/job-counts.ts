import { useRef } from "react";

/** The alerts and reports a delete takes with it (`GET /dashboards/{id}/job-counts`, `GET /sources/{id}/job-counts`). */
export type JobCounts = { alerts: number; reports: number };

/** The most the delete dialog waits for the counts after the click on Delete. */
export const COUNTS_WAIT_MS = 500;

/** "2 alerts and 1 report", "1 alert", "2 reports"; a count of zero is left out; "" when both are zero or there are no counts. */
export function jobParts(c: JobCounts | null | undefined): string[] {
  if (!c) return [];
  return [
    ...(c.alerts > 0 ? [`${c.alerts} ${c.alerts === 1 ? "alert" : "alerts"}`] : []),
    ...(c.reports > 0 ? [`${c.reports} ${c.reports === 1 ? "report" : "reports"}`] : []),
  ];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The counts of a list page's toolbar row (app-navigation "Counts and narrow toolbar rows"): "1 report", "5 tokens · 3 active"; a part of zero after the first is left out. */
export const reportsCount = (n: number) => plural(n, "report", "reports");
export const destinationsCount = (n: number) => plural(n, "destination", "destinations");
export const sourcesCount = (n: number) => plural(n, "source", "sources");
export const alertsCount = (n: number, triggered: number, failing: number) =>
  [plural(n, "alert", "alerts"), ...(triggered > 0 ? [`${triggered} triggered`] : []), ...(failing > 0 ? [`${failing} failing`] : [])].join(" · ");
export const tokensCount = (n: number, active: number) => [plural(n, "token", "tokens"), ...(active > 0 ? [`${active} active`] : [])].join(" · ");

/** The dashboard dialog's text: "The dashboard, its version history, 2 alerts and 1 report will be deleted. This can’t be undone." */
export function dashboardDeleteText(c: JobCounts | null | undefined): string {
  const [a, b] = jobParts(c);
  const what = a === undefined ? "The dashboard and its version history" : b === undefined ? `The dashboard, its version history and ${a}` : `The dashboard, its version history, ${a} and ${b}`;
  return `${what} will be deleted. This can’t be undone.`;
}

/** The source dialog's job sentence ("Their 2 alerts and 1 report will be deleted too."), or undefined when there is none. */
export function sourceJobsSentence(c: JobCounts | null | undefined): string | undefined {
  const parts = jobParts(c);
  return parts.length === 0 ? undefined : `Their ${parts.join(" and ")} will be deleted too.`;
}

/**
 * Reads the counts when a menu opens (`start`) and gives them to the click on Delete (`wait`): what has come, or null on a failure or after `ms`.
 * A late answer is dropped by the caller, which writes the dialog text once.
 */
export class CountsReader {
  private p: Promise<JobCounts | null> | undefined;
  constructor(private readonly read: () => Promise<JobCounts>) {}
  start = (): void => {
    this.p = this.read().catch(() => null);
  };
  private busy = false;
  /** The click on Delete: wait for the counts, then `open` once; a press while one is waiting does nothing, so the dialog is opened (and its text written) once. */
  press = (open: (counts: JobCounts | null) => void): void => {
    if (this.busy) return;
    this.busy = true;
    void this.wait().then(open).finally(() => (this.busy = false));
  };
  wait = async (ms = COUNTS_WAIT_MS): Promise<JobCounts | null> => {
    if (!this.p) this.start();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((r) => (timer = setTimeout(() => r(null), ms)));
    try {
      return await Promise.race([this.p!, late]);
    } finally {
      clearTimeout(timer);
    }
  };
}

/** One reader per key (a card, a source row), kept for the life of the screen. */
export function useCountsReaders(): (key: string, read: () => Promise<JobCounts>) => CountsReader {
  const map = useRef(new Map<string, CountsReader>());
  return (key, read) => {
    let r = map.current.get(key);
    if (!r) map.current.set(key, (r = new CountsReader(read)));
    return r;
  };
}
