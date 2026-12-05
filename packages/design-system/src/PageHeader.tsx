import type { AnchorHTMLAttributes, ReactNode, Ref } from "react";
import { ChevronLeftIcon } from "./icons.js";

export type PageHeaderProps = {
  /** `top`: the title and at most one `action`. `nested`: a link to the `parent` above the title, the `menu` at its right, the `meta` row under it. */
  level?: "top" | "nested";
  /** The page's `h1`. */
  title: ReactNode;
  /** `top` only: the one page action, a secondary button with a leading icon, at the right of the title. */
  action?: ReactNode;
  /** `nested` only: the link back to the parent page; `onClick` is for a router that wants to know. */
  parent?: { label: string; href: string; onClick?: AnchorHTMLAttributes<HTMLAnchorElement>["onClick"] };
  /** `nested` only: the "⋯" `Menu`, at the right of the title. Leave it out when the page has no action: the button is not drawn. */
  menu?: ReactNode;
  /** `nested` only: the row under the title in `label` and `text-subtle`. */
  meta?: ReactNode;
  /** `nested` only: a click on the title (the title is not a button or a tab stop; the pencil button is the way to it by keyboard and on touch). */
  onTitleClick?: () => void;
  /** The title is a placeholder ("Untitled dashboard"): `text-subtle`. */
  titleSubtle?: boolean;
  /** `nested` only: the pencil button, 8 px after the end of the title (the title takes only the width of its text). */
  titleAction?: ReactNode;
  /** Takes the place of the `h1` while the title is edited (the input of Rename in place; with it the `titleAction` is hidden). */
  titleEditor?: ReactNode;
  /** The `h1`, so the app can move focus to it after a navigation (it has `tabIndex` -1). */
  titleRef?: Ref<HTMLHeadingElement>;
};

/**
 * The heading of a page. The title is the `h1` in `page-title` (24/32, weight 500). `top` is the title with a page action at its right. `nested` is the link to the parent
 * (the `chevron-left` icon and the parent's name in `control` and `text-muted`, 2 px apart), the title row with the "⋯" menu, and the meta row, 4 px between the rows (72 px high
 * with all three).
 */
export function PageHeader({ level = "top", title, action, parent, menu, meta, titleAction, onTitleClick, titleSubtle, titleEditor, titleRef }: PageHeaderProps) {
  const nested = level === "nested";
  const side = nested ? menu : action;
  return (
    <div className={`pl-page-header pl-page-header--${level}`}>
      {nested && parent && (
        <a className="pl-page-header__back pl-t-control" href={parent.href} onClick={parent.onClick}>
          <ChevronLeftIcon />
          {parent.label}
        </a>
      )}
      <div className="pl-page-header__row">
        {titleEditor ?? (
          <>
            <h1
              ref={titleRef}
              tabIndex={-1}
              className={["pl-page-header__title", "pl-t-page-title", titleSubtle && "pl-page-header__title--subtle", nested && onTitleClick && "pl-page-header__title--click"].filter(Boolean).join(" ")}
              title={nested && typeof title === "string" ? title : undefined}
              {...(nested && onTitleClick && { onClick: onTitleClick })}
            >
              {title}
            </h1>
            {nested && titleAction}
          </>
        )}
        {side && <div className="pl-page-header__side">{side}</div>}
      </div>
      {nested && meta && <p className="pl-page-header__meta pl-t-label">{meta}</p>}
    </div>
  );
}
