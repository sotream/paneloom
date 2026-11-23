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
      "One headline number, such as a total or an average; one time dimension only to show a trend next to it.",
    variants: ["default", "compact"],
    size: { min: { w: 2, h: 2 }, max: { w: 4, h: 3 } },
    data: { measures: { min: 1, max: 1 }, dimensions: { min: 0, max: 1, kind: "time" }, maxTotal: 2 },
    props: kpiCardProps,
  },
  LineChart: {
    name: "LineChart",
    usage:
      "A trend of 1 to 4 measures over one time dimension with a bucket, such as per day or per month; with several measures the layout is at least 4 rows high.",
    variants: ["default", "area"],
    size: { min: { w: 4, h: 3 }, max: { w: 12, h: 8 } },
    data: { measures: { min: 1, max: 4 }, dimensions: { min: 1, max: 1, kind: "time" }, maxTotal: 5 },
    props: lineChartProps,
  },
  BarChart: {
    name: "BarChart",
    usage:
      "One measure over one dimension without a bucket (a trend over time is a LineChart) and at most 50 categories, so a query limit of 50 or less. Bars sort largest first; categoryOrder natural keeps the query order; top, set only when the request names how many, is how many bars show before Other. summable only for a count or a total, never an average, a ratio or a percentage, nor when unsure.",
    variants: ["default"],
    size: { min: { w: 4, h: 3 }, max: { w: 12, h: 8 } },
    data: { measures: { min: 1, max: 1 }, dimensions: { min: 1, max: 1, kind: "plain" }, maxTotal: 2 },
    props: barChartProps,
  },
  DataTable: {
    name: "DataTable",
    usage:
      "Records or many fields at once. Rows and their order come from the query (orderBy and limit for a ranking or the latest records); sort only marks the sorted column. A measure only aggregates a number. field is a query alias; label is the header text, 1 to 24 characters, readable, with the unit after a comma (\"Amount, $\"), never the raw field name; priority 1 always shows, 2 or 3 drop first.",
    variants: ["default", "compact"],
    size: { min: { w: 4, h: 3 }, max: { w: 12, h: 12 } },
    data: { measures: { min: 0, max: 12 }, dimensions: { min: 0, max: 12, kind: "any" }, maxTotal: 12 },
    props: dataTableProps,
  },
  Filter: {
    name: "Filter",
    usage:
      "A control that narrows other widgets by the values of one plain column; place it above the widgets it controls.",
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
