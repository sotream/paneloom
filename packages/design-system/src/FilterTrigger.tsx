import type { ComponentProps } from "react";
import { ChevronDownIcon } from "./icons.js";

export type FilterTriggerProps = Omit<ComponentProps<"button">, "value" | "children"> & {
  label: string;
  /** The text of the value: "All", "Pro, Enterprise", "3 of 7", "No values". */
  value: string;
  /** A value is chosen: it is drawn in the default text colour instead of the subtle one. */
  applied?: boolean;
  open?: boolean;
  /** A chat change row about this filter has the pointer or focus: the trigger shows a 2 px border in its own `border-control`. */
  peek?: boolean;
};

/**
 * The 32 px field of a filter: "<label>  <value>" and a chevron. The aria attributes (role, aria-haspopup, aria-controls,
 * aria-activedescendant) come from `FilterSelect` or `FilterMultiSelect`; a disabled one has no chevron.
 */
export function FilterTrigger({ label, value, applied = false, open = false, peek = false, disabled, className, type = "button", ...rest }: FilterTriggerProps) {
  const cls = ["pl-filter-trigger", "pl-t-control", open && "pl-filter-trigger--open", applied && "pl-filter-trigger--applied", peek && "pl-filter-trigger--peek", className].filter(Boolean).join(" ");
  return (
    <button {...rest} type={type} disabled={disabled} className={cls} aria-expanded={open} title={`${label} ${value}`}>
      <span className="pl-filter-trigger__label">{label}</span>{" "}
      <span className="pl-filter-trigger__value">{value}</span>
      {!disabled && <ChevronDownIcon />}
    </button>
  );
}
