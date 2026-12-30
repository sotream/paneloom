import { focusByScript } from "./scriptFocus.js";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { CopyButton } from "./CopyButton.js";
import { CloseIcon } from "./icons.js";
import { IconButton } from "./IconButton.js";
import { animates } from "./presence.js";

export type DialogType = "confirm" | "danger" | "connect" | "upload" | "token" | "list" | "share" | "report" | "webhook" | "webhook-secret" | "currency" | "rows";

type Common = {
  /** The name of the dialog: an `h2` in the `title` text style, and the dialog's accessible name. */
  title: string;
  /** The id of the text that explains the dialog (`confirm`, `danger` and `token` give it). */
  describedBy?: string;
  children: ReactNode;
};

/**
 * `type` decides the role, what closes the dialog and where focus starts, and nothing else about the shell.
 * `onClose` is required for every type but `token` and `webhook-secret`, which only their own button closes (so they do not accept one).
 */
export type DialogProps =
  | (Common & {
      type: "confirm";
      onClose: () => void;
      /** `confirm` is an `alertdialog`; pass `dialog` for one that asks nothing (Version history: no footer, the Close button takes focus). */
      role?: "dialog";
      dirty?: never;
    })
  | (Common & { type: "danger"; onClose: () => void; role?: never; dirty?: never })
  /** `list` (Version history): 480 wide, `role="dialog"`, no footer, focus on Close; Escape and the scrim close it. Its `DialogBody` is at most 372 px high and scrolls. */
  | (Common & { type: "list"; onClose: () => void; role?: never; dirty?: never })
  /** `rows` (Show rows of a finding): 1040 wide for a table that scrolls sideways; Escape and the scrim close it. */
  | (Common & { type: "rows"; onClose: () => void; role?: never; dirty?: never })
  /** `share` (Share, source access): 480 wide, `role="dialog"`, focus on the checked mode radio; Escape and the scrim close it. Every change is sent when it is made, so there is no `dirty` and no Cancel. */
  | (Common & { type: "share"; onClose: () => void; role?: never; dirty?: never })
  | (Common & {
      /** `report` is 480 wide with a `DialogBody` that scrolls between the header and the footer; `webhook` and `currency` are 440 (`currency`: focus on the `data-autofocus` trigger). */
      type: "connect" | "upload" | "report" | "webhook" | "currency";
      onClose: () => void;
      /** The form holds a typed value or a chosen file: a click on the scrim then does nothing (Escape, Close and Cancel still close). */
      dirty?: boolean;
      role?: never;
    })
  | (Common & { type: "token" | "webhook-secret"; onClose?: never; role?: never; dirty?: never });

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
const OPEN = ".pl-dialog__scrim:not([data-state='closed'])";

/** Longest a leaving dialog is kept when `animationend` never comes (the fast duration is 120 ms). */
const LEAVE_FALLBACK_MS = 300;

/**
 * The exit of a dialog. The callers unmount `<Dialog>` themselves, so there is no component left to keep it mounted (`usePresence`
 * needs one): the unmounted element is cloned, marked closed (`.pl-dialog__scrim[data-state="closed"]` fades it out over fast, with the exit curve,
 * in dialog.css), made inert and hidden from assistive technology, and removed when its animation ends. Nothing animates (no stylesheet, a test): no clone.
 */
function leave(el: HTMLElement) {
  if (el.isConnected) return; // a development remount, not a close
  const ghost = el.cloneNode(true) as HTMLElement;
  const fields = (root: HTMLElement) => [...root.querySelectorAll<HTMLInputElement>("input:not([type=file]), textarea, select")];
  const live = fields(el);
  fields(ghost).forEach((f, i) => {
    f.value = live[i]?.value ?? "";
    f.checked = live[i]?.checked ?? false;
  });
  ghost.setAttribute("data-state", "closed");
  ghost.setAttribute("aria-hidden", "true");
  ghost.setAttribute("inert", "");
  document.body.appendChild(ghost);
  if (!animates(ghost)) return ghost.remove();
  const done = (e?: Event) => {
    if (!e || e.target === ghost) ghost.remove();
  };
  ghost.addEventListener("animationend", done);
  ghost.addEventListener("animationcancel", done);
  setTimeout(() => done(), LEAVE_FALLBACK_MS);
}

