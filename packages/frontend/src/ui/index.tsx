// Primitives. Screens import only from here and never style anything themselves; group 5 replaces this folder.
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  type AnchorHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { animates, Button as DsButton, type ButtonProps } from "@paneloom/design-system";

export { Menu, MenuDivider, MenuItem } from "@paneloom/design-system";

/** Set by the app once the person has navigated: the heading of a screen takes focus then, not on first load. */
export const NavigatedContext = createContext<{ current: boolean }>({ current: false });

export function Screen({
  title,
  children,
  actions,
  back,
  meta,
  titleEditor,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  /** A link back, above the title ("‹ Dashboards"). */
  back?: ReactNode;
  /** A row of facts under the title. */
  meta?: ReactNode;
  /** Takes the place of the heading while the title is being edited. */
  titleEditor?: ReactNode;
}) {
  const h = useRef<HTMLHeadingElement>(null);
  const navigated = useContext(NavigatedContext);
  useEffect(() => {
    if (navigated.current) h.current?.focus();
  }, [navigated]);
  return (
    <main id="main" tabIndex={-1} className="screen">
      {back && <p className="screen-back">{back}</p>}
      <div className="screen-head">
        {titleEditor ?? (
          <h1 ref={h} tabIndex={-1}>
            {title}
          </h1>
        )}
        {actions}
      </div>
      {meta && <p className="screen-meta">{meta}</p>}
      {children}
    </main>
  );
}

/** Frontend variant -> design-system variant. `danger` is the confirm button of a destructive dialog only; an inline control that opens a dialog is a menu item or a plain button. */
const VARIANT = { primary: "primary", secondary: "secondary", danger: "danger", link: "ghost" } as const;

export function Button({ variant = "secondary", ...p }: Omit<ButtonProps, "variant" | "size" | "icon"> & { variant?: keyof typeof VARIANT }) {
  return <DsButton {...p} variant={VARIANT[variant]} />;
}

/** A link that looks like a button, for navigation that leaves the app (the sign-in). The design-system Button is a native button only, so the anchor carries its class names. */
export function LinkButton({ variant = "primary", className, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: "primary" | "secondary" }) {
  return <a {...p} className={["pl-button", `pl-button--${variant}`, "pl-button--m", "pl-t-control", "btn-link-anchor", className].filter(Boolean).join(" ")} />;
}

interface FieldProps {
  label: string;
  help?: ReactNode;
  error?: string;
}

function useField<P extends FieldProps>(p: P) {
  const { label, help, error, ...rest } = p;
  const id = useId();
  const describedBy = [help ? `${id}-help` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  const extras = (
    <>
      {help && (
        <p id={`${id}-help`} className="help">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="field-error">
          {error}
        </p>
      )}
    </>
  );
  return { id, describedBy, extras, label, error, rest };
}

export function TextInput(p: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const f = useField(p);
  return (
    <div className="field">
      <label htmlFor={f.id}>{f.label}</label>
      <input id={f.id} aria-describedby={f.describedBy} aria-invalid={f.error ? true : undefined} {...f.rest} />
      {f.extras}
    </div>
  );
}

export function TextArea(p: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const f = useField(p);
  return (
    <div className="field">
      <label htmlFor={f.id}>{f.label}</label>
      <textarea id={f.id} aria-describedby={f.describedBy} aria-invalid={f.error ? true : undefined} {...f.rest} />
      {f.extras}
    </div>
  );
}

export function SelectInput(p: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const f = useField(p);
  return (
    <div className="field">
      <label htmlFor={f.id}>{f.label}</label>
      <select id={f.id} aria-describedby={f.describedBy} {...f.rest} />
      {f.extras}
    </div>
  );
}

export function Checkbox(p: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const f = useField(p);
  return (
    <div className="field field-check">
      <input id={f.id} type="checkbox" aria-describedby={f.describedBy} {...f.rest} />
      <label htmlFor={f.id}>{f.label}</label>
      {f.extras}
    </div>
  );
}

/** Inline message. Danger notices are `alert`, the others `status`; pass `role="none"` for static text. */
export function Notice({
  tone = "info",
  heading,
  role,
  children,
}: {
  tone?: "info" | "warn" | "danger" | "success";
  heading?: string;
  role?: "alert" | "status" | "none";
  children?: ReactNode;
}) {
  const r = role ?? (tone === "danger" ? "alert" : "status");
  return (
    <div className={`notice notice-${tone}`} role={r === "none" ? undefined : r}>
      {heading && <p className="notice-heading">{heading}</p>}
      {children}
    </div>
  );
}

export function Badge({ children, description }: { children: ReactNode; description?: string }) {
  const id = useId();
  return (
    <span className="badge" aria-describedby={description ? id : undefined}>
      {children}
      {description && (
        <span id={id} className="sr-only">
          {description}
        </span>
      )}
    </span>
  );
}

export function Skeleton({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="skeleton" aria-busy="true">
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function Table({
  caption,
  head,
  rows,
}: {
  caption?: string;
  head: ReactNode[];
  rows: ReactNode[][];
}) {
  return (
    <div className="table-wrap">
      <table>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Longest a leaving dialog is kept when `animationend` never comes (the fast duration is 120 ms). */
const LEAVE_FALLBACK_MS = 300;

/**
 * The exit of a dialog. The six call sites unmount `<Dialog>` themselves, so there is no component left to keep it mounted (`usePresence`
 * needs one): the unmounted element is cloned, marked closed (`.backdrop[data-state="closed"]` fades it out over fast, with the exit curve,
 * in ui.css), made inert and hidden from assistive technology, and removed when its animation ends. Nothing animates (no stylesheet, a test): no clone.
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

/**
 * Modal: focus goes to `[data-autofocus]` (else the first control), Tab stays inside, Escape closes, focus returns on close at once;
 * the dialog then fades out over the fast duration (see `leave`). `describedBy` is the id of the text that explains it.
 */
export function Dialog({
  title,
  role = "dialog",
  describedBy,
  onClose,
  children,
}: {
  title: string;
  role?: "dialog" | "alertdialog";
  describedBy?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const backdrop = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = box.current;
    (el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelector<HTMLElement>(FOCUSABLE) ?? el)?.focus();
    const outer = backdrop.current;
    return () => {
      before?.focus();
      if (outer) leave(outer);
    };
  }, []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close.current();
    } else if (e.key === "Tab" && box.current) {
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
  return (
    <div ref={backdrop} className="backdrop">
      <div ref={box} role={role} aria-modal="true" aria-labelledby={titleId} aria-describedby={describedBy} tabIndex={-1} className="dialog" onKeyDown={onKey}>
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Confirmation of a delete; focus starts on Cancel. `children` (a list) follow the text; both are what the dialog's description reads. */
export function ConfirmDelete({
  title,
  text,
  children,
  confirm = "Delete",
  busy,
  disabled,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  text?: ReactNode;
  children?: ReactNode;
  /** The label of the danger button. */
  confirm?: string;
  busy?: boolean;
  /** The confirm button cannot be used yet (something is still loading). */
  disabled?: boolean;
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const described = useId();
  return (
    <Dialog title={title} role="alertdialog" describedBy={described} onClose={onCancel}>
      <div id={described}>
        {text && <p>{text}</p>}
        {children}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="actions">
        <Button variant="danger" onClick={onConfirm} disabled={busy || disabled}>
          {confirm}
        </Button>
        <Button onClick={onCancel} data-autofocus>
          Cancel
        </Button>
      </div>
    </Dialog>
  );
}
