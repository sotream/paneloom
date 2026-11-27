import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Tooltip } from "./Tooltip.js";

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label" | "aria-pressed"> & {
  icon: ReactNode;
  /** Required: an icon alone has no name. */
  "aria-label": string;
  /** A real toggle such as Pin or the password eye: renders aria-pressed. Leave undefined for a plain action. A button that opens a panel (Show query, Edit, the bell) is not a toggle: it passes `aria-expanded` and `aria-controls`. */
  pressed?: boolean;
  /** The tooltip text when it should differ from the accessible name (a toggle that says its state). Default: the `aria-label`. */
  tooltip?: string;
  /**
   * The toggle rule of the icon gestures: after a click the icon that the press brought in plays no hover gesture while the pointer or the focus is still on the button.
   * The button carries `data-quiet` from the click until the next pointer enter or leave, or blur. Default: true for a button with `pressed`; a toggle that has no `pressed`
   * (the theme toggle, the table toggle) passes it.
   */
  quietAfterPress?: boolean;
};

export function IconButton({ icon, pressed, tooltip, quietAfterPress, className, type = "button", onClick, onPointerEnter, onPointerLeave, onBlur, ...rest }: IconButtonProps) {
  if (process.env.NODE_ENV !== "production" && !rest["aria-label"]) {
    throw new Error("IconButton: aria-label is required");
  }
  const quietable = quietAfterPress ?? pressed !== undefined;
  const [quiet, setQuiet] = useState(false);
  const cls = ["pl-icon-button", className].filter(Boolean).join(" ");
  return (
    <Tooltip text={tooltip ?? rest["aria-label"]}>
      <button
        {...rest}
        type={type}
        className={cls}
        aria-pressed={pressed}
        data-quiet={quiet ? "" : undefined}
        onClick={(e) => {
          onClick?.(e);
          if (quietable) setQuiet(true);
        }}
        onPointerEnter={(e) => {
          onPointerEnter?.(e);
          setQuiet(false);
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
          setQuiet(false);
        }}
        onBlur={(e) => {
          onBlur?.(e);
          setQuiet(false);
        }}
      >
        {icon}
      </button>
    </Tooltip>
  );
}
