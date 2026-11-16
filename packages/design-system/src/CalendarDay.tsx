import type { ComponentProps } from "react";

export type CalendarDayKind = "default" | "today" | "outsideData" | "inRange" | "rangeStart" | "rangeEnd" | "rangeSingle" | "blank";

export type CalendarDayProps = Omit<ComponentProps<"button">, "children"> & {
  /** The number of the day. */
  day: number;
  kind?: CalendarDayKind;
};

/**
 * One day of the date filter's calendar, 40 x 32. `default` is a day in the data; `today` has a 1 px border; `outsideData` (no rows that day, subtle text) can still be
 * chosen; `inRange` is a band of `accent-wash` with square corners; `rangeStart`, `rangeEnd` and `rangeSingle` are the filled ends; `blank` draws nothing (the leading and
 * trailing cells of the six rows) and is not a button. Hover and focus are CSS.
 */
export function CalendarDay({ day, kind = "default", className, type = "button", ...rest }: CalendarDayProps) {
  if (kind === "blank") return <span className="pl-cal-day pl-cal-day--blank" aria-hidden="true" />;
  const cls = ["pl-cal-day", "pl-t-data", `pl-cal-day--${kind}`, className].filter(Boolean).join(" ");
  return (
    <button {...rest} type={type} className={cls}>
      {day}
    </button>
  );
}
