import type { Meta, StoryObj } from "@storybook/react-vite";
import { useId, useState, type ReactNode } from "react";
import { Button, SearchableSelect, Combobox, ComboboxMenu, ComboboxOption, CopyButton, DayPicker, Dialog, DialogBody, DialogFooter, FileDrop, FormField, GrantRow, LevelSelect, MenuSection, Notice, PlusIcon, RadioOption, PasswordField, PlayIcon, PlugZapIcon, RecipientsField, SegmentedControl, SendIcon, TextField, TokenValue, UserIcon, UsersIcon, VersionGroup, VersionRow } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "Dialog", component: Dialog, parameters: { design: { figma: "Dialog" } } } satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj;

/** Three cards on the canvas, as in the designer's example: what the scrim covers. */
function Cards() {
  const card = { flex: "none", boxSizing: "border-box", width: "calc(var(--layout-row-unit) * 2.8)", height: "calc(var(--layout-row-unit) * 1.95)", background: "var(--color-surface-default)", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-widget)" } as const;
  return (
    <div style={{ display: "flex", gap: "var(--space-6)", boxSizing: "border-box", width: "100%", overflow: "hidden", padding: "var(--space-7)", paddingTop: "calc(var(--layout-row-unit) * 1.3)" }}>
      <div style={card} />
      <div style={card} />
      <div style={card} />
    </div>
  );
}

/**
 * A stage the size of a screen piece. A transform makes it the containing block of the fixed scrim, so the dialog fills the stage and not the whole Storybook page;
 * in the app the scrim fills the viewport. Closing (Escape, the x, Cancel, the scrim where the type allows it) shows a button that opens it again.
 */
function Stage({ cards = false, make }: { cards?: boolean; make: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ position: "relative", transform: "translateZ(0)", overflow: "hidden", boxSizing: "border-box", height: "calc(var(--layout-row-unit) * 9)", background: "var(--color-surface-canvas)", border: "1px solid var(--color-border-default)" }}>
      {cards && <Cards />}
      {!open && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Button onClick={() => setOpen(true)}>Open the dialog</Button>
        </div>
      )}
      {open && make(() => setOpen(false))}
    </div>
  );
}

function ConfirmDialog({ close }: { close: () => void }) {
  const d = useId();
  return (
    <Dialog type="confirm" title="Replace the file of “paneloom_shop_orders”?" describedBy={d} onClose={close}>
      <p id={d}>Both dashboards on this source will keep working. The current data will be deleted. This can’t be undone.</p>
      <DialogFooter>
        <Button onClick={close}>Cancel</Button>
        <Button variant="primary" onClick={close}>Replace file</Button>
      </DialogFooter>
    </Dialog>
  );
}

function DangerDialog({ close }: { close: () => void }) {
  const d = useId();
  return (
    <Dialog type="danger" title="Delete “Q3 sales”?" describedBy={d} onClose={close}>
      <p id={d}>
        This removes <strong>Q3 sales</strong> and its history. This can’t be undone.
      </p>
      <DialogFooter>
        <Button onClick={close}>Cancel</Button>
        <Button variant="danger" onClick={close}>Delete dashboard</Button>
      </DialogFooter>
    </Dialog>
  );
}

/** The delete dialogs with the alerts and reports that go too (delete-dialog-counts); without counts the text is the one of `Danger`. */
function CountsDialog({ close, source }: { close: () => void; source?: boolean }) {
  const d = useId();
  return (
    <Dialog type="danger" title={source ? "Delete “CRM”?" : "Delete “Q3 sales”?"} describedBy={d} onClose={close}>
      <p id={d}>
        {source ? (
          <>
            2 dashboards use this source and will be deleted too: <strong>Q3 sales, Leads</strong>. Their 2 alerts and 1 report will be deleted too. This removes the connection. This can’t be undone.
          </>
        ) : (
          "The dashboard, its version history, 2 alerts and 1 report will be deleted. This can’t be undone."
        )}
      </p>
      <DialogFooter>
        <Button onClick={close}>Cancel</Button>
        <Button variant="danger" onClick={close}>{source ? "Delete source and 2 dashboards" : "Delete dashboard"}</Button>
      </DialogFooter>
    </Dialog>
  );
}

