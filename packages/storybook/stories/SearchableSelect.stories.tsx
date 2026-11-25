import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Dialog, DialogBody, DialogFooter, FormField, SearchableSelect, SegmentedControl, TextField, type SelectOption } from "@paneloom/design-system";
import { ForcedStates } from "./forced.js";
import { Box, Column } from "./frame.js";

const meta = { title: "SearchableSelect", component: SearchableSelect, parameters: { design: { figma: "Select · searchable" } } } satisfies Meta<typeof SearchableSelect>;
export default meta;
type Story = StoryObj;

const ZONES: SelectOption[] = [
  { value: "America/Sao_Paulo", label: "Sao Paulo", trailing: "UTC−3" },
  { value: "America/New_York", label: "New York", trailing: "UTC−5" },
  { value: "Europe/Lisbon", label: "Lisbon", trailing: "UTC+0" },
  { value: "Europe/London", label: "London", trailing: "UTC+0" },
  { value: "UTC", label: "UTC", trailing: "UTC+0" },
  { value: "Europe/Berlin", label: "Berlin", trailing: "UTC+1" },
  { value: "Europe/Paris", label: "Paris", trailing: "UTC+1" },
  { value: "Europe/Kyiv", label: "Kyiv", trailing: "UTC+2", terms: ["Europe/Kiev"] },
  { value: "Europe/Istanbul", label: "Istanbul", trailing: "UTC+3" },
  { value: "Asia/Dubai", label: "Dubai", trailing: "UTC+4" },
  { value: "Asia/Kolkata", label: "Kolkata", trailing: "UTC+5:30", terms: ["Asia/Calcutta"] },
  { value: "Asia/Ho_Chi_Minh", label: "Ho Chi Minh", trailing: "UTC+7", terms: ["Asia/Saigon"] },
  { value: "Asia/Tokyo", label: "Tokyo", trailing: "UTC+9" },
  { value: "Australia/Sydney", label: "Sydney", trailing: "UTC+11" },
];
const LONG: SelectOption[] = [...ZONES, { value: "America/Argentina/Buenos_Aires_Very_Long_City_Name_For_The_Row", label: "Buenos Aires with a label far too long to fit the menu width", trailing: "UTC−3" }];

const text = (o: SelectOption) => `${o.label} · ${o.trailing}`;
const props = {
  label: "Time zone",
  valueText: text,
  suggested: ["Europe/Kyiv"],
  sectionLabels: { suggested: "Your time zone", rest: "All time zones" },
  searchLabel: "Search time zones",
  noMatch: (q: string) => `No time zones match “${q}”.`,
};

function Field({ label = "Time zone", initial = "Europe/Kyiv", options = ZONES, ...rest }: { label?: string; initial?: string; options?: SelectOption[]; error?: string; disabled?: boolean; defaultOpen?: boolean; defaultQuery?: string }) {
  const [v, setV] = useState(initial);
  const { error, ...p } = rest;
  return (
    <FormField label={label} {...(error && { error })}>
      {(c) => <SearchableSelect {...props} {...p} label={label} options={options} value={v} onChange={setV} id={c.id} aria-describedby={c["aria-describedby"]} aria-invalid={c["aria-invalid"]} />}
    </FormField>
  );
}

const Native = ({ error, disabled }: { error?: string; disabled?: boolean }) => (
  <FormField label="Day of month" {...(error && { error })}>
    {(c) => (
      <span className="pl-select">
        <select {...c} disabled={disabled} className="pl-field-native pl-t-control" defaultValue="1">
          <option value="1">1st</option>
        </select>
      </span>
    )}
  </FormField>
);

/** The closed trigger beside a native select: the same height, frame, text and chevron at rest, in focus, with an error and disabled. */
export const Closed: Story = {
  render: () => (
    <Box>
      <ForcedStates />
      <Column>
        <Native />
        <Field />
        <div className="force-focus">
          <Field label="Time zone, focus" />
        </div>
        <Field label="Time zone, error" error="Choose a time zone." />
        <Field label="Time zone, disabled" disabled />
        <Native error="Choose a day." />
        <Native disabled />
      </Column>
    </Box>
  ),
};

