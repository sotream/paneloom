import type { ReactNode } from "react";
import { Menu } from "./Menu.js";

/** The letter in the avatar: the first character of the name, upper case ("Ariel" gives "A"); a name with none gives "?". */
export function initialOf(name: string): string {
  const first = [...name.trim()][0];
  return first === undefined ? "?" : first.toUpperCase();
}

export type AccountButtonProps = {
  /** The person's name: its initial is drawn, and the tooltip says it. */
  name: string;
  /** Content above the items that is not an action (the name, the role, "Signed in with an access token"). */
  header?: ReactNode;
  /** `MenuItem`, `MenuDivider`. */
  children: ReactNode;
  align?: "start" | "end";
  defaultOpen?: boolean;
};

/**
 * The account control of the bar: a 24 px circle on `surface-sunken` with the initial in `control` and `text-muted`, and a chevron-down, in a menu button named
 * "Account menu" (the name is not in the accessible name: it is the tooltip, and the menu's header). The menu behaves as `Menu`.
 */
export function AccountButton({ name, header, children, align, defaultOpen }: AccountButtonProps) {
  return (
    <Menu label="Account menu" trigger="avatar" text={initialOf(name)} tooltip={name} header={header} align={align} defaultOpen={defaultOpen}>
      {children}
    </Menu>
  );
}
