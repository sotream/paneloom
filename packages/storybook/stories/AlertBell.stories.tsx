import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { AlertBell, BellIcon, KpiCard, MailIcon, PauseIcon, PlayIcon, SendIcon, WebhookIcon, WidgetShell } from "@paneloom/design-system";
import { Frame, Row, Stack } from "./frame.js";

const meta = { title: "Widgets/AlertBell", id: "alertbell", component: AlertBell, parameters: { design: { figma: "AlertBell" } } } satisfies Meta<typeof AlertBell>;
export default meta;
type Story = StoryObj;

/** The three states, each plain and expanded (`accent-wash`, `aria-expanded`: the bell opens the inspector's Alerts tab): `ok` in `icon-muted` (`icon-default` when expanded), `triggered` in `data-semantic-threshold`, `error` in `status-error`. The label carries the state in words. */
export const States: Story = {
  render: () => (
    <Stack>
      <Row>
        <AlertBell state="ok" label="Alerts: all OK" />
        <AlertBell state="triggered" label="Alerts: 1 triggered" />
        <AlertBell state="error" label="Alerts: 1 can't be checked" />
      </Row>
      <Row>
        <AlertBell state="ok" label="Alerts: all OK" expanded />
        <AlertBell state="triggered" label="Alerts: 1 triggered" expanded />
        <AlertBell state="error" label="Alerts: 1 can't be checked" expanded />
      </Row>
    </Stack>
  ),
};

/** In the widget header (`showAlert`): the bell sits in the right group before Show query. A widget without an alert has none. Pressing it toggles the expanded state here; in the app it opens the inspector's Alerts tab. */
export const InWidgetHeader: Story = {
  render: function Render() {
    const [pressed, setPressed] = useState(false);
    const body = <KpiCard value="1,240" current={1240} previous={1310} polarity="higher_is_better" comparison="vs yesterday" />;
    return (
      <Row>
        <Frame cols={4} rows={3}>
          <WidgetShell title="Orders today" canEdit showAlert alertBell={{ state: "triggered", label: "Alerts: 1 triggered", expanded: pressed, onClick: () => setPressed(!pressed) }} body={body} />
        </Frame>
        <Frame cols={4} rows={3}>
          <WidgetShell title="Refund rate" canEdit showAlert alertBell={{ state: "error", label: "Alerts: 1 can't be checked" }} body={body} />
        </Frame>
        <Frame cols={4} rows={3}>
          <WidgetShell title="Revenue" canEdit body={body} />
        </Frame>
      </Row>
    );
  },
};

/** The job icons (Lucide `bell`, `mail`, `webhook`, `play`, `send`, `pause`), 16 px, `currentColor`, decorative; the bell also at 24 px for the empty state's tile. */
export const Icons: Story = {
  render: () => (
    <Row>
      <BellIcon />
      <MailIcon />
      <WebhookIcon />
      <PlayIcon />
      <SendIcon />
      <PauseIcon />
      <BellIcon size={24} />
    </Row>
  ),
};