function ConnectDialog({ close, result }: { close: () => void; result?: boolean }) {
  const [name, setName] = useState("");
  return (
    <Dialog type="connect" title="Connect PostgreSQL" dirty={name !== ""} onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); close(); }}>
        <FormField label="Name" help="Shown in Sources and in the chat." required>
          {(c) => <TextField {...c} value={name} onChange={(e) => setName(e.target.value)} />}
        </FormField>
        <div style={{ display: "flex", gap: "var(--space-3)" }}>
          <div style={{ flex: "1 1 0", minWidth: 0 }}>
            <FormField label="Host" required>{(c) => <TextField {...c} defaultValue="db.internal.example.com" />}</FormField>
          </div>
          <div style={{ flex: "none", width: "calc(var(--space-7) * 3)" }}>
            <FormField label="Port" required>{(c) => <TextField {...c} defaultValue="5432" />}</FormField>
          </div>
        </div>
        <FormField label="Database" required>{(c) => <TextField {...c} defaultValue="analytics" />}</FormField>
        <FormField label="User" help="Use a read-only role. Paneloom only reads data." required>{(c) => <TextField {...c} defaultValue="paneloom_reader" />}</FormField>
        <FormField label="Password" required>{(c) => <PasswordField {...c} autoComplete="off" defaultValue="example-password" />}</FormField>
        {result && (
          <Notice tone="error" title="Couldn’t connect">
            Password authentication failed for user “analyst”. Check the password, then test again.
          </Notice>
        )}
        <DialogFooter start={<Button variant="ghost" icon={<PlugZapIcon />}>Test connection</Button>}>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" type="submit">Connect</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function UploadDialog({ close }: { close: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  return (
    <Dialog type="upload" title="Upload CSV" dirty={file !== null} onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); close(); }}>
        <FormField label="Name" help="Defaults to the file name.">
          {(c) => <TextField {...c} defaultValue="Shop orders" />}
        </FormField>
        <FormField label="File" required>
          {(c) => <FileDrop {...c} accept=".csv,text/csv" file={file} onFiles={(f) => setFile(f[0] ?? null)} onCancel={() => setFile(null)} />}
        </FormField>
        <DialogFooter>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" type="submit">Upload</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

/** Share after "Copy link" failed: the sentence and a read-only field with the link, between the body and the footer. */
function ShareCopyFailedDialog({ close }: { close: () => void }) {
  return (
    <Dialog type="confirm" role="dialog" title="Share “Q3 sales”" onClose={close}>
      <DialogBody>
        <p>Only people on the list can open it.</p>
      </DialogBody>
      <div className="pl-share-copy-failed" data-failed>
        <span role="status" className="pl-t-label pl-share-copy-failed__text">Couldn’t copy. Select the link and copy it by hand.</span>
        <TextField readOnly aria-label="Dashboard link" defaultValue="paneloom.example/#/dashboards/d1" />
      </div>
      <DialogFooter start={<CopyButton label="Copy link" quietFailure getText={() => "x"} />}>
        <Button variant="primary" onClick={close}>Done</Button>
      </DialogFooter>
    </Dialog>
  );
}

/** The value is example text, not a secret. */
function TokenDialog({ close }: { close: () => void }) {
  const d = useId();
  return (
    <Dialog type="token" title="Access token created" describedBy={d}>
      <p id={d}>Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one.</p>
      <TokenValue value="pnl_example0000_not_a_real_token" copyable meta="Role: editor · expires in 90 days" />
      <DialogFooter>
        <Button variant="primary" onClick={close}>Done</Button>
      </DialogFooter>
    </Dialog>
  );
}

const VERSIONS = ["Version 7, 2 h ago", "Version 6, Yesterday", "Version 5, 3 days ago", "Version 4, 10 Nov"];
function InformationDialog({ close }: { close: () => void }) {
  return (
    <Dialog type="confirm" role="dialog" title="Version history" onClose={close}>
      <ul style={{ margin: 0, paddingLeft: "var(--space-5)", color: "var(--color-text-muted)" }}>
        {VERSIONS.map((v) => <li key={v}>{v}</li>)}
      </ul>
    </Dialog>
  );
}

