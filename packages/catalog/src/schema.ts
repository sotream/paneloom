import { z } from "zod";
import {
  ALIAS,
  WIDGET_ID,
  barChartProps,
  dataTableProps,
  filterProps,
  kpiCardProps,
  lineChartProps,
  text,
} from "./props.js";
import { DASHBOARD_VERSION } from "./migrate.js";

export const AGGS = ["count", "count_distinct", "sum", "avg", "min", "max", "sum_last"] as const;
export const BUCKETS = ["hour", "day", "week", "month", "quarter", "year"] as const;
export const SCALAR_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with"] as const;
export const LIST_OPS = ["in", "not_in"] as const;
export const NULL_OPS = ["is_null", "is_not_null"] as const;
export const OPS = [...SCALAR_OPS, ...LIST_OPS, "between", ...NULL_OPS] as const;

const name = text(1, 128);
const alias = z.string().regex(ALIAS);
const scalar = z.union([text(0, 200), z.number(), z.boolean()]);

/** Most joins a query has, and most steps from the base table to a joined one. */
export const MAX_JOINS = 4;
export const MAX_JOIN_DEPTH = 3;

/** One join, many-to-one along a foreign key; the key itself is never written (no `on`). */
export const joinSchema = z.strictObject({ table: name, as: alias.optional(), via: name.optional() });

// `table` names the base table or a join (`as`, else the join's `table`); absent means the base table
const measureSchema = z.discriminatedUnion("agg", [
  z.strictObject({ agg: z.literal("count"), field: name.optional(), table: name.optional(), alias }),
  z.strictObject({ agg: z.enum(["count_distinct", "sum", "avg", "min", "max"]), field: name, table: name.optional(), alias }),
  // the sum of `field` within each day of `dateField`, then the value of the last day that has data in each group
  z.strictObject({ agg: z.literal("sum_last"), field: name, dateField: name, table: name.optional(), alias }),
]);

const dimensionSchema = z.strictObject({ field: name, table: name.optional(), alias, bucket: z.enum(BUCKETS).optional() });

const conditionSchema = z.discriminatedUnion("op", [
  z.strictObject({ field: name, table: name.optional(), op: z.enum(SCALAR_OPS), value: scalar }),
  z.strictObject({ field: name, table: name.optional(), op: z.enum(LIST_OPS), value: z.array(scalar).min(1).max(100) }),
  z.strictObject({ field: name, table: name.optional(), op: z.literal("between"), value: z.array(scalar).min(2).max(2) }),
  z.strictObject({ field: name, table: name.optional(), op: z.enum(NULL_OPS) }),
]);

const orderBySchema = z.strictObject({ by: alias, dir: z.enum(["asc", "desc"]) });

export const querySpecSchema = z.strictObject({
  source: name,
  table: name,
  joins: z.array(joinSchema).max(MAX_JOINS).optional(),
  measures: z.array(measureSchema).max(12),
  dimensions: z.array(dimensionSchema).max(12),
  filters: z.array(conditionSchema).max(20),
  orderBy: z.array(orderBySchema).max(4),
  limit: z.number().int().min(1).max(10000),
});

const layoutSchema = z.strictObject({
  col: z.number().int().min(0).max(11),
  row: z.number().int().min(0).max(199),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1).max(40),
});

/** Most paths a widget can pin. */
export const MAX_PINNED = 8;
/** A `select` or `multiselect` Filter is only for a column with at most this many distinct values. */
export const FILTER_MAX_VALUES = 50;
/** The closed set of pinnable paths; a `/props/<key>` path is also checked against the component's props, and a column polarity path against the table's delta columns. */
export const PINNED_PATH = /^\/(?:query\/orderBy|props\/[A-Za-z][A-Za-z0-9]*|props\/columns\/[a-z][a-z0-9_]{0,62}\/polarity)$/;
const pinnedSchema = z.array(z.string().regex(PINNED_PATH)).max(MAX_PINNED);

/** Most assumptions a widget can carry. Only a model writes them. */
export const MAX_ASSUMPTIONS = 6;
const assumptionsSchema = z.array(text(1, 160)).max(MAX_ASSUMPTIONS);

/** How the model read a period that the request left open ("February" as 2025). Only a model writes it; words, never a value from the data. */
export const MAX_PERIOD_READING = 40;
const periodReadingSchema = z.strictObject({ said: text(1, MAX_PERIOD_READING), chose: text(1, MAX_PERIOD_READING) });

/** Most spelling entries a widget can carry: each says which column an assumption about spellings is about. Only a model writes them; the code checks the index and the column. */
export const MAX_SPELLINGS = 6;
const spellingsSchema = z.array(z.strictObject({ assumption: z.number().int().min(0), column: text(1, 64) })).max(MAX_SPELLINGS);

/** The indexes in `query.filters` of the filters the person did not ask for in their own words (`asked-filters`). Only code writes it, never a model; absent: nothing is known. */
const unaskedSchema = z.array(z.number().int().min(0)).max(20);

const widgetOf = <C extends string, P extends z.ZodType>(component: C, props: P) =>
  z.strictObject({
    id: z.string().regex(WIDGET_ID),
    component: z.literal(component),
    props,
    query: querySpecSchema,
    layout: layoutSchema,
    confidence: z.number().min(0).max(1),
    pinned: pinnedSchema.optional(),
    assumptions: assumptionsSchema.optional(),
    periodReading: periodReadingSchema.optional(),
    spellings: spellingsSchema.optional(),
    unasked: unaskedSchema.optional(),
  });

export const widgetSchema = z.discriminatedUnion("component", [
  widgetOf("KpiCard", kpiCardProps),
  widgetOf("LineChart", lineChartProps),
  widgetOf("BarChart", barChartProps),
  widgetOf("DataTable", dataTableProps),
  widgetOf("Filter", filterProps),
]);

export const dashboardSchema = z.strictObject({
  version: z.literal(DASHBOARD_VERSION),
  title: text(1, 120),
  widgets: z.array(widgetSchema).max(24),
});

export type Join = z.infer<typeof joinSchema>;
export type QuerySpec = z.infer<typeof querySpecSchema>;
export type Widget = z.infer<typeof widgetSchema>;
export type Dashboard = z.infer<typeof dashboardSchema>;
export type ComponentName = Widget["component"];

/** Logical column types of a source; adapters map their native types to these. */
export type ColumnType = "number" | "text" | "boolean" | "date" | "timestamp" | "other";
/** A many-to-one foreign key: `from` is the table that holds the key, `to` the table it references. A composite key is one relation. */
export type Relation = { name: string; from: string; to: string };
export type SourceSchema = {
  sources: Record<
    string,
    {
      tables: { name: string; columns: { name: string; type: ColumnType; distinct?: number }[] }[];
      relations?: Relation[];
    }
  >;
};

const TYPE_NAMES: Record<ComponentName, string> = { KpiCard: "KPI", LineChart: "Line chart", BarChart: "Bar chart", DataTable: "Table", Filter: "Filter" };

/** A widget's name: its `title`, else (a Filter) its `label`, else the type name; never the id. The frontend's canvas `titleOf` is the same rule (the browser bundle has no catalog runtime). */
export const widgetTitle = (w: Widget): string => {
  const p = w.props as { title?: unknown; label?: unknown };
  for (const t of [p.title, p.label]) if (typeof t === "string" && t !== "") return t;
  return TYPE_NAMES[w.component];
};
