import type { Meta, StoryObj } from "@storybook/react-vite";
import { AlertRow, JobTable, Menu, MenuDivider, MenuItem, ReportRow, TrashIcon, WebhookRow } from "@paneloom/design-system";

const meta = { title: "Product/AlertRow", id: "alertrow", component: AlertRow, parameters: { design: { figma: "AlertRow" } } } satisfies Meta<typeof AlertRow>;
export default meta;
type Story = StoryObj;

const menu = (label: string, items: string[], del: string) => (
  <Menu label={label}>
    {items.map((i) => <MenuItem key={i}>{i}</MenuItem>)}
    <MenuDivider />
    <MenuItem tone="danger" icon={<TrashIcon />}>{del}</MenuItem>
  </Menu>
);
const alertMenu = (paused = false) => menu("Alert actions", ["Run now", "Send test", paused ? "Resume" : "Pause"], "Delete alert");
const reportMenu = (paused = false) => menu("Report actions", ["Preview email", "Send test", paused ? "Resume" : "Pause"], "Delete report");
const page = { maxWidth: "var(--layout-max-page)" } as const;

/** The Alerts page's table: the header variant (32 px, labels in `label` / `text-subtle`) and one body row per state, in the page's order. A row is 56 px; its name is the link, stretched over the row; the ⋯ is outside the link. The text of a paused row is `text-muted`. Hover the rows for `surface-hover`. */
export const Alerts: Story = {
  render: () => (
    <div style={page}>
      <JobTable label="Alerts" header={<AlertRow header />}>
        <AlertRow state="triggered" name="Refund rate high" context="Shop sales · Refund rate" href="#alert-1" condition="Refund rate > 3%" lastValue={{ primary: "4.2%", secondary: "since 09:12" }} checks="Every 15 min" sendsTo={{ emails: 1, webhooks: 1 }} menu={alertMenu()} />
        <AlertRow state="error" name="Revenue dropped" context="Shop sales · Revenue by day" href="#alert-2" condition="Revenue (previous point) < 5,000" lastValue={{ primary: "Couldn't check", secondary: "Source unreachable (3×)" }} checks="Every 1 h" sendsTo={{ emails: 3, webhooks: 0 }} menu={alertMenu()} />
        <AlertRow state="ok" name="Orders below 100" context="Shop sales · Orders today" href="#alert-3" condition="Orders today < 100" lastValue={{ primary: "1,240", secondary: "checked 4 min ago" }} checks="Every 15 min" sendsTo={{ emails: 2, webhooks: 0 }} menu={alertMenu()} />
        <AlertRow state="paused" name="Signups slow" context="Growth · New signups" href="#alert-4" condition="New signups < 20" lastValue={{ primary: "—", secondary: "Creator's token revoked" }} checks="Every 1 day" sendsTo={{ emails: 1, webhooks: 0 }} menu={alertMenu(true)} />
        <AlertRow state="ok" name="Refunds to webhooks" context="Shop sales · Refund rate" href="#alert-5" condition="Refund rate > 3%" lastValue={{ primary: "2.1%", secondary: "checked 9 min ago" }} checks="Every 15 min" sendsTo={{ emails: 0, webhooks: 2 }} menu={alertMenu()} />
      </JobTable>
    </div>
  ),
};

/** A name of 80 characters: its column stops at 280 px and the name wraps inside it; the row grows. */
export const LongName: Story = {
  render: () => (
    <div style={page}>
      <JobTable label="Alerts, long name" header={<AlertRow header />}>
        <AlertRow state="ok" name="Refund rate on the wholesale orders of the European warehouses above the agreed limit" context="Shop sales · Refund rate" href="#alert-6" condition="Refund rate > 3%" lastValue={{ primary: "2.1%", secondary: "checked 9 min ago" }} checks="Every 15 min" sendsTo={{ emails: 1, webhooks: 0 }} menu={alertMenu()} />
      </JobTable>
    </div>
  ),
};

/** A name that is one 72-character word: it cannot wrap, so its column widens past 280 px and the next column starts after it. */
export const LongWord: Story = {
  render: () => (
    <div style={page}>
      <JobTable label="Alerts, long word" header={<AlertRow header />}>
        <AlertRow state="ok" name={"refund_rate_on_wholesale_orders_of_the_european_warehouses_above_limit".replace(/_/g, "x")} context="Shop sales · Refund rate" href="#alert-7" condition="Refund rate > 3%" lastValue={{ primary: "2.1%", secondary: "checked 9 min ago" }} checks="Every 15 min" sendsTo={{ emails: 1, webhooks: 0 }} menu={alertMenu()} />
      </JobTable>
    </div>
  ),
};

/** Hover, forced for the picture: `surface-hover` over the row. */
export const AlertHover: Story = {
  render: () => (
    <div style={page}>
      <style>{`.force-hover .pl-jobs__row { background: var(--color-surface-hover); }`}</style>
      <div className="force-hover">
        <JobTable label="Alerts, hovered row" header={<AlertRow header />}>
          <AlertRow state="ok" name="Orders below 100" context="Shop sales · Orders today" href="#alert-3" condition="Orders today < 100" lastValue={{ primary: "1,240", secondary: "checked 4 min ago" }} checks="Every 15 min" sendsTo={{ emails: 2, webhooks: 0 }} menu={alertMenu()} />
        </JobTable>
      </div>
    </div>
  ),
};

