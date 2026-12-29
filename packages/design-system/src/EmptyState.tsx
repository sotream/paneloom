import type { ReactNode } from "react";
import { Button } from "./Button.js";
import { Illustration, type IllustrationName } from "./Illustration.js";

type OwnProps = {
  page?: never;
  /** The drawing above the heading (`paneloom-01` to `paneloom-09`). */
  illustration?: IllustrationName;
  /** Draw the illustration (default true). False is for an empty state that must not jump in while the person types (the Dashboards no-results state) and for a later one inside a panel or a widget. */
  showIllustration?: boolean;
  /** The heading, an `h2` in `heading`: an invitation, not an apology ("Add your data"). */
  heading: ReactNode;
  /** The one or two lines under it in `body` and `text-muted`. */
  children: ReactNode;
  /** The action buttons. A person who cannot act gets none. */
  actions?: ReactNode;
};

/** `page="alerts"`: the Alerts tab with no alert. `paneloom-05`, the drawn heading and body, and "Open dashboards" (secondary), which calls `onAction`. */
type AlertsPage = { page: "alerts"; onAction?: () => void; showIllustration?: boolean; illustration?: never; heading?: never; children?: never; actions?: never };

export type EmptyStateProps = OwnProps | AlertsPage;

/** An empty page: centred, at most 440 px wide: the illustration, 24 px, the heading, 4 px, the body, 16 px, the actions. */
export function EmptyState(props: EmptyStateProps) {
  const { illustration, heading, children, actions } =
    props.page === "alerts"
      ? {
          illustration: "paneloom-05" as const,
          heading: "No alerts yet",
          children: "Alerts start from a widget: open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab.",
          actions: <Button onClick={props.onAction}>Open dashboards</Button>,
        }
      : props;
  return (
    <div className="pl-empty">
      {illustration && props.showIllustration !== false && <Illustration name={illustration} />}
      <div className="pl-empty__text">
        <h2 className="pl-empty__heading pl-t-heading">{heading}</h2>
        <p className="pl-empty__line pl-t-body">{children}</p>
      </div>
      {actions && <div className="pl-empty__actions">{actions}</div>}
    </div>
  );
}
