/** The window of a canvas table: which rows are drawn. No library; the rows are a fixed height, so it is arithmetic. */
import { useCallback, useState } from "react";
import { ROW_HEIGHT } from "./table.js";
import type { ScrollAreaState } from "./ScrollArea.js";

export { ROW_HEIGHT };
/** Rows drawn above and below the ones in view. */
export const OVERSCAN = 8;
/** Rows drawn where the height of the scroll area is not known (no layout, as in jsdom). */
export const FALLBACK_ROWS = 40;

/** The rows `[start, end)` to draw for `n` rows, when the first row in view is `first` and the scroll area is `height` px high (null: not known). */
export function windowRange(n: number, first: number, height: number | null): { start: number; end: number } {
  const start = Math.min(n, Math.max(0, first - OVERSCAN));
  const end = height === null ? Math.min(n, start + FALLBACK_ROWS) : Math.min(n, first + Math.ceil(height / ROW_HEIGHT) + OVERSCAN);
  return { start, end: Math.max(start, end) };
}

/** The window of `n` rows; `onState` goes to the `ScrollArea`. The first row is kept in state, so it renders only when a whole row has been scrolled. */
export function useRowWindow(n: number) {
  const [first, setFirst] = useState(0);
  const [height, setHeight] = useState<number | null>(null);
  const onState = useCallback(({ el }: ScrollAreaState) => {
    setFirst(Math.floor(el.scrollTop / ROW_HEIGHT));
    setHeight(el.clientHeight > 0 ? el.clientHeight : null);
  }, []);
  return { ...windowRange(n, first, height), onState };
}
