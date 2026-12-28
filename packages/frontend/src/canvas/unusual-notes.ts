/** The notes for unusual rows (`unusual-rows`): they state a fact and never call the rows errors. */
import type { Widget } from "@paneloom/catalog";
import { tableNoun } from "@paneloom/catalog/describe-query";
import { afterTodayNote, excludedAfterTodayNote, excludedNinesNote, ninesNote } from "../messages.js";
import type { RunResult } from "../types.js";

export const unusualNotes = (widget: Widget, result: RunResult): string[] =>
  (result.unusual ?? []).map((u) =>
    u.kind === "after_today"
      ? (u.leftOut ? excludedAfterTodayNote : afterTodayNote)(u.count, tableNoun(widget.query.table))
      : u.leftOut ? excludedNinesNote(u.count, u.value) : ninesNote(u.count, u.value, u.agg));
