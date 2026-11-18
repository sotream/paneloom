import type { ReactNode } from "react";

export type EmptyStateProps = {
  /** A 24 px icon (`LayoutGridIcon` for Dashboards); the 48 px tile is drawn around it. Without it there is no tile (the first-run Sources page shows the animated P instead). */
  icon?: ReactNode;
  /** The heading, an `h2` in `heading`: an invitation, not an apology ("Add your data"). */
  heading: ReactNode;
  /** The one line under it in `body` and `text-muted`. */
  children: ReactNode;
  /** The action buttons. A person who cannot act gets none. */
  actions?: ReactNode;
};

/** An empty page: an optional 48 px tile, the heading, one line and the actions, at most 440 px wide and left-aligned under the page title. */
export function EmptyState({ icon, heading, children, actions }: EmptyStateProps) {
  return (
    <div className="pl-empty">
      {icon && <div className="pl-empty__tile">{icon}</div>}
      <div className="pl-empty__text">
        <h2 className="pl-empty__heading pl-t-heading">{heading}</h2>
        <p className="pl-empty__line pl-t-body">{children}</p>
      </div>
      {actions && <div className="pl-empty__actions">{actions}</div>}
    </div>
  );
}
