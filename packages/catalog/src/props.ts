import { z } from "zod";

// One pattern for every free-text string: rejects C0 controls, DEL, line and paragraph
// separators, zero-width characters, the byte-order mark and bidirectional controls.
// eslint-disable-next-line no-control-regex -- rejecting control characters is the point
export const SAFE_TEXT = new RegExp("^[^\\u0000-\\u001F\\u007F\\u2028\\u2029\\u200B-\\u200D\\uFEFF\\u202A-\\u202E\\u2066-\\u2069]*$");

export const ALIAS = /^[a-z][a-z0-9_]{0,62}$/;
export const WIDGET_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;

export const text = (min: number, max: number) => z.string().min(min).max(max).regex(SAFE_TEXT);
const format = z.enum(["number", "percent", "currency"]);
const alias = z.string().regex(ALIAS);

export const kpiCardProps = z.strictObject({
  title: text(1, 80),
  format: format.optional(),
  unit: text(1, 16).optional(),
  decimals: z.number().int().min(0).max(6).optional(),
  variant: z.enum(["default", "compact"]).optional(),
  polarity: z.enum(["higher_is_better", "lower_is_better", "neutral"]).optional(),
});

export const lineChartProps = z.strictObject({
  title: text(1, 80).optional(),
  yFormat: format.optional(),
  showLegend: z.boolean().optional(),
  variant: z.enum(["default", "area"]).optional(),
});

export const barChartProps = z.strictObject({
  title: text(1, 80).optional(),
  yFormat: format.optional(),
  showLegend: z.boolean().optional(),
  variant: z.enum(["default", "horizontal", "stacked"]).optional(),
});

export const dataTableProps = z.strictObject({
  title: text(1, 80).optional(),
  columns: z.array(alias).min(1).max(12).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
  variant: z.enum(["default", "compact"]).optional(),
});

export const filterProps = z.strictObject({
  label: text(1, 80),
  control: z.enum(["select", "multiselect", "date_range"]),
  targets: z.array(z.string().regex(WIDGET_ID)).min(1).max(23).optional(),
  variant: z.enum(["default"]).optional(),
});
