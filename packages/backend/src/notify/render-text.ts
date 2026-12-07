import { formatBucketDate, formatDayTime } from "@paneloom/catalog";
import { hasControlChars } from "./email.js";
import type { Notice, Operator } from "./notice.js";

const SUBJECT: Record<Notice["event"], string> = {
  "alert.triggered": "Alert triggered",
  "alert.recovered": "Alert recovered",
  "alert.still_triggered": "Alert still triggered",
  "alert.error": "Alert could not be checked",
  report: "Report",
};
const WORDS: Record<Operator, string> = {
  gt: "is greater than", gte: "is greater than or equal to", lt: "is less than", lte: "is less than or equal to", eq: "equals", neq: "does not equal",
};

export type TextOptions = { at: Date; publicUrl?: string };
export type Rendered = { ok: true; subject: string; text: string } | { ok: false; class: "unsafe_text" };

/** Plain text for email, from a notice only. A user string with a control character refuses the message. */
export function renderText(n: Notice, o: TextOptions): Rendered {
  const strings = [n.job.name, n.dashboard.title, ...n.items.flatMap((i) => [i.title, i.formatted])];
  if (strings.some(hasControlChars)) return { ok: false, class: "unsafe_text" };
  const subject = `${n.test ? "[Test] " : ""}[Paneloom] ${SUBJECT[n.event]}: ${n.job.name}`;
  const lines = [`Dashboard: ${n.dashboard.title}`, ""];
  for (const i of n.items) {
    const what = i.status === "ok" ? i.formatted + (i.bucket === undefined ? "" : ` (${formatBucketDate(i.bucket, i.timeBucket)})`) : i.status === "no_data" ? "no data" : `unavailable (${i.class ?? "error"})`;
    lines.push(`${i.title}: ${what}`);
  }
  if (n.alert !== undefined) {
    lines.push("", `Condition: the value ${WORDS[n.alert.operator]} ${n.alert.threshold}`, `State: ${n.alert.previousState} -> ${n.alert.state}`);
  }
  lines.push("", `Time: ${formatDayTime(o.at.getTime(), { year: "always" }, { zone: "UTC", suffix: true })}`, "No dashboard filters applied.");
  if (o.publicUrl !== undefined) lines.push("", `Open the dashboard: ${o.publicUrl.replace(/\/+$/, "")}/#/dashboards/${n.dashboard.id}`);
  lines.push("", "--", `You receive this because you are a recipient of the ${n.job.kind} "${n.job.name}" in Paneloom.`);
  return { ok: true, subject, text: lines.join("\r\n") + "\r\n" };
}
