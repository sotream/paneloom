import type { Meta, StoryObj } from "@storybook/react-vite";
import { CopyIcon, GrantRow, KeyRoundIcon, UserIcon, UsersIcon } from "@paneloom/design-system";
import { Row } from "./frame.js";

const meta = { title: "GrantRow", component: GrantRow, parameters: { design: { figma: "GrantRow" } } } satisfies Meta<typeof GrantRow>;
export default meta;
type Story = StoryObj;

const noop = () => undefined;
const List = ({ children }: { children: React.ReactNode }) => (
  <div role="list" aria-label="People with access" className="pl-grant-list" style={{ width: 440, maxWidth: "100%" }}>{children}</div>
);

/** The three variants for a person: the owner, a grant with its select and "Remove", and the caller's own grant as text. */
export const Variants: Story = {
  render: () => (
    <List>
      <GrantRow kind="user" name="Finn Larsen" variant="owner" />
      <GrantRow kind="user" name="Finn Larsen" variant="grant" level="edit" onLevel={noop} onRevoke={noop} />
      <GrantRow kind="user" name="Finn Larsen" variant="self" level="manage" />
    </List>
  ),
};

/** The kinds, with their captions: a person, a group, an API token. */
export const Kinds: Story = {
  render: () => (
    <List>
      <GrantRow kind="user" name="Fiona Chen" variant="grant" level="view" onLevel={noop} onRevoke={noop} />
      <GrantRow kind="group" name="finance" caption="Group" variant="grant" level="view" onLevel={noop} onRevoke={noop} />
      <GrantRow kind="token" name="CI exports" caption="API token" variant="grant" level="view" onLevel={noop} onRevoke={noop} />
    </List>
  ),
};

/** The captions of a limit, a long name cut with an ellipsis, a busy row, and a source row (one level: no select). */
export const Captions: Story = {
  render: () => (
    <List>
      <GrantRow kind="user" name="Nina" caption="No access with their role" variant="owner" />
      <GrantRow kind="user" name="Finn Larsen" caption="Limited to view by their role" variant="grant" level="edit" onLevel={noop} onRevoke={noop} />
      <GrantRow kind="user" name="9f2c1d7e-2f0a-4c0e-8f6e-6a1f0a9b3c11" caption="Not signed in yet" variant="grant" level="view" onLevel={noop} onRevoke={noop} />
      <GrantRow kind="user" name="Role unknown" caption="Role unknown until they sign in again" variant="grant" level="view" onLevel={noop} onRevoke={noop} />
      <GrantRow kind="token" name="CI exports" caption="Revoked or expired token" variant="grant" level="view" onLevel={noop} onRevoke={noop} />
      <GrantRow kind="user" name="Fiona Chen" variant="grant" level="view" onLevel={noop} onRevoke={noop} busy />
      <GrantRow kind="user" name="Fiona Chen" variant="grant" onRevoke={noop} />
    </List>
  ),
};

/** The icons of the kinds, and the copy icon of "Copy link". */
export const Icons: Story = { render: () => <Row><UserIcon /><UsersIcon /><KeyRoundIcon /><CopyIcon /></Row> };
