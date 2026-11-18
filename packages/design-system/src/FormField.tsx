import { createContext, useContext, useId, useLayoutEffect, useState, type ReactNode } from "react";
import { CircleAlertIcon } from "./icons.js";
import type { FieldState } from "./TextField.js";

/** What `FormField` gives to its control: spread it on the control. */
export type FieldControlProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
  state: FieldState;
};

export type FormFieldProps = {
  /** The visible name; the control's accessible name. */
  label: string;
  /** The hint under the control. Hidden while there is an error: the error says the rule again. */
  help?: ReactNode;
  /** The error line (what is wrong and how to fix it, ends in a full stop). An empty string is no error. */
  error?: string;
  /** The field must be filled in: `aria-required`, no asterisk. */
  required?: boolean;
  /** The field may stay empty: " (optional)" is added to the label. Pass neither for a field that always has a value. */
  optional?: boolean;
  /** The id of the control; default generated. */
  id?: string;
  children: (control: FieldControlProps) => ReactNode;
};

/** The id of the label element of a field with this control id (`FileDrop` names its group by it). */
export const fieldLabelId = (id: string) => `${id}-label`;

const AlertLine = createContext<(() => void) | null>(null);
/** `FileDrop` calls this: the error line of its field gets `role="alert"` (the one exception; the other controls' lines stay plain). */
export function useAlertLine() {
  const on = useContext(AlertLine);
  useLayoutEffect(() => on?.(), [on]);
}

/** A label, a control and one line: the hint, or the error in place of it. The error line is not a live region: focus goes to the invalid field and its description is read then. */
export function FormField({ label, help, error, required, optional, id, children }: FormFieldProps) {
  const generated = useId();
  const controlId = id ?? generated;
  const hasError = error !== undefined && error !== "";
  const hasLine = hasError || (help !== undefined && help !== null && help !== false && help !== "");
  const lineId = `${controlId}-line`;
  const [alert, setAlert] = useState(false);
  return (
    <div className="pl-field">
      <AlertLine.Provider value={() => setAlert(true)}>
        <label id={fieldLabelId(controlId)} htmlFor={controlId} className="pl-field__label pl-t-label">
          {optional ? `${label} (optional)` : label}
        </label>
        {children({
          id: controlId,
          "aria-describedby": hasLine ? lineId : undefined,
          "aria-invalid": hasError ? true : undefined,
          "aria-required": required ? true : undefined,
          state: hasError ? "error" : "default",
        })}
      </AlertLine.Provider>
      {hasLine && (
        <p id={lineId} role={hasError && alert ? "alert" : undefined} className={hasError ? "pl-field__line pl-field__line--error pl-t-caption" : "pl-field__line pl-t-caption"}>
          {hasError && <CircleAlertIcon />}
          <span>{hasError ? error : help}</span>
        </p>
      )}
    </div>
  );
}
