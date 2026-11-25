import type { Widget } from "@paneloom/catalog";
import { readableQueryDetails } from "@paneloom/catalog/reading";

/** The period of a query as one phrase in readable words ("Created at from 2026-01-01 to 2026-11-30"), or "All time". */
export const periodText = (widget: Widget): string => readableQueryDetails(widget).period ?? "All time";
