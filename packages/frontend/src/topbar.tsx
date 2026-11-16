import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconButton, MoonIcon, SunIcon, useReducedMotion } from "@paneloom/design-system";
import { useCan } from "./env.js";
import { useTheme } from "./theme.js";
import type { Route } from "./router.js";
import { LinkButton, Menu, MenuItem } from "./ui/index.js";
import type { Me, Role } from "./types.js";

/** The sections of the bar. `Settings` is not one: it is in the account menu and has no line. */
const SECTIONS = [
  ["Dashboards", "#/dashboards", "dashboards"],
  ["Sources", "#/sources", "sources"],
] as const;

/** Which section a route belongs to; Settings and the not-found screen belong to none. */
export function sectionOf(route: Route): "dashboards" | "sources" | undefined {
  if (route.name === "dashboards" || route.name === "new" || route.name === "dashboard") return "dashboards";
  if (route.name === "sources" || route.name === "source") return "sources";
  return undefined;
}

/**
 * The two section links. The active one has `aria-current="page"` and a 2 px `accent-fill` line under it: one element that moves between
 * the links (over the fast duration; with reduced motion it does not slide: it fades out and in again at its new place).
 */
export function SectionNav({ active, narrow, onNavigate }: { active: string | undefined; narrow: boolean; onNavigate: (href: string) => void }) {
  const nav = useRef<HTMLElement>(null);
  const [target, setTarget] = useState<{ left: number; width: number }>();
  // with reduced motion the line shown stays at the old place while it fades out, then takes the target and fades in
  const reduced = useReducedMotion();
  const [shown, setShown] = useState<{ left: number; width: number }>();
  const moving = reduced && shown !== undefined && target !== undefined && (shown.left !== target.left || shown.width !== target.width);
  useEffect(() => {
    if (!moving) setShown(target);
  }, [moving, target]);
  const line = reduced ? shown : target;
  // the line is placed without a transition on load; it moves only after the first paint
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(r);
  }, []);
  useLayoutEffect(() => {
    const measure = () => {
      const a = nav.current?.querySelector<HTMLElement>('a[aria-current="page"]');
      setTarget(a ? { left: a.offsetLeft, width: a.offsetWidth } : undefined);
    };
    measure();
    window.addEventListener("resize", measure);
    // a web font arriving changes the width of a link without a window resize
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : undefined;
    nav.current?.querySelectorAll("a").forEach((a) => ro?.observe(a));
    return () => {
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, [active, narrow]);
  return (
    <nav ref={nav} id="main-nav" aria-label="Main" className={narrow ? "narrow" : undefined}>
      {SECTIONS.map(([label, href, name]) => (
        <a key={name} href={href} onClick={() => onNavigate(href)} aria-current={active === name ? "page" : undefined}>
          {label}
        </a>
      ))}
      <span className="nav-line" aria-hidden="true" data-on={line ? "true" : "false"} data-ready={ready} data-fading={moving} onTransitionEnd={() => moving && setShown(target)} style={line ? { transform: `translateX(${line.left}px)`, width: line.width } : undefined} />
    </nav>
  );
}

export function NewDashboardButton({ onNavigate }: { onNavigate: (href: string) => void }) {
  const editor = useCan("editor");
  if (!editor) return null;
  return (
    <LinkButton variant="primary" href="#/dashboards/new" onClick={() => onNavigate("#/dashboards/new")}>
      New dashboard
    </LinkButton>
  );
}

export function ThemeToggle() {
  const { dark, set } = useTheme();
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  return <IconButton icon={dark ? <SunIcon /> : <MoonIcon />} aria-label={label} onClick={() => set(dark ? "light" : "dark")} />;
}

const ROLE_LABEL: Record<Role, string> = { viewer: "Viewer", editor: "Editor", admin: "Admin" };

/** The name to show: the label of the actor, except the one the server gives the static token, which is not a name. */
export const nameOf = (me: Me | undefined): string => (me === undefined ? "Account" : me.kind === "static" ? ROLE_LABEL[me.role] : me.label);

export function AccountMenu({ me, withToken, onNavigate, onSignOut }: { me: Me | undefined; withToken: boolean; onNavigate: (href: string) => void; onSignOut: () => void }) {
  const name = nameOf(me);
  return (
    <Menu
      label="Account menu"
      trigger="text"
      text={name}
      tooltip={name}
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
    </Menu>
  );
}
