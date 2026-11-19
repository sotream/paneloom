import { CircleAlertIcon } from "./icons.js";

/** ISO weekdays: 1 is Monday, 7 is Sunday. */
export const WEEKDAYS = [
  { day: 1, short: "Mon", name: "Monday" },
  { day: 2, short: "Tue", name: "Tuesday" },
  { day: 3, short: "Wed", name: "Wednesday" },
  { day: 4, short: "Thu", name: "Thursday" },
  { day: 5, short: "Fri", name: "Friday" },
  { day: 6, short: "Sat", name: "Saturday" },
  { day: 7, short: "Sun", name: "Sunday" },
] as const;

export type DayToggleProps = {
  /** The visible short label ("Mon"). */
  short: string;
  /** The accessible name, the full day name ("Monday"). */
  name: string;
  pressed: boolean;
  onPress: () => void;
};

/** One day: a 30 px button with `aria-pressed`, an equal share of the row. Its name is the full day: the short label shows and the rest of the word is visually hidden, so the visible text stays part of the name (no `aria-label` that differs from it). */
export function DayToggle({ short, name, pressed, onPress }: DayToggleProps) {
  return (
    <button type="button" className="pl-day pl-t-control" aria-pressed={pressed} aria-label={name.startsWith(short) ? undefined : name} onClick={onPress}>
      {short}
      {name.startsWith(short) && <span className="pl-day__rest">{name.slice(short.length)}</span>}
    </button>
  );
}

/** The next set of days after pressing `day`: it toggles, except that the last selected day stays. */
export function toggleDay(days: readonly number[], day: number): number[] {
  if (days.includes(day)) return days.length === 1 ? [...days] : days.filter((d) => d !== day);
  return [...days, day].sort((a, b) => a - b);
}

export type DayPickerProps = {
  /** ISO weekdays, 1 to 7. */
  value: readonly number[];
  onChange: (days: number[]) => void;
};

/**
 * Seven `DayToggle`s, Monday to Sunday, in one frame, in a `group` labelled "Days". A press that would turn the last day off is ignored.
 * "Pick at least one day" shows only when the data arrives with no day (a press can never empty it).
 */
export function DayPicker({ value, onChange }: DayPickerProps) {
  return (
    <div className="pl-daypicker">
      <div role="group" aria-label="Days" className="pl-daypicker__row">
        {WEEKDAYS.map((d) => (
          <DayToggle key={d.day} short={d.short} name={d.name} pressed={value.includes(d.day)} onPress={() => {
            const next = toggleDay(value, d.day);
            if (next.length !== value.length) onChange(next);
          }} />
        ))}
      </div>
      {value.length === 0 && (
        <p className="pl-field__line pl-field__line--error pl-t-caption">
          <CircleAlertIcon />
          <span>Pick at least one day</span>
        </p>
      )}
    </div>
  );
}
