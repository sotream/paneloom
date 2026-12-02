import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ActivityCode, ActivityDay, ActivityRow, ActivityTable, CopyButton, RunDetail, RunDetails } from "@paneloom/design-system";

const meta = { title: "ActivityRow", component: ActivityRow, parameters: { design: { figma: "ActivityRow" } } } satisfies Meta<typeof ActivityRow>;
export default meta;
type Story = StoryObj;

function Row({ open: start = false, ...p }: Partial<Omit<Extract<Parameters<typeof ActivityRow>[0], { header?: false }>, "open">> & { open?: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <ActivityRow
      time="09:12" event={{ title: "Query", subtitle: "Leads this month" }} by='Token "Grafana sync"' dashboard={{ text: "Shop sales" }} status={{ text: "OK" }} took="340 ms"
      toggleLabel="Details of the 09:12 Query" {...p} open={open} onToggle={() => setOpen(!open)}
    />
  );
}

/** The list: the header row, day groups, a failure in `status-error`, a rejection in the default colour, a deleted dashboard in `text-muted`, then one row open. */
export const List: Story = {
  render: () => (
    <ActivityTable label="Activity" header={<ActivityRow header />}>
      <ActivityDay>Today</ActivityDay>
      <Row />
      <Row time="09:03" event={{ title: "Generated", subtitle: "Show leads per stage" }} by="Ariel" dashboard={{ text: "—" }} status={{ text: "OK" }} took="6.2 s" toggleLabel="Details of the 09:03 Generated" />
      <Row time="08:45" event={{ title: "Alert check" }} by="scheduler" dashboard={{ text: "Shop sales" }} status={{ text: "Timeout", error: true }} took="30 s" toggleLabel="Details of the 08:45 Alert check" />
      <Row time="08:30" event={{ title: "Query", subtitle: "Leads" }} by="Ariel" dashboard={{ text: "Shop sales" }} status={{ text: "Rejected: source budget used up" }} took="—" toggleLabel="Details of the 08:30 Query" />
      <ActivityDay>Yesterday</ActivityDay>
      <Row
        open time="17:20" event={{ title: "Query", subtitle: "Leads this month" }} dashboard={{ text: "Deleted dashboard", muted: true }}
        details={
          <>
            <RunDetails>
              <RunDetail label="SQL"><ActivityCode action={<CopyButton label="Copy SQL" variant="ghost" size="sm" getText={() => ""} />}>{"SELECT count(*) AS lead_count\nFROM crm.leads\nWHERE created_at >= $1"}</ActivityCode></RunDetail>
              <RunDetail label="Parameters">2026-11-01</RunDetail>
              <RunDetail label="Widget">Leads this month</RunDetail>
              <RunDetail label="Trace id">4bf92f3577b34da6a3ce929d0e0e4736</RunDetail>
            </RunDetails>
          </>
        }
      />
    </ActivityTable>
  ),
};
