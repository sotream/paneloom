import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { AccountButton, AppNav, Button, IconButton, MenuItem, MoonIcon, Logo, NavItem, PlusIcon, SunIcon } from "@paneloom/design-system";
import { ForcedStates } from "./forced.js";
import { Stack } from "./frame.js";

const meta = { title: "Navigation/AppNav", id: "appnav", component: AppNav, parameters: { design: { figma: "AppNav" } } } satisfies Meta<typeof AppNav>;
export default meta;
type Story = StoryObj;

/** The brand as the app draws it: the wrapper sets `icon-muted` (the word is `currentColor`), 28 px high. */
const brand = (
  <span style={{ display: "inline-flex", color: "var(--color-icon-muted)", height: 28 }}>
    <Logo type="full" height="100%" />
  </span>
);

type Section = "dashboards" | "sources" | undefined;

function Bar({ section, dark, onPick }: { section: Section; dark?: boolean; onPick?: (s: Section) => void }) {
  const pick = (s: Section) => (e: { preventDefault: () => void }) => {
    e.preventDefault();
    onPick?.(s);
  };
  return (
    <AppNav
      logo={brand}
      links={
        <>
          <NavItem href="#/dashboards" selected={section === "dashboards"} onClick={pick("dashboards")}>
            Dashboards
          </NavItem>
          <NavItem href="#/sources" selected={section === "sources"} onClick={pick("sources")}>
            Sources
          </NavItem>
        </>
      }
      primary={<Button variant="primary" icon={<PlusIcon />}>New dashboard</Button>}
      actions={
        <>
          <IconButton aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} icon={dark ? <SunIcon /> : <MoonIcon />} />
          <AccountButton name="Admin" header={<><div><strong>Admin</strong></div><div>Signed in with an access token</div></>}>
            <MenuItem href="#/settings/general">Settings</MenuItem>
            <MenuItem>Sign out</MenuItem>
          </AccountButton>
        </>
      }
    />
  );
}

/** The three bars the designer drew: Dashboards current, Sources current, and none (Settings: no line). The bar is a `banner` 56 px high on `surface-default` with a 1 px `border-default` bottom line and `layout-page-inset` at its sides; the logo, a 32 px gap, the links, a 32 px gap, the primary New dashboard (`primary`), then at the right the theme toggle (moon in light, sun in dark) and the account control. The logo is the design-system `Logo` in a wrapper that sets `icon-muted`, as the app does. */
export const Sections: Story = {
  render: () => (
    <Stack>
      <div style={{ width: "100%" }}><Bar section="dashboards" /></div>
      <div style={{ width: "100%" }}><Bar section="sources" /></div>
      <div style={{ width: "100%" }}><Bar section={undefined} /></div>
    </Stack>
  ),
};

function Moving() {
  const [section, setSection] = useState<Section>("dashboards");
  return (
    <div style={{ width: "100%" }}>
      <Bar section={section} onPick={setSection} />
    </div>
  );
}

/** One 2 px line on the bar's bottom edge moves between the links over the fast duration; with reduced motion it fades out and in again at its new place. Press a link. */
export const MovingLine: Story = { render: () => <Moving /> };

/** The Alerts item with a count: the badge `space-2` after the label, the name "Alerts, 3 need attention"; at 140 the badge shows "99+". Both themes follow the app's. */
export const Counts: Story = {
  render: () => (
    <Stack>
      <div style={{ width: "100%" }}>
        <AppNav
          logo={brand}
          links={
            <>
              <NavItem href="#/dashboards" selected>Dashboards</NavItem>
              <NavItem href="#/sources">Sources</NavItem>
              <NavItem href="#/alerts" count={3} countLabel="3 need attention">Alerts</NavItem>
            </>
          }
        />
      </div>
      <div style={{ width: "100%" }}>
        <AppNav
          logo={brand}
          links={
            <>
              <NavItem href="#/dashboards">Dashboards</NavItem>
              <NavItem href="#/sources" selected>Sources</NavItem>
              <NavItem href="#/alerts" count={140} countLabel="140 need attention">Alerts</NavItem>
            </>
          }
        />
      </div>
    </Stack>
  ),
};

/** The account control: a 24 px circle on `surface-sunken` with the initial in `control` and `text-muted`, and a chevron-down; named "Account menu", with a tooltip that says the name (Tab to it); the menu keeps the name, the role, "Signed in with an access token", Settings and Sign out. `AccountButton` is a `Menu` underneath: Enter, Space and the arrow keys open it, Escape closes it. */
export const Account: Story = {
  render: () => (
    <div style={{ height: "calc(var(--layout-row-unit) * 3)", display: "flex", justifyContent: "flex-end", width: "100%" }}>
      <AccountButton name="Ariel" header={<><div><strong>Ariel</strong></div><div>Editor</div></>}>
        <MenuItem href="#/settings/general">Settings</MenuItem>
        <MenuItem>Sign out</MenuItem>
      </AccountButton>
    </div>
  ),
};

/** The Menu button below 640 px (nav-count-badge-narrow): with attention above 0 an 8 px `accent-fill` dot with a 2 px `surface-default` ring on its top-right corner, `aria-hidden`; without, plain. Both themes follow the app's. */
export const MenuDot: Story = {
  render: () => (
    <Stack>
      <div style={{ display: "flex", gap: "var(--space-4)", alignItems: "center" }}>
        <Button className="pl-appnav__menu" aria-expanded={false}>Menu</Button>
        <Button className="pl-appnav__menu" aria-expanded={false} aria-label="Menu, 3 need attention">
          Menu
          <span className="pl-appnav__dot" aria-hidden="true" />
        </Button>
      </div>
    </Stack>
  ),
};

/** Forced hover (a static story cannot take the pointer; `forced.tsx` gives the same declarations as the `:hover` rules): Sources hovered (fill, 2 px `border-strong` line on the bottom edge), and Dashboards hovered while current (the `accent-fill` line covers the hover line). Both themes follow the app's. */
export const Hover: Story = {
  render: () => (
    <Stack>
      <ForcedStates />
      <div style={{ width: "100%" }}>
        <AppNav
          logo={brand}
          links={
            <>
              <NavItem href="#/dashboards" selected>Dashboards</NavItem>
              <div className="force-hover" style={{ display: "flex" }}>
                <NavItem href="#/sources">Sources</NavItem>
              </div>
            </>
          }
        />
      </div>
      <div style={{ width: "100%" }}>
        <AppNav
          logo={brand}
          links={
            <>
              <div className="force-hover" style={{ display: "flex" }}>
                <NavItem href="#/dashboards" selected>Dashboards</NavItem>
              </div>
              <NavItem href="#/sources">Sources</NavItem>
            </>
          }
        />
      </div>
    </Stack>
  ),
};
