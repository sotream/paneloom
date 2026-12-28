import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { DatabaseIcon, Dialog, DialogBody, DialogFooter, FileTextIcon, FormField, SearchableSelect, SegmentedControl, TextField, type SelectOption } from "@paneloom/design-system";
import { PlainSelect } from "./plain-select.js";
import { ForcedStates } from "./forced.js";
import { Box, Column } from "./frame.js";

const meta = { title: "Forms/SearchableSelect", id: "searchableselect", component: SearchableSelect, parameters: { design: { figma: "Select · searchable" } } } satisfies Meta<typeof SearchableSelect>;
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

function Field({ label = "Time zone", initial = "Europe/Kyiv", options = ZONES, ...rest }: { label?: string; initial?: string; options?: SelectOption[]; error?: string; disabled?: boolean; defaultOpen?: boolean; defaultQuery?: string; note?: string }) {
  const [v, setV] = useState(initial);
  const { error, ...p } = rest;
  return (
    <FormField label={label} {...(error && { error })}>
      {(c) => <SearchableSelect {...props} {...p} label={label} options={options} value={v} onChange={setV} id={c.id} aria-describedby={c["aria-describedby"]} aria-invalid={c["aria-invalid"]} />}
    </FormField>
  );
}

const Plain = ({ error, disabled }: { error?: string; disabled?: boolean }) => (
  <FormField label="Day of month" {...(error && { error })}>
    {(c) => <PlainSelect field={c} label="Day of month" options={["1st"]} {...(disabled && { disabled })} />}
  </FormField>
);

