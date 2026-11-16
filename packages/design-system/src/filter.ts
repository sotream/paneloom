/** Values of a filter in the order the filter components show them: alphabetical, numbers by size, case ignored. */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
/** Text in alphabetical order: numbers by size, case ignored; equal text by code unit. */
export const compareText = (a: string, b: string): number => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
export const sortValues = (values: readonly string[]): string[] => [...values].sort((a, b) => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0));

/** What a trigger says for the chosen values: "All", the names while they fit in `max` characters, else "<n> of <m>". */
export function triggerValue(chosen: readonly string[], total: number, max = 24): string {
  if (chosen.length === 0) return "All";
  const joined = chosen.join(", ");
  return chosen.length <= 2 && joined.length <= max ? joined : `${chosen.length} of ${total}`;
}

/** Rows of a menu shown before it scrolls. */
export const MENU_ROWS = 8;