function LongDialog({ close }: { close: () => void }) {
  const d = useId();
  return (
    <Dialog type="danger" title="Delete “Orders”?" describedBy={d} onClose={close}>
      <div id={d}>
        <p>These 40 dashboards use this source and will be deleted too:</p>
        <ul style={{ margin: "var(--space-2) 0 0", paddingLeft: "var(--space-5)", color: "var(--color-text-muted)" }}>
          {Array.from({ length: 40 }, (_, i) => <li key={i}><strong>Dashboard {i + 1}</strong></li>)}
        </ul>
      </div>
      <DialogFooter>
        <Button onClick={close}>Cancel</Button>
        <Button variant="danger" onClick={close}>Delete source and 40 dashboards</Button>
      </DialogFooter>
    </Dialog>
  );
}

const make = {
  confirm: (close: () => void) => <ConfirmDialog close={close} />,
  danger: (close: () => void) => <DangerDialog close={close} />,
  connect: (close: () => void) => <ConnectDialog close={close} />,
  upload: (close: () => void) => <UploadDialog close={close} />,
  token: (close: () => void) => <TokenDialog close={close} />,
  information: (close: () => void) => <InformationDialog close={close} />,
};

/** `confirm`: a decision that is not destructive; "Cancel" first and the `primary` main action last, focus on Cancel. Esc and the scrim close it. */
export const Confirm: Story = { render: () => <Stage make={make.confirm} /> };
/** `danger`: an alert dialog; the name in bold, "This can’t be undone.", Cancel first with focus, the `danger` button last. Esc and the scrim close it. */
export const Danger: Story = { render: () => <Stage make={make.danger} /> };
/** The dashboard delete dialog naming its alerts and reports. */
export const DangerDashboardWithJobs: Story = { render: () => <Stage make={(close) => <CountsDialog close={close} />} /> };
/** The source delete dialog with the job sentence after the dashboards. */
export const DangerSourceWithJobs: Story = { render: () => <Stage make={(close) => <CountsDialog close={close} source />} /> };
/** `connect`: a form, 480 px, focus on the first field, "Test connection" (ghost) at the left. Esc closes; the scrim closes it only while nothing is typed (type in Name, then click the scrim). */
export const Connect: Story = { render: () => <Stage make={make.connect} /> };
/** `connect` with the result of a test above the footer, as a `Notice`. */
export const ConnectTestResult: Story = { render: () => <Stage make={(close) => <ConnectDialog close={close} result />} /> };
/** `upload`: a form, 480 px, focus on the file control; the scrim closes it until a file is chosen. */
export const Upload: Story = { render: () => <Stage make={make.upload} /> };
/** `token`: no x; Esc and the scrim do nothing, only "Done" closes it. The value is in the row once, and `Copy` has the focus. */
export const Token: Story = { render: () => <Stage make={make.token} /> };
/** Share after "Copy link" failed: the sentence in `label` / `status-error` and the link in a read-only field, between the body and the footer; no text next to the button. */
export const ShareCopyFailed: Story = { render: () => <Stage make={(close) => <ShareCopyFailedDialog close={close} />} /> };
/** The information-only `confirm` (Version history): `role="dialog"`, no footer, the x has the focus; Esc, the x and the scrim close it. */
export const InformationOnly: Story = { render: () => <Stage make={make.information} /> };
/** Taller than the stage: the box scrolls as a whole and the scrim does not. */
export const LongContent: Story = { render: () => <Stage make={(close) => <LongDialog close={close} />} /> };

/** The five types and the information-only one over the scrim with cards behind it, as in the designer's example. */
export const ConfirmOverScrim: Story = { render: () => <Stage cards make={make.confirm} /> };
export const DangerOverScrim: Story = { render: () => <Stage cards make={make.danger} /> };
export const ConnectOverScrim: Story = { render: () => <Stage cards make={make.connect} /> };
export const UploadOverScrim: Story = { render: () => <Stage cards make={make.upload} /> };
export const TokenOverScrim: Story = { render: () => <Stage cards make={make.token} /> };
export const InformationOnlyOverScrim: Story = { render: () => <Stage cards make={make.information} /> };

