import type { AnchorHTMLAttributes, ReactNode } from "react";
import { CountBadge } from "./CountBadge.js";

export type NavItemProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children" | "aria-current"> & {
  href: string;
  /** The current section: `aria-current="page"`, `text-default`, and the 2 px accent line when `indicator` is set. */
  selected?: boolean;
  /** Draw the item's own line on the bar's bottom edge. Only for an item used alone (a story): `AppNav` draws one line that moves between its items, so its items do not. */
  indicator?: boolean;
  /** A count of what needs attention: a `CountBadge` `space-2` after the label when above 0. */
  count?: number;
  /** Added to the accessible name after the label, as ", <countLabel>" ("Alerts, 3 need attention"). Read only when `count` is above 0. */
  countLabel?: string;
  children: ReactNode;
};

/**
 * A top-level section link of the bar: 56 px high, `space-3` at its sides, its label in `body-strong` centred on the bar's centre line, `text-muted` and `text-default`
 * on hover and when selected. The weight is the same in every state, so the link's width does not change.
 */
export function NavItem({ selected = false, indicator = false, count = 0, countLabel, children, className, ...rest }: NavItemProps) {
  const counted = count > 0;
  return (
    <a {...rest} className={["pl-nav-item", "pl-t-body-strong", className].filter(Boolean).join(" ")} aria-current={selected ? "page" : undefined}>
      {/* label and count words in one span (one flex item), so Chrome sets no space between them; the badge after it is aria-hidden */}
      <span>
        {children}
        {counted && countLabel !== undefined && <span className="pl-nav-item__need">{`, ${countLabel}`}</span>}
      </span>
      {counted && <CountBadge count={count} className="pl-nav-item__count" />}
      {indicator && selected && <span className="pl-nav-item__line" aria-hidden="true" />}
    </a>
  );
}
