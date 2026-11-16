import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDay, type CalendarDayKind } from "./CalendarDay.js";
import { IconButton } from "./IconButton.js";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons.js";
import { addDays, addMonths, dayLabel, endOfWeek, monthGrid, monthStart, monthTitle, parts, startOfWeek, WEEKDAY_NAMES, WEEKDAY_SHORT } from "./date.js";

export type CalendarProps = {
  /** The chosen days: `from` alone is a range with one end picked. */
  range: { from?: string | undefined; to?: string | undefined };
  /** The first and last day of the data; days outside them are drawn subtle and can still be chosen. */
  bounds?: { min: string | null; max: string | null } | undefined;
  /** The viewer's day, an ISO day. */
  today: string;
  onPick(day: string): void;
};

/** The month a calendar opens on: the month of the chosen range's start, else the month of the data's last day, else today's. */
export const openingMonth = (range: CalendarProps["range"], bounds: CalendarProps["bounds"], today: string): string => monthStart(range.from ?? bounds?.max ?? today);

/**
 * A month view, Monday first, always six rows of seven days (the days of other months are blank). A grid with one tab stop: arrows move a day or a week, Home and End
 * the start and end of the week, PageUp and PageDown a month (the same day, or the last day of a shorter month), Enter or Space choose; moving out of the month turns it.
 */
export function Calendar({ range, bounds, today, onPick }: CalendarProps) {
  const uid = useId();
  const [month, setMonth] = useState(() => openingMonth(range, bounds, today));
  const [focus, setFocus] = useState(() => range.from ?? bounds?.max ?? today);
  const [moved, setMoved] = useState(false);
  const cells = useRef(new Map<string, HTMLButtonElement>());
  const { y, m } = parts(month);
  const grid = monthGrid(y, m);
  const lo = range.from !== undefined && range.to !== undefined && range.to < range.from ? range.to : range.from;
  const hi = range.from !== undefined && range.to !== undefined && range.to < range.from ? range.from : (range.to ?? range.from);

  // the tab stop is the focused day when it is in the month, else the first of the month
  const stop = parts(focus).m === m && parts(focus).y === y ? focus : month;
  useEffect(() => {
    if (moved) cells.current.get(focus)?.focus();
  }, [focus, month, moved]);

  const go = (day: string) => {
    setFocus(day);
    setMonth(monthStart(day));
    setMoved(true);
  };
  function key(e: KeyboardEvent) {
    const k = e.key;
    const next =
      k === "ArrowLeft" ? addDays(focus, -1)
      : k === "ArrowRight" ? addDays(focus, 1)
      : k === "ArrowUp" ? addDays(focus, -7)
      : k === "ArrowDown" ? addDays(focus, 7)
      : k === "Home" ? startOfWeek(focus)
      : k === "End" ? endOfWeek(focus)
      : k === "PageUp" ? addMonths(focus, -1)
      : k === "PageDown" ? addMonths(focus, 1)
      : undefined;
    if (!next) return;
    e.preventDefault();
    go(next);
  }
  const turn = (n: number) => {
    const to = addMonths(stop, n);
    setFocus(to);
    setMonth(monthStart(to));
    setMoved(false);
  };

  const kindOf = (iso: string): CalendarDayKind => {
    if (lo !== undefined && hi !== undefined) {
      if (lo === hi && iso === lo) return "rangeSingle";
      if (iso === lo) return "rangeStart";
      if (iso === hi) return "rangeEnd";
      if (iso > lo && iso < hi) return "inRange";
    }
    if (iso === today) return "today";
    if (bounds && ((bounds.min && iso < bounds.min.slice(0, 10)) || (bounds.max && iso > bounds.max.slice(0, 10)))) return "outsideData";
    return "default";
  };

  return (
    <div className="pl-cal">
      <div className="pl-cal__nav">
        <IconButton icon={<ChevronLeftIcon />} aria-label="Previous month" onClick={() => turn(-1)} />
        <span id={`${uid}-title`} className="pl-cal__title pl-t-body-strong" aria-live="polite">{monthTitle(month)}</span>
        <IconButton icon={<ChevronRightIcon />} aria-label="Next month" onClick={() => turn(1)} />
      </div>
      <div role="grid" aria-labelledby={`${uid}-title`} className="pl-cal__grid" onKeyDown={key}>
        <div role="row" className="pl-cal__week">
          {WEEKDAY_SHORT.map((w, i) => (
            <div key={w} role="columnheader" aria-label={WEEKDAY_NAMES[i]} className="pl-cal__weekday pl-t-caption">{w}</div>
          ))}
        </div>
        {grid.map((week, wi) => (
          <div key={wi} role="row" aria-hidden={week.some((c) => c.inMonth) ? undefined : true} className="pl-cal__week">
            {week.map((c) =>
              c.inMonth ? (
                <div key={c.iso} role="gridcell" aria-selected={lo !== undefined && hi !== undefined && c.iso >= lo && c.iso <= hi ? true : undefined} className="pl-cal__cell">
                  <CalendarDay
                    ref={(el: HTMLButtonElement | null) => { if (el) cells.current.set(c.iso, el); else cells.current.delete(c.iso); }}
                    day={parts(c.iso).d}
                    kind={kindOf(c.iso)}
                    aria-label={dayLabel(c.iso)}
                    aria-current={c.iso === today ? "date" : undefined}
                    tabIndex={c.iso === stop ? 0 : -1}
                    onFocus={() => { if (focus !== c.iso) setFocus(c.iso); }}
                    onClick={() => { setFocus(c.iso); onPick(c.iso); }}
                  />
                </div>
              ) : (
                <div key={c.iso} role="gridcell" aria-hidden="true" className="pl-cal__cell"><CalendarDay day={0} kind="blank" /></div>
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
