import type { Meta, StoryObj } from "@storybook/react-vite";
import { DatabaseIcon, FileTextIcon, SourceChoiceCard } from "@paneloom/design-system";

const meta = { title: "Product/SourceChoiceCard", id: "sourcechoicecard", component: SourceChoiceCard } satisfies Meta<typeof SourceChoiceCard>;
export default meta;
type Story = StoryObj;

const none = () => undefined;
const csv = <SourceChoiceCard icon={<FileTextIcon />} title="Upload a CSV file" description="Comma, semicolon or tab separated, up to 50 MB." onSelect={none} />;
const pg = <SourceChoiceCard icon={<DatabaseIcon />} title="Connect a database" description="PostgreSQL or MySQL, read-only. Paneloom never writes to it." onSelect={none} />;

/** The two cards of the data step side by side: one description wraps, and the cards have the same height. The toolbar's theme switches light and dark. */
export const DataStep: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "var(--space-4)", width: 640, maxWidth: "100%" }}>
      {csv}
      {pg}
    </div>
  ),
};

/** In a 320 px container. */
export const Narrow: Story = { render: () => <div style={{ width: 320 }}>{csv}</div> };
