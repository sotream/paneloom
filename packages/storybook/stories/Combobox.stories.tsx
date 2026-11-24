import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Combobox, ComboboxMenu, ComboboxOption, MenuMessage, MenuSection, PlusIcon, SearchIcon, UserIcon, UsersIcon } from "@paneloom/design-system";
import { Stack } from "./frame.js";

const meta = { title: "Combobox", component: Combobox, parameters: { design: { figma: "Combobox" } } } satisfies Meta<typeof Combobox>;
export default meta;
type Story = StoryObj;

const noop = () => undefined;
const W = ({ children }: { children: React.ReactNode }) => <div style={{ width: 392, maxWidth: "100%", minHeight: 260 }}>{children}</div>;

/** The field at rest and filled (keyboard focus draws the ring of `TextField`). */
export const Field: Story = {
  render: () => (
    <Stack>
      <W><Combobox label="Add people or groups" placeholder="Search by name, or type a group" value="" onValueChange={noop} open={false} /></W>
      <W><Combobox label="Add people or groups" placeholder="Search by name, or type a group" value="fin" onValueChange={noop} open={false} /></W>
    </Stack>
  ),
};

function Live({ children, value }: { children: React.ReactNode; value: string }) {
  const [v, setV] = useState(value);
  return (
    <W>
      <Combobox label="Add people or groups" placeholder="Search by name, or type a group" value={v} onValueChange={setV} open onOpenChange={noop}>
        <ComboboxMenu>{children}</ComboboxMenu>
      </Combobox>
    </W>
  );
}

/** Results: two sections, "People" and "Groups" with "Add group “fin”". ArrowDown moves the active option; focus stays in the field. */
export const Results: Story = {
  render: () => (
    <Live value="fin">
      <MenuSection label="People">
        <ComboboxOption icon={<UserIcon />} onSelect={noop}>Finn Larsen</ComboboxOption>
        <ComboboxOption icon={<UserIcon />} onSelect={noop}>Fiona Chen</ComboboxOption>
      </MenuSection>
      <MenuSection label="Groups">
        <ComboboxOption icon={<UsersIcon />} onSelect={noop}>finance</ComboboxOption>
        <ComboboxOption icon={<PlusIcon />} onSelect={noop}>Add group “fin”</ComboboxOption>
      </MenuSection>
    </Live>
  ),
};

/** No person matches: the message, then the option to add a group. */
export const Empty: Story = {
  render: () => (
    <Live value="xyz">
      <MenuSection label="People">
        <MenuMessage kind="empty">No people match “xyz”.</MenuMessage>
      </MenuSection>
      <MenuSection label="Groups">
        <ComboboxOption icon={<PlusIcon />} onSelect={noop}>Add group “xyz”</ComboboxOption>
      </MenuSection>
    </Live>
  ),
};

/** The people are being searched: the turning loader, in a status region. */
export const Loading: Story = {
  render: () => (
    <Live value="fin">
      <MenuMessage kind="loading">Searching…</MenuMessage>
    </Live>
  ),
};

/** The search failed: the message replaces the people. */
export const PeopleFailed: Story = {
  render: () => (
    <Live value="fin">
      <MenuSection label="People">
        <MenuMessage kind="empty">People could not be loaded.</MenuMessage>
      </MenuSection>
      <MenuSection label="Groups">
        <ComboboxOption icon={<PlusIcon />} onSelect={noop}>Add group “fin”</ComboboxOption>
      </MenuSection>
    </Live>
  ),
};

/** The search icon alone, as the field draws it. */
export const Icon: Story = { render: () => <SearchIcon /> };