/** Open on the default content (Figma 615:24169), the SelectMenu: the viewer's zone in its own section with the check, then the rest by offset. The list is 256 px high and scrolls. */
export const Open: Story = { render: () => <div style={{ width: 240, minHeight: 420 }}><Field defaultOpen /></div> };

/** A query (Figma 615:24232): one flat list, the first match active, no sections. */
export const Results: Story = { render: () => <div style={{ width: 240, minHeight: 260 }}><Field defaultOpen defaultQuery="eu" /></div> };

/** No match (Figma 615:24247): only the message. */
export const Empty: Story = { render: () => <div style={{ width: 240, minHeight: 200 }}><Field defaultOpen defaultQuery="Atlantis" /></div> };

/** A label longer than the menu ends in an ellipsis; the trailing text is shown whole. */
export const LongLabel: Story = { render: () => <div style={{ width: 240, minHeight: 420 }}><Field defaultOpen options={LONG} initial="America/Argentina/Buenos_Aires_Very_Long_City_Name_For_The_Row" /></div> };

/** The time zone field of the report dialog (Figma 471:9916), the menu open under it. */
export const InReportDialog: Story = {
  render: () => (
    <Dialog type="report" title="Email report" onClose={() => undefined}>
      <DialogBody>
        <FormField label="Name">{(c) => <TextField {...c} placeholder="e.g. Weekly sales summary" />}</FormField>
        <SegmentedControl label="Repeat" options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }]} value="daily" onChange={() => undefined} />
        <Field defaultOpen />
      </DialogBody>
      <DialogFooter>
        <span />
      </DialogFooter>
    </Dialog>
  ),
};

const CUR = (code: string, label: string, symbol?: string): SelectOption => ({ value: code, label, trailing: symbol ? <>{code} · <bdi>{symbol}</bdi></> : code });
const CURRENCIES: SelectOption[] = [
  CUR("AED", "United Arab Emirates Dirham"),
  CUR("AFN", "Afghan Afghani", "؋"),
  CUR("ARS", "Argentine Peso", "$"),
  CUR("CLP", "Chilean Peso", "$"),
  CUR("COP", "Colombian Peso", "$"),
  CUR("EUR", "Euro", "€"),
  CUR("GBP", "British Pound", "£"),
  CUR("MXN", "Mexican Peso", "$"),
  CUR("UAH", "Ukrainian Hryvnia", "₴"),
  CUR("USD", "US Dollar", "$"),
];
const currencyProps = {
  label: "Show money values in",
  leading: { value: "", label: "None — show plain numbers" },
  valueText: (o: SelectOption) => (o.value === "" ? o.label : `${o.value} · ${o.label}`),
  suggested: ["UAH", "USD", "EUR", "GBP"],
  sectionLabels: { suggested: "Suggested", rest: "All currencies" },
  searchLabel: "Search currencies",
  noMatch: (q: string) => `No currencies match “${q}”.`,
};
function CurrencyField({ initial = "UAH", ...p }: { initial?: string; defaultOpen?: boolean; defaultQuery?: string }) {
  const [v, setV] = useState(initial);
  return (
    <FormField label="Show money values in" help="Formatting only, nothing is converted. Example: UAH 1,240.50">
      {(c) => <SearchableSelect {...currencyProps} {...p} options={CURRENCIES} value={v} onChange={setV} id={c.id} aria-describedby={c["aria-describedby"]} aria-invalid={c["aria-invalid"]} />}
    </FormField>
  );
}

/** The currency field open on UAH (Figma 617:24376, 617:24558): "None" first, outside the sections, then Suggested and All currencies. */
export const CurrencyOpen: Story = { render: () => <div style={{ width: 360, minHeight: 440 }}><CurrencyField defaultOpen /></div> };

/** "peso" (Figma 617:24738): one flat list in code order; "None" is not a result. */
export const CurrencyResults: Story = { render: () => <div style={{ width: 360, minHeight: 300 }}><CurrencyField defaultOpen defaultQuery="peso" /></div> };

/** No currency matches. */
export const CurrencyEmpty: Story = { render: () => <div style={{ width: 360, minHeight: 200 }}><CurrencyField defaultOpen defaultQuery="none" /></div> };
