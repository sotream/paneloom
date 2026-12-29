import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

export type RadioProps = Omit<ComponentPropsWithRef<"input">, "type">;

/** A native radio drawn as a 16 px circle. The arrow keys, the grouping by `name` and the form value are the browser's. */
export function Radio({ className, ...rest }: RadioProps) {
  return <input {...rest} type="radio" className={["pl-radio", className].filter(Boolean).join(" ")} />;
}

export type RadioOptionProps = {
  /** The group: options with the same `name` in a `fieldset` (with a `legend`) are one choice. */
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  /** Passed to the input (the share dialog marks its mode radios for its initial focus). */
  "data-autofocus"?: boolean;
};

/** A `Radio` with its label and description; the description is what the radio is described by. */
export function RadioOption({ name, value, checked, onChange, label, description, disabled = false, ...rest }: RadioOptionProps) {
  const id = useId();
  return (
    <label className={["pl-radio-option", disabled && "pl-radio-option--disabled", description && "pl-radio-option--described"].filter(Boolean).join(" ")}>
      <Radio {...rest} name={name} value={value} checked={checked} disabled={disabled} aria-describedby={description ? id : undefined} onChange={() => !disabled && onChange(value)} />
      <span className="pl-radio-option__text">
        <span className="pl-radio-option__label pl-t-body-strong">{label}</span>
        {description && (
          <span id={id} className="pl-radio-option__description pl-t-body">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
