// Primitives. Screens import only from here and never style anything themselves; group 5 replaces this folder.
import {
  Children,
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  isValidElement,
  type AnchorHTMLAttributes,
  type ComponentPropsWithRef,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Button as DsButton,
  Dialog,
  DialogBody,
  DialogFooter,
  FileDrop,
  FormField,
  Notice,
  PageHeader,
  Tabs,
  type TabsProps,
  PasswordField,
  SearchableSelect,
  TextField,
  type ButtonProps,
  type FieldControlProps,
  type FileDropProps,
  type PasswordFieldProps,
  type SearchableSelectProps,
  type SelectOption,
  type TextFieldProps,
} from "@paneloom/design-system";

export {
  Combobox,
  ComboboxMenu,
  ComboboxOption,
  CopyButton,
  Dialog,
  DialogBody,
  DialogFooter,
  GrantRow,
  LevelSelect,
  Menu,
  MenuDivider,
  MenuItem,
  MenuMessage,
  MenuSection,
  Notice,
  RadioOption,
  TokenValue,
  type Level,
} from "@paneloom/design-system";

/** Set by the app once the person has navigated: the heading of a screen takes focus then, not on first load. */
export const NavigatedContext = createContext<{ current: boolean }>({ current: false });

/**
 * A page: the page header of the design system, then the content. `title` is the `h1` (it takes focus after a navigation). At the top level `actions` is the one page action at the right
 * of the title; with `back` ("‹ Dashboards") the header is the nested one: the link, the title with the `menu` ("⋯") at its right, and the `meta` row. `width` is the page frame:
 * `page` is the 1200 px page of the list pages Monitoring, Settings and the source page (from the inset line, `space-7` above); `wide` is the frame of Dashboards and Sources, the same
 * padding with no maximum width (the card grid fills the window); `canvas` keeps the 1400 px of the dashboard page and puts `space-6` around it;
 * without it the screen keeps its old width (Settings, View data).
 */
export function Screen({
  title,
  children,
  actions,
  back,
  meta,
  menu,
  titleEditor,
  titleAction,
  onTitleClick,
  titleSubtle,
  nested,
  titleRef,
  width,
  list,
  tabs,
  toolbar,
}: {
  title: string;
  children: ReactNode;
  /** Top level: the one page action, at the right of the title. */
  actions?: ReactNode;
  /** The link to the parent page: makes the header the nested one. */
  back?: { label: string; href: string };
  /** The row under the title of a nested header. */
  meta?: ReactNode;
  /** The "⋯" `Menu` of a nested header; not drawn without it. */
  menu?: ReactNode;
  /** Takes the place of the heading while the title is being edited. */
  titleEditor?: ReactNode;
  /** The pencil button, `space-2` after the title (nested header). */
  titleAction?: ReactNode;
  /** A click on the title (nested header): opens the same field as the pencil. */
  onTitleClick?: () => void;
  /** The title is a placeholder: `text-subtle`. */
  titleSubtle?: boolean;
  /** The nested header with no link back (a draft). */
  nested?: boolean;
  /** The heading ref, for a page whose heading is its own (a draft's visually hidden `h1` beside the title field): the navigation focus goes to it. */
  titleRef?: RefObject<HTMLHeadingElement | null>;
  width?: "page" | "wide" | "canvas";
  /** A list page (app-navigation "List page layout"): the `h1` is visually hidden and no header is drawn; the page's action is in `toolbar` or in the empty state. */
  list?: boolean;
  /** The tab bar of a list page with sub-pages, directly under the top bar; `children` are the selected tab's panel. */
  tabs?: Omit<TabsProps, "children">;
  /** The items of the toolbar row, the first row of the content, from the inset line in the order action, search and filters, count, Sort: drawn only when there is an item. */
  toolbar?: ReactNode;
}) {
  const own = useRef<HTMLHeadingElement>(null);
  const h = titleRef ?? own;
  const navigated = useContext(NavigatedContext);
  useEffect(() => {
    if (navigated.current) h.current?.focus();
  }, [navigated]);
  const bar = toolbar ? <div className="screen-toolbar">{toolbar}</div> : null;
  const body = (
    <>
      {bar}
      {children}
    </>
  );
  const cls = ["screen", width && `screen--${width}`, list && "screen--list", tabs && "screen--tabbed"].filter(Boolean).join(" ");
  return (
    <main id="main" tabIndex={-1} className={cls}>
      {list ? (
        <h1 ref={h} tabIndex={-1} className="pl-sr">
          {title}
        </h1>
      ) : (
        <PageHeader
          level={back || nested ? "nested" : "top"}
          title={title}
          titleRef={h}
          action={actions}
          parent={back}
          menu={menu}
          meta={meta}
          titleEditor={titleEditor}
          titleAction={titleAction}
          onTitleClick={onTitleClick}
          titleSubtle={titleSubtle}
        />
      )}
      {tabs ? <Tabs page {...tabs}>{body}</Tabs> : body}
    </main>
  );
}

