import type { ReactNode } from "react";
import { Button } from "./Button.js";
import { RotateCcwIcon } from "./icons.js";

export type FilterBarProps = {
  /** The triggers (and any other filter controls), 8 px apart. */
  children: ReactNode;
  /** "Applies to 2 of 3 widgets"; leave out while no filter has a value. */
  note?: string | undefined;
  onReset?(): void;
  resetDisabled?: boolean;
  label?: string;
};

/** A 56 px row of filters with a line above and below; "Applies to ..." and "Reset" sit on the right. */
export function FilterBar({ children, note, onReset, resetDisabled = false, label = "Filters" }: FilterBarProps) {
  return (
    <div role="group" aria-label={label} className="pl-filter-bar">
      <div className="pl-filter-bar__filters">{children}</div>
      <div className="pl-filter-bar__end">
        {note && <span className="pl-filter-bar__note pl-t-label" role="status">{note}</span>}
        {onReset && <Button variant="ghost" size="s" icon={<RotateCcwIcon />} disabled={resetDisabled} onClick={onReset}>Reset</Button>}
      </div>
    </div>
  );
}
