import type { ReactNode } from "react";
import { z } from "zod";
import { BAR_CHART_MAX_CATEGORIES, catalog, FILTER_MAX_VALUES, FILTER_TARGET_RULE, layoutRules, MAX_TABLE_COLUMNS, type ComponentName } from "@paneloom/catalog";
import { Frame } from "./frame.js";

// The AI contract of a widget, read from its catalog entry (the one the model's prompt is built from). Nothing here is a copy of the text or the values.

type Json = { type?: string; enum?: unknown[]; minimum?: number; maximum?: number; minLength?: number; maxLength?: number; default?: unknown; description?: string };
type JsonSchema = { properties?: Record<string, Json>; required?: string[] };

/** What the validator checks outside the props schema, for one component (from the catalog's exports, not retyped). */
function outside(name: ComponentName): string[] {
  const lines: string[] = [];
  if (name === "BarChart") lines.push(`At most ${BAR_CHART_MAX_CATEGORIES} categories: a query limit above it is refused; use a DataTable for more.`);
  if (name === "DataTable") lines.push(`At most ${MAX_TABLE_COLUMNS} columns in props.columns.`);
  if (name === "Filter") lines.push(FILTER_TARGET_RULE, `A list of values only for a column with at most ${FILTER_MAX_VALUES} values.`);
  return lines;
}

const KIND: Record<"any" | "time" | "plain", string> = {
  any: "any column; a bucket is optional",
  time: "a time column; a bucket is required",
  plain: "a column without a bucket",
};

/** One prop as text: its type, its allowed values, its limits. */
function describe(p: Json): string {
  if (p.enum !== undefined) return `one of ${p.enum.map((v) => `"${String(v)}"`).join(", ")}`;
  if (p.type === "integer" || p.type === "number") {
    const lo = p.minimum;
    const hi = p.maximum;
    return lo !== undefined && hi !== undefined ? `a ${p.type} from ${lo} to ${hi}` : `a ${p.type}`;
  }
  if (p.type === "boolean") return "true or false";
  if (p.type === "string") return p.minLength !== undefined && p.maxLength !== undefined ? `text, ${p.minLength} to ${p.maxLength} characters` : "text";
  if (p.type === "array") return "a list";
  return p.type ?? "any value";
}

const dl = { margin: 0, display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: "var(--space-4)", rowGap: "var(--space-2)" } as const;

/** The contract of one component: its usage word for word, size, data, props, variants and outside limits; the component in its default state beside it. */
export function ContractPage({ name, children }: { name: ComponentName; children: ReactNode }) {
  const e = catalog[name];
  const schema = z.toJSONSchema(e.props) as JsonSchema;
  const required = new Set(schema.required ?? []);
  const props = Object.entries(schema.properties ?? {});
  const rules = [...layoutRules.pairings.map((p) => p.description), `Grid: ${layoutRules.columns} columns, at most ${layoutRules.maxWidgets} widgets and ${layoutRules.maxRows} rows.`];
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-6)", alignItems: "flex-start", maxWidth: 1100 }}>
      <div style={{ flex: "1 1 420px", minWidth: 0, maxWidth: 640, display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <p style={{ margin: 0 }}>{e.usage}</p>
        <dl style={dl}>
          <dt>Size</dt>
          <dd style={{ margin: 0 }}>{`${e.size.min.w} x ${e.size.min.h} to ${e.size.max.w} x ${e.size.max.h} columns by rows`}</dd>
          <dt>Measures</dt>
          <dd style={{ margin: 0 }}>{`${e.data.measures.min} to ${e.data.measures.max}`}</dd>
          <dt>Dimensions</dt>
          <dd style={{ margin: 0 }}>{`${e.data.dimensions.min} to ${e.data.dimensions.max}, ${KIND[e.data.dimensions.kind]}`}</dd>
          <dt>Most in total</dt>
          <dd style={{ margin: 0 }}>{`${e.data.maxTotal} measures and dimensions together`}</dd>
          <dt>Variants</dt>
          <dd style={{ margin: 0 }}>{e.variants.map((v, i) => (i === 0 ? `${v} (default)` : v)).join(", ")}</dd>
        </dl>
        <div>
          <h4 className="pl-t-label" style={{ margin: "0 0 var(--space-2)" }}>What the model may set</h4>
          <dl style={dl}>
            {props.map(([key, p]) => (
              <div key={key} style={{ display: "contents" }}>
                <dt><code>{key}</code>{required.has(key) ? " (required)" : ""}</dt>
                <dd style={{ margin: 0 }}>{describe(p)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h4 className="pl-t-label" style={{ margin: "0 0 var(--space-2)" }}>Limits the validator checks outside the props</h4>
          <ul style={{ margin: 0, paddingLeft: "var(--space-5)" }}>
            {[...outside(name), ...rules].map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      </div>
      <div style={{ flex: "none", maxWidth: "100%" }}>
        <Frame cols={e.size.min.w} rows={e.size.min.h}>{children}</Frame>
      </div>
    </div>
  );
}
