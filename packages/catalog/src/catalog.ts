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
      "A trend over time. Use it for one to four measures over exactly one time dimension that has a bucket, such as per day or per month.",
    variants: ["default", "area"],
    size: { min: { w: 4, h: 3 }, max: { w: 12, h: 8 } },
    data: { measures: { min: 1, max: 4 }, dimensions: { min: 1, max: 1, kind: "time" }, maxTotal: 5 },
    props: lineChartProps,
  },
  BarChart: {
    name: "BarChart",
    usage:
      "A comparison between categories. Use it for one to four measures over exactly one dimension, for example leads per stage; the dimension may be bucketed time.",
    variants: ["default", "horizontal", "stacked"],
    size: { min: { w: 4, h: 3 }, max: { w: 12, h: 8 } },
    data: { measures: { min: 1, max: 4 }, dimensions: { min: 1, max: 1, kind: "any" }, maxTotal: 5 },
    props: barChartProps,
  },
  DataTable: {
    name: "DataTable",
    usage:
      "Rows and columns for detail. Use it when the user wants to see records or many fields at once; up to twelve columns made of dimensions and measures together.",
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
