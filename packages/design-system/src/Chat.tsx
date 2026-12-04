import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Button } from "./Button.js";
import { IconButton } from "./IconButton.js";
import { ArrowUpIcon, CheckIcon, CloseIcon, PanelCloseIcon, SparklesIcon } from "./icons.js";

export type ChatPanelProps = {
  /** The 48 px strip with one icon button; false is the 340 px panel. */
  collapsed: boolean;
  onCollapsedChange(collapsed: boolean): void;
  /** What the panel is doing, put on the region as `data-state` (new, idle, thinking, error). */
  state?: string;
  /** An answer arrived while the panel was collapsed: a dot on the strip. */
  unread?: boolean;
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
export function ChatPanel({ collapsed, onCollapsedChange, unread, sheet, state, children, footer }: ChatPanelProps) {
  const titleId = useId();
  // `morph` from the first collapse or expand on: the icon that appears grows in. A page load shows both icons at rest. (Derived state, React's documented pattern.)
  const [seen, setSeen] = useState(collapsed);
  const [morph, setMorph] = useState(false);
  if (seen !== collapsed) {
    setSeen(collapsed);
    setMorph(true);
  }
  if (sheet && collapsed) return null;
  return (
    <aside aria-labelledby={titleId} className="pl-chat" data-collapsed={collapsed ? "true" : "false"} data-sheet={sheet ? "true" : undefined} data-state={state}>
      {collapsed && (
        <div className="pl-chat__strip">
          <IconButton icon={<SparklesIcon morph={morph} />} aria-label="Open Ask AI" aria-expanded={false} onClick={() => onCollapsedChange(false)} />
          {unread && <span className="pl-chat__unread" role="img" aria-label="New answer" />}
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
        <div className="pl-chat__footer">{footer}</div>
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
export function ChatMessage({ from, enter, children }: { from: "user" | "assistant"; enter?: boolean; children: ReactNode }) {
  return (
    <div className={`pl-msg pl-msg--${from}${enter ? " pl-msg--enter" : ""}`}>
      <div className="pl-msg__text pl-t-body">{children}</div>
    </div>
  );
}

export type ChatStep = { label: string; done: boolean };

/** What the assistant did: a dot that pulses while a step runs, a check when it is done (the dot only fades under reduced motion). */
export function ChatSteps({ steps }: { steps: readonly ChatStep[] }) {
  return (
    <ul className="pl-steps pl-t-label">
      {steps.map((s) => (
        <li key={s.label} className="pl-step" data-done={s.done ? "true" : "false"}>
          {s.done ? <CheckIcon size={14} className="pl-icon pl-step__check" /> : <span className="pl-step__dot" aria-hidden="true" />}
          <span>{s.label}</span>
          <span className="pl-sr">{s.done ? ", done" : ", working"}</span>
        </li>
      ))}
    </ul>
  );
}

export type ChatChangeRow = { id: string; title: string; action: string; /** The widget's catalog component name; the redesigned row draws its icon from it. */ type?: string };

/** The summary of a turn: one row per widget changed, by title. Hovering a row (or focusing it) reports its widget so the canvas can show it in `peek`. */
// interim: waiting for the designer (focus peeks as hover does; Figma draws the pointer only)
export function ChatSummary({ rows, onHover }: { rows: readonly ChatChangeRow[]; onHover?: (id: string | undefined) => void }) {
  return (
    <ul className="pl-summary pl-t-caption" aria-label="Changes">
      {rows.map((r) => (
        <li key={r.id} className="pl-summary__row" tabIndex={0} onMouseEnter={() => onHover?.(r.id)} onMouseLeave={() => onHover?.(undefined)} onFocus={() => onHover?.(r.id)} onBlur={() => onHover?.(undefined)}>
          <span className="pl-summary__action">{r.action}</span>
          <span className="pl-summary__title">{r.title}</span>
        </li>
      ))}
    </ul>
  );
}

/** The answers a clarifying question offers: 2 or 3 buttons. */
export function ChatOptions({ options, onPick, disabled }: { options: readonly string[]; onPick(option: string): void; disabled?: boolean }) {
  return (
    <div className="pl-options" role="group" aria-label="Answers">
      {options.map((o) => (
        <Button key={o} size="s" disabled={disabled} onClick={() => onPick(o)}>
          {o}
        </Button>
      ))}
    </div>
  );
}

/** The selected widget, above the box: "Sales by category ×". The × clears it. */
export function ScopeChip({ title, onClear }: { title: string; onClear(): void }) {
  return (
    <div className="pl-chip pl-t-label">
      <span className="pl-chip__title" title={title}>{title}</span>
      <button type="button" className="pl-chip__clear" aria-label={`Clear selected widget ${title}`} onClick={onClear}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

const LINE_PX = 20;
export const MAX_LINES = 8;

/**
 * Why the send button cannot send now, as the tooltip's text, or `undefined` when it can. One place for every reason: no source chosen comes first, then an empty
 * message, then a running turn.
 */
export function sendDisabledReason({ empty, busy, noSource }: { empty: boolean; busy?: boolean; noSource?: boolean }): string | undefined {
  // copy pending #523 (the Designer's words for the no-source reason)
  if (noSource) return "Choose a source first";
  if (empty) return "Type a request";
  if (busy) return "Waiting for the answer";
  return undefined;
}

export type MessageBoxProps = {
  value: string;
  onChange(value: string): void;
  /** Enter, or the arrow button. Not called for an empty message. */
  onSend(): void;
  /** The accessible name of the box. */
  label: string;
  placeholder?: string;
  /** A turn is running: the arrow is off (`aria-disabled`, tooltip "Waiting for the answer"), the text stays editable. */
  busy?: boolean;
  /** No source is chosen: the box is read-only (a text already in it stays and stays reachable), `aria-disabled`, and the arrow is off with the reason. */
  noSource?: boolean;
  /** The first line under the field: "Source: <name>" (the name in `text-muted`). Not given while a source select is above the field. */
  source?: string;
  /** The second line under the field: who can read the messages. */
  caption?: ReactNode;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  maxLength?: number;
  describedBy?: string;
};

/** A labelled textarea, 72 px high when empty, that grows to 8 lines (160 px), then scrolls. Enter sends, Shift+Enter adds a line; an arrow button sits inside the field. */
export function MessageBox({ value, onChange, onSend, label, placeholder, busy, noSource, source, caption, textareaRef, maxLength, describedBy }: MessageBoxProps) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = textareaRef ?? own;
  const empty = value.trim() === "";
  const reason = sendDisabledReason({ empty, busy, noSource });
  // grow with the text up to MAX_LINES; the box is its own scroll beyond that
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_LINES * LINE_PX)}px`;
  }, [value, ref]);
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends; Shift+Enter is a new line; Enter that confirms an IME composition is neither
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!reason) onSend();
  };
  return (
    <div className="pl-msgbox">
      <div className="pl-msgbox__field">
        <textarea
          ref={ref}
          className="pl-msgbox__input pl-t-body"
          aria-label={label}
          aria-describedby={describedBy}
          placeholder={placeholder}
          rows={1}
          readOnly={noSource}
          aria-disabled={noSource ? true : undefined}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={keyDown}
        />
        <IconButton className="pl-msgbox__send" icon={<ArrowUpIcon />} aria-label="Send" aria-disabled={reason ? true : undefined} tooltip={reason} onClick={() => { if (!reason) onSend(); }} />
      </div>
      {(source || caption) && (
        <div className="pl-msgbox__lines pl-t-label">
          {source && (
            <p className="pl-msgbox__source">
              Source: <span className="pl-msgbox__source-name">{source}</span>
            </p>
          )}
          {caption && <p className="pl-msgbox__caption">{caption}</p>}
        </div>
      )}
    </div>
  );
}
