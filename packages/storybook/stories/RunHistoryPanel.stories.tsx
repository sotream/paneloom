import { useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, RunDetail, RunDetails, RunGroup, RunHistoryPanel, RunRow, RunTag, JobState } from "@paneloom/design-system";

const meta = { title: "Product/RunHistoryPanel", id: "runhistorypanel", component: RunHistoryPanel, parameters: { design: { figma: "RunRow, RunGroup, RunTag" } } } satisfies Meta<typeof RunHistoryPanel>;
export default meta;
type Story = StoryObj;

/** A frame for the picture: a fixed panel is placed inside it, not under the page's top bar. */
const Frame = ({ children }: { children: ReactNode }) => (
  <div style={{ position: "relative", height: 720, transform: "translateZ(0)", ["--pl-topbar" as string]: "0px" }}>{children}</div>
);
const Day = ({ children }: { children: ReactNode }) => <h3 className="pl-run-day pl-t-label">{children}</h3>;
const Sub = ({ children }: { children: ReactNode }) => <p className="pl-t-label" style={{ margin: 0 }}>{children}</p>;

function Row({ open: start = false, ...p }: Partial<Parameters<typeof RunRow>[0]> & { open?: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <RunRow
      time="09:12" status={{ state: "triggered" }} change="OK → Triggered" value="4.2% · above 3%" note="Sent to 1 address and Ops channel" channels={[{ kind: "mail" }, { kind: "webhook" }]}
      toggleLabel="Details of the 09:12 run" details={<RunDetails><RunDetail label="Checked">09:12 (due 09:12)</RunDetail><RunDetail label="Tries">1</RunDetail></RunDetails>}
      {...p} open={open} onToggle={() => setOpen(!open)}
    />
  );
}
function Group({ children, line = "12 checks until 08:45 · OK, nothing sent", time = "06:00" }: { children?: ReactNode; line?: string; time?: string }) {
  const [open, setOpen] = useState(false);
  return <RunGroup time={time} line={line} open={open} onToggle={() => setOpen(!open)}>{children}</RunGroup>;
}

/** An alert's whole list: the panel at the right (440 px, `shadow-popover`), days as headings, quiet checks folded, a failed webhook, an error run, a manual run, then "Load older runs". */
export const Alert: Story = {
  render: () => (
    <Frame>
      <RunHistoryPanel
        title="Refund rate high" subtitle="Run history · Shop sales · Refund rate" onClose={() => {}}
        summary={<><div style={{ display: "flex", gap: 8, alignItems: "center" }}><JobState state="triggered" /><Sub>since 09:12 · last value 4.4%</Sub></div><Sub>Refund rate &gt; 3% · checked every 15 min · sends to 1 address and Ops channel</Sub></>}
        footer={<><div style={{ padding: "16px 0" }}><Button variant="secondary" size="s">Load older runs</Button></div><p className="pl-t-caption" style={{ margin: 0 }}>Paneloom keeps the last 100 runs of each alert.</p></>}
      >
        <Day>Today</Day>
        <Row />
        <Row time="09:00" status={{ state: "ok" }} change="" value="2.7% · back under 3%" note="Sent to 1 address. Ops channel failed" channels={[{ kind: "mail" }, { kind: "webhook", failed: true }]} toggleLabel="Details of the 09:00 run" />
        <Group time="06:00" />
        <Row time="05:45" status={{ state: "error" }} value="Couldn't check" note="Source unreachable · 3 tries. Nothing was sent." channels={[]} toggleLabel="Details of the 05:45 run" />
        <Row time="05:30" status={{ tag: "Run now" }} value="3.1% · above 3%" note="Run now: the state was kept, nothing sent" channels={[]} toggleLabel="Details of the 05:30 run" />
        <Day>Yesterday</Day>
        <Row time="23:45" status={{ state: "ok" }} change="" value="2.9%" channels={[]} toggleLabel="Details of the 23:45 run" />
      </RunHistoryPanel>
    </Frame>
  ),
};

/** A report's list: the tags Skipped, No data and Partial, and one run open with its details. */
export const Report: Story = {
  render: () => (
    <Frame>
      <RunHistoryPanel title="Morning KPIs" subtitle="Run history · Shop sales · 4 cards" onClose={() => {}} summary={<><div style={{ display: "flex", gap: 8, alignItems: "center" }}><JobState state="error" /><Sub>failed today at 07:00</Sub></div><Sub>Every day at 07:00, Europe/Kyiv · sends to 2 addresses and Ops channel</Sub></>}>
        <Day>Today</Day>
        <Row time="07:00" status={{ state: "error" }} change="" value="No card could be read" note="Source unreachable · 3 tries. Nothing was sent." channels={[]} toggleLabel="Details of the 07:00 run" />
        <Day>Yesterday</Day>
        <Row
          open time="07:00" status={{ tag: "Partial" }} change="" value="2 of 3 cards" note="Sent to 2 addresses and Ops channel" channels={[{ kind: "mail" }, { kind: "webhook" }]} toggleLabel="Details of the 07:00 run"
          details={<RunDetails><RunDetail label="Checked">07:00 (due 07:00)</RunDetail><RunDetail label="Tries">1</RunDetail><RunDetail label="Cards"><ul><li>Revenue $12,400</li><li>Orders No data</li><li>Refunds Couldn't read</li></ul></RunDetail><RunDetail label="Ops channel" error>Failed after 3 tries: the server answered 502</RunDetail></RunDetails>}
        />
        <Row time="07:00" status={{ tag: "Skipped" }} change="" value="Not sent" note="Paneloom was down at 07:00 and came back more than 6 hours later, so this one was not sent" channels={[]} toggleLabel="Details of the 07:00 run" />
        <Row time="07:00" status={{ tag: "No data" }} change="" value="No card could be read" channels={[]} toggleLabel="Details of the 07:00 run" />
      </RunHistoryPanel>
    </Frame>
  ),
};

/** No run yet, and a failed read. */
export const Empty: Story = {
  render: () => (
    <Frame>
      <RunHistoryPanel title="Orders below 100" subtitle="Run history · Shop sales · Orders today" onClose={() => {}} summary={<Sub>Orders today &lt; 100 · checked every 15 min · sends to 2 addresses</Sub>}>
        <p className="pl-t-label" style={{ margin: "16px 0" }}>Not checked yet. The first check is at 10:15.</p>
      </RunHistoryPanel>
    </Frame>
  ),
};

/** The tags beside the states they replace. */
export const Tags: Story = {
  render: () => (
    <div style={{ display: "flex", gap: 8 }}>
      <RunTag>Run now</RunTag>
      <RunTag>Skipped</RunTag>
      <RunTag>No data</RunTag>
      <RunTag>Partial</RunTag>
    </div>
  ),
};