/** A phone: 375 px wide, the box is full width with 16 px margins and nothing scrolls sideways. */
export const Phone: Story = {
  render: () => (
    <Stack>
      <div style={{ width: 375, maxWidth: "100%" }}>
        <Stage cards make={make.connect} />
      </div>
    </Stack>
  ),
};

/** The scrim of the real thing: it fills the viewport (no stage), so the layout check can open a dialog at 375 px. Escape and Cancel close it. */
export const Viewport: Story = {
  render: () => <Page />,
};
function Page() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Cards />
      {!open && <Button onClick={() => setOpen(true)}>Open the dialog</Button>}
      {open && <ConnectDialog close={() => setOpen(false)} />}
    </>
  );
}

const CARDS = ["Orders today", "Revenue", "Refund rate", "New signups"];

/** Edit report (`type="report"`, 480 px): the fields scroll between the header and the footer in a short window. "Preview email" and "Send test" only once the report exists; the preview is read on the click. */
function ReportDialog({ close, edit }: { close: () => void; edit: boolean }) {
  const [cards, setCards] = useState("choose");
  const [repeat, setRepeat] = useState("weekly");
  const [days, setDays] = useState([1, 2, 3, 4, 5]);
  const [list, setList] = useState(["ops@example.test"]);
  const [dirty, setDirty] = useState(false);
  return (
    <Dialog type="report" title={edit ? "Edit report" : "Email report"} dirty={dirty} onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); close(); }} onChange={() => setDirty(true)}>
        <DialogBody>
          <FormField label="Name">{(c) => <TextField {...c} defaultValue="Monday KPIs" />}</FormField>
          <FormField label="Dashboard">{(c) => <select id={c.id} className="pl-field-native pl-t-control" disabled={edit}><option>Shop sales</option><option>Operations</option></select>}</FormField>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <SegmentedControl label="Cards" options={[{ value: "all", label: "All KPI cards" }, { value: "choose", label: "Choose cards" }]} value={cards} onChange={setCards} />
            {cards === "choose" && CARDS.map((c, i) => <label key={c} className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" defaultChecked={i < 2} /><span>{c}</span></label>)}
            <p className="pl-field__line pl-t-caption">Up to 12 cards. Charts and tables can't be in a report yet.</p>
          </div>
          <SegmentedControl label="Repeat" options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} value={repeat} onChange={setRepeat} />
          {repeat === "weekly" && <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}><span className="pl-field__label pl-t-label">Days</span><DayPicker value={days} onChange={setDays} /></div>}
          {repeat === "monthly" && <FormField label="Day of month">{(c) => <select id={c.id} className="pl-field-native pl-t-control"><option>1st</option><option>Last day</option></select>}</FormField>}
          <div style={{ display: "flex", gap: "var(--space-3)" }}>
            <div style={{ flex: "none", width: "calc(var(--layout-row-unit) * 1.556)" }}><FormField label="Time">{(c) => <TextField {...c} defaultValue="08:30" />}</FormField></div>
            <div style={{ flex: "1 1 0", minWidth: 0 }}><FormField label="Time zone">{(c) => <select id={c.id} className="pl-field-native pl-t-control"><option>Europe/Kyiv</option><option>Europe/Berlin</option></select>}</FormField></div>
          </div>
          <RecipientsField value={list} onChange={setList} />
          {edit && (
            <FormField label="Preview" help="What the next email will say, read now. Nothing was sent.">
              {(c) => <pre id={c.id} aria-describedby={c["aria-describedby"]} className="pl-t-code" style={{ margin: 0, padding: "var(--space-3)", background: "var(--color-surface-sunken)", borderRadius: "var(--radius-control)", whiteSpace: "pre-wrap", color: "var(--color-text-default)" }}>{"Subject: [Paneloom] Report: Monday KPIs\n\nOrders today: 1,240\nRevenue: 48,310"}</pre>}
            </FormField>
          )}
        </DialogBody>
        <DialogFooter start={edit ? <div style={{ display: "flex", gap: "var(--space-2)" }}><Button variant="ghost" icon={<PlayIcon />}>Preview email</Button><Button variant="ghost" icon={<SendIcon />}>Send test</Button></div> : undefined}>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" type="submit">{edit ? "Save" : "Create report"}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

