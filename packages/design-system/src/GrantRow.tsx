import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CloseIcon, KeyRoundIcon, UserIcon, UsersIcon } from "./icons.js";
import { IconButton } from "./IconButton.js";
import { LevelSelect, levelText, type Level } from "./LevelSelect.js";
import { Tooltip } from "./Tooltip.js";

export type GrantRowProps = {
  kind: "user" | "group" | "token";
  name: string;
  /** Under the name: why the grant gives less than it says, or what the principal is ("Group", "API token"). */
  caption?: string;
  variant: "owner" | "grant" | "self";
  /** The stored level; on a source there is one level and it is left out. */
  level?: Level;
  onLevel?: (level: Level) => void;
  onRevoke?: () => void;
  /** A change of this row is being sent: the select and the button are disabled. */
  busy?: boolean;
};

const ICONS = { user: UserIcon, group: UsersIcon, token: KeyRoundIcon };

/** One principal in the list of a `share` dialog: the kind's icon, the name and an optional caption, and by `variant` "Owner", the level select with "Remove", or the level as text. */
export function GrantRow({ kind, name, caption, variant, level, onLevel, onRevoke, busy = false }: GrantRowProps) {
  const Icon = ICONS[kind];
  const [within, setWithin] = useState(false);
  const label = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  const measure = () => {
    const el = label.current;
    if (el) setCut(el.scrollWidth > el.clientWidth);
  };
  useLayoutEffect(measure);
  useEffect(() => {
    const el = label.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [cut]);
  let end: ReactNode;
  if (variant === "owner") end = <span className="pl-grant-row__word pl-t-label">Owner</span>;
  else {
    // `self` shows the level as text and, as an API token does for a caller who may not change it, can still be removed
    const asText = variant === "self";
    end = (
      <>
        {asText && level && <span className="pl-grant-row__word pl-t-label">{levelText(level)}</span>}
        {!asText && level && onLevel && <LevelSelect label={`Level for ${name}`} value={level} onChange={onLevel} disabled={busy} />}
        {onRevoke && <IconButton aria-label={`Remove ${name}`} icon={<CloseIcon />} disabled={busy} onClick={onRevoke} />}
      </>
    );
  }
  return (
    <div role="listitem" className="pl-grant-row" onFocus={() => setWithin(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setWithin(false)}>
      <span className="pl-grant-row__icon" aria-hidden="true">
        <Icon />
      </span>
      <div className="pl-grant-row__text">
        <Tooltip text={cut ? name : ""} open={within && cut}>
          <span ref={label} className="pl-grant-row__name pl-t-body">
            {name}
          </span>
        </Tooltip>
        {caption && <span className="pl-grant-row__caption pl-t-label">{caption}</span>}
      </div>
      {end && <div className="pl-grant-row__end">{end}</div>}
    </div>
  );
}
