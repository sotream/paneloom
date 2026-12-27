import { useState } from "react";
import { AccountButton, IconButton, MoonIcon, NavItem, PlusIcon, SunIcon, Tooltip } from "@paneloom/design-system";
import { useCan, useJobs } from "./env.js";
import { attentionOf, needLabel, useAttention } from "./attention.js";
import { useTheme } from "./theme.js";
import type { Route } from "./router.js";
import { NewDashboardButton } from "./new-dashboard.js";
import { useMedia } from "./hooks.js";
import { Button, MenuItem } from "./ui/index.js";
import type { Me, Role } from "./types.js";

/** The sections of the bar. `Settings` is not one: it is in the account menu and has no line. */
const SECTIONS = [
  ["Dashboards", "#/dashboards", "dashboards"],
  ["Sources", "#/sources", "sources"],
  ["Monitoring", "#/alerts", "alerts"],
] as const;

/** Which section a route belongs to; Settings and the not-found screen belong to none. */
export function sectionOf(route: Route, role?: string): "dashboards" | "sources" | "alerts" | undefined {
  if (route.name === "dashboards" || route.name === "new" || route.name === "dashboard") return "dashboards";
  if (route.name === "sources" || route.name === "source") return "sources";
  // Activity for a role without it is a wrong address: no section is current (app-navigation "The not-found screens")
  if (route.name === "alerts") return route.tab === "activity" && role !== undefined && role !== "admin" ? undefined : "alerts";
  return undefined;
}

/** The section links, as `NavItem`s. `AppNav` draws the one line that moves between them; the narrow menu marks the current one itself. Alerts is for an editor or an admin (`showAlerts`). */
export function SectionLinks({ active, onNavigate }: { active: string | undefined; onNavigate: (href: string) => void }) {
  const showAlerts = useJobs();
  const { counts } = useAttention();
  // the Alerts item counts the alerts and the reports that need attention
  const attention = attentionOf(counts);
  return (
    <>
      {SECTIONS.filter(([, , name]) => name !== "alerts" || showAlerts).map(([label, href, name]) => (
        <NavItem key={name} href={href} onClick={() => onNavigate(href)} selected={active === name} {...(name === "alerts" && { count: attention, countLabel: needLabel(attention) })}>
          {label}
        </NavItem>
      ))}
    </>
  );
}

export function NewDashboardTop({ onNavigate }: { onNavigate: (href: string) => void }) {
  const editor = useCan("editor");
  // 640 to 719 px: the plus icon alone, named by its aria-label and a Tooltip (nav-count-badge-narrow); the one button either way
  const iconOnly = useMedia("(min-width: 640px) and (max-width: 719px)");
  if (!editor) return null;
  const button = (
    <NewDashboardButton onNavigate={onNavigate} icon={<PlusIcon />} label="New dashboard">
      {iconOnly ? "" : "New dashboard"}
    </NewDashboardButton>
  );
  return iconOnly ? <Tooltip text="New dashboard">{button}</Tooltip> : button;
}

/** The Menu button below 640 px. With attention above 0 it shows the dot and is named "Menu, <countLabel>" (the count the Alerts item carries). */
export function MenuButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { counts } = useAttention();
  const attention = attentionOf(counts);
  return (
    <Button className="pl-appnav__menu" aria-expanded={open} aria-controls="main-nav" aria-label={attention > 0 ? `Menu, ${needLabel(attention)}` : undefined} onClick={onToggle}>
      Menu
      {attention > 0 && <span className="pl-appnav__dot" aria-hidden="true" />}
    </Button>
  );
}

export function ThemeToggle() {
  const { dark, set } = useTheme();
  // the incoming icon turns in only after the first click here, so a page load shows it at rest
  const [turn, setTurn] = useState(false);
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  return <IconButton icon={dark ? <SunIcon turn={turn} /> : <MoonIcon turn={turn} />} aria-label={label} quietAfterPress onClick={() => { setTurn(true); set(dark ? "light" : "dark"); }} />;
}

const ROLE_LABEL: Record<Role, string> = { viewer: "Viewer", editor: "Editor", admin: "Admin" };

/** The name to show: the label of the actor, except the one the server gives the static token, which is not a name. */
export const nameOf = (me: Me | undefined): string => (me === undefined ? "Account" : me.kind === "static" ? ROLE_LABEL[me.role] : me.label);

export function AccountMenu({ me, withToken, onNavigate, onSignOut }: { me: Me | undefined; withToken: boolean; onNavigate: (href: string) => void; onSignOut: () => void }) {
  const name = nameOf(me);
  return (
    <AccountButton
      name={name}
      header={
        <>
          <div>
            <strong>{name}</strong>
          </div>
          {me && ROLE_LABEL[me.role] !== name && <div>{ROLE_LABEL[me.role]}</div>}
          {withToken && <div>Signed in with an access token</div>}
        </>
      }
    >
      <MenuItem href="#/settings/general" onSelect={() => onNavigate("#/settings/general")}>
        Settings
      </MenuItem>
      <MenuItem onSelect={onSignOut}>Sign out</MenuItem>
    </AccountButton>
  );
}