/** Where focus starts: an element with `data-autofocus`, else the rule of the type (see the table in the `dialog-notice` spec). */
function initialFocus(box: HTMLElement, type: DialogType): HTMLElement {
  const first = (selector: string) => box.querySelector<HTMLElement>(selector);
  const header = first(".pl-dialog__header");
  // the first field: not a link in a Notice, not an unchosen option of a radiogroup (`tabindex="-1"`)
  const field = () => [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].find((el) => !header?.contains(el) && !el.closest(".pl-notice") && el.getAttribute("tabindex") !== "-1");
  const byType =
    type === "confirm" || type === "danger"
      ? (first(".pl-dialog__footer button") ?? first(".pl-dialog__close"))
      : type === "token" || type === "webhook-secret"
        ? (first(".pl-token .pl-copy button") ?? first(".pl-dialog__footer .pl-button--primary"))
        : type === "list"
          ? first(".pl-dialog__close")
          : type === "share"
            ? (first(".pl-dialog__body input[type=radio]:checked") ?? box)
            : field();
  return first("[data-autofocus]") ?? byType ?? field() ?? first(FOCUSABLE) ?? box;
}

/**
 * A modal over the scrim for a decision or a short form. Focus starts by the type, Tab stays inside, Escape closes from anywhere on the page (the topmost dialog only,
 * unless something inside took the key), a click on the scrim closes where the type allows it, focus returns to the opener at once on close, and the dialog then fades
 * out over the fast duration (see `leave`).
 */
export function Dialog({ type, title, describedBy, onClose, dirty = false, role, children }: DialogProps) {
  const scrim = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const latest = useRef({ onClose, dirty });
  latest.current = { onClose, dirty };
  const pressed = useRef<EventTarget | null>(null);
  const closable = type !== "token" && type !== "webhook-secret";
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    if (box.current) focusByScript(initialFocus(box.current, type));
    const outer = scrim.current;
    return () => {
      focusByScript(before);
      if (outer) leave(outer);
    };
    // the type of a mounted dialog does not change
  }, []);
  // Escape closes from anywhere on the page while the dialog is open, not only with focus inside (a failed submit or a click on the scrim can leave it on the page).
  // One handler, so nothing is handled twice; an overlay inside that took the key (a menu: preventDefault) keeps it; the topmost of stacked dialogs closes first.
  useEffect(() => {
    if (!closable) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const open = document.querySelectorAll(OPEN);
      if (open[open.length - 1] === scrim.current) latest.current.onClose?.();
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [closable]);
  // A button that is disabled while its request runs would drop focus to the page, where Escape reaches what is behind the dialog:
  // the box holds focus meanwhile and gives it back (a refused request leaves the dialog open).
  const held = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = box.current;
    const a = document.activeElement as HTMLElement | null;
    if (!el) return;
    if (a && a !== el && el.contains(a) && a.matches(":disabled")) {
      held.current = a;
      el.focus();
    } else if (held.current && !held.current.matches(":disabled")) {
      if (a === el) focusByScript(held.current);
      held.current = null;
    }
  });
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === "Tab" && box.current) {
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  // a confirmation and a danger dialog close on the scrim; a form only while nothing was typed or chosen; a token or a secret never
  const form = type === "connect" || type === "upload" || type === "report" || type === "webhook" || type === "currency";
  const closesOnScrim = () => type === "confirm" || type === "danger" || type === "list" || type === "share" || type === "rows" || (form && !latest.current.dirty);
  return (
    <div
      ref={scrim}
      className="pl-dialog__scrim"
      onMouseDown={(e) => {
        pressed.current = e.target;
      }}
      onClick={(e) => {
        // a click is a press and a release both on the scrim: a drag that ends there does not close
        if (closesOnScrim() && e.target === scrim.current && pressed.current === e.target) latest.current.onClose?.();
      }}
    >
      <div
        ref={box}
        role={role ?? (type === "confirm" || type === "danger" ? "alertdialog" : "dialog")}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={type === "connect" || type === "upload" || type === "report" || type === "list" || type === "share" ? "pl-dialog pl-dialog--wide" : "pl-dialog"}
        data-type={type}
        onKeyDown={onKey}
      >
        <div className="pl-dialog__header">
          <h2 id={titleId} className="pl-dialog__title pl-t-title">
            {title}
          </h2>
          {closable && <IconButton className="pl-dialog__close" aria-label="Close" icon={<CloseIcon />} onClick={onClose} />}
        </div>
        {children}
      </div>
    </div>
  );
}

