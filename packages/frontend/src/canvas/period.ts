import type { Widget } from "@paneloom/catalog";
import { readableQueryDetails } from "@paneloom/catalog/reading";

/** The period of a query as one phrase in readable words without its column ("1 Jan – 30 Nov 2026"), or "No date limit". */
export const periodText = (widget: Widget): string => readableQueryDetails(widget).period ?? "No date limit";
