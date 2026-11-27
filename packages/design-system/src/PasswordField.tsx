import { useEffect, useId, useRef, useState, type ComponentPropsWithRef } from "react";
import { IconButton } from "./IconButton.js";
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
          icon={<RevealIcon shown={shown} />}
          pressed={shown}
          aria-label={`${shown ? "Hide" : "Show"} ${noun}`}
          disabled={rest.disabled}
          // a press must not move focus away from the field before the click (Safari gives a button no focus on click), and the click puts it on the button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShown(!shown)}
        />
      </span>
    </div>
  );
}

/**
 * One `eye` with a separate slash across it (Lucide's `eye-off` has a broken outline, so it is not used here). The slash is a path with `pathLength="1"`: showing the value draws it
 * and hiding erases it backwards (`stroke-dashoffset` in `form.css`); the gap beside it is a mask, so it is the button's own colour in every state. Hover: the eye blinks.
 */
function RevealIcon({ shown, size = 16 }: { shown: boolean; size?: number }) {
  const mask = `pl-eye-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="pl-icon pl-eye pl-gesture--eye" data-shown={shown} aria-hidden="true">
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect x="0" y="0" width="24" height="24" fill="white" stroke="none" />
          <path className="pl-eye__gap" d="m2 2 20 20" pathLength="1" stroke="black" strokeWidth={4} />
        </mask>
      </defs>
      <g mask={`url(#${mask})`}>
        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
        <circle cx="12" cy="12" r="3" />
      </g>
      <path className="pl-eye__slash" d="m2 2 20 20" pathLength="1" />
    </svg>
  );
}
