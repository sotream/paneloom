import type { Widget } from "@paneloom/catalog";
import { queryDetails } from "@paneloom/catalog/describe-query";

/** The period of a query as one phrase, or "All time". `queryDetails` writes each period as `period: <field> from <a> to <b>`. */
export function periodText(widget: Widget): string {
  const p = queryDetails(widget.query).period;
  return p === null ? "All time" : p.split("; ").map((x) => x.replace(/^period: /, "")).join("; ");
}