export type DialogFooterProps = {
  /** At the left end, with the free space between it and the buttons (a ghost "Test connection"). Only `connect` has one. */
  start?: ReactNode;
  /** Cancel (`secondary`) first, then the main action last (`primary`, or `danger` for a danger dialog). `token` has the primary button only. */
  children: ReactNode;
};

/** The buttons of a dialog, right-aligned, in the order the designer set: the one place that order is decided. */
export function DialogFooter({ start, children }: DialogFooterProps) {
  return (
    <div className="pl-dialog__footer">
      {start && <div className="pl-dialog__start">{start}</div>}
      {children}
    </div>
  );
}

export type TokenValueProps = {
  /** The value that is shown once. It is in the DOM once, as the text of the row, and in no attribute. */
  value: string;
  /** A `Copy` button at the right of the row; it takes the dialog's initial focus. */
  copyable?: boolean;
  /** A line under the row ("Role: editor · expires in 90 days"). */
  meta?: ReactNode;
};

/** A read-only value on one line, cut with an ellipsis, not a field and not masked. The whole value is only on the clipboard. */
export function TokenValue({ value, copyable = false, meta }: TokenValueProps) {
  return (
    <div className="pl-token">
      <div className="pl-token__row">
        <code className="pl-token__value pl-t-code">{value}</code>
        {copyable && <CopyButton label="Copy" size="sm" getText={() => value} />}
      </div>
      {meta && <p className="pl-token__meta pl-t-label">{meta}</p>}
    </div>
  );
}

export type DialogBodyProps = { children: ReactNode };

/**
 * What lies between a dialog's header and its footer: a column at the box's gap that scrolls when the window is short. It sets `data-overflow="true"`
 * while its content is taller than the room it has, which draws the line above the footer. Without `ResizeObserver` it never sets it.
 */
export function DialogBody({ children }: DialogBodyProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  // a scrolling body with nothing focusable inside (a list whose buttons are all disabled) takes a tab stop, so the keyboard can scroll it
  const [stop, setStop] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const read = () => {
      const over = el.scrollHeight > el.clientHeight + 1;
      setOverflow(over);
      setStop(over && !el.querySelector(FOCUSABLE));
    };
    const observer = new ResizeObserver(read);
    // every child is watched, and a child that comes or goes (an error Notice, a list that loads) is watched from then on and measured again
    const watch = () => {
      observer.disconnect();
      observer.observe(el);
      for (const child of el.children) observer.observe(child);
    };
    watch();
    read();
    const mutations = typeof MutationObserver === "undefined" ? undefined : new MutationObserver(() => (watch(), read()));
    mutations?.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    return () => (observer.disconnect(), mutations?.disconnect());
  }, []);
  return (
    <div ref={ref} className="pl-dialog__body" {...(overflow && { "data-overflow": "true" })} {...(stop && { tabIndex: 0 })}>
      {children}
    </div>
  );
}
