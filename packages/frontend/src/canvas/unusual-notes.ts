/** The notes for unusual rows (`unusual-rows`): they state a fact and never call the rows errors. */
import type { Widget } from "@paneloom/catalog";
import { tableNoun } from "@paneloom/catalog/describe-query";
import { afterTodayNote, ninesNote } from "../messages.js";
import type { RunResult } from "../types.js";

export const unusualNotes = (widget: Widget, result: RunResult): string[] =>
  (result.unusual ?? []).map((u) => (u.kind === "after_today" ? afterTodayNote(u.count, tableNoun(widget.query.table)) : ninesNote(u.count, u.value, u.agg)));
