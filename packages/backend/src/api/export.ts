import { Readable } from "node:stream";
import type { FastifyInstance } from "fastify";
import { displayOrder, type Widget } from "@paneloom/catalog";
import type { QueryResult } from "@paneloom/data";
import { csvChunks, type Cell } from "../export/csv.js";
import { contentDisposition } from "../export/filename.js";
import { xlsxChunks, type AboutLine, type XlsxColumn, type XlsxFormat } from "../export/xlsx.js";
import { callerOf, executeWidget } from "./execute-widget.js";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { findDashboard } from "./store.js";
import { parseFilters } from "./dashboard-filters.js";
import { ApiError, invalid } from "./util.js";

type Params = { id: string; widgetId: string };
type Format = "csv" | "xlsx";

const TYPES: Record<Format, string> = { csv: "text/csv; charset=utf-8", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };

export type Table = { columns: XlsxColumn[]; rows: Cell[][] };

const suffixed = (label: string, suffix: string | undefined): string => (suffix === undefined ? label : `${label}, ${suffix}`);

/**
 * What the file holds, by widget type: a table's columns in its own order (all of them, and a `delta` column followed by its previous value), the
 * result's columns in compiled order for the others, headed by the alias. A unit, else the source's currency code, else `fraction` for a percent
 * follows the header (a percent is stored as a fraction and the file holds the stored number).
 */
export function buildTable(widget: Widget, result: QueryResult, currency: string | null): Table {
  const logical = (alias: string) => result.columns.find((c) => c.alias === alias)?.type;
  const date = (alias: string): XlsxFormat | undefined => {
    const t = logical(alias);
    return t === "date" || t === "timestamp" ? t : undefined;
  };
  const unitOf = (format: "number" | "percent" | "currency" | undefined, unit: string | undefined): string | undefined =>
    unit ?? (format === "currency" ? (currency ?? undefined) : format === "percent" ? "fraction" : undefined);
  const spec: { header: string; format: XlsxFormat; field: string }[] = [];
  if (widget.component === "DataTable") {
    for (const c of widget.props.columns) {
      const own: XlsxFormat | undefined = c.type === "currency" ? "currency" : c.type === "percent" ? "percent" : undefined;
      spec.push({ header: suffixed(c.label, c.type === "currency" || c.type === "percent" ? unitOf(c.type, undefined) : undefined), format: date(c.field) ?? own ?? (c.type === "date" ? "date" : "general"), field: c.field });
      if (c.type === "delta" && c.previous !== undefined) spec.push({ header: `${c.label}, previous`, format: "general", field: c.previous });
    }
  } else {
    const props = widget.props as { unit?: string; format?: "number" | "percent" | "currency"; yFormat?: "number" | "percent" | "currency" };
    const format = props.format ?? props.yFormat;
    for (const c of result.columns) {
      const measure = c.kind === "measure";
      spec.push({ header: suffixed(c.alias, measure ? unitOf(format, props.unit) : undefined), format: date(c.alias) ?? (measure && (format === "currency" || format === "percent") ? format : "general"), field: c.alias });
    }
  }
  return {
    columns: spec.map(({ header, format }) => ({ header, format })),
    rows: displayOrder(widget, result.columns, result.rows).map((r) => spec.map((s) => r[s.field] ?? null)),
  };
}

function aboutLines(title: string | undefined, now: Date, applied: readonly string[], rows: number, cut: boolean, cap: number): AboutLine[] {
  return [
    { label: "Widget", ...(title !== undefined && { value: title }) },
    { label: "Exported at (UTC)", value: now.toISOString() },
    ...applied.map((t, i) => ({ label: i === 0 ? "Filters" : "", value: t })),
    { label: "Rows", value: rows },
    { label: "Times are UTC." },
    ...(cut ? [{ label: `The result was cut at ${cap} rows.` }] : []),
  ];
}

export function exportRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  route("/api/v1/dashboards/:id/widgets/:widgetId/export", {
    POST: async (req, reply) => {
      const p = req.params as Params;
      const d = await findDashboard(deps.pool, p.id, { actor: req.actor, need: "view" });
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      const asked = (req.query as Record<string, unknown>)["format"];
      if (asked !== "csv" && asked !== "xlsx") throw invalid([{ path: "/format", message: "Must be csv or xlsx." }]);
      const format: Format = asked;
      const filters = parseFilters(req.body, d.document.widgets);
      // a Filter's query is the list of its values, not a result; refused before a slot, a budget unit or the source is touched
      if (widget.component === "Filter") throw new ApiError(422, "not_exportable", "A Filter widget has no data to export.");
      let table!: Table;
      const { result, effective, release } = await executeWidget(deps, callerOf(req, reply), d, widget, filters, {
        kind: "export",
        extras: false,
        holdSlot: true, // the file is written while the slot is held
        okText: (r, source) => {
          table = buildTable(widget, r, source.currency);
          return `Exported as ${format}: ${table.rows.length} rows, ${table.columns.length} columns${r.truncated ? ", cut at the row limit" : ""}`;
        },
      });
      try {
        const title = (widget.props as { title?: string }).title;
        const { header } = contentDisposition(title, widget.id, format, result.truncated);
        const body =
          format === "csv"
            ? csvChunks(table.columns.map((c) => c.header), table.rows)
            : xlsxChunks({ columns: table.columns, rows: table.rows, about: aboutLines(title, new Date(), effective.result?.applied.map((a) => a.text) ?? [], table.rows.length, result.truncated, deps.config.queryMaxRows) });
        // the log line holds ids, counts and the format: no cell, header, title, file name or filter value
        deps.log.info({ dashboardId: d.id, widgetId: widget.id, format, rows: table.rows.length, columns: table.columns.length, truncated: result.truncated }, "export");
        const stream = Readable.from(body);
        reply.raw.once("close", release);
        return reply
          .header("content-disposition", header)
          .header("cache-control", "no-store")
          .header("x-content-type-options", "nosniff")
          .header("x-paneloom-truncated", String(result.truncated))
          .header("x-paneloom-rows", String(table.rows.length))
          .type(TYPES[format])
          .send(stream);
      } catch (err) {
        release();
        throw err;
      }
    },
  });
}