/** After a dialog that the toolbar row's action opened is done: focus goes back to that action (the button that opened it may be gone, as the empty state's is once the list has a token). A list that is empty now has no toolbar row: the action is the empty state's. */
export const focusToolbarAction = () => setTimeout(() => document.querySelector<HTMLElement>(".screen-toolbar .pl-button, .pl-empty__actions .pl-button")?.focus());

/** A count of the toolbar row ("3 reports"): `label`, `text-muted`. */
export function Count({ children }: { children: ReactNode }) {
  return <p className="screen-count pl-t-label">{children}</p>;
}

/** Frontend variant -> design-system variant. `danger` is the confirm button of a destructive dialog only; an inline control that opens a dialog is a menu item or a plain button. */
const VARIANT = { primary: "primary", secondary: "secondary", danger: "danger", link: "ghost" } as const;

/** `link` is a ghost button, so it requires `icon` like the design-system ghost. */
type FrontButtonProps = Omit<ButtonProps, "variant" | "icon"> & ({ variant: "link"; icon: ReactNode } | { variant?: Exclude<keyof typeof VARIANT, "link">; icon?: ReactNode });

export function Button(props: FrontButtonProps) {
  const { variant, ...p } = props;
  // A link is a ghost button: the design-system type requires its icon, which the frontend union already requires.
  if (variant === "link") return <DsButton {...p} variant="ghost" icon={props.icon} />;
  return <DsButton {...p} variant={VARIANT[variant ?? "secondary"]} />;
}

/** A link that looks like a button, for navigation that leaves the app (the sign-in). The design-system Button is a native button only, so the anchor carries its class names. */
export function LinkButton({ variant = "primary", size = "m", icon, className, children, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: "primary" | "secondary"; size?: "l" | "m" | "s"; icon?: ReactNode }) {
  return (
    <a {...p} className={["pl-button", `pl-button--${variant}`, `pl-button--${size}`, "pl-t-control", "btn-link-anchor", className].filter(Boolean).join(" ")}>
      {icon}
      {children}
    </a>
  );
}

/** What every field wrapper takes besides the native attributes of its control (see `FormField` of the design system). */
interface FieldProps {
  label: string;
  /** The hint under the control; the error replaces it. */
  help?: ReactNode;
  /** The error line: what is wrong and how to fix it. Empty or missing is no error. */
  error?: string;
  /** Must be filled in: `aria-required`, no asterisk. */
  required?: boolean;
  /** May stay empty: " (optional)" in the label. A field that always has a value (a select) gets neither. */
  optional?: boolean;
}

/** The part of a native attribute list that `FormField` decides (`id` can still be given: it is the control's id). */
type Own = "state" | "aria-describedby" | "aria-invalid" | "aria-required";

/** What `FormField` gives a native control: the wiring, without `state` (the error look comes from `aria-invalid`). */
const aria = ({ id, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required }: FieldControlProps) => ({ id, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required });

export function TextInput({ label, help, error, required, optional, id, ...rest }: FieldProps & Omit<TextFieldProps, Own>) {
  return (
    <FormField label={label} help={help} error={error} required={required} optional={optional} id={id}>
      {(c) => <TextField {...rest} {...c} />}
    </FormField>
  );
}

/** A secret: masked, with the eye button. `autoComplete` has no default (`off` for a connection URL or an access token); `noun` is the word in "Show password". */
export function PasswordInput({ label, help, error, required, optional, id, ...rest }: FieldProps & Omit<PasswordFieldProps, Own>) {
  return (
    <FormField label={label} help={help} error={error} required={required} optional={optional} id={id}>
      {(c) => <PasswordField {...rest} {...c} />}
    </FormField>
  );
}

