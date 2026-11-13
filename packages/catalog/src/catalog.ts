import type { z } from "zod";
import { barChartProps, dataTableProps, filterProps, kpiCardProps, lineChartProps } from "./props.js";
import type { ComponentName } from "./schema.js";

export type CatalogEntry = {
  name: ComponentName;
  usage: string;
  variants: readonly string[];
  size: { min: { w: number; h: number }; max: { w: number; h: number } };
  data: {
    measures: { min: number; max: number };
    dimensions: { min: number; max: number; kind: "any" | "time" | "plain" };
    maxTotal: number;
  };
  props: z.ZodObject;
};

export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

const entries: Record<ComponentName, CatalogEntry> = {
  KpiCard: {
    name: "KpiCard",
    usage:
      "A single headline number, such as a total or an average. Use it for one measure; add one time dimension only to show a trend next to the number.",
    variants: ["default", "compact"],
    size: { min: { w: 2, h: 2 }, max: { w: 4, h: 3 } },
    data: { measures: { min: 1, max: 1 }, dimensions: { min: 0, max: 1, kind: "time" }, maxTotal: 2 },
    props: kpiCardProps,
  },
  LineChart: {
    name: "LineChart",
    usage:
      "A trend over time. Use it for one to four measures over exactly one time dimension that has a bucket, such as per day or per month. A LineChart with several measures needs a layout at least 4 rows high.",
    variants: ["default", "area"],
    size: { min: { w: 4, h: 3 }, max: { w: 12, h: 8 } },
    data: { measures: { min: 1, max: 4 }, dimensions: { min: 1, max: 1, kind: "time" }, maxTotal: 5 },
    props: lineChartProps,
  },
  BarChart: {
    name: "BarChart",
    usage:
      "A comparison of one measure between categories. Use it for exactly one measure over exactly one dimension without a bucket (a trend over time is a LineChart) and at most 50 categories, so set the query limit to 50 or less. Bars are sorted by value, largest first; set categoryOrder to natural to keep the order of the query. top (3 to 20) is how many bars to show before the rest is folded into Other or cut. Set summable to true only for a measure that can be summed, such as a count or a total; leave it off for an average, a ratio or a percentage, and whenever unsure.",
    variants: ["default"],
    size: { min: { w: 4, h: 3 }, max: { w: 12, h: 8 } },
    data: { measures: { min: 1, max: 1 }, dimensions: { min: 1, max: 1, kind: "plain" }, maxTotal: 2 },
    props: barChartProps,
  },
  DataTable: {
    name: "DataTable",
    usage:
      'Rows and columns for detail. Use it to see records or many fields at once. Rows and their order come from the query: for a ranking or the latest records set orderBy and limit; sort only marks the sorted column. A list of records has a dimension for every text, date or id column and no measure; a measure is only an aggregate of a number. columns is required: 1 to 8 objects { field, label, type, priority }. field is an alias of the query. label is the header text, 1 to 24 characters, readable, with the unit after a comma ("Amount, $"), never the raw field name. type is text, number, currency, percent, date or delta. priority is 1 for a column that always shows, 2 or 3 for columns dropped first when the widget is small. A delta column shows the change of field against another measure of the same query: it needs previous, the alias of that measure (which no column has to show), and may have polarity (higher_is_better, lower_is_better or neutral); a column of another type has neither. sort is { field, direction } with direction asc or desc and field one of the columns. threshold is { field, value, direction } with direction above or below and field a number, currency or percent column.',
    variants: ["default", "compact"],
    size: { min: { w: 4, h: 3 }, max: { w: 12, h: 12 } },
    data: { measures: { min: 0, max: 12 }, dimensions: { min: 0, max: 12, kind: "any" }, maxTotal: 12 },
    props: dataTableProps,
  },
  Filter: {
    name: "Filter",
    usage:
      "A control that lets the viewer narrow other widgets. It lists the values of exactly one plain column and has no measures; place it above the widgets it controls.",
    variants: ["default"],
    size: { min: { w: 2, h: 1 }, max: { w: 6, h: 2 } },
    data: { measures: { min: 0, max: 0 }, dimensions: { min: 1, max: 1, kind: "plain" }, maxTotal: 1 },
    props: filterProps,
  },
};

for (const e of Object.values(entries)) {
  deepFreeze(e.variants);
  deepFreeze(e.size);
  deepFreeze(e.data);
  Object.freeze(e); // the zod schema in `props` stays as it is
}

export const componentNames = ["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"] as const;
export const catalog: Readonly<Record<ComponentName, CatalogEntry>> = Object.freeze(entries);
