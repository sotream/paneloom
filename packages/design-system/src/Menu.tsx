import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDownIcon, EllipsisIcon } from "./icons.js";
import { usePresence } from "./presence.js";
import { Tooltip } from "./Tooltip.js";

const Close = createContext<() => void>(() => {});

export type MenuProps = {
  /** The accessible name of the button, for example "Dashboard actions". */
  label: string;
  /** `icon` is a 28 px icon button with "⋯" (a tooltip says `label`); `text` is a ghost button that shows `text` and a chevron; `avatar` is the account control: `text` (one letter) in a 24 px circle and a chevron; `button` is a secondary `m` button with `icon` before `text` and a chevron after it, as a `Button` with `trailingIcon` (a page action that opens a list: "Add source"). */
  trigger?: "icon" | "text" | "avatar" | "button";
  /** With `trigger="text"`: what the button shows (a name). With `avatar`: the initial. With `button`: its label. */
  text?: ReactNode;
  /** With `trigger="button"`: a 16 px icon before the label. */
  icon?: ReactNode;
  /** With `trigger="text"` or `"avatar"`: a tooltip for the button (the full name when `text` is cut). */
  tooltip?: string;
  /** Which edge of the button the menu lines up with. Default `end`. */
  align?: "start" | "end";
  /** Content above the items that is not an action (a name, a role). It is outside the `menu` role, so it is not a menu item. */
  header?: ReactNode;
  /** `MenuItem`, `MenuDivider`. */
  children: ReactNode;
  className?: string;
  /** Start open (for a story or a test); the first item takes focus. */
  defaultOpen?: boolean;
  /** Called each time the menu opens (to start reading what an item's dialog will show). */
  onOpen?: () => void;
};

/** The browser has the Popover API (a test DOM has not: there the menu stays in the page). */
const hasPopover = () => typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";

const items = (menu: HTMLElement | null) => [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [])];

/**
 * A menu button (WAI-ARIA menu button pattern). The button opens on Enter, Space or ArrowDown (focus on the first item) and on ArrowUp
 * (the last); in the menu the arrow keys move and wrap, Home and End go to the ends, a letter goes to the next item that starts with it,
 * Escape closes and gives focus back to the button, Tab and a click outside close. Choosing an item closes the menu unless the item says otherwise.
 */
