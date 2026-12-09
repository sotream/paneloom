import { mergeLayout, modelLayout, type Dashboard } from "@paneloom/catalog";

/**
 * A version saved from a model answer is laid out by the row rules (generation-api "A version saved from a model answer has no empty row"), once,
 * after validation, before storing: `modelLayout` when the stored dashboard had no widget other than a Filter (or there is none), else `mergeLayout`.
 */
export function laidOut<D extends Dashboard>(answer: D, stored?: Dashboard): D {
  const fresh = stored === undefined || stored.widgets.every((w) => w.component === "Filter");
  return { ...answer, widgets: fresh ? modelLayout(answer.widgets) : mergeLayout(stored.widgets, answer.widgets) };
}
