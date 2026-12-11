import type { Widget } from "@paneloom/catalog";
import { DateRangeFilter, FilterBar, FilterMultiSelect, FilterSelect, IconButton, MergedMarker, PencilIcon, dates, type DateRangeValue, type FilterChoice } from "@paneloom/design-system";
import { dataSpanText } from "@paneloom/catalog/describe-query";
import { noCategory, valuesCutNote } from "../messages.js";
import { useCanEdit, useEnv } from "../env.js";
import { naturalSort } from "./value-order.js";
import { filterOptions, type ActiveFilter, type FilterValue } from "./dashboard-filters.js";
import type { WState } from "./runs.js";
import { markerOf, ruleNamed, useValueRules } from "../value-rules.js";
import type { ValueRuleView } from "../types.js";

export type FilterWidget = Extract<Widget, { component: "Filter" }>;

/** The values of a Filter's last run in the natural order of its column (enum order, numbers by size, dates in time, text A to Z), "(No <label>)" last. */
export function choicesOf(widget: FilterWidget, state: WState | undefined, rules: readonly ValueRuleView[] = []): FilterChoice[] | undefined {
  if (state?.status !== "ready" || !state.result) return undefined;
  const { values, blank } = filterOptions(state.result.rows, widget.query.dimensions[0]?.alias ?? "", widget.props.control);
  const text = (v: string) => (blank.has(v) ? noCategory(widget.props.label) : v);
  const column = state.result.columns.find((c) => c.alias === widget.query.dimensions[0]?.alias);
  const ordered = naturalSort(values.filter((v) => !blank.has(v)), (v) => v, { type: column?.type ?? "text", enumOrder: column?.enumOrder });
  const d = widget.query.dimensions[0];
  const own = d !== undefined && d.bucket === undefined && (d.table === undefined || d.table === widget.query.table);
  return [...ordered, ...values.filter((v) => blank.has(v))].map((v) => {
    const merged = own && !blank.has(v) ? markerOf(ruleNamed(rules, widget.query.table, d.field, v)) : undefined;
    return { value: v, label: text(v), ...(merged && { merged }) };
  });
}

/** The note of a list cut at its limit (the run says `truncated`: the extra row came): how many values are listed. Undefined when the list is complete. */
export function cutNote(widget: FilterWidget, state: WState | undefined): string | undefined {
  if (state?.status !== "ready" || !state.result?.truncated) return undefined;
  const { values, blank } = filterOptions(state.result.rows, widget.query.dimensions[0]?.alias ?? "", widget.props.control);
  return valuesCutNote(values.filter((v) => !blank.has(v)).length); // the "(No <label>)" row is not a value
}

/** "Applies to N of M widgets": over the filters that have a value, the widgets they target (M) and those the server applied one to (N). */
export function appliesTo(filters: readonly FilterWidget[], active: readonly ActiveFilter[], widgets: readonly Widget[], states: Readonly<Record<string, WState | undefined>>) {
  const targeted = new Set<string>();
  const applied = new Set<string>();
  let partial = false;
  for (const f of filters) {
    if (!active.some((a) => a.filterId === f.id)) continue;
    for (const w of widgets) {
      if (w.component === "Filter" || w.id === f.id || (f.props.targets && !f.props.targets.includes(w.id))) continue;
      targeted.add(w.id);
      if (states[w.id]?.filtersInfo?.applied.some((a) => a.filterId === f.id)) {
        applied.add(w.id);
        if (states[w.id]?.result?.truncated) partial = true;
      }
    }
  }
  return active.length === 0 ? undefined : { applied: applied.size, total: targeted.size, partial };
}

function One({ widget, state, value, onChange, today, peek }: { peek: boolean; widget: FilterWidget; state: WState | undefined; value: FilterValue | undefined; onChange: (v: FilterValue) => void; today: string }) {
  const { label, control } = widget.props;
  if (control === "date_range") {
    const cur = value && typeof value === "object" && !Array.isArray(value) && value.from && value.to ? (value as DateRangeValue) : undefined;
    const bounds = state?.status === "ready" ? state.result?.dataBounds : undefined;
    const span = bounds?.min && bounds.max ? dataSpanText(bounds.min, bounds.max) : undefined;
    return (
      <DateRangeFilter
        label={label}
        value={cur}
        onChange={(v) => onChange(v ?? { from: "", to: "" })}
        bounds={bounds ? { min: bounds.min, max: bounds.max } : undefined}
        dataCaption={span ? `Data covers ${span}` : undefined}
        today={today}
        peek={peek}
      />
    );
  }
  const { rules } = useValueRules();
  const options = choicesOf(widget, state, rules.length === 0 ? undefined : rules);
  const note = cutNote(widget, state);
  const unavailable = !state || state.status === "loading" ? "Loading" : !options || options.length === 0 ? "No values" : undefined;
  if (control === "select") {
    const chosen = typeof value === "string" && value !== "" ? value : undefined;
    // the chosen value's text sits in the trigger, a button: its marker follows the trigger
    const merged = chosen === undefined ? undefined : options?.find((o) => o.value === chosen)?.merged;
    return (
      <>
        <FilterSelect label={label} options={options ?? []} value={chosen} onChange={(v) => onChange(v ?? "")} note={note} peek={peek} {...(unavailable && { unavailable })} />
        {merged && <MergedMarker {...merged} />}
      </>
    );
  }
  return <FilterMultiSelect label={label} options={options ?? []} value={Array.isArray(value) ? value : []} onApply={onChange} note={note} peek={peek} {...(unavailable && { unavailable })} />;
}

/**
 * The filters of a dashboard in one bar above the grid (the grid does not draw them). Each has a pencil that opens its
 * inspector; "Applies to" and "Reset" are on the right.
 */
export function CanvasFilters({
  filters,
  widgets,
  states,
  values,
  active,
  onValue,
  onReset,
  onEdit,
  peekId,
}: {
  filters: readonly FilterWidget[];
  widgets: readonly Widget[];
  states: Readonly<Record<string, WState | undefined>>;
  values: Readonly<Record<string, FilterValue>>;
  active: readonly ActiveFilter[];
  onValue: (id: string, v: FilterValue) => void;
  onReset: () => void;
  onEdit: (w: FilterWidget) => void;
  /** The Filter whose chat change row has the pointer or focus: its trigger shows the peek border. */
  peekId?: string | undefined;
}) {
  const editor = useCanEdit();
  const { now } = useEnv();
  if (filters.length === 0) return null;
  const d = new Date(now());
  const today = dates.isoOf(d.getFullYear(), d.getMonth() + 1, d.getDate()); // the viewer's own day: the presets are counted from it and sent as plain dates
  const a = appliesTo(filters, active, widgets, states);
  const note = a && `Applies to ${a.applied} of ${a.total} widgets${a.partial ? ". Some show only part of the data." : ""}`;
  return (
    <FilterBar note={note} onReset={onReset} resetDisabled={active.length === 0}>
      {filters.map((f) => (
        <div key={f.id} className="filter-item" data-widget-id={f.id}>
          <One widget={f} state={states[f.id]} value={values[f.id]} onChange={(v) => onValue(f.id, v)} today={today} peek={peekId === f.id} />
          {editor && <IconButton icon={<PencilIcon />} aria-label={`Edit ${f.props.label}`} data-edit-filter="" onClick={() => onEdit(f)} />}
        </div>
      ))}
    </FilterBar>
  );
}
