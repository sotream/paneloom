import { focusByScript } from "./scriptFocus.js";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject, type TextareaHTMLAttributes } from "react";
import { Button } from "./Button.js";
import { IconButton } from "./IconButton.js";
import { ArrowUpIcon, ChartBarIcon, ChartLineIcon, CircleAlertIcon, CloseIcon, FunnelIcon, HashIcon, LayoutGridIcon, LightbulbIcon, MergeIcon, PanelCloseIcon, RotateCcwIcon, SparklesIcon, Table2Icon, UndoIcon } from "./icons.js";

export type ChatPanelProps = {
  /** The 48 px strip with one icon button; false is the 340 px panel. */
  collapsed: boolean;
  onCollapsedChange(collapsed: boolean): void;
  /** What the panel is doing, put on the region as `data-state` (new, idle, thinking, error). */
  state?: string;
  /** An answer arrived while the panel was collapsed: a dot on the strip. */
  unread?: boolean;
  /** The AI is working: three dots on a small plate at the strip button's corner (the unread dot is one dot). */
  working?: boolean;
  /** The scope slot (a `ScopeChip`) above the footer's message box; shown only with `showScope`. */
  scope?: ReactNode;
  showScope?: boolean;
  /** Under 1024 px: a sheet over the page. Collapsed it renders nothing (a button elsewhere opens it) and its button says Close. */
  sheet?: boolean;
  /** The conversation (a `ChatLog`). */
  children: ReactNode;
  /** Under the conversation: the scope chip, the message box. */
  footer: ReactNode;
};

/**
 * The "Ask AI" panel: a `complementary` region named by its header. Expanded it is 340 px wide; collapsed, a 48 px strip. The width changes over `slow`, `standard`
 * (at once under reduced motion) and the content fades in over `base` (`fast` under reduced motion). Collapsed, the content is inert and hidden.
 */
export function ChatPanel({ collapsed, onCollapsedChange, unread, working, scope, showScope, sheet, state, children, footer }: ChatPanelProps) {
  const titleId = useId();
  // `morph` from the first collapse or expand on: the icon that appears grows in. A page load shows both icons at rest. (Derived state, React's documented pattern.)
  const [seen, setSeen] = useState(collapsed);
  const [morph, setMorph] = useState(false);
  if (seen !== collapsed) {
    setSeen(collapsed);
    setMorph(true);
  }
  // the pressed button is gone after a collapse or an open: its counterpart takes the focus
  const root = useRef<HTMLElement>(null);
  const was = useRef(collapsed);
  useEffect(() => {
    if (was.current === collapsed) return;
    was.current = collapsed;
    const a = document.activeElement;
    if (sheet || (a && a !== document.body && !root.current?.contains(a))) return;
    focusByScript(root.current?.querySelector<HTMLElement>(collapsed ? ".pl-chat__strip button" : ".pl-chat__header button"));
  }, [collapsed, sheet]);
  if (sheet && collapsed) return null;
  return (
    <aside
      ref={root}
      aria-labelledby={titleId}
      className="pl-chat"
      data-collapsed={collapsed ? "true" : "false"}
      data-sheet={sheet ? "true" : undefined}
      data-state={state}
      // Escape closes the sheet; a menu that took the key, or an open dialog, keeps it
      onKeyDown={(e) => {
        if (sheet && e.key === "Escape" && !e.defaultPrevented && !(e.target as HTMLElement).closest(".pl-dialog__scrim")) onCollapsedChange(true);
      }}
    >
      {collapsed && (
        <div className="pl-chat__strip">
          <IconButton icon={<SparklesIcon morph={morph} />} aria-label="Open Ask AI" aria-expanded={false} onClick={() => onCollapsedChange(false)} />
          {working ? <ChatWorkingMark /> : unread && <span className="pl-chat__unread" role="img" aria-label="New answer" />}
        </div>
      )}
      <div className="pl-chat__panel" inert={collapsed}>
        <header className="pl-chat__header">
          <h2 id={titleId} className="pl-t-title pl-chat__title">Ask AI</h2>
          <IconButton
            icon={sheet ? <CloseIcon /> : <PanelCloseIcon key={collapsed ? "collapsed" : "open"} morph={morph} />}
            aria-label={sheet ? "Close Ask AI" : "Collapse Ask AI"}
            aria-expanded={true}
            onClick={() => onCollapsedChange(true)}
          />
        </header>
        {children}
        <div className="pl-chat__footer">
          {showScope && scope}
          {footer}
        </div>
      </div>
    </aside>
  );
}