/** Add webhook (`type="webhook"`, 440 px). The URL is never shown again after it is saved. */
function WebhookDialog({ close }: { close: () => void }) {
  const [dirty, setDirty] = useState(false);
  return (
    <Dialog type="webhook" title="Add webhook" dirty={dirty} onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); close(); }} onChange={() => setDirty(true)}>
        <FormField label="Name" help="Editors see this name when they pick where an alert goes.">{(c) => <TextField {...c} />}</FormField>
        <FormField label="URL" help="HTTPS only, on an allowed host: hooks.example.test, alerts.example.test:8443. The URL is stored encrypted and is never shown again.">{(c) => <TextField {...c} type="url" />}</FormField>
        <DialogFooter>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" type="submit">Add webhook</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

/** Webhook added (`type="webhook-secret"`): built like `token`; no Close, Esc and the scrim do nothing, only Done closes. The value is example text, not a secret. */
function WebhookSecretDialog({ close }: { close: () => void }) {
  const d = useId();
  return (
    <Dialog type="webhook-secret" title="Webhook added" describedBy={d}>
      <p id={d}>Copy the signing secret now. You won’t see it again. Your receiver uses it to check the X-Paneloom-Signature header of every request.</p>
      <TokenValue value="whsec_example0000_not_a_real_secret" copyable meta="Ops channel · hooks.example.test" />
      <DialogFooter>
        <Button variant="primary" onClick={close}>Done</Button>
      </DialogFooter>
    </Dialog>
  );
}

/** Currency of a source (`type="currency"`, 440 px, Figma 617:24338): the field, what the change touches, Cancel and Save. Focus starts on the field's trigger (`data-autofocus`). */
function CurrencyDialog({ close, open = false }: { close: () => void; open?: boolean }) {
  const [v, setV] = useState("UAH");
  const options = [{ value: "EUR", label: "Euro", trailing: "EUR" }, { value: "UAH", label: "Ukrainian Hryvnia", trailing: "UAH" }, { value: "USD", label: "US Dollar", trailing: "USD" }];
  return (
    <Dialog type="currency" title="Currency of “Shop orders”" dirty={v !== "UAH"} onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); close(); }}>
        <DialogBody>
          <FormField label="Show money values in" help="Formatting only, nothing is converted. Example: UAH 1,240.50">
            {(c) => (
              <SearchableSelect label="Show money values in" data-autofocus id={c.id} aria-describedby={c["aria-describedby"]} options={options} value={v} onChange={setV} defaultOpen={open} leading={{ value: "", label: "None — show plain numbers" }} valueText={(o) => (o.value === "" ? o.label : `${o.value} · ${o.label}`)} suggested={["UAH", "USD", "EUR"]} sectionLabels={{ suggested: "Suggested", rest: "All currencies" }} searchLabel="Search currencies" noMatch={(q) => `No currencies match “${q}”.`} />
            )}
          </FormField>
          <p>Changes how money looks on 2 dashboards: Sales overview, Orders.</p>
        </DialogBody>
        <DialogFooter>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" type="submit">Save</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
export const Currency: Story = { render: () => <Stage make={(close) => <CurrencyDialog close={close} />} /> };
/** The Currency dialog with its menu open, over the real scrim (no stage), so the layout check can measure it at 375 px. */
export const CurrencyViewport: Story = { render: () => <CurrencyDialog close={() => undefined} open /> };

