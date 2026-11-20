import { useEffect, useRef, useState, type ComponentPropsWithRef } from "react";
import { IconButton } from "./IconButton.js";
import { EyeIcon, EyeOffIcon } from "./icons.js";
import { textFieldAttrs, type TextFieldProps } from "./TextField.js";

export type PasswordFieldProps = Omit<TextFieldProps, "type" | "autoComplete" | "size"> & {
  /** Required, no default: `current-password` or `new-password` for an account password; `off` for a secret that is not one (a connection URL, an access token). */
  autoComplete: NonNullable<ComponentPropsWithRef<"input">["autoComplete"]>;
  /** The word in the button names: "Show password" and "Hide password" by default. */
  noun?: string;
  /** m is 32 px (default, unchanged); l is 40 px (the sign-in screen). */
  size?: "m" | "l";
};

/**
 * A native `input type="password"` with an eye button inside it. The reveal is component state only: it ends when focus leaves the field and its
 * button, when the form is submitted and when the component unmounts. The value is never put anywhere but the input.
 */
export function PasswordField({ state = "default", noun = "password", size = "m", className, "aria-invalid": invalid, ...rest }: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = wrap.current?.closest("form");
    const hide = () => setShown(false);
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  }, []);
  return (
    <div
      ref={wrap}
      className="pl-password"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setShown(false);
      }}
    >
      <input {...rest} type={shown ? "text" : "password"} {...textFieldAttrs(state, [size === "l" && "pl-textfield--l", className].filter(Boolean).join(" "), invalid)} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
      <span className="pl-password__eye">
        <IconButton
          icon={
            <span className="pl-eye" data-shown={shown}>
              <EyeIcon />
              <EyeOffIcon />
            </span>
          }
          pressed={shown}
          aria-label={`${shown ? "Hide" : "Show"} ${noun}`}
          disabled={rest.disabled}
          // a press must not move focus away from the field before the click (Safari gives a button no focus on click), and the click puts it on the button
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.currentTarget.focus();
            setShown(!shown);
          }}
        />
      </span>
    </div>
  );
}
