import type { Widget } from "./schema.js";

/** A widget with a `confidence` strictly below this is low confidence. */
export const LOW_CONFIDENCE = 0.6;

const DIRECTION_TEXT = {
  higher_is_better: "Higher is better",
  lower_is_better: "Lower is better",
  neutral: "Direction unclear: a rise is not marked as good or bad",
} as const;

type Direction = keyof typeof DIRECTION_TEXT;

/** The sentence the earlier prompts told the model to write for a neutral direction; it is hidden now that the line is generated. */
const LEGACY = DIRECTION_TEXT.neutral.toLowerCase();

const text = (p: Direction | undefined): string => DIRECTION_TEXT[p ?? "neutral"];

/** The direction lines of a widget, from its current props: one for a KpiCard, one per delta column of a DataTable, none otherwise. */
export function directionLines(widget: Pick<Widget, "component" | "props">): string[] {
  if (widget.component === "KpiCard") return [text((widget.props as { polarity?: Direction }).polarity)];
  if (widget.component === "DataTable") {
    const columns = (widget.props as { columns?: { type?: string; label?: string; polarity?: Direction }[] }).columns ?? [];
    return columns.filter((c) => c.type === "delta").map((c) => `${c.label ?? ""}: ${text(c.polarity)}`);
  }
  return [];
}

/** The stored assumptions to show: the legacy direction sentence is left out for a KpiCard or DataTable. */
export function storedAssumptions(widget: Pick<Widget, "component"> & { assumptions?: readonly string[] | undefined }): string[] {
  const hide = widget.component === "KpiCard" || widget.component === "DataTable";
  return (widget.assumptions ?? []).filter((a) => !(hide && a.trim().replace(/\.$/, "").toLowerCase() === LEGACY));
}

/** Every line of the Assumptions list: the stored ones, then the generated direction lines. */
export function shownAssumptions(widget: Pick<Widget, "component" | "props"> & { assumptions?: readonly string[] | undefined }): string[] {
  return [...storedAssumptions(widget), ...directionLines(widget)];
}
