import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Tooltip } from "./Tooltip.js";

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label" | "aria-pressed"> & {
  icon: ReactNode;
  /** Required: an icon alone has no name. */
  "aria-label": string;
  /** A toggle action such as Edit: renders aria-pressed. Leave undefined for a plain action. */
  pressed?: boolean;
  /** The tooltip text when it should differ from the accessible name (a toggle that says its state). Default: the `aria-label`. */
  tooltip?: string;
};

export function IconButton({ icon, pressed, tooltip, className, type = "button", ...rest }: IconButtonProps) {
  if (process.env.NODE_ENV !== "production" && !rest["aria-label"]) {
    throw new Error("IconButton: aria-label is required");
  }
  const cls = ["pl-icon-button", className].filter(Boolean).join(" ");
  return (
    <Tooltip text={tooltip ?? rest["aria-label"]}>
      <button {...rest} type={type} className={cls} aria-pressed={pressed}>
        {icon}
      </button>
    </Tooltip>
  );
}
