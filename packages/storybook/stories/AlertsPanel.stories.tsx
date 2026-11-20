import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { AlertItem, AlertsPanel, Disclosure, FormField, Menu, MenuDivider, MenuItem, Notice, RecipientsField, SegmentedControl, TextField, TrashIcon } from "@paneloom/design-system";

const meta = { title: "AlertsPanel", component: AlertsPanel, parameters: { design: { figma: "AlertsPanel" } } } satisfies Meta<typeof AlertsPanel>;
export default meta;
type Story = StoryObj;

/** The 400 px inspector (5.556 row units of the layout tokens) with its 16 px padding: the panel's body is 367 px wide. */
function Inspector({ children }: { children: ReactNode }) {
  return <div style={{ boxSizing: "border-box", width: "calc(var(--layout-row-unit) * 5.556)", maxWidth: "100%", padding: "var(--space-4)", background: "var(--color-surface-default)", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-widget)" }}>{children}</div>;
}

const menu = (paused = false) => (
  <Menu label="Alert actions">
    <MenuItem>Run now</MenuItem>
    <MenuItem>Send test</MenuItem>
    <MenuItem>{paused ? "Resume" : "Pause"}</MenuItem>
    <MenuDivider />
    <MenuItem tone="danger" icon={<TrashIcon />}>Delete alert</MenuItem>
  </Menu>
);

/** One `AlertItem` per state: `JobState` and the name, the rule in words, and the value read (an error: "Couldn't check: <short text>", with " (<n>×)" when more than one check in a row failed; paused: the row text of the reason, and no line 3 for a `manual` pause). The item opens the form; its ⋯ is a sibling. */
export const Items: Story = {
  render: () => (
    <Inspector>
      <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
        <AlertItem state="triggered" name="Refund rate high" rule="Above 3% · every 15 min · 1 address, 1 webhook" detail="4.2% now · triggered at 09:12" menu={menu()} />
        <AlertItem state="ok" name="Orders below 100" rule="Below 100 · every 15 min · 2 addresses" detail="1,240 now · checked 4 min ago" menu={menu()} />
        <AlertItem state="error" name="Revenue dropped" rule="Below 5,000 · every hour · 3 addresses" detail="Source unreachable" failedChecks={3} menu={menu()} />
        <AlertItem state="error" name="Orders check" rule="Below 100 · every 15 min · 1 address" detail="Source unreachable" failedChecks={1} menu={menu()} />
        <AlertItem state="error" name="Refunds check" rule="Above 3% · every 15 min · 1 webhook" detail="Source unreachable" failedChecks={2} menu={menu()} />
        <AlertItem state="paused" name="Signups slow" rule="Below 20 · every day · 1 address" detail="Creator's token revoked" menu={menu(true)} />
        <AlertItem state="paused" name="Checkout errors" rule="Above 2% · every hour · 1 webhook" menu={menu(true)} />
      </ul>
    </Inspector>
  ),
};

/** `view="list"`: the heading, "New alert" (secondary `s`), the line, then the items. */
export const List: Story = {
  render: () => (
    <Inspector>
      <AlertsPanel view="list">
        <AlertItem state="triggered" name="Refund rate high" rule="Above 3% · every 15 min · 1 address, 1 webhook" detail="4.2% now · triggered at 09:12" menu={menu()} />
        <AlertItem state="ok" name="Orders below 100" rule="Below 100 · every 15 min · 2 addresses" detail="1,240 now · checked 4 min ago" menu={menu()} />
      </AlertsPanel>
    </Inspector>
  ),
};

/** `view="empty"`: the heading, the sentence and "New alert". */
export const Empty: Story = { render: () => <Inspector><AlertsPanel view="empty" /></Inspector> };

const QUIET = ["Off", "15 minutes", "1 hour", "6 hours", "1 day", "1 week"];
const QUIET_MIN = [0, 15, 60, 360, 1440, 10080];
const REMIND = [["Off", 0], ["Every hour", 60], ["Every 6 hours", 360], ["Every day", 1440]] as const;

function Fields({ edit }: { edit: boolean }) {
  const [list, setList] = useState(edit ? ["ops@example.test", "cfo@example.test"] : ["ops@example.test"]);
  const [point, setPoint] = useState("previous");
  const [noData, setNoData] = useState("error");
  const [quiet, setQuiet] = useState(2);
  const [open, setOpen] = useState(edit);
  const select = (options: readonly string[], value?: string, disabledFrom?: (i: number) => boolean) => (c: { id: string; "aria-describedby"?: string }) => (
    <select id={c.id} aria-describedby={c["aria-describedby"]} className="pl-field-native pl-t-control" defaultValue={value}>
      {options.map((o, i) => <option key={o} disabled={disabledFrom?.(i)}>{o}</option>)}
    </select>
  );
  return (
    <>
      <FormField label="Name">{(c) => <TextField {...c} defaultValue={edit ? "Revenue dropped" : "Orders today below 100"} />}</FormField>
      {edit && (
        <>
          <FormField label="Value">{select(["Revenue", "Orders"])}</FormField>
          <div>
            <SegmentedControl label="Point" options={[{ value: "last", label: "Last point" }, { value: "previous", label: "Previous point" }]} value={point} onChange={setPoint} />
            <p className="pl-field__line pl-t-caption">The last point can still be filling up. The previous point is the last complete one.</p>
          </div>
        </>
      )}
      <FormField label={edit ? "When Revenue (previous point)" : "When Orders today"} help={edit ? "Changing the value, point or condition resets the state to OK." : "Now 1,240 on the card. The server reads the widget without dashboard filters, so its number can differ."}>
        {(c) => (
          <div style={{ display: "flex", gap: "var(--space-2)" }}>
            <select aria-label="Operator" className="pl-field-native pl-t-control" defaultValue="is below" style={{ flex: "1 1 0" }}>
              {["is above", "is at or above", "is below", "is at or below", "equals", "doesn't equal"].map((o) => <option key={o}>{o}</option>)}
            </select>
            <div style={{ flex: "none", width: "calc(var(--layout-row-unit) * 1.556)" }}><TextField {...c} defaultValue={edit ? "5,000" : "100"} /></div>
          </div>
        )}
      </FormField>
      <FormField label="Check every">{select(["5 minutes", "15 minutes", "30 minutes", "1 hour", "6 hours", "1 day"], edit ? "1 hour" : "15 minutes")}</FormField>
      <RecipientsField value={list} onChange={setList} />
      <fieldset style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", margin: 0, padding: 0, border: 0 }}>
        <legend className="pl-field__label pl-t-label" style={{ padding: 0, marginBottom: "var(--space-2)" }}>Webhooks</legend>
        <label className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" defaultChecked={edit} /><span>Ops channel</span><span className="pl-check-row__meta">hooks.example.test</span></label>
        <label className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" /><span>Incident bot</span><span className="pl-check-row__meta">alerts.example.test:8443</span></label>
      </fieldset>
      <Disclosure label="Advanced" summary="1 check · quiet for 1 h · no data is an error" open={open} onOpenChange={setOpen}>
        <FormField label="Trigger after" help="One odd reading won't notify anyone.">{select(Array.from({ length: 10 }, (_, i) => `${i + 1} ${i === 0 ? "check" : "checks"} in a row`), edit ? "2 checks in a row" : undefined)}</FormField>
        <FormField label="Quiet time after a notice" help="A new trigger within this time changes the state but sends nothing.">
          {(c) => (
            <select id={c.id} aria-describedby={c["aria-describedby"]} className="pl-field-native pl-t-control" value={QUIET[quiet]} onChange={(e) => setQuiet(QUIET.indexOf(e.target.value))}>
              {QUIET.map((o) => <option key={o}>{o}</option>)}
            </select>
          )}
        </FormField>
        <FormField label="Remind while triggered">{select(REMIND.map(([l]) => l), edit ? "Every 6 hours" : "Off", (i) => REMIND[i]![1] !== 0 && REMIND[i]![1] < QUIET_MIN[quiet]!)}</FormField>
        <div>
          <SegmentedControl label="When there is no data" options={[{ value: "error", label: "Count as error" }, { value: "ignore", label: "Ignore" }]} value={noData} onChange={setNoData} />
          <p className="pl-field__line pl-t-caption">Three empty checks in a row put the alert in Error.</p>
        </div>
      </Disclosure>
    </>
  );
}

/** `view="form-new"`: "‹ Alerts", the title "New alert", the fields, and Cancel and Create alert (no Run now, no Send test: the server runs saved alerts only). */
export const FormNew: Story = { render: () => <Inspector><AlertsPanel view="form-new"><Fields edit={false} /></AlertsPanel></Inspector> };

/** `view="form-edit"`: the title is the state and the name; the footer is Run now, Send test, Cancel and Save, with the Run now result above it. */
export const FormEdit: Story = {
  render: () => (
    <Inspector>
      <AlertsPanel view="form-edit" state="triggered" name="Revenue dropped" notice={<Notice title="Run now">Revenue (previous point) is 4,310. The condition is met. Nothing was sent: this was a dry run.</Notice>}>
        <Fields edit />
      </AlertsPanel>
    </Inspector>
  ),
};

/** Email off on this server: the field is replaced by the info Notice. */
export const EmailOff: Story = {
  render: () => (
    <Inspector>
      <AlertsPanel view="form-new">
        <FormField label="Name">{(c) => <TextField {...c} defaultValue="Orders today below 100" />}</FormField>
        <Notice role="none">Email isn't set up on this server. An admin can turn it on.</Notice>
      </AlertsPanel>
    </Inspector>
  ),
};

/** The 16 px checkbox: unchecked, checked, focus (forced) and disabled. A native `input type="checkbox"` with the class `pl-check`. */
export const Checkbox: Story = {
  render: () => (
    <Inspector>
      <style>{`.force-focus .pl-check { box-shadow: var(--effect-focus-ring-surface); }`}</style>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
        <label className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" /><span>Ops channel</span><span className="pl-check-row__meta">hooks.example.test</span></label>
        <label className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" defaultChecked /><span>Incident bot</span><span className="pl-check-row__meta">alerts.example.test:8443</span></label>
        <label className="pl-check-row pl-t-label force-focus"><input type="checkbox" className="pl-check" /><span>Focus</span></label>
        <label className="pl-check-row pl-t-label"><input type="checkbox" className="pl-check" disabled /><span>Disabled</span></label>
      </div>
    </Inspector>
  ),
};
