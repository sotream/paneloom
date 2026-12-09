import type { Meta, StoryObj } from "@storybook/react-vite";
import { NavItem } from "@paneloom/design-system";
import { ForcedStates } from "./forced.js";
import { Row } from "./frame.js";

const meta = { title: "Navigation/NavItem", id: "navitem", component: NavItem, parameters: { design: { figma: "NavItem" } } } satisfies Meta<typeof NavItem>;
export default meta;
type Story = StoryObj;

/** The three states the designer drew, each 56 px high with `space-3` at its sides and the label in `body-strong`: default (`text-muted`), hover (`text-default`, forced here with a class) and selected (`text-default`, `aria-current="page"`, the 2 px `accent-fill` line on the bar's bottom edge, as wide as the item). The weight is the same in all three, so the width is. In the bar, `AppNav` draws one line that moves between its items; `indicator` is for an item used alone, as here. */
export const States: Story = {
  render: () => (
    <Row>
      <ForcedStates />
      <NavItem href="#/dashboards">Dashboards</NavItem>
      <div className="force-hover">
        <NavItem href="#/dashboards">Dashboards</NavItem>
      </div>
      <NavItem href="#/dashboards" selected indicator>
        Dashboards
      </NavItem>
    </Row>
  ),
};
