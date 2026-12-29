import type { AnchorHTMLAttributes, ComponentType, PointerEvent, ReactNode } from "react";
import { rimAngle } from "./rim.js";
import { DatabaseIcon, FileTextIcon, type IconProps } from "./icons.js";

export type SourceTypeEntry = { icon: ComponentType<IconProps>; label: string };

/**
 * The one place a source type gets its tile icon and its label. A new type is one entry (as `mysql`); the card takes the type, not an icon.
 * A type that is not here shows the database icon and its own name.
 */
export const SOURCE_TYPES: Record<string, SourceTypeEntry> = {
  csv: { icon: FileTextIcon, label: "CSV" },
  postgres: { icon: DatabaseIcon, label: "PostgreSQL" },
  mysql: { icon: DatabaseIcon, label: "MySQL" },
};

export const sourceTypeLabel = (type: string): string => SOURCE_TYPES[type]?.label ?? type;

export type SourceCardProps = {
  name: string;
  /** The source's type, a key of `SOURCE_TYPES`. */
  type: string;
  /** View data: the name is the link, stretched over the card. */
  href: string;
  /** The accessible name of the link, which contains the visible name ("View data of <name>"). Default: the name. */
  linkLabel?: string;
  onClick?: AnchorHTMLAttributes<HTMLAnchorElement>["onClick"];
  /** The two lines under the name, in `label` and `text-subtle`: "CSV · 3,808 rows · 15 columns · UAH" and "Uploaded 2 h ago · Used in 2 dashboards". */
  meta: readonly ReactNode[];
  /** The name as an input while it is renamed: takes the place of the link, and keeps the "⋯" visible. */
  renaming?: ReactNode;
  /** The "⋯" `Menu`, at the top right; a sibling of the link. */
  menu?: ReactNode;
  /** The Create dashboard button, at the bottom. */
  action?: ReactNode;
  /** A `Notice` under the meta (the connection's warning). */
  notice?: ReactNode;
  /** A source just added: a wash of `accent-wash` that fades over `slow` x 5 (held, then gone, with reduced motion). */
  isNew?: boolean;
};

/**
 * A source on the Sources page: `surface-default`, a 1 px `border-default`, `radius-widget`, `space-5` padding and `space-4` between the rows, at least 200 px high. The top row is the
 * 32 px type tile and the "⋯" at the right (shown on hover and on focus within the card, always where there is no hover); then the name in `title` and the meta lines; the action at
 * the bottom. A click anywhere on the card that is not a control follows the link. Hover: `border-strong`, `shadow-popover` and, with a mouse (not touch, a pen or reduced motion), the metallic rim round the whole card turning with the pointer (cards.css); the card never tilts or scales.
 */
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
  if (e.pointerType !== "mouse") return;
  const card = e.currentTarget;
  const r = card.getBoundingClientRect();
  if (!r.width || !r.height) return;
  card.style.setProperty("--pl-rim-angle", rimAngle(clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height)));
  card.classList.add("pl-scard--rimming");
};
const onPointerLeave = (e: PointerEvent<HTMLDivElement>) => e.currentTarget.classList.remove("pl-scard--rimming");

export function SourceCard({ name, type, href, linkLabel, onClick, meta, menu, renaming, action, notice, isNew = false }: SourceCardProps) {
  const Icon = SOURCE_TYPES[type]?.icon ?? DatabaseIcon;
  return (
    <div className={["pl-scard", isNew && "pl-scard--new", renaming && "pl-scard--renaming"].filter(Boolean).join(" ")} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave}>
      <div className="pl-scard__top">
        <div className="pl-scard__tile">
          <Icon />
        </div>
        {menu && <div className="pl-scard__menu">{menu}</div>}
      </div>
      <div className="pl-scard__text">
        {renaming ?? (
          <a className="pl-scard__link pl-t-title" href={href} onClick={onClick} aria-label={linkLabel} title={name}>
            {name}
          </a>
        )}
        {meta.map((line, i) => (
          <p key={i} className="pl-scard__meta pl-t-label">
            {line}
          </p>
        ))}
      </div>
      {notice}
      {action && <div className="pl-scard__action">{action}</div>}
    </div>
  );
}