/** A native textarea that looks like `TextInput` (`pl-field-native`); the design system has none yet. */
export function TextArea({ label, help, error, required, optional, id, className, ...rest }: FieldProps & Omit<ComponentPropsWithRef<"textarea">, Own>) {
  return (
    <FormField label={label} help={help} error={error} required={required} optional={optional} id={id}>
      {(c) => <textarea {...rest} {...aria(c)} className={["pl-field-native", "pl-t-control", className].filter(Boolean).join(" ")} />}
    </FormField>
  );
}

type PlainOption = { value: string; label: string; disabled?: boolean };
/** The `<option>` children of a select as options: the `value`, the text and `disabled`. */
const optionsFrom = (children: ReactNode): PlainOption[] =>
  Children.toArray(children).flatMap((c) =>
    isValidElement<{ value?: unknown; disabled?: boolean; children?: ReactNode }>(c)
      ? [{ value: String(c.props.value ?? Children.toArray(c.props.children).join("")), label: Children.toArray(c.props.children).join(""), ...(c.props.disabled && { disabled: true }) }]
      : [],
  );

type PlainProps = { label: string; value: string; onChange: (value: string) => void; children: ReactNode; id?: string | undefined; name?: string | undefined; disabled?: boolean; className?: string | undefined; "aria-describedby"?: string | undefined; "aria-invalid"?: boolean | "true" | undefined; "aria-required"?: boolean | "true" | undefined };
/**
 * A select with no search: the design system's `SearchableSelect` with `search={false}`, the plain menu (SelectMenu `plain`), so it follows the theme and looks like
 * the searchable ones. The options are `<option>` children; `onChange` gets the value. There is no native select in the app.
 */
export function PlainSelect({ label, value, onChange, children, ...rest }: PlainProps) {
  return <SearchableSelect search={false} label={label} options={optionsFrom(children)} value={value} onChange={onChange} {...rest} />;
}

/** The read-only state of a select (form-components "The read-only select"): a focusable, `readonly` text input in the field style, no chevron and no list. */
const optionText = (children: ReactNode, value: unknown): string | undefined => {
  for (const c of Children.toArray(children)) {
    if (isValidElement<{ value?: unknown; children?: ReactNode }>(c) && String(c.props.value ?? "") === String(value ?? "")) return Children.toArray(c.props.children).join("");
  }
  return undefined;
};

type NativeProps = FieldProps & { id?: string; value?: string; onChange?: (value: string) => void; children?: ReactNode; disabled?: boolean; name?: string; className?: string; searchable?: false; readOnly?: boolean; readOnlyText?: string };
/** `searchable`: one value from a long list, with a search field (`SearchableSelect`); `onChange` gets the value, `options` replace the `option` children. */
type SearchableProps<O extends SelectOption = SelectOption> = FieldProps &
  Omit<SearchableSelectProps<O>, "label" | "aria-describedby" | "aria-invalid"> & { searchable: true; readOnly?: boolean; readOnlyText?: string };

/**
 * A select in a `FormField`. By default the plain menu (`PlainSelect`, no search). With `searchable` it is the design system's `SearchableSelect`
 * (form-components "The searchable select"). With `readOnly` either shows `readOnlyText` (or the chosen option's text) in a read-only input.
 */
export function SelectInput<O extends SelectOption = SelectOption>(props: NativeProps | SearchableProps<O>) {
  if (props.searchable) return <SearchableInput {...props} />;
  const { label, help, error, required, optional, id, className, readOnly, readOnlyText, searchable, name, onChange, children, ...rest } = props;
  void searchable;
  return (
    <FormField label={label} help={help} error={error} required={required} optional={optional} id={id}>
      {(c) =>
        readOnly ? (
          <input type="text" readOnly value={readOnlyText ?? optionText(children, rest.value) ?? ""} {...aria(c)} className={["pl-field-native", "pl-field-native--readonly", "pl-t-control", className].filter(Boolean).join(" ")} />
        ) : (
          <PlainSelect label={label} {...(name !== undefined && { name })} value={rest.value ?? ""} onChange={onChange ?? (() => {})} id={c.id} aria-describedby={c["aria-describedby"]} aria-invalid={c["aria-invalid"]} aria-required={c["aria-required"]} {...(rest.disabled && { disabled: true })} {...(className && { className })}>{children}</PlainSelect>
        )
      }
    </FormField>
  );
}

