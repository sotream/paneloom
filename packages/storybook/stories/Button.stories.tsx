import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, ChevronDownIcon, LoaderCircleIcon, PlusIcon, RotateCcwIcon } from "@paneloom/design-system";
import { Row, Stack } from "./frame.js";

const meta = { title: "Actions/Button", id: "button", component: Button, parameters: { design: { figma: "Button" } } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj;

const variants = ["primary", "secondary", "ghost"] as const;
const icon = <PlusIcon />;

export const Variants: Story = {
  render: () => (
    <Stack>
      {(["m", "s"] as const).map((size) => (
        <Row key={size}>
          {variants.map((v) => (
            <Button key={v} variant={v} size={size} icon={icon}>
              {`${v} ${size}`}
            </Button>
          ))}
          <Button variant="ghost" size={size} icon={<RotateCcwIcon />}>
            {`ghost reset ${size}`}
          </Button>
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

/** `trailingIcon`: only for a button that opens a menu. The chevron takes the colour of the leading icon in every variant and state. */
export const OpensAMenu: Story = {
  render: () => (
    <Row>
      <Button icon={<PlusIcon />} trailingIcon={<ChevronDownIcon />}>
        Add source
      </Button>
      <Button variant="ghost" icon={<PlusIcon />} trailingIcon={<ChevronDownIcon />}>
        Add source
      </Button>
      <Button disabled icon={<PlusIcon />} trailingIcon={<ChevronDownIcon />}>
        Add source
      </Button>
    </Row>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Row>
      {variants.map((v) => (
        <Button key={v} variant={v} icon={icon} disabled>
          {v}
        </Button>
      ))}
    </Row>
  ),
};

/** `size="l"` is 40 px (`size-control-l`, the sign-in screen). The busy state of the sign-in button: `LoaderCircleIcon` (one turn per second, where the page defines the turn) and "Signing in…". */
export const Large: Story = {
  render: () => (
    <Row>
      <Button variant="primary" size="l">Sign in</Button>
      <Button variant="secondary" size="l">Sign out</Button>
      <Button variant="primary" size="l" disabled icon={<LoaderCircleIcon />}>Signing in…</Button>
    </Row>
  ),
};
