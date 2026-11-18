import type { AnchorHTMLAttributes, ReactNode } from "react";

export type NavItemProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children" | "aria-current"> & {
  href: string;
  /** The current section: `aria-current="page"`, `text-default`, and the 2 px accent line when `indicator` is set. */
  selected?: boolean;
  /** Draw the item's own line on the bar's bottom edge. Only for an item used alone (a story): `AppNav` draws one line that moves between its items, so its items do not. */
  indicator?: boolean;
  children: ReactNode;
};

/**
 * A top-level section link of the bar: 56 px high, `space-3` at its sides, its label in `body-strong` centred on the bar's centre line, `text-muted` and `text-default`
 * on hover and when selected. The weight is the same in every state, so the link's width does not change.
 */
export function NavItem({ selected = false, indicator = false, children, className, ...rest }: NavItemProps) {
  return (
    <a {...rest} className={["pl-nav-item", "pl-t-body-strong", className].filter(Boolean).join(" ")} aria-current={selected ? "page" : undefined}>
      {children}
      {indicator && selected && <span className="pl-nav-item__line" aria-hidden="true" />}
    </a>
  );
}