/** The closed searchable trigger beside the plain one: the same height, frame, text and chevron at rest, in focus, with an error and disabled. */
export const Closed: Story = {
  render: () => (
    <Box>
      <ForcedStates />
      <Column>
        <Plain />
        <Field />
        <div className="force-focus">
          <Field label="Time zone, focus" />
        </div>
        <Field label="Time zone, error" error="Choose a time zone." />
        <Field label="Time zone, disabled" disabled />
        <Plain error="Choose a day." />
        <Plain disabled />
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

const CUR = (code: string, label: string): SelectOption => ({ value: code, label, trailing: code });
const CURRENCIES: SelectOption[] = [
  CUR("AED", "United Arab Emirates Dirham"),
  CUR("AFN", "Afghan Afghani"),
  CUR("ARS", "Argentine Peso"),
  CUR("CLP", "Chilean Peso"),
  CUR("COP", "Colombian Peso"),
  CUR("EUR", "Euro"),
  CUR("GBP", "British Pound"),
  CUR("MXN", "Mexican Peso"),
  CUR("UAH", "Ukrainian Hryvnia"),
  CUR("USD", "US Dollar"),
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

const LONG_NAME = "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv";
const SOURCE_OPTIONS: SelectOption[] = [
  { value: "crm", label: "CRM", description: "PostgreSQL · 12 tables", terms: ["postgres", "PostgreSQL"] },
  { value: "m", label: "monthly_sales_by_region-2024.final.csv", description: "CSV · 8,410 rows", terms: ["csv", "CSV"], title: "monthly_sales_by_region-2024.final.csv" },
  { value: "q", label: LONG_NAME, description: "CSV · 1 row", terms: ["csv", "CSV"], title: LONG_NAME },
  { value: "s2", label: "Sales 2024 v2.csv", description: "CSV · 1,204 rows", terms: ["csv", "CSV"], title: "Sales 2024 v2.csv" },
  { value: "s10", label: "Sales 2024 v10.csv", description: "CSV · 30,534 rows", terms: ["csv", "CSV"], title: "Sales 2024 v10.csv" },
  { value: "orders", label: "orders_2024-11.csv", description: "CSV · 912 rows", terms: ["csv", "CSV"], title: "orders_2024-11.csv" },
];
const SOURCE_ACTIONS = [
  { key: "csv", label: "Upload CSV…", icon: <FileTextIcon />, onSelect: () => undefined },
  { key: "pg", label: "Connect Postgres…", icon: <DatabaseIcon />, onSelect: () => undefined },
];
function SourceField({ initial = "", admin = true, ...p }: { initial?: string; admin?: boolean; defaultOpen?: boolean; defaultQuery?: string }) {
  const [v, setV] = useState(initial);
  return (
    <SearchableSelect
      label="Data source"
      options={SOURCE_OPTIONS}
      value={v}
      onChange={setV}
      searchLabel="Search sources"
      noMatch={(q) => `No sources match “${q}”.`}
      placeholder="Choose a source"
      truncate="middle"
      {...(admin ? { actions: SOURCE_ACTIONS } : {})}
      {...p}
    />
  );
}

/** The Ask AI source select (variant 7 of the design issue): none chosen, the trigger reads "Choose a source". */
export const SourcePlaceholder: Story = { render: () => <div style={{ width: 340 }}><SourceField /></div> };
/** Two-line rows (the name wraps to two lines, the meta under it) and the actions of an admin under a divider. */
export const SourceOpen: Story = { render: () => <div style={{ width: 340, minHeight: 460 }}><SourceField defaultOpen /></div> };
/** A long name chosen: the trigger is one line cut in the middle so "v12.csv" stays; the row has the check. */
export const SourceLongChosen: Story = { render: () => <div style={{ width: 340, minHeight: 460 }}><SourceField defaultOpen initial="q" /></div> };
/** A search by type keeps the actions. */
export const SourceResults: Story = { render: () => <div style={{ width: 340, minHeight: 360 }}><SourceField defaultOpen defaultQuery="csv" /></div> };
/** No match: the message and the actions of an admin. */
export const SourceNoMatch: Story = { render: () => <div style={{ width: 340, minHeight: 240 }}><SourceField defaultOpen defaultQuery="invoices" /></div> };
function GhostField({ initial = "crm", ...p }: { initial?: string; defaultOpen?: boolean }) {
  const [v, setV] = useState(initial);
  // the menu of a ghost trigger is only as wide as its minimum, so the open story leaves out the very long name
  return <SearchableSelect label="Data source" options={p.defaultOpen ? SOURCE_OPTIONS.filter((o) => o.value !== "q") : SOURCE_OPTIONS} value={v} onChange={setV} searchLabel="Search sources" noMatch={(q) => `No sources match “${q}”.`} truncate="middle" trigger="ghost" leadingIcon={<DatabaseIcon />} {...p} />;
}

/** The ghost trigger (start screen): a ghost `s` button with a leading icon, the value and a chevron; at rest, hovered and keyboard-focused (forced with classes). */
export const GhostStates: Story = {
  render: () => (
    <Box>
      <ForcedStates />
      <Column>
        <div style={{ width: 240 }}><GhostField /></div>
        <div style={{ width: 240 }} className="force-hover"><GhostField /></div>
        <div style={{ width: 240 }} className="force-focus"><GhostField /></div>
      </Column>
    </Box>
  ),
};

/** The ghost trigger open: the same `SelectMenu` as the framed trigger. */
export const GhostOpen: Story = { render: () => <div style={{ width: 340, minHeight: 460 }}><GhostField defaultOpen /></div> };

/** A long name in the ghost trigger is cut in the middle (`MiddleText`), so "v12.csv" stays. */
export const GhostLongName: Story = { render: () => <div style={{ width: 240 }}><GhostField initial="q" /></div> };

const DATE_NAME = "Importer sales net gross 27-12-2026";
/** A name with a date: when it takes two lines it breaks at a space and the date stays whole (the layout check narrows the label). */
export const SourceDateName: Story = {
  render: () => (
    <div style={{ width: 280, minHeight: 240 }}>
      <SearchableSelect label="Data source" options={[{ value: "a", label: DATE_NAME, title: DATE_NAME, description: "CSV · 1,204 rows" }]} value="a" onChange={() => {}} searchLabel="Search sources" defaultOpen />
    </div>
  ),
};

/** Someone who is not an admin: no divider and no actions. */
export const SourceNoActions: Story = { render: () => <div style={{ width: 340, minHeight: 460 }}><SourceField defaultOpen admin={false} /></div> };
export const SourceNoActionsNoMatch: Story = { render: () => <div style={{ width: 340, minHeight: 200 }}><SourceField defaultOpen admin={false} defaultQuery="invoices" /></div> };

const TERMS: SelectOption[] = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days", disabled: true, description: "Longer than your own token, which expires on 4 Mar 2027." },
  { value: "year", label: "1 year", disabled: true, description: "Longer than your own token, which expires on 4 Mar 2027." },
];
const DASHBOARDS: SelectOption[] = [
  { value: "all", label: "All dashboards" },
  { value: "a", label: "Sales overview", trailing: "4 Mar 2026" },
  { value: "b", label: "Sales overview", trailing: "9 Apr 2026" },
  { value: "c", label: "Shop sales" },
];

/** Options with secondary `trailing` text (the creation date of a dashboard whose title is used twice), open. */
export const Trailing: Story = { render: () => <div style={{ width: 340, minHeight: 240 }}><Field label="Dashboard" initial="all" options={DASHBOARDS} defaultOpen /></div> };

/** An option with `disabled`: dimmed, not choosable, the arrow keys skip it, and its `description` says why. */
export const DisabledOptions: Story = { render: () => <div style={{ width: 340, minHeight: 300 }}><Field label="Expires" initial="30" options={TERMS} defaultOpen /></div> };

const NOTE = "Dashboards without KPI cards aren't listed.";
const MANY: SelectOption[] = Array.from({ length: 30 }, (_, i) => ({ value: `d${i}`, label: `Dashboard ${i + 1}`, trailing: `Sales CRM · ${(i % 28) + 1} Dec` }));

/** The `note`: one line pinned under the search field (a short list). Light and dark by the theme switch. */
export const NoteShortList: Story = { render: () => <div style={{ width: 340, minHeight: 300 }}><Field label="Dashboard" initial="a" options={DASHBOARDS} defaultOpen note={NOTE} /></div> };
/** The `note` with a long list: the rows scroll under it, it stays. */
export const NoteLongList: Story = { render: () => <div style={{ width: 340, minHeight: 440 }}><Field label="Dashboard" initial="d0" options={MANY} defaultOpen note={NOTE} /></div> };
/** The `note` with no match: it stays above the message. */
export const NoteNoMatch: Story = { render: () => <div style={{ width: 340, minHeight: 240 }}><Field label="Dashboard" initial="a" options={DASHBOARDS} defaultOpen defaultQuery="zzz" note={NOTE} /></div> };
/** 30 options with the actions pinned at the bottom, outside the 256 px list. */
export const ActionsLongList: Story = {
  render: () => (
    <div style={{ width: 340, minHeight: 460 }}>
      <SearchableSelect label="Data source" options={MANY} value="d0" onChange={() => undefined} searchLabel="Search sources" noMatch="No sources match." actions={SOURCE_ACTIONS} defaultOpen />
    </div>
  ),
};

const EVENTS: SelectOption[] = ["All events", "Generated", "Edited", "Query", "Deleted", "Chat", "File replaced", "Exported", "Alert check", "Report", "Notification", "Alert or report changed", "Access", "Settings changed"].map((label) => ({ value: label, label }));
function PlainField({ defaultOpen = false, initial = "All events" }: { defaultOpen?: boolean; initial?: string }) {
  const [v, setV] = useState(initial);
  return <SearchableSelect search={false} label="Event" options={EVENTS} value={v} onChange={setV} defaultOpen={defaultOpen} />;
}

/** A select without search opens the same menu as the searchable ones (`SelectMenu` content `plain`): `surface-popover`, `border-strong`, `radius-widget`, `shadow-popover`, no search row, 32 px rows, the check on the right of the chosen one, `surface-hover` on the hovered row, as wide as the trigger and at least 280 px. All 14 rows show: there is no 8-row cap. Typing jumps to a row; it never filters. */
export const PlainOpen: Story = { render: () => <div style={{ width: 240, minHeight: 520 }}><PlainField defaultOpen initial="Exported" /></div> };

/** The plain menu closed. */
export const PlainClosed: Story = { render: () => <div style={{ width: 240 }}><PlainField /></div> };