export const Report: Story = { render: () => <Stage make={(close) => <ReportDialog close={close} edit />} /> };
export const ReportNew: Story = { render: () => <Stage make={(close) => <ReportDialog close={close} edit={false} />} /> };
export const Webhook: Story = { render: () => <Stage make={(close) => <WebhookDialog close={close} />} /> };
export const WebhookSecret: Story = { render: () => <Stage make={(close) => <WebhookSecretDialog close={close} />} /> };

/** Version history (`type="list"`, 480 px): no footer, focus on Close, Esc and the scrim close it; the body is at most 372 px high and scrolls. */
const noop = () => undefined;
type Day = { day: string; rows: [string, string][] };
const MANY: Day[] = [
  { day: "Today", rows: [["Restored the version from 15 Nov, 14:02", "You · 15:20"], ["Sorted “Revenue by country” largest first", "AI · 14:02"], ["Changed “Title”", "You · 13:58"]] },
  { day: "Yesterday", rows: [["Saved", "Ana · 17:12"], ["Created from “Monthly revenue by country”", "AI · 09:30"]] },
  { day: "15 Nov", rows: [["Saved", "Ana · 14:02"], ["Saved", "13:12"]] },
  { day: "15 Nov 2025", rows: [["Created", "You · 10:00"], ["Saved", "You · 09:41"], ["Saved", "You · 09:30"]] },
];

function List({ days, restoring, restored, failed, close }: { days: Day[]; restoring?: number; restored?: number; failed?: boolean; close: () => void }) {
  let n = 0;
  return (
    <Dialog type="list" title="Version history" onClose={close}>
      <DialogBody>
        {failed && (
          <Notice tone="error" title="Couldn’t restore this version">
            The dashboard wasn’t changed. Check your connection and try again.
          </Notice>
        )}
        {days.map((d) => (
          <VersionGroup key={d.day} day={d.day}>
            {d.rows.map(([text, meta]) => {
              const i = n++;
              return <VersionRow key={i} text={text} meta={meta} current={i === 0} restored={restored === i} onRestore={i === 0 ? undefined : noop} restoring={restoring === i} disabled={restoring !== undefined} />;
            })}
          </VersionGroup>
        ))}
      </DialogBody>
    </Dialog>
  );
}


/** State A: one version, the current row, no Restore. */
export const ListSingleVersion: Story = { render: () => <Stage make={(close) => <List days={[{ day: "Today", rows: [["Created from “Monthly revenue by country”", "AI · 14:02"]] }]} close={close} />} /> };
/** State B: many days; the body is 372 px high and scrolls. */
export const ListManyDays: Story = { render: () => <Stage make={(close) => <List days={MANY} close={close} />} /> };
/** State C: a restore runs; that button reads "Restoring…" and every other is disabled. */
export const ListRestoring: Story = { render: () => <Stage make={(close) => <List days={MANY} restoring={2} close={close} />} /> };
/** State D: the restore failed; the error Notice is the first block of the body. */
export const ListRestoreFailed: Story = { render: () => <Stage make={(close) => <List days={MANY} failed close={close} />} /> };
/** State F: the dashboard was just restored; the restored row reads "Restored" in place of the button. */
export const ListRestored: Story = { render: () => <Stage make={(close) => <List days={MANY} restored={2} close={close} />} /> };
/** A phone frame: a stage 375 px wide inside its 1 px border, so the box is 343 px (full width with 16 px margins) and every row keeps one line, at any viewport. */
export const ListPhone: Story = {
  render: () => (
    <Stack>
      <div style={{ width: 377, maxWidth: "100%" }}>
        <Stage make={(close) => <List days={MANY} close={close} />} />
      </div>
    </Stack>
  ),
};
/** The scrim of the real thing: it fills the viewport (no stage), so the layout check can open the list at 375 px. */
function ViewportPage() {
  const [open, setOpen] = useState(true);
  return (
    <>
      {!open && <Button onClick={() => setOpen(true)}>Open the dialog</Button>}
      {open && <List days={MANY} close={() => setOpen(false)} />}
    </>
  );
}
export const ListViewport: Story = { render: () => <ViewportPage /> };


