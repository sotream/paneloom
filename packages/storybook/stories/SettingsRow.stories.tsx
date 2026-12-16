import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { BanIcon, ColumnRow, SegmentedControl, SettingsRow, TokenRow } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "Product/SettingsRow", id: "settingsrow", component: SettingsRow, parameters: { design: { figma: "SettingsRow" } } } satisfies Meta<typeof SettingsRow>;
export default meta;
type Story = StoryObj;

const noop = () => undefined;
const Narrow = ({ children }: { children: React.ReactNode }) => <div style={{ width: 640, maxWidth: "100%" }}>{children}</div>;

function Toggle({ initial = false, ...p }: { initial?: boolean; label: string; help?: React.ReactNode; error?: string; disabled?: boolean }) {
  const [on, setOn] = useState(initial);
  return <SettingsRow control="switch" checked={on} onChange={setOn} {...p} />;
}

/** The four controls: a switch (hover, and a click anywhere on the row toggles), the status and value texts (no hover, nothing to click) and a segmented control under the help. */
export const Controls: Story = {
  render: () => (
    <Narrow>
      <Toggle initial label="Send sample values to the model" help="A few example values of each column help the model write better queries." />
      <Toggle label="Send category values" help={<>The distinct values of text columns with few values. <a href="#data">Read more</a></>} />
      <Toggle initial label="Keep the list in sync" help="Another setting turns this one off." disabled />
      <SettingsRow control="status" label="Column names" help="Always sent, so the model can write queries." value="Always sent" />
      <SettingsRow control="status" label="Sample values" help="An admin keeps them back." value="Not sent" />
      <SettingsRow control="value" label="Hidden columns" help="Hidden by an admin." value="2 columns" />
      <SettingsRow control="segmented" label="Theme" help="Follows the system by default.">
        <SegmentedControl label="Theme choice" value="system" onChange={noop} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]} />
      </SettingsRow>
    </Narrow>
  ),
};

/** On a page with the 40 px inset (General, Data & privacy): the rows are in one frame (1 px `border-default`, `radius-widget`, no header band, at most 720 px), its left border on the 40 px line; the rows keep their 16/12 px paddings, so the 88 px column is inside the frame; no negative margin; a 1 px line under each row except the last. */
export const FramedList: Story = {
  name: "Framed list",
  render: () => (
    <div style={{ width: "100%", boxSizing: "border-box", paddingInline: 40 }}>
      <div className="pl-settings-list">
        <SettingsRow control="segmented" label="Theme" help="System follows your device.">
          <SegmentedControl hideLabel label="Theme" value="system" onChange={noop} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]} />
        </SettingsRow>
        <Toggle initial label="Send sample values to the model" help="A few example values of each column." />
        <SettingsRow control="status" label="Request text" help="What you type in Ask AI." value="Always sent" />
      </div>
    </div>
  ),
};

/** A failed save: the error line (`circle-alert`, `status-error`, `role="alert"`) replaces the help. */
export const ErrorLine: Story = {
  render: () => (
    <Narrow>
      <Toggle initial label="Send sample values to the model" help="Not shown." error="The setting was not saved. Try again." />
    </Narrow>
  ),
};

/** At 320 px the row keeps its layout: the 88 px control column and the text beside it. */
export const Narrow320: Story = {
  render: () => (
    <div style={{ width: 320 }}>
      <Toggle initial label="Send sample values to the model" help="A few example values of each column help the model write better queries." />
    </div>
  ),
};

const th = (t: string) => <th scope="col" className="pl-jobs__th pl-t-label">{t}</th>;

/** `ColumnRow`: admin and not, a hidden column, a pattern-hidden one (disabled switch with the reason), and an error row; with and without the samples column. */
export const Columns: Story = {
  render: () => (
    <Row>
      {[true, false].map((showSamples) => (
        <div key={String(showSamples)} className="pl-jobs-wrap">
          <table className="pl-jobs" aria-label={showSamples ? "Columns with samples" : "Columns"}>
            <thead>
              <tr>{th("Column")}{th("Hide from model")}{th("Type")}{showSamples && th("Sample values")}</tr>
            </thead>
            <tbody>
              <ColumnRow admin name="order_id" type="number" showSamples={showSamples} samples="1001, 1002, 1003" onToggle={noop} />
              <ColumnRow admin name="customer_email" type="text" hidden showSamples={showSamples} onToggle={noop} />
              <ColumnRow admin name="api_token" type="text" hidden hiddenBy="pattern" hiddenReason="Matches the name pattern token." showSamples={showSamples} onToggle={noop} />
              <ColumnRow admin name="status" type="text" showSamples={showSamples} samples="paid, open" error="The column was not hidden. Try again." onToggle={noop} />
              <ColumnRow name="note" type="text" hidden showSamples={showSamples} />
              <ColumnRow name="password_hash" type="text" hidden hiddenBy="pattern" hiddenReason="Matches the name pattern password." showSamples={showSamples} />
              <ColumnRow name="created_at" type="timestamp" showSamples={showSamples} samples="2026-03-04" />
            </tbody>
          </table>
        </div>
      ))}
    </Row>
  ),
};

/** `TokenRow`: live (with "Revoke", the `ban` icon, always visible) and ended (revoked or expired: every cell in `text-subtle`, no button). */
export const Tokens: Story = {
  render: () => (
    <div className="pl-jobs-wrap">
      <table className="pl-jobs" aria-label="Access tokens">
        <thead>
          <tr>{th("Name")}{th("Role")}{th("Expires")}{th("Last used")}<td className="pl-jobs__th" /></tr>
        </thead>
        <tbody>
          <TokenRow name="Nightly export" created="Created 4 Mar 2026" role="Viewer" expires="4 Mar 2027" lastUsed="Today" revokeLabel="Revoke Nightly export" onRevoke={noop} />
          <TokenRow name="Old script" created="Created 1 Jan 2026" role="Editor" expires="Revoked" lastUsed="Not used yet" ended />
        </tbody>
      </table>
    </div>
  ),
};

/** The `ban` icon of "Revoke". */
export const Icon: Story = { render: () => <Row><BanIcon /></Row> };
