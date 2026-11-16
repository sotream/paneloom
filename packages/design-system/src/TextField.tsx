import type { ComponentPropsWithRef } from "react";

export type FieldState = "default" | "error";

export type TextFieldProps = Omit<ComponentPropsWithRef<"input">, "type"> & {
  /** Never `password`: a masked value is a `PasswordField`. */
  type?: "text" | "email" | "url" | "number" | "search";
  /** `error`: a `status-error` border, no ring, a 2 px border in focus; sets `aria-invalid`. */
  state?: FieldState;
};

/** The class list and the invalid flag of a text input, shared with `PasswordField`. */
export const textFieldAttrs = (state: FieldState, className?: string, invalid?: boolean | "true" | "false" | "grammar" | "spelling") => ({
  className: ["pl-textfield", "pl-t-control", className].filter(Boolean).join(" "),
  "aria-invalid": state === "error" ? (true as const) : invalid,
});

/** A native text input, 32 px. Hover and focus are CSS (`:hover`, `:focus-visible`); `disabled` is the native attribute and changes colour only. */
export function TextField({ state = "default", type = "text", className, "aria-invalid": invalid, ...rest }: TextFieldProps) {
  return <input {...rest} type={type} {...textFieldAttrs(state, className, invalid)} />;
}
