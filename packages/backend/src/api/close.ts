import { closeEmptyRows } from "@paneloom/catalog";

/** A version saved from a model answer has no empty row (generation-api). Run once, after validation, before storing. */
export const closed = <D extends { widgets: Parameters<typeof closeEmptyRows>[0] }>(d: D): D => ({ ...d, widgets: closeEmptyRows(d.widgets) as D["widgets"] });