/** The Reports page's table (ReportRow): error first, then ok and paused. A row opens the report dialog. */
export const Reports: Story = {
  render: () => (
    <div style={page}>
      <JobTable label="Reports" header={<ReportRow header />}>
        <ReportRow state="error" name="Daily ops" context="Operations · 5 cards" onOpen={() => undefined} schedule={{ primary: "Every day at 07:00", secondary: "Europe/Kyiv" }} lastSent={{ primary: "Failed today, 07:00", secondary: "No card could be read" }} next="Tomorrow, 07:00" sendsTo={{ emails: 2, webhooks: 1 }} menu={reportMenu()} />
        <ReportRow state="ok" name="Monday KPIs" context="Shop sales · 3 cards" onOpen={() => undefined} schedule={{ primary: "Mondays at 08:30", secondary: "Europe/Kyiv" }} lastSent={{ primary: "17 Nov, 08:30", secondary: "3 of 3 cards" }} next="24 Nov, 08:30" sendsTo={{ emails: 4, webhooks: 0 }} menu={reportMenu()} />
        <ReportRow state="ok" name="Weekday digest" context="Shop sales · 4 cards" onOpen={() => undefined} schedule={{ primary: "Mon–Fri at 08:30", secondary: "Europe/Kyiv" }} lastSent={{ primary: "Skipped: the service was down" }} next="20 Nov, 08:30" sendsTo={{ emails: 1, webhooks: 0 }} menu={reportMenu()} />
        <ReportRow state="paused" name="Month close" context="Finance · 12 cards" onOpen={() => undefined} schedule={{ primary: "Last day of the month at 18:00", secondary: "Europe/Berlin" }} lastSent={{ primary: "31 Oct, 18:00", secondary: "11 of 12 cards" }} next="—" sendsTo={{ emails: 1, webhooks: 0 }} menu={reportMenu(true)} />
        <ReportRow state="ok" name="Weekly to webhooks" context="Shop sales · 3 cards" onOpen={() => undefined} schedule={{ primary: "Fridays at 17:00", secondary: "Europe/Kyiv" }} lastSent={{ primary: "14 Nov, 17:00", secondary: "3 of 3 cards" }} next="21 Nov, 17:00" sendsTo={{ emails: 0, webhooks: 2 }} menu={reportMenu()} />
      </JobTable>
    </div>
  ),
};

/** Settings · Webhooks (WebhookRow): an admin's rows with ⋯, and the `editor` variant without ⋯ (the space stays). No URL anywhere. */
export const Webhooks: Story = {
  render: () => (
    <div style={{ ...page, display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <JobTable label="Webhooks" header={<WebhookRow header />}>
        <WebhookRow name="Incident bot" host="alerts.example.test:8443" usedBy="1 alert" secret="Rotated today · old secret valid until 14:20" menu={menu("Webhook actions", ["Send test", "Rename", "Change URL", "Rotate secret"], "Delete")} />
        <WebhookRow name="Ops channel" host="hooks.example.test" usedBy="2 alerts, 1 report" secret="Rotated 12 Nov" menu={menu("Webhook actions", ["Send test", "Rename", "Change URL", "Rotate secret"], "Delete")} />
        <WebhookRow name="Spare" host="hooks.example.test" usedBy="Not used" secret="Created 3 Nov" menu={menu("Webhook actions", ["Send test", "Rename", "Change URL", "Rotate secret"], "Delete")} />
      </JobTable>
      <JobTable label="Webhooks (editor)" header={<WebhookRow header />}>
        <WebhookRow name="Ops channel" host="hooks.example.test" usedBy="2 alerts, 1 report" secret="Rotated 12 Nov" />
      </JobTable>
    </div>
  ),
};

/** One table look: a 1 px `border-default` frame with `radius-widget`, the header row a band on `surface-sunken`, no divider under the last row. A table narrower than 560 px is 560 px wide (here one short row): the extra width is shared by the columns and ⋯ stays at the right edge. */
export const FramedNarrow: Story = {
  name: "Framed, narrow",
  render: () => (
    <div style={page}>
      <JobTable label="Webhooks, narrow" header={<WebhookRow header />}>
        <WebhookRow name="Ops" host="h.test" usedBy="Not used" secret="Created 3 Nov" menu={menu("Webhook actions", ["Send test", "Rename"], "Delete")} />
      </JobTable>
    </div>
  ),
};

/** The same frame in a wide container: the frame is as wide as its table, at most 960 px, from the left edge; a wider table scrolls inside it. */
export const FramedWide: Story = {
  name: "Framed, wide",
  render: () => (
    <div style={{ width: 1400, maxWidth: "100%", boxSizing: "border-box", paddingInline: 40 }}>
      <JobTable label="Reports, wide" header={<ReportRow header />}>
        {Array.from({ length: 3 }, (_, i) => (
          <ReportRow key={i} state="ok" name={`Daily ops ${i + 1}`} context="CRM overview · 3 cards" schedule={{ primary: "Every day at 08:00", secondary: "Europe/Kyiv" }} lastSent={{ primary: "14 Nov, 08:00", secondary: "3 of 3 cards" }} next="21 Nov, 08:00" sendsTo={{ emails: 3, webhooks: 2 }} menu={reportMenu()} />
        ))}
      </JobTable>
    </div>
  ),
};
