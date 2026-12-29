import { CheckIcon, MixedIcon } from "./icons.js";
import { groupedCount } from "./spellings.js";
import { MergedMarker, type MergedMarkerProps } from "./MergedMarker.js";

export type FilterOptionProps = {
  label: string;
  checked: boolean | "mixed";
  kind?: "value" | "selectAll" | "missing";
  /** The count of rows is drawn only when `showCount` is true. The Filter widget never has one. */
  count?: number;
  showCount?: boolean;
  /** A word after the count ("rows"). */
  unit?: string;
  active?: boolean;
  tabIndex?: number;
  onToggle(): void;
  onFocus?(): void;
  id?: string;
  /** The label is a name a merge rule made: the (i) marker follows it, beside the row's button (a button cannot hold a button). */
  merged?: MergedMarkerProps | undefined;
};

/** One row of a `FilterPopover`: a 16 px box, the text and, when asked for, a count. A button with `role="checkbox"`. */
export function FilterOption({ label, checked, kind = "value", count, showCount = false, unit, tabIndex = -1, onToggle, onFocus, id, merged }: FilterOptionProps) {
  const option = (
    <button
      type="button"
      id={id}
      role="checkbox"
      aria-checked={checked}
      tabIndex={tabIndex}
      className={`pl-filter-option pl-t-control pl-filter-option--${kind}`}
      onClick={onToggle}
      onFocus={onFocus}
      data-filter-row=""
    >
      <span className="pl-filter-box" data-checked={String(checked)} aria-hidden="true">
        {checked === true && <CheckIcon size={12} className="pl-icon" />}
        {checked === "mixed" && <MixedIcon size={12} className="pl-icon" />}
      </span>
      <span className="pl-filter-option__label">{label}</span>
      {showCount && count !== undefined && <span className="pl-filter-option__count">{groupedCount(count)}{unit && ` ${unit}`}</span>}
    </button>
  );
  return merged ? (
    <div className="pl-filter-option-row">
      {option}
      <MergedMarker {...merged} />
    </div>
  ) : (
    option
  );
}
