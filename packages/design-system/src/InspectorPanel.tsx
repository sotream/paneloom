import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { CloseIcon } from "./icons.js";
import { IconButton } from "./IconButton.js";

export type PanelMode = "push" | "overlay" | "sheet";
/** The id of the inspector panel: one is open at a time, and the header buttons that open it (Show query, Edit, the bell) name it with `aria-controls`. */
export const INSPECTOR_PANEL_ID = "pl-inspector";
export type InspectorPanelProps = {
  title: string;
  /** One quiet line under the title. */
  meta?: string;
  /** push and overlay: a complementary landmark. sheet: a modal dialog that traps focus. */
  mode: PanelMode;
  onClose(): void;
  /** Defaults to `Close <title>`. */
  closeLabel?: string;
  /** The panel's id. Default `INSPECTOR_PANEL_ID`. */
  id?: string;
  children: ReactNode;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** 400 px wide, full height. While its container is `inert` (the exit animation of the caller) it neither pulls focus back nor answers Esc. Esc anywhere on the page closes and discards nothing for the caller: a caller with unsaved input decides in `onClose`. Where focus goes after close is the caller's. */
export function InspectorPanel({ title, meta, mode, onClose, closeLabel, id = INSPECTOR_PANEL_ID, children }: InspectorPanelProps) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);
  const sheet = mode === "sheet";

  useEffect(() => {
    if (!sheet) return;
    const first = () => ref.current?.querySelector<HTMLElement>(FOCUSABLE);
    first()?.focus();
    // a modal keeps focus: when it lands outside (a click behind the sheet, a programmatic focus), pull it back.
    // A `Dialog` opened from the sheet is portalled outside it but is on top: it keeps its own focus.
    const pull = (e: FocusEvent) => {
      if (ref.current && !ref.current.closest("[inert]") && e.target instanceof Element && !ref.current.contains(e.target) && !e.target.closest(".pl-dialog__scrim")) first()?.focus();
    };
    document.addEventListener("focusin", pull);
    return () => document.removeEventListener("focusin", pull);
  }, [sheet]);

  // Esc closes from anywhere on the page, also while focus is still on the opener outside the panel; a dialog or a popup that has focus takes its own Esc
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || ref.current?.closest("[inert]")) return;
      const a = document.activeElement;
      // the sheet is a dialog itself; one opened inside the panel is another
      const own = a?.closest('[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]');
      if (own && own !== ref.current) return;
      close.current();
    };
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    if (!sheet || e.key !== "Tab") return;
    const f = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const first = f[0];
    const last = f[f.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const a11y = sheet ? ({ role: "dialog", "aria-modal": true } as const) : ({ role: "complementary" } as const);
  return (
    <aside {...a11y} id={id} aria-labelledby={titleId} ref={ref} className={`pl-inspector pl-inspector--${mode}`} onKeyDown={onKeyDown}>
      <header className="pl-inspector__header">
        <div className="pl-inspector__heading">
          <h2 id={titleId} className="pl-inspector__title pl-t-title">{title}</h2>
          {meta ? <p className="pl-inspector__meta pl-t-label">{meta}</p> : null}
        </div>
        <IconButton icon={<CloseIcon />} aria-label={closeLabel ?? `Close ${title}`} onClick={onClose} />
      </header>
      <div className="pl-inspector__body">{children}</div>
    </aside>
  );
}
