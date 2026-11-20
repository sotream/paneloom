import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonBase = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** l is 40 px (the sign-in screen). m is 32 px (widget body, popovers); s is 28 px (widget header, filter bar, chart footers). */
  size?: "l" | "m" | "s";
  /** A 16 px icon after the label, only for a button that opens a menu (usually `ChevronDownIcon`). It takes the leading icon's colour; decorative, so it is `aria-hidden`. */
  trailingIcon?: ReactNode;
  /** The label: sentence case, verb first, at most three words. */
  children: ReactNode;
};

/** A ghost button always has a leading icon (the type rule); the other variants may have one. */
export type ButtonProps = ButtonBase &
  (
    | {
        /** ghost: quiet, neutral, always with a leading icon. */
        variant: "ghost";
        /** Leading icon, 16 px. Required for a ghost button. */
        icon: ReactNode;
      }
    | {
        /** primary: the one main action of a group. secondary: everything else with a frame. danger: only the confirm button of a destructive dialog. */
        variant?: "primary" | "secondary" | "danger";
        /** Leading icon, 16 px. */
        icon?: ReactNode;
      }
  );

/** Hover and focus are CSS (:hover, :focus-visible); disabled is the native attribute and changes colour only. */
export function Button({ variant = "secondary", size = "m", icon, trailingIcon, children, className, type = "button", ...rest }: ButtonProps) {
  const cls = ["pl-button", `pl-button--${variant}`, `pl-button--${size}`, "pl-t-control", className].filter(Boolean).join(" ");
  return (
    <button {...rest} type={type} className={cls}>
      {icon}
      {children}
      {trailingIcon}
    </button>
  );
}
