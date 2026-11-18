import type { AnchorHTMLAttributes, ReactNode } from "react";
import { LayoutThumbnail, type ThumbnailWidget } from "./LayoutThumbnail.js";

/** The meta line: "<source> · <n> widgets · Updated <time>"; a dashboard with no widget says "No widgets yet" in place of the count. */
export function dashboardMeta({ source, widgetCount, updated }: { source: string; widgetCount: number; updated: string }): string {
  const count = widgetCount === 0 ? "No widgets yet" : widgetCount === 1 ? "1 widget" : `${widgetCount} widgets`;
  return `${source} · ${count} · Updated ${updated}`;
}

export type DashboardCardProps = {
  /** The dashboard's title: the text of the link. */
  name: string;
  href: string;
  /** For a router that wants to know about the click. */
  onClick?: AnchorHTMLAttributes<HTMLAnchorElement>["onClick"];
  /** The layout drawn in the thumbnail. */
  widgets: readonly ThumbnailWidget[];
  widgetCount: number;
  /** The source's name. */
  source: string;
  /** When it was updated, as the app writes it everywhere ("1 h ago", "now"). */
  updated: string;
  /** The "⋯" `Menu`, in the name row; a sibling of the link, never inside it. */
  menu?: ReactNode;
  /** Replaces the link in the name row (the input of Rename in place). The card is then not a link. */
  renaming?: ReactNode;
};

/**
 * A dashboard on the Dashboards page. The card is its thumbnail: no frame, no padding, no fill. Under the thumbnail, `space-3` below, the name row (28 px: the title in `title`,
 * one line with an ellipsis, the "⋯" at the right) and one meta line in `label` and `text-subtle`. The title is the link, stretched over the whole card. Hover: the thumbnail takes
 * `border-strong` and `shadow-popover` and the card lifts 2 px (not with reduced motion). Keyboard focus: `focus-ring-canvas` on the thumbnail. The "⋯" shows on hover and on
 * focus within the card, always where there is no hover.
 */
export function DashboardCard({ name, href, onClick, widgets, widgetCount, source, updated, menu, renaming }: DashboardCardProps) {
  return (
    <div className="pl-dcard">
      <div className="pl-dcard__thumb">
        <LayoutThumbnail widgets={widgets} empty={widgetCount === 0} />
      </div>
      <div className="pl-dcard__text">
        <div className="pl-dcard__row">
          {renaming ?? (
            <a className="pl-dcard__link pl-t-title" href={href} onClick={onClick}>
              {name}
            </a>
          )}
          {menu && <div className="pl-dcard__menu">{menu}</div>}
        </div>
        <p className="pl-dcard__meta pl-t-label">{dashboardMeta({ source, widgetCount, updated })}</p>
      </div>
    </div>
  );
}
