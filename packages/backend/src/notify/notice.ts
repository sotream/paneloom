/**
 * The one thing a channel may be given. It has no field for a row, a category, a column name, SQL,
 * a parameter, an error text or a source: only a finite number, its text, and a time-bucket date.
 */
export type NoticeEvent = "alert.triggered" | "alert.recovered" | "alert.still_triggered" | "alert.error" | "report";
export type AlertState = "ok" | "triggered" | "error";
export type Operator = "gt" | "gte" | "lt" | "lte" | "eq" | "neq";
/** The fixed classes an `unavailable` item may carry. */
export const UNAVAILABLE_CLASSES = [
  "column_hidden", "not_numeric", "truncated", "source_unreachable", "query_timeout", "budget_exceeded", "query_rejected", "query_too_expensive", "widget_gone", "timeout", "error",
] as const;
export type UnavailableClass = (typeof UNAVAILABLE_CLASSES)[number];

export type NoticeItem = {
  title: string;
  status: "ok" | "no_data" | "unavailable";
  value: number | null;
  formatted: string;
  /** ISO date (`YYYY-MM-DD`) of a time bucket. */
  bucket?: string;
  /** The unit of `bucket`, for the email's text (a bucket with no unit is a day); the JSON of a webhook does not carry it. */
  timeBucket?: "day" | "week" | "month" | "quarter" | "year";
  class?: UnavailableClass;
};
export type Notice = {
  event: NoticeEvent;
  job: { id: string; kind: "alert" | "report"; name: string };
  dashboard: { id: string; title: string };
  items: NoticeItem[];
  alert?: { operator: Operator; threshold: number; state: AlertState; previousState: AlertState };
  test: boolean;
};

const TIME_BUCKETS: readonly string[] = ["day", "week", "month", "quarter", "year"];
const EVENTS: readonly string[] = ["alert.triggered", "alert.recovered", "alert.still_triggered", "alert.error", "report"];
const OPERATORS: readonly string[] = ["gt", "gte", "lt", "lte", "eq", "neq"];
const STATES: readonly string[] = ["ok", "triggered", "error"];

/**
 * Copies the named fields of a notice, so an extra field (a row, say) is dropped, and refuses what the
 * type forbids at run time: a non-finite number, a bucket that is not a date, an unknown class.
 */
export function buildNotice(n: Notice): Notice {
  const bad = (what: string): never => {
    throw new Error(`invalid notice: ${what}`);
  };
  if (!EVENTS.includes(n.event)) bad("event");
  const items = n.items.map((i): NoticeItem => {
    if (i.value !== null && !Number.isFinite(i.value)) bad("value");
    if (i.bucket !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(i.bucket)) bad("bucket");
    if (i.timeBucket !== undefined && !TIME_BUCKETS.includes(i.timeBucket)) bad("timeBucket");
    if (i.class !== undefined && !UNAVAILABLE_CLASSES.includes(i.class)) bad("class");
    if (!["ok", "no_data", "unavailable"].includes(i.status)) bad("status");
    const item: NoticeItem = { title: i.title, status: i.status, value: i.value, formatted: i.formatted };
    if (i.bucket !== undefined) item.bucket = i.bucket;
    if (i.timeBucket !== undefined) item.timeBucket = i.timeBucket;
    if (i.class !== undefined) item.class = i.class;
    return item;
  });
  const out: Notice = {
    event: n.event,
    job: { id: n.job.id, kind: n.job.kind, name: n.job.name },
    dashboard: { id: n.dashboard.id, title: n.dashboard.title },
    items,
    test: n.test === true,
  };
  if (n.alert !== undefined) {
    const a = n.alert;
    if (!OPERATORS.includes(a.operator) || !Number.isFinite(a.threshold) || !STATES.includes(a.state) || !STATES.includes(a.previousState)) bad("alert");
    out.alert = { operator: a.operator, threshold: a.threshold, state: a.state, previousState: a.previousState };
  }
  return out;
}

/** The unit of the time bucket a reading carries (the first bucketed dimension, as `readingNumber` picks it); an hour is a day here, the notice holds a day. */
export const timeBucketOf = (query: { dimensions: readonly { bucket?: string | undefined }[] }): NoticeItem["timeBucket"] => {
  const b = query.dimensions.find((d) => d.bucket)?.bucket;
  return b === "day" || b === "week" || b === "month" || b === "quarter" || b === "year" ? b : undefined;
};
