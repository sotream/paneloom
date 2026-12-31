import { useEffect, useId, useRef, useState, type AnchorHTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { LockIcon, TriangleAlertIcon } from "./icons.js";
import { rimAngle } from "./rim.js";
import { LayoutThumbnail, type ThumbnailWidget } from "./LayoutThumbnail.js";
import { MiddleText } from "./MiddleText.js";
import { Tooltip } from "./Tooltip.js";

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
  /** The full update time ("Updated 4 Dec 2026, 14:30"): the time's tooltip and part of the link's description. */
  updatedFull?: string;
  /** The "⋯" `Menu`, at the top right of the thumbnail; a sibling of the link, never inside it. */
  menu?: ReactNode;
  /** Replaces the whole first line, the lock and time included (the input of Rename in place). The card is then not a link. */
  renaming?: ReactNode;
  /** A restricted dashboard: the `lock` icon (12 px, `text-subtle`) follows the name, named "Restricted". */
  restricted?: boolean;
  /** The number of widgets that no longer fit their source (the list's `brokenWidgets`, absent for a person who may not edit): above 0, the `triangle-alert` icon and "<n> of <widgetCount> need editing" stand in place of the widget count, in `status-warning`. */
  needsEditing?: number;
  /** What a search matched inside the widgets ("KPI: Revenue, Orders"): one more line under the second, in `label` and `text-default`, one line with an ellipsis. The app builds the text. */
  match?: ReactNode;
};

/**
 * A dashboard on the Dashboards page: a framed card (`surface-default`, 1 px border, `space-3` padding) with the thumbnail and, `space-3` below, two lines of text:
 * the name (and the lock if restricted) with the update time at the right; the source's name, cut in the middle, with the widget count or the warning at the right.
 * A search match adds a third line. The title is the link, stretched over the whole card; the time, lock and source sit above it for their tooltips and pass clicks on.
 * Hover and keyboard focus are on the card; with a mouse (not touch, a pen or reduced motion) the thumbnail alone tilts toward the pointer by up to 7 degrees with a
 * metallic rim (cards.css). The "⋯" is at the thumbnail's top right, shown on hover and on focus within the card, always where there is no hover.
 */
/** The largest lean of the thumbnail, in degrees, at its edge (no token carries it; see cards.css). */
const TILT_MAX = 7;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function DashboardCard({ name, href, onClick, widgets, widgetCount, source, updated, updatedFull = "", menu, renaming, restricted = false, needsEditing = 0, match }: DashboardCardProps) {
  const thumbRef = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);
  // The time, lock and source lie above the stretched link (to show their tooltips), so their clicks are passed on to it.
  const newTab = () => void window.open(href, "_blank", "noopener");
  const pass = {
    onClick: (e: MouseEvent) => (e.ctrlKey || e.metaKey || e.shiftKey ? newTab() : linkRef.current?.click()),
    onAuxClick: (e: MouseEvent) => void (e.button === 1 && newTab()),
  };
  // The link is described by what the tooltips say, so none of them needs a tab stop; a cut source name also shows its tooltip while the link has keyboard focus, until Esc.
  const descId = useId();
  const description = [updatedFull, restricted ? "Restricted" : "", source].filter(Boolean).join(", ");
  const [sourceCut, setSourceCut] = useState(false);
  const [keyFocus, setKeyFocus] = useState(false);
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
      // The untransformed box: the card's box plus its border and the thumbnail's offsets (offsets ignore the tilt; a rect of the leaning thumbnail would feed back into its own measure).
      // Without layout (offsetWidth 0: jsdom) the thumbnail's own rect is the box.
      const c = card.getBoundingClientRect();
      const r = thumb.offsetWidth ? { left: c.left + card.clientLeft + thumb.offsetLeft, top: c.top + card.clientTop + thumb.offsetTop, width: thumb.offsetWidth, height: thumb.offsetHeight } : thumb.getBoundingClientRect();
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
          <div className="pl-dcard__name">
            {renaming ?? (
              <>
                <a
                  ref={linkRef}
                  className="pl-dcard__link pl-t-title"
                  href={href}
                  onClick={onClick}
                  aria-describedby={descId}
                  onFocus={(e) => setKeyFocus(e.currentTarget.matches(":focus-visible"))}
                  onBlur={() => setKeyFocus(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setKeyFocus(false);
                  }}
                >
                  {name}
                </a>
                {restricted && (
                  <Tooltip group="dashboard-card" text="Restricted">
                    <span className="pl-dcard__lock" role="img" aria-label="Restricted" {...pass}>
                      <LockIcon size={12} />
                    </span>
                  </Tooltip>
                )}
              </>
            )}
          </div>
          {!renaming && (
            <Tooltip group="dashboard-card" text={updatedFull} anchor>
              <span className="pl-dcard__time pl-t-label" {...pass}>
                {updated}
              </span>
            </Tooltip>
          )}
        </div>
        <div className="pl-dcard__row">
          {source && (
            <Tooltip group="dashboard-card" text={sourceCut ? source : ""} open={sourceCut && keyFocus} anchor>
              <span className="pl-dcard__source pl-t-label" {...pass}>
                <MiddleText text={source} oneLine overlay onCut={setSourceCut} />
              </span>
            </Tooltip>
          )}
          {needsEditing > 0 ? (
            <span className="pl-dcard__fix pl-t-label">
              <TriangleAlertIcon size={12} className="pl-icon pl-dcard__fix-icon" />
              {widgetCount === 1 ? "1 widget needs editing" : `${needsEditing.toLocaleString("en-US")} of ${widgetCount.toLocaleString("en-US")} ${needsEditing === 1 ? "needs" : "need"} editing`}
            </span>
          ) : (
            widgetCount > 0 && <span className="pl-dcard__count pl-t-label">{widgetCount === 1 ? "1 widget" : `${widgetCount.toLocaleString("en-US")} widgets`}</span>
          )}
        </div>
        {match && <p className="pl-dcard__match pl-t-label">{match}</p>}
      </div>
      {!renaming && (
        <span id={descId} hidden>
          {description}
        </span>
      )}
      {menu && <div className="pl-dcard__menu">{menu}</div>}
    </div>
  );
}
