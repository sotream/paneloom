import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { Button } from "@paneloom/design-system";
import { Row, Stack } from "./frame.js";

const meta = { title: "Button", component: Button, parameters: { design: { figma: "Button" } } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj;

const variants = ["primary", "secondary", "ghost"] as const;
const icon = <Plus size={16} aria-hidden="true" />;

export const Variants: Story = {
  render: () => (
    <Stack>
      {(["m", "s"] as const).map((size) => (
        <Row key={size}>
          {variants.map((v) => (
            <Button key={v} variant={v} size={size}>
              {`${v} ${size}`}
            </Button>
          ))}
        </Row>
      ))}
    </Stack>
  ),
};

/** The confirm button of a destructive dialog, nowhere else: "Delete dashboard", "Delete source and 2 dashboards". Hover it for status-error-hover; the stories are shown in both themes. */
export const Danger: Story = {
  render: () => (
    <Stack>
      {(["m", "s"] as const).map((size) => (
        <Row key={size}>
          <Button variant="danger" size={size}>
            {`Delete dashboard ${size}`}
          </Button>
          <Button variant="danger" size={size} disabled>
            {`Disabled ${size}`}
          </Button>
        </Row>
      ))}
    </Stack>
  ),
};

export const WithIcon: Story = {
  render: () => (
    <Row>
      {variants.map((v) => (
        <Button key={v} variant={v} icon={icon}>
          Add widget
        </Button>
      ))}
    </Row>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Row>
      {variants.map((v) => (
        <Button key={v} variant={v} disabled>
          {v}
        </Button>
      ))}
    </Row>
  ),
};