function SearchableInput<O extends SelectOption>({ label, help, error, required, optional, id, readOnly, readOnlyText, searchable, ...rest }: SearchableProps<O>) {
  void searchable;
  return (
    <FormField label={label} help={help} error={error} required={required} optional={optional} id={id}>
      {(c) => {
        if (readOnly) {
          const chosen = rest.options.find((o) => o.value === rest.value);
          const text = readOnlyText ?? (chosen ? (rest.valueText ?? ((o: O) => o.label))(chosen) : "");
          return <input type="text" readOnly value={text} {...aria(c)} className="pl-field-native pl-field-native--readonly pl-t-control" />;
        }
        return <SearchableSelect {...rest} label={label} id={c.id} aria-describedby={c["aria-describedby"]} aria-invalid={c["aria-invalid"]} aria-required={c["aria-required"]} />;
      }}
    </FormField>
  );
}

/** The drop zone for one file; the screen judges what `onFiles` gives it and shows the message as `error`. The zone's group is named by the field's label. */
export function FileInput({ label, help, error, required, optional, ...rest }: FieldProps & Omit<FileDropProps, Own | "id">) {
  return (
    <FormField label={label} help={help} required={required} optional={optional}>
      {(c) => <FileDrop {...rest} {...c} error={error} />}
    </FormField>
  );
}

/** A setting that takes effect when it is toggled (a value saved with a form's button is a `Checkbox`): `label`, `help` and every native checkbox attribute. */
export { Switch } from "@paneloom/design-system";

/** The checkbox row, for a value that is saved with a form's button or read on its own (the source overview). It keeps its own markup. */
type CheckProps = { label: string; help?: ReactNode; error?: string };

function useField<P extends CheckProps>(p: P) {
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

export function Checkbox(p: CheckProps & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const f = useField(p);
  return (
    <div className="field field-check">
      <input id={f.id} type="checkbox" aria-describedby={f.describedBy} {...f.rest} />
      <label htmlFor={f.id}>{f.label}</label>
      {f.extras}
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
  body,
  widths,
  fill,
  wide,
  minWidth,
}: {
  caption?: string;
  head: ReactNode[];
  rows?: ReactNode[][];
  /** The rows as ready `tr` elements (a design-system row), in place of `rows`. */
  body?: ReactNode;
  /** The width of each column in px (`pageColumnWidths`); give the same to the tables that line up. Without it the table sizes itself. */
  widths?: number[];
  /** The index of the one column that takes the spare width (in a frame wider than the table: at least 560 px); with none the spare is shared by all columns. */
  fill?: number;
  /** The frame grows to the width of its page (View data: 1200 px) and not only to the 960 px of the other page tables. */
  wide?: boolean;
  /** With it the table is as wide as `widths` but gives way in a narrower frame, down to this many px (its fill column shrinks). */
  minWidth?: number;
}) {
  const total = widths?.reduce((a, b) => a + b, 0);
  return (
    <div className={wide ? "table-wrap pl-table-frame pl-table-frame--wide" : "table-wrap pl-table-frame"}>
      <table
        className={widths ? "page-table" : undefined}
        style={widths && total !== undefined ? { width: total, ...(minWidth !== undefined && { maxWidth: "100%", minWidth }) } : undefined}
      >
        {widths && (
          <colgroup>
            {widths.map((w, i) => (
              <col key={i} style={i === fill ? undefined : { width: w }} />
            ))}
          </colgroup>
        )}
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
          {body ??
            rows?.map((r, i) => (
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

/** The name of what a dialog deletes or revokes, in bold (`strong`, `body-strong`). */
export function Name({ children }: { children: ReactNode }) {
  return <strong>{children}</strong>;
}

/**
 * Confirmation of a delete or a revoke, a `danger` dialog: Cancel first (it has focus) and the danger button last. `text` is the paragraph that explains it and `children`
 * (a list, more sentences) follow it; both are what the dialog's description reads. `error` and `warning` are `Notice`s above the footer, outside the description.
 */
export function ConfirmDelete({
  title,
  text,
  children,
  confirm = "Delete",
  busy,
  disabled,
  error,
  warning,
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
  warning?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const described = useId();
  return (
    <Dialog type="danger" title={title} describedBy={described} onClose={onCancel}>
      <DialogBody>
        <div id={described} className="dialog-text">
          {text && <p>{text}</p>}
          {children}
        </div>
        {warning && <Notice tone="warning">{warning}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
      </DialogBody>
      <DialogFooter>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy || disabled}>
          {confirm}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
