import type { ReactNode } from "react";
import { Button } from "./Button.js";
import { BellIcon } from "./icons.js";

type OwnProps = {
  page?: never;
  /** A 24 px icon (`LayoutGridIcon` for Dashboards); the 48 px tile is drawn around it. Without it there is no tile. Not together with `mark`. */
  icon?: ReactNode;
  /** A node drawn in the icon's place with no tile, 16 px above the heading (the first-run Sources page: the animated P). Not together with `icon`. */
  mark?: ReactNode;
  /** The heading, an `h2` in `heading`: an invitation, not an apology ("Add your data"). */
  heading: ReactNode;
  /** The one line under it in `body` and `text-muted`. */
  children: ReactNode;
  /** The action buttons. A person who cannot act gets none. */
  actions?: ReactNode;
};

/** `page="alerts"`: the Alerts page with no alert and no report. The bell tile, the drawn heading and body, and "Open dashboards" (secondary), which calls `onAction`. */
type AlertsPage = { page: "alerts"; onAction?: () => void; icon?: never; mark?: never; heading?: never; children?: never; actions?: never };

export type EmptyStateProps = (OwnProps & ({ icon?: ReactNode; mark?: never } | { mark?: ReactNode; icon?: never })) | AlertsPage;

/** An empty page: an optional 48 px tile, the heading, one line and the actions, at most 440 px wide and left-aligned under the page title. */
export function EmptyState(props: EmptyStateProps) {
  const { icon, mark, heading, children, actions } =
    props.page === "alerts"
      ? {
          icon: <BellIcon size={24} />,
          heading: "No alerts or reports yet",
          children: "Open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab. A report starts from the dashboard menu: ⋯ → Email report.",
          actions: <Button onClick={props.onAction}>Open dashboards</Button>,
        }
      : { mark: undefined, ...props };
  return (
    <div className="pl-empty">
      {icon && <div className="pl-empty__tile">{icon}</div>}
      {mark}
      <div className="pl-empty__text">
        <h2 className="pl-empty__heading pl-t-heading">{heading}</h2>
        <p className="pl-empty__line pl-t-body">{children}</p>
      </div>
      {actions && <div className="pl-empty__actions">{actions}</div>}
    </div>
  );
}