/** The conversation: a polite live log that scrolls to its end when `scrollKey` changes. */
export function ChatLog({ scrollKey, children }: { scrollKey: unknown; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [scrollKey]);
  return (
    <div ref={ref} role="log" aria-live="polite" aria-label="Conversation" className="pl-chat__log">
      {children}
    </div>
  );
}

/** One message. The person's sit on the right on `surface-sunken`; an answer is plain text with what it did under it. `enter` plays the fade and the 4 px rise (a message that was not there at load). */
export function ChatMessage({ from, enter, author, widget, children }: { from: "user" | "assistant"; enter?: boolean; author?: string; widget?: { title: string; type?: string }; children: ReactNode }) {
  return (
    <div className={`pl-msg pl-msg--${from}${enter ? " pl-msg--enter" : ""}`}>
      <div className="pl-msg__text pl-t-body">
        {(author || widget) && (
          <div className="pl-msg__caption pl-t-caption">
            {author && <span>{author}</span>}
            {author && widget && <span aria-hidden="true">·</span>}
            {widget && (
              <>
                <ChatTypeIcon type={widget.type} size={12} />
                <span className="pl-msg__widget">{widget.title}</span>
              </>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/**
 * The working indicator: three dots of 4 px in `accent-fill`, 2 px apart, that fade in turn (the way a messenger shows typing); still under reduced motion. Decorative.
 * One dot always means unread, so "working" is never one dot. Shared by the working line and by the collapsed panel's button.
 */
export function ChatWorkingDots() {
  return (
    <span className="pl-dots" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

/** The collapsed panel's "working" mark: the dots on a small `surface-default` plate (radius 5, padding 3), in the corner of the Ask AI button. */
export function ChatWorkingMark() {
  return (
    <span className="pl-chat__working" role="img" aria-label="Ask AI is working">
      <ChatWorkingDots />
    </span>
  );
}

/** "12 s" under a minute, then "1 min 5 s" (minutes and seconds, no hours, no leading zero). */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** The counter shows from this many seconds, the local-model line from this many. */
export const WORKING_COUNTER_FROM = 5;
export const WORKING_LOCAL_FROM = 10;

export type ChatWorkingProps = {
  /** The model runs locally (provider `ollama`): from 10 s a second line says answers can take a while. */
  local?: boolean;
};

/**
 * What the panel shows in the AI's place while a turn runs: the working dots and "Working on your request" (`label`, `text-muted`); from 5 s the counter "· 12 s" in
 * `text-subtle` (hidden from assistive technology, so the polite log does not read every tick); with `local`, from 10 s, the second line in `caption`. It counts from the
 * moment it mounts, so the caller mounts it when the turn starts.
 */
export function ChatWorking({ local }: ChatWorkingProps) {
  const [start] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(t);
  }, [start]);
  return (
    <div className="pl-working">
      <div className="pl-working__line pl-t-label">
        <ChatWorkingDots />
        <span className="pl-working__words">Working on your request</span>
        {seconds >= WORKING_COUNTER_FROM && <span className="pl-working__count" aria-hidden="true">· {formatElapsed(seconds)}</span>}
      </div>
      {local && seconds >= WORKING_LOCAL_FROM && <p className="pl-working__local pl-t-caption">Using a free local model, so answers can take a while.</p>}
    </div>
  );
}

export type ChatEndedProps = {
  /** `stopped`: the text in `text-muted`, no icon. `error`: the red `circle-alert` and the text in `text-default` (only the icon is red). */
  tone: "stopped" | "error";
  /** The message; it may hold a link ("Settings"). */
  children: ReactNode;
  /** Shows the Retry icon button (`rotate-ccw`, tooltip and name "Retry"). Absent where trying again cannot help. */
  onRetry?(): void;
  /** Beside Retry: the "Send again" Button of `version_changed`. */
  action?: ReactNode;
};

/** How a turn that did not end in an answer looks under the person's bubble: Stopped, or a failure. */
export function ChatEnded({ tone, children, onRetry, action }: ChatEndedProps) {
  return (
    <div className={`pl-ended pl-ended--${tone}`}>
      <p className="pl-ended__text pl-t-body" role={tone === "error" ? "alert" : undefined}>
        {tone === "error" && <CircleAlertIcon className="pl-icon pl-ended__icon" />}
        <span>{children}</span>
      </p>
      {(onRetry || action) && (
        <div className="pl-ended__actions">
          {onRetry && <IconButton icon={<RotateCcwIcon />} aria-label="Retry" onClick={onRetry} />}
          {action}
        </div>
      )}
    </div>
  );
}

export type ChatChangeRow = {
  id: string;
  title: string;
  /** The action word in lower case ("added", "changed", "removed"); a row of a proposal that is not applied has none. */
  action?: string;
  /** The widget's catalog component name, `Several` for a row that stands for more than one widget, or `ValueRule`; it draws the 16 px icon. A row with none keeps an empty slot. */
  type?: string;
  /** Low confidence: the assumption, a second line under the title (the same text as the widget's Hint). */
  assumption?: string;
  /** The widget is gone: the row keeps its icon and text and reacts to nothing. */
  inert?: boolean;
};

const TYPE_ICON: Record<string, (size: number) => ReactNode> = {
  KpiCard: (size) => <HashIcon size={size} />,
  LineChart: (size) => <ChartLineIcon size={size} />,
  BarChart: (size) => <ChartBarIcon size={size} />,
  DataTable: (size) => <Table2Icon size={size} />,
  Filter: (size) => <FunnelIcon size={size} />,
  Several: (size) => <LayoutGridIcon size={size} />,
  ValueRule: (size) => <MergeIcon size={size} />,
};

/** The icon of a widget's catalog component type (the one place of the map: change rows, the scope chip, a scoped message); nothing for an unknown type. */
export function ChatTypeIcon({ type, size = 16 }: { type: string | undefined; size?: number }) {
  return <>{type !== undefined && TYPE_ICON[type]?.(size)}</>;
}

/**
 * The change rows of an answer or a removal proposal: no border, 24 px high, the type icon (16, `icon-muted`), the title, the action word. Hover and focus report the widget (`onHover`)
 * so the canvas can show it in `peek`; a click or Enter reports it through `onActivate` (the canvas scrolls to it). An `inert` row reacts to none of it.
 */
export function ChatSummary({ rows, onHover, onActivate }: { rows: readonly ChatChangeRow[]; onHover?: (id: string | undefined) => void; onActivate?: (id: string) => void }) {
  return (
    <ul className="pl-summary" aria-label="Changes">
      {rows.map((r) =>
        r.inert ? (
          <li key={r.id} className="pl-summary__row" data-inert="true">
            <span className="pl-summary__body">
              <RowBody r={r} />
            </span>
          </li>
        ) : (
          <li key={r.id} className="pl-summary__row" data-row-id={r.id} onMouseEnter={() => onHover?.(r.id)} onMouseLeave={() => onHover?.(undefined)} onFocus={() => onHover?.(r.id)} onBlur={() => onHover?.(undefined)}>
            <button type="button" className="pl-summary__body" onClick={() => onActivate?.(r.id)}>
              <RowBody r={r} />
            </button>
          </li>
        ),
      )}
    </ul>
  );
}

function RowBody({ r }: { r: ChatChangeRow }) {
  return (
    <>
      <span className="pl-summary__icon"><ChatTypeIcon type={r.type} /></span>
      <span className="pl-summary__line">
        <span className="pl-summary__title pl-t-body">{r.title}</span>
        {r.action && <span className="pl-summary__action pl-t-label">{r.action}</span>}
      </span>
      {r.assumption && <span className="pl-summary__assumption pl-t-caption">{r.assumption}</span>}
    </>
  );
}

/** One of the notes under an answer ("Fixed an invalid answer before saving.", "Looked at 4 of 9 tables"): its own line, `caption`, `text-subtle`, no icon. */
export function ChatNote({ children }: { children: ReactNode }) {
  return <p className="pl-chat-note pl-t-caption">{children}</p>;
}

/**
 * The actions line under an answer's rows: "Version N" (a text button that opens the Version history), then Undo as a ghost icon button, or "Undone" in its place
 * (text, not a control). Without `onVersion` the version is plain text.
 */
export function ChatActions({ version, onVersion, onUndo, undoDisabled, undoTooltip, undone }: { version?: number; onVersion?: () => void; onUndo?: () => void; undoDisabled?: boolean; undoTooltip?: string; undone?: boolean }) {
  return (
    <div className="pl-actions pl-t-label">
      {version !== undefined && (onVersion ? <button type="button" className="pl-actions__version pl-t-label" onClick={onVersion}>Version {version}</button> : <span className="pl-actions__version">Version {version}</span>)}
      {undone && (
        <>
          {version !== undefined && <span aria-hidden="true"> · </span>}
          <span className="pl-actions__undone">Undone</span>
        </>
      )}
      {onUndo && !undone && <IconButton icon={<UndoIcon />} aria-label="Undo" {...(undoTooltip && { tooltip: undoTooltip })} aria-disabled={undoDisabled ?? false} onClick={() => { if (!undoDisabled) onUndo(); }} />}
    </div>
  );
}

/** One turn: the person's request and its answer, 10 px apart (24 px between turns is the log's gap). */
export function ChatTurn({ children }: { children: ReactNode }) {
  return <div className="pl-turn">{children}</div>;
}

/** The row of a removal proposal's one button ("Remove 2 widgets"), aligned to the right of the panel: the main action last, as in the app's dialogs. The options of a question stay on the left (`ChatOptions`). */
export function ChatRemoveRow({ children }: { children: ReactNode }) {
  return <div className="pl-remove-row">{children}</div>;
}

/** An answer that says which rows it covers: the answer, and under it the coverage (`note`, written by the app from counted facts). Full width; both lines wrap and are never cut. */
export function ChatOption({ label, note, onPick, disabled }: { label: string; note: string; onPick(): void; disabled?: boolean | undefined }) {
  return (
    <button type="button" className="pl-button pl-button--secondary pl-chat-option" disabled={disabled} onClick={onPick}>
      <span className="pl-t-control">{label}</span>{" "}
      <span className="pl-chat-option__note pl-t-label">{note}</span>
    </button>
  );
}

/** The answers a clarifying question offers: 2 or 3 buttons. With `notes` (one per option, in order) every answer is a `ChatOption`, one under the other. With `onMoreIdeas` a ghost "More ideas" (`lightbulb`) follows them: it types "/" in the field and opens the ideas menu. */
export function ChatOptions({ options, notes, onPick, disabled, onMoreIdeas }: { options: readonly string[]; notes?: readonly string[] | undefined; onPick(option: string): void; disabled?: boolean; onMoreIdeas?(): void }) {
  return (
    <div className="pl-options" role="group" aria-label="Answers">
      {notes && options.map((o, i) => <ChatOption key={o} label={o} note={notes[i] ?? ""} disabled={disabled} onPick={() => onPick(o)} />)}
      {!notes && options.map((o) => (
        <Button key={o} size="s" disabled={disabled} onClick={() => onPick(o)}>
          {o}
        </Button>
      ))}
      {onMoreIdeas && (
        <Button variant="ghost" size="s" icon={<LightbulbIcon />} disabled={disabled} onClick={onMoreIdeas}>
          More ideas
        </Button>
      )}
    </div>
  );
}

/** The row under the latest answer that holds the button that changes the source ("Change source", `children`). */
export function ChatSourceLine({ children }: { children?: ReactNode }) {
  return <div className="pl-source-line">{children}</div>;
}

/** The selected widget, above the box: "▤ Sales by category ×". The glyph and the title are one button (`onOpen`: the canvas scrolls to the widget); the × clears it. */
export function ScopeChip({ title, type, onOpen, onClear }: { title: string; type?: string; onOpen?: () => void; onClear(): void }) {
  const body = (
    <>
      <ChatTypeIcon type={type} />
      <span className="pl-chip__title" title={title}>{title}</span>
    </>
  );
  return (
    <div className="pl-chip pl-t-label">
      {onOpen ? (
        <button type="button" className="pl-chip__open" aria-label={`Show ${title} on the dashboard`} onClick={onOpen}>
          {body}
        </button>
      ) : (
        <span className="pl-chip__open">{body}</span>
      )}
      <button type="button" className="pl-chip__clear" aria-label={`Clear selected widget ${title}`} onClick={onClear}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

const LINE_PX = 20;
export const MAX_LINES = 8;

/**
 * Why the send button cannot send now, as the tooltip's text, or `undefined` when it can. One place for every reason: an empty message comes first, then a conversation that is still
 * loading (`busy`), then an ideas menu with rows (Enter picks there, so a click must not send "/rev"). A running turn is not a reason: the button is Stop then.
 */
export function sendDisabledReason({ empty, busy, ideasOpen }: { empty: boolean; busy?: boolean; ideasOpen?: boolean }): string | undefined {
  if (empty) return "Type a request";
  if (busy) return "Waiting for the answer";
  if (ideasOpen) return "Pick an idea";
  return undefined;
}

export type MessageBoxProps = {
  value: string;
  onChange(value: string): void;
  /** Enter, or the arrow button. Not called for an empty message. */
  onSend(): void;
  /** The accessible name of the box. */
  label: string;
  /** The id of an element that names the box (a heading); it takes the place of `label` as the accessible name. */
  labelledBy?: string;
  placeholder?: string;
  /** The conversation is still loading (not a turn): the arrow looks as for an empty box (`aria-disabled`, tooltip "Waiting for the answer"), the text stays editable. */
  busy?: boolean;
  /** A turn is running: the send button is Stop, whether or not the field holds text; Enter does nothing. The text stays editable. */
  running?: boolean;
  /** Stop was pressed (only while `running`). */
  onStop?(): void;
  /** The first dashboard is being saved (only while `running`): Stop is `aria-disabled` with the tooltip "Saving the dashboard" and ignores clicks. */
  saving?: boolean;
  /** Drawn inside the field at its bottom left, beside the arrow (the source trigger of the start screen). */
  leading?: ReactNode;
  /** The line under the field: who can read the messages. Absent on the start screen. */
  caption?: ReactNode;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  maxLength?: number;
  describedBy?: string;
  /** The ideas menu shows rows (the caller owns it): the field gets `aria-autocomplete`, `aria-controls` (`listboxId`), `aria-haspopup="listbox"` and `aria-activedescendant` (`activeId`), and the send button is inactive with the tooltip "Pick an idea". Absent otherwise. */
  ideasOpen?: boolean;
  activeId?: string | undefined;
  listboxId?: string;
  /** The ghost "Ideas" `IconButton` (`lightbulb`) at the bottom left, after `leading`; it should type "/" in the field and open the menu. Absent: no button. */
  onIdeas?(): void;
  /** The ideas menu (an `IdeasMenu`), rendered inside the field so it shares its stacking context; it anchors on `fieldRef`. */
  ideasMenu?: ReactNode;
  fieldRef?: RefObject<HTMLDivElement | null>;
  /** More attributes and handlers of the textarea (the caller's key, selection and input handlers); its `onKeyDown` runs first, and a prevented key is not Enter's. */
  textareaProps?: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "className" | "rows" | "maxLength" | "ref">;
};

/** A labelled textarea, 72 px high when empty, that grows to 8 lines (160 px), then scrolls. Enter sends, Shift+Enter adds a line; an arrow button sits inside the field. */
export function MessageBox({ value, onChange, onSend, label, labelledBy, placeholder, busy, running, onStop, saving, leading, caption, textareaRef, maxLength, describedBy, ideasOpen, activeId, listboxId, onIdeas, ideasMenu, fieldRef, textareaProps }: MessageBoxProps) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = textareaRef ?? own;
  const empty = value.trim() === "";
  const reason = sendDisabledReason({ empty, busy, ideasOpen });
  const hasLeading = Boolean(leading) || onIdeas !== undefined;
  // grow with the text up to MAX_LINES; the box is its own scroll beyond that
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    // an empty box is as high as its CSS says: a measurement taken while the panel is still narrow would stick
    if (!el.value) return;
    el.style.height = `${Math.min(el.scrollHeight, MAX_LINES * LINE_PX)}px`;
  }, [value, ref]);
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    textareaProps?.onKeyDown?.(e);
    if (e.defaultPrevented) return;
    // Enter sends; Shift+Enter is a new line; Enter that confirms an IME composition is neither
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!reason && !running) onSend();
  };
  return (
    <div className="pl-msgbox">
      <div ref={fieldRef} className={`pl-msgbox__field${hasLeading ? " pl-msgbox__field--leading" : ""}`}>
        <textarea
          {...textareaProps}
          ref={ref}
          className="pl-msgbox__input pl-t-body"
          aria-label={labelledBy ? undefined : label}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          placeholder={placeholder}
          rows={1}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={keyDown}
          {...(ideasOpen && { "aria-autocomplete": "list" as const, "aria-controls": listboxId, "aria-haspopup": "listbox" as const, "aria-activedescendant": activeId })}
        />
        {ideasMenu}
        {hasLeading && (
          <div className="pl-msgbox__leading">
            {leading}
            {onIdeas && (
              // a press must not take focus from the field: the caret stays where the "/" goes
              <IconButton className="pl-msgbox__ideas" icon={<LightbulbIcon />} aria-label="Ideas" tooltip="Ideas  /" onMouseDown={(e) => e.preventDefault()} onClick={onIdeas} />
            )}
          </div>
        )}
        {running ? (
          <IconButton className="pl-msgbox__send pl-msgbox__send--stop" icon={<span className="pl-stop-square" aria-hidden="true" />} aria-label="Stop" aria-disabled={saving ? true : undefined} {...(saving && { tooltip: "Saving the dashboard" })} onClick={() => { if (!saving) onStop?.(); }} />
        ) : (
          <IconButton className="pl-msgbox__send" icon={<ArrowUpIcon />} aria-label="Send" aria-disabled={reason ? true : undefined} tooltip={reason} onMouseDown={(e) => { if (ideasOpen) e.preventDefault(); }} onClick={() => { if (!reason) onSend(); }} />
        )}
      </div>
      {caption && (
        <div className="pl-msgbox__lines pl-t-label">
          <p className="pl-msgbox__caption">{caption}</p>
        </div>
      )}
    </div>
  );
}