/** Share and source access (`type="share"`, 480 px): every change is sent when it is made, no Cancel; "Done" closes. Focus starts on the checked radio. */
type Row = { kind: "user" | "group" | "token"; name: string; caption?: string; variant: "owner" | "grant" | "self"; level?: "view" | "edit" | "manage" };
const FULL: Row[] = [
  { kind: "user", name: "Nina", variant: "owner" },
  { kind: "user", name: "Finn Larsen", variant: "grant", level: "edit" },
  { kind: "group", name: "finance", caption: "Group", variant: "grant", level: "view" },
  { kind: "user", name: "9f2c1d7e-2f0a-4c0e-8f6e-6a1f0a9b3c11", caption: "Not signed in yet", variant: "grant", level: "view" },
  { kind: "token", name: "CI exports", caption: "API token", variant: "grant", level: "view" },
];

function ShareDialog({
  close,
  title = "Share “Revenue overview”",
  source = false,
  mode = "restricted",
  rows = FULL,
  sourceRestricted = false,
  failed = false,
  picking = false,
  menu = false,
}: {
  close: () => void;
  title?: string;
  source?: boolean;
  mode?: "open" | "restricted";
  rows?: Row[];
  sourceRestricted?: boolean;
  failed?: boolean;
  picking?: boolean;
  menu?: boolean;
}) {
  const [m, setM] = useState(mode);
  const restricted = m === "restricted";
  const list = restricted ? rows : rows.filter((r) => r.variant !== "owner");
  const heading = restricted ? "People with access" : source ? "People with access" : "People on the list";
  const noop2 = () => undefined;
  return (
    <Dialog type="share" title={title} onClose={close}>
      <DialogBody>
        {failed && (
          <Notice tone="error" title="Couldn’t change access">
            Nothing was changed. Check your connection and try again.
          </Notice>
        )}
        <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <legend className="pl-t-label" style={{ color: "var(--color-text-muted)", padding: 0, marginBottom: "var(--space-3)" }}>{source ? "Who can use it" : "Who can open it"}</legend>
          <RadioOption name="mode" value="open" checked={m === "open"} onChange={() => setM("open")} disabled={sourceRestricted} label="Everyone in Paneloom" description={sourceRestricted ? "This dashboard’s source is restricted, so the dashboard stays restricted." : source ? "Anyone whose role allows it can use this source." : "Anyone whose role allows it can open this dashboard."} />
          <RadioOption name="mode" value="restricted" checked={restricted} onChange={() => setM("restricted")} label="Only people on the list" description={source ? "Admins and the people below can use it. Others see only the dashboards shared with them." : "Admins and the people below can open it. Nobody else sees that it exists."} />
        </fieldset>
        {restricted && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <span className="pl-t-label" style={{ color: "var(--color-text-muted)" }}>Add people or groups</span>
            <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
              <Combobox label="Add people or groups" placeholder="Search by name, or type a group" value={picking ? "fin" : ""} onValueChange={noop2} open={picking} onOpenChange={noop2}>
                <ComboboxMenu>
                  <MenuSection label="People">
                    <ComboboxOption icon={<UserIcon />} onSelect={noop2}>Finn Larsen</ComboboxOption>
                    <ComboboxOption icon={<UserIcon />} onSelect={noop2}>Fiona Chen</ComboboxOption>
                  </MenuSection>
                  <MenuSection label="Groups">
                    <ComboboxOption icon={<UsersIcon />} onSelect={noop2}>finance</ComboboxOption>
                    <ComboboxOption icon={<PlusIcon />} onSelect={noop2}>Add group “fin”</ComboboxOption>
                  </MenuSection>
                </ComboboxMenu>
              </Combobox>
              {!source && <LevelSelect label="Level for new people and groups" value="view" onChange={noop2} />}
            </div>
          </div>
        )}
        {list.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <span id="share-list" className="pl-t-label" style={{ color: "var(--color-text-muted)" }}>{heading}</span>
            <div role="list" aria-labelledby="share-list" className="pl-grant-list">
              {list.map((r) => (
                <GrantRow key={r.name} kind={r.kind} name={r.name} caption={r.caption} variant={r.variant} level={source ? undefined : r.level} onLevel={noop2} onRevoke={r.variant === "grant" ? noop2 : undefined} />
              ))}
            </div>
            {!source && (
              <span className="pl-t-label" style={{ color: "var(--color-text-muted)" }}>
                {restricted ? "Only people on this list and admins can open the link." : "Anyone can view an open dashboard. Can view here keeps the grant for when only people on the list can open it."}
              </span>
            )}
          </div>
        )}
        {menu && <LevelSelect label="Level for Finn Larsen" value="edit" onChange={noop2} defaultOpen />}
      </DialogBody>
      <DialogFooter start={!source && <CopyButton label="Copy link" getText={() => "#/dashboards/d1"} />}>
        <Button variant="primary" onClick={close}>Done</Button>
      </DialogFooter>
    </Dialog>
  );
}

