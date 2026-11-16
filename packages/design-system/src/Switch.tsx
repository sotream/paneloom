import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

export type SwitchProps = Omit<ComponentPropsWithRef<"input">, "type" | "role" | "children" | "aria-checked"> & {
  /** The visible name: a `label` bound to the input, to the right of the track. */
  label: ReactNode;
  /** A line under the label, the input's accessible description. */
  help?: ReactNode;
};

/**
 * A native checkbox with `role="switch"` drawn by CSS: Space toggles, Enter does nothing, `disabled` and the label are the browser's, and the state is
 * exposed as a switch's, so there is no `aria-checked`. For a setting that takes effect when it is toggled; a value saved with a form's button is a checkbox.
 */
export function Switch({ label, help, id, className, "aria-describedby": describedBy, ...rest }: SwitchProps) {
  const generated = useId();
  const switchId = id ?? generated;
  const helpId = `${switchId}-help`;
  const hasHelp = help !== undefined && help !== null && help !== false && help !== "";
  const described = [describedBy, hasHelp ? helpId : undefined].filter(Boolean).join(" ") || undefined;
  return (
    <div className="pl-switch-field">
      <input {...rest} id={switchId} type="checkbox" role="switch" aria-describedby={described} className={["pl-switch", className].filter(Boolean).join(" ")} />
      <label htmlFor={switchId} className="pl-switch-field__label pl-t-label">
        {label}
      </label>
      {hasHelp && (
        <p id={helpId} className="pl-switch-field__help pl-t-caption">
          {help}
        </p>
      )}
    </div>
  );
}
