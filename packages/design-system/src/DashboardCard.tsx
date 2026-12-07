import { useEffect, useRef, type AnchorHTMLAttributes, type PointerEvent, type ReactNode } from "react";
import { LockIcon, TriangleAlertIcon } from "./icons.js";
import { rimAngle } from "./rim.js";
import { LayoutThumbnail, type ThumbnailWidget } from "./LayoutThumbnail.js";

/** The meta line: "<source> · <n> widgets · Updated <time>"; a dashboard with no widget says "No widgets yet" in place of the count. */
export function dashboardMeta({ source, widgetCount, updated }: { source: string; widgetCount: number; updated: string }): string {
  return `${metaLead(source, widgetCount)}${updated}`;
}
/** The source segment is left out when the source's name is not known. */
const metaLead = (source: string, widgetCount: number) =>
  `${[source, widgetCount === 0 ? "No widgets yet" : widgetCount === 1 ? "1 widget" : `${widgetCount} widgets`].filter(Boolean).join(" · ")} · Updated `;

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
  /** When it was updated, as the app writes it everywhere ("1 h ago", "just now"); a `time` element is fine. */
  updated: ReactNode;
  /** The "⋯" `Menu`, in the name row; a sibling of the link, never inside it. */
  menu?: ReactNode;
  /** Replaces the link in the name row (the input of Rename in place). The card is then not a link. */
  renaming?: ReactNode;
  /** A restricted dashboard: the meta line starts with the `lock` icon (12 px, `text-subtle`) and the text "Restricted · ". */
  restricted?: boolean;
  /** The number of widgets that no longer fit their source (the list's `brokenWidgets`, absent for a person who may not edit): above 0 it adds a line under the meta line, the `triangle-alert` icon (12 px, `status-warning`) and "<n> widgets need editing" ("1 widget needs editing"), in `label` and `text-default`, one line with an ellipsis. 0 or absent: no line, no space. */
  needsEditing?: number;
  /** What a search matched inside the widgets ("KPI: Revenue, Orders"): one more line under the meta line, in `label` and `text-default`, one line with an ellipsis. The app builds the text. */
  match?: ReactNode;
};

/**
 * A dashboard on the Dashboards page. The card is its thumbnail: no frame, no padding, no fill. Under the thumbnail, `space-3` below, the name row (28 px: the title in `title`,
 * one line with an ellipsis, the "⋯" at the right) and one meta line in `label` and `text-subtle`. The title is the link, stretched over the whole card. Hover: the thumbnail takes
 * `border-strong` and `shadow-popover`; with a mouse (not touch, a pen or reduced motion) the thumbnail also tilts toward the pointer by up to 7 degrees with a metallic rim, and the text stays put (cards.css). Keyboard focus: `focus-ring-canvas` on the thumbnail. The "⋯" shows on hover and on
 * focus within the card, always where there is no hover.
 */
/** The largest lean of the thumbnail, in degrees, at its edge (no token carries it; see cards.css). */
const TILT_MAX = 7;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function DashboardCard({ name, href, onClick, widgets, widgetCount, source, updated, menu, renaming, restricted = false, needsEditing = 0, match }: DashboardCardProps) {
  const thumbRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  // The mouse over the card (the name and meta line too) tilts the thumbnail; its position is read against the thumbnail and held at its edge. Touch and pen do nothing.
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const card = e.currentTarget;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const thumb = thumbRef.current;
      if (!thumb) return;
      // The untransformed box: the card's box plus the thumbnail's offsets (offsets ignore the tilt; a rect of the leaning thumbnail would feed back into its own measure).
      // Without layout (offsetWidth 0: jsdom) the thumbnail's own rect is the box.
      const c = card.getBoundingClientRect();
      const r = thumb.offsetWidth ? { left: c.left + thumb.offsetLeft, top: c.top + thumb.offsetTop, width: thumb.offsetWidth, height: thumb.offsetHeight } : thumb.getBoundingClientRect();
      const x = clamp01((clientX - r.left) / r.width);
      const y = clamp01((clientY - r.top) / r.height);
      thumb.style.setProperty("--pl-tilt-x", `${((0.5 - y) * 2 * TILT_MAX).toFixed(2)}deg`);
      thumb.style.setProperty("--pl-tilt-y", `${((x - 0.5) * 2 * TILT_MAX).toFixed(2)}deg`);
      thumb.style.setProperty("--pl-rim-angle", rimAngle(x, y));
      card.classList.add("pl-dcard--tilting");
    });
  };
  const onPointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    cancelAnimationFrame(frame.current);
    e.currentTarget.classList.remove("pl-dcard--tilting");
    thumbRef.current?.style.setProperty("--pl-tilt-x", "0deg");
    thumbRef.current?.style.setProperty("--pl-tilt-y", "0deg");
  };
  return (
    <div className="pl-dcard" onPointerMove={onPointerMove} onPointerLeave={onPointerLeave}>
      <div className="pl-dcard__thumb" ref={thumbRef}>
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
        <p className="pl-dcard__meta pl-t-label">
          {restricted && (
            <>
              <LockIcon size={12} className="pl-icon pl-dcard__lock" />
              Restricted ·{" "}
            </>
          )}
          {metaLead(source, widgetCount)}
          {updated}
        </p>
        {needsEditing > 0 && (
          <p className="pl-dcard__fix pl-t-label">
            <TriangleAlertIcon size={12} className="pl-icon pl-dcard__fix-icon" />
            {needsEditing === 1 ? "1 widget needs editing" : `${needsEditing.toLocaleString("en-US")} widgets need editing`}
          </p>
        )}
        {match && <p className="pl-dcard__match pl-t-label">{match}</p>}
      </div>
    </div>
  );
}