/** Restricted: the add row, the owner row and the grants, with captions. */
export const ShareRestricted: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} />} /> };
/** Open: no add row and no owner row; every grant is listed so none is hidden. */
export const ShareOpen: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} mode="open" rows={[{ kind: "user", name: "Finn Larsen", variant: "grant", level: "manage" }]} />} /> };
/** The source of the dashboard is restricted: "Everyone in Paneloom" is disabled. */
export const ShareSourceRestricted: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} sourceRestricted />} /> };
/** Picking a person: the menu with sections under the field. */
export const SharePicking: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} picking />} /> };
/** A change failed: the error Notice is the first block of the body. */
export const ShareChangeFailed: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} failed />} /> };
/** Role limits: the captions say what a level gives. */
export const ShareRoleLimits: Story = {
  render: () => (
    <Stage
      make={(close) => (
        <ShareDialog
          close={close}
          rows={[
            { kind: "user", name: "Nina", caption: "No access with their role", variant: "owner" },
            { kind: "user", name: "Finn Larsen", caption: "Limited to view by their role", variant: "grant", level: "edit" },
            { kind: "user", name: "Ola Berg", caption: "Role unknown until they sign in again", variant: "grant", level: "view" },
            { kind: "token", name: "CI exports", caption: "Revoked or expired token", variant: "grant", level: "view" },
            { kind: "group", name: "finance", caption: "Group", variant: "self", level: "manage" },
          ]}
        />
      )}
    />
  ),
};
/** The level list open on a row's select. */
export const ShareLevelMenu: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} menu />} /> };
/** Source access: one level, no owner, no link; the footer holds only "Done". */
export const ShareSourceAccess: Story = {
  render: () => (
    <Stage
      make={(close) => (
        <ShareDialog
          close={close}
          source
          title="Access to “Sales CRM”"
          rows={[
            { kind: "user", name: "Finn Larsen", variant: "grant" },
            { kind: "group", name: "finance", caption: "Group", variant: "grant" },
            { kind: "user", name: "Not signed in", caption: "Not signed in yet", variant: "grant" },
            { kind: "token", name: "CI exports", caption: "API token", variant: "grant" },
          ]}
        />
      )}
    />
  ),
};
/** The restrict confirmation over the source dialog (a `confirm` dialog). */
export const ShareRestrictConfirm: Story = {
  render: () => (
    <Stage
      make={(close) => (
        <Dialog type="confirm" title="Restrict “Sales CRM”?" describedBy="restrict-text" onClose={close}>
          <p id="restrict-text">2 dashboards use this source and are open to everyone. They will become restricted too: Shop sales, Delivery time by city. 3 alerts and reports may pause unless their creators get access first.</p>
          <DialogFooter>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" onClick={close}>Restrict source and 2 dashboards</Button>
          </DialogFooter>
        </Dialog>
      )}
    />
  ),
};

/** The scrim of the real thing (no stage), so the layout check can open Share at 375 px: the add row and every row keep their parts on one line. */
function ShareViewportPage() {
  const [open, setOpen] = useState(true);
  return (
    <>
      {!open && <Button onClick={() => setOpen(true)}>Open the dialog</Button>}
      {open && <ShareDialog close={() => setOpen(false)} />}
    </>
  );
}
export const ShareViewport: Story = { render: () => <ShareViewportPage /> };
