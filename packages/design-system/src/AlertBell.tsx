import { BellIcon, BellRingIcon } from "./icons.js";
import { IconButton } from "./IconButton.js";

export type AlertBellProps = {
  /** The worst state among the widget's enabled alerts; `ok` when all are paused. */
  state: "ok" | "triggered" | "error";
  /** The accessible name and the tooltip: "Alerts: 1 triggered", "Alerts: all OK", "Alerts: 1 can't be checked" (the app counts). */
  label: string;
  /** While the inspector's Alerts tab is open for this widget: `aria-pressed` and the `accent-wash` fill. */
  pressed?: boolean;
  onClick?: () => void;
};

/** The 28 px bell of a widget header. Its colour follows `state`; the label says the state in words. */
export function AlertBell({ state, label, pressed = false, onClick }: AlertBellProps) {
  return <IconButton className={`pl-alert-bell pl-alert-bell--${state}`} icon={state === "triggered" ? <BellRingIcon /> : <BellIcon />} aria-label={label} pressed={pressed} onClick={onClick} />;
}
