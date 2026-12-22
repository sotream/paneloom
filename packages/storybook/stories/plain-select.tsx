import { useState } from "react";
import { SearchableSelect } from "@paneloom/design-system";

type Field = { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean | "true" };

/** The app's select without search (`PlainSelect` of the frontend): there is no native select in the app, so none in the stories either. */
export function PlainSelect({ field, label, options, initial = options[0]!, disabled, value, onChange, disabledOptions = [] }: {
  field: Field; label: string; options: readonly string[]; initial?: string; disabled?: boolean; value?: string; onChange?: (value: string) => void; disabledOptions?: readonly string[];
}) {
  const [own, setOwn] = useState(initial);
  return (
    <SearchableSelect search={false} label={label} options={options.map((o) => ({ value: o, label: o, ...(disabledOptions.includes(o) && { disabled: true }) }))}
      value={value ?? own} onChange={onChange ?? setOwn} {...field} {...(disabled && { disabled })} />
  );
}