export function Menu({ label, trigger = "icon", text, icon, tooltip, align = "end", header, children, className, defaultOpen = false, onOpen }: MenuProps) {
  const uid = useId();
  const [open, setOpen] = useState(defaultOpen);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const first = useRef<"first" | "last">("first");
  const presence = usePresence<HTMLDivElement>(open);

  const show = (at: "first" | "last") => {
    first.current = at;
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  // The open menu is in the browser's top layer (Popover API), so nothing of the page can cover or cut it. The top layer ignores the page's
  // positioning: it is placed `position: fixed` from the trigger's box (below by space-1, above when it does not fit) and follows scroll and resize.
  // Where the API is missing (a test DOM) the menu stays in the page, placed by menu.css.
  useLayoutEffect(() => {
    const el = presence.ref.current;
    if (!presence.mounted || !el || typeof el.showPopover !== "function") return;
    try {
      if (!el.matches(":popover-open")) el.showPopover();
    } catch {
      // the top layer refused: the menu stays in the page, placed by menu.css
      el.removeAttribute("popover");
      return;
    }
    const place = () => {
      // the trigger's own box: the root may be stretched by its parent (a flex row), which would put the menu far from the button
      const t = button.current?.getBoundingClientRect();
      if (!t) return;
      const gap = 4; // space-1
      el.style.maxHeight = ""; // measure it whole
      const { offsetWidth: w, offsetHeight: h } = el;
      const room = { below: window.innerHeight - t.bottom - gap, above: t.top - gap };
      const above = h > room.below && room.above > room.below; // above when it does not fit below and there is more room there
      const space = Math.max(0, above ? room.above : room.below);
      // fits neither side: take the larger one and scroll
      el.style.maxHeight = h > space ? `${space}px` : "";
      el.style.overflowY = h > space ? "auto" : "";
      const shown = Math.min(h, space);
      el.style.position = "fixed";
      el.style.margin = "0";
      el.style.right = "auto";
      el.style.bottom = "auto";
      el.style.top = `${above ? t.top - gap - shown : t.bottom + gap}px`;
      // inside the viewport, whichever edge it lines up with
      const left = align === "end" ? t.right - w : t.left;
      el.style.left = `${Math.max(0, Math.min(left, window.innerWidth - w))}px`;
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [presence.mounted, presence.ref, align]);

  const opened = useRef(onOpen);
  opened.current = onOpen;
  useEffect(() => {
    if (open) opened.current?.();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const list = items(menu.current);
    (first.current === "last" ? list[list.length - 1] : list[0])?.focus();
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  function onButtonKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown") show("first");
    else if (e.key === "ArrowUp") show("last");
    else return;
    e.preventDefault();
  }

  function onMenuKey(e: KeyboardEvent) {
    const list = items(menu.current);
    const i = list.indexOf(document.activeElement as HTMLElement);
    const k = e.key;
    let to: HTMLElement | undefined;
    if (k === "ArrowDown") to = list[(i + 1) % list.length];
    else if (k === "ArrowUp") to = list[(i - 1 + list.length) % list.length];
    else if (k === "Home") to = list[0];
    else if (k === "End") to = list[list.length - 1];
    else if (k === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    } else if (k === "Tab") {
      setOpen(false);
      return;
    } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const n = list.length;
      for (let d = 1; d <= n; d++) {
        const c = list[(i + d) % n];
        if (c?.textContent?.trim().toLowerCase().startsWith(k.toLowerCase())) {
          to = c;
          break;
        }
      }
      if (!to) return;
    } else return;
    e.preventDefault();
    to?.focus();
  }

  const common = {
    ref: button,
    type: "button" as const,
    "aria-haspopup": "menu" as const,
    "aria-expanded": open,
    "aria-controls": open ? `${uid}-menu` : undefined,
    onClick: () => (open ? close(false) : show("first")),
    onKeyDown: onButtonKey,
  };

  return (
    <div className={["pl-menu", className].filter(Boolean).join(" ")} ref={root}>
      {trigger === "icon" ? (
        <Tooltip text={label}>
          <button {...common} aria-label={label} className="pl-icon-button pl-menu__button">
            <EllipsisIcon />
          </button>
        </Tooltip>
      ) : trigger === "button" ? (
        <button {...common} className="pl-button pl-button--secondary pl-button--m pl-t-control pl-menu__button">
          {icon}
          {text}
          <ChevronDownIcon />
        </button>
      ) : trigger === "avatar" ? (
        <Tooltip text={tooltip ?? ""}>
          <button {...common} aria-label={label} className="pl-account pl-menu__button">
            <span className="pl-account__avatar pl-t-control" aria-hidden="true">
              {text}
            </span>
            <ChevronDownIcon />
          </button>
        </Tooltip>
      ) : (
        <Tooltip text={tooltip ?? ""}>
          <button {...common} className="pl-button pl-button--ghost pl-button--m pl-t-control pl-menu__button pl-menu__button--text">
            <span className="pl-menu__text">{text}</span>
            <ChevronDownIcon />
          </button>
        </Tooltip>
      )}
      {presence.mounted && (
        <div ref={presence.ref} {...(hasPopover() && { popover: "manual" })} data-state={presence.state} onAnimationEnd={presence.onAnimationEnd} className={`pl-menu__popover pl-menu__popover--${align}`}>
          {header && <div className="pl-menu__header pl-t-label">{header}</div>}
          <div ref={menu} id={`${uid}-menu`} role="menu" aria-label={label} className="pl-menu__list" onKeyDown={onMenuKey}>
            <Close.Provider value={() => close(true)}>{children}</Close.Provider>
          </div>
        </div>
      )}
    </div>
  );
}

type ItemBase = {
  /** A 16 px icon before the label, or after it (at the right end of the row) in the `danger` tone. */
  icon?: ReactNode;
  /** A 16 px icon before the label in every tone, in `icon-muted` (`status-error` in the `danger` tone): for a menu where each item is a type (Add source). Off by default; `icon` is unchanged. */
  leadingIcon?: ReactNode;
  /** `danger`: the label and the icon take the error colour (Delete). */
  tone?: "default" | "danger";
  /** Keep the menu open after the choice (an item that says "Copied" for a moment). */
  keepOpen?: boolean;
  children: ReactNode;
};
export type MenuItemProps = ItemBase &
  (({ href?: undefined; onSelect?: () => void } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "onClick" | "role">) | ({ href: string; onSelect?: () => void } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children" | "onClick" | "role">));

/** One action of a `Menu`: a button, or a link when `href` is given. Focus is moved by the menu with the arrow keys, so it is out of the tab order. */
export function MenuItem({ icon, leadingIcon, tone = "default", keepOpen, onSelect, children, className, ...rest }: MenuItemProps) {
  const close = useContext(Close);
  const cls = ["pl-menu-item", "pl-t-control", tone === "danger" && "pl-menu-item--danger", className].filter(Boolean).join(" ");
  const pick = () => {
    onSelect?.();
    if (!keepOpen) close();
  };
  const inner = (
    <>
      {leadingIcon && (
        <span className="pl-menu-item__lead" aria-hidden="true">
          {leadingIcon}
        </span>
      )}
      {tone !== "danger" && icon}
      <span className="pl-menu-item__label">{children}</span>
      {tone === "danger" && icon}
    </>
  );
  if ("href" in rest && rest.href !== undefined) {
    return (
      <a {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} role="menuitem" tabIndex={-1} className={cls} onClick={pick}>
        {inner}
      </a>
    );
  }
  const { disabled, ...btn } = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button {...btn} type="button" role="menuitem" tabIndex={-1} aria-disabled={disabled || undefined} className={cls} onClick={disabled ? undefined : pick}>
      {inner}
    </button>
  );
}

/** A 1 px line between two groups of items, with `space-1` above and below. */
export function MenuDivider() {
  return <div role="separator" className="pl-menu-divider" />;
}
