import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, ChatLog, ChatMessage, ChatOptions, ChatPanel, ChatSteps, ChatSummary, MessageBox, ScopeChip, SparklesIcon } from "@paneloom/design-system";
import { ApiError, isAbort } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { CHAT_CHANGED, CHAT_CHANGED_DETAIL, CHAT_FAILED, CHAT_LOAD_FAILED, CHAT_NEW_PROMPT, CHAT_REMOVE_FAILED, CHAT_UNDO_FAILED, REQUEST_VISIBLE, errorText, modelFailure, sourceErrors } from "../messages.js";
import type { ChatMessageView, Dashboard } from "../types.js";
import { Notice } from "../ui/index.js";
import { titleOf as canvasTitle } from "../canvas/index.js";
import { VIEWS_HINT, VIEWS_HINT_FROM, carried, removalApplied, removalRows, restoredLines, selectionLine, stepsOf, summaryRows, withoutWidgets } from "./model.js";

type Item = { key: string; m: ChatMessageView; fresh: boolean };
/** The turn in flight or failed: the person's message and the assistant's slot, which become stored messages (same keys) when the answer arrives. */
type Turn = { userKey: string; asKey: string; text: string; widgetId?: string; status: "thinking" } | { userKey: string; asKey: string; text: string; widgetId?: string; status: "error"; kind: "stale" | "failed"; message: string };

export interface AskAiProps {
  /** The stored dashboard; null on a draft (`#/dashboards/new`), which is stored by its first request (`onStore`). */
  record: { id: string; version: number; dashboard: Dashboard } | null;
  /** A draft's first request: stores the dashboard (the draft's title, its source) and resolves with it. */
  onStore?: () => Promise<{ id: string; version: number }>;
  /** The chosen source of a draft: a message needs one. */
  sourceId: string;
  editor: boolean;
  /** The selected widget, which limits a message to it. */
  scope?: { id: string; title: string } | undefined;
  onClearScope: () => void;
  /** Text put in the box (the sentence of "Change" on an assumption); a new `n` puts it again. */
  draft?: { text: string; n: number } | undefined;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Under 1024 px: a sheet opened by a button. */
  sheet: boolean;
  /** A turn stored a new version (`changed` lists the widgets it added or replaced), an undo or an applied removal replaced the dashboard. */
  onRecord: (r: { id: string; version: number; dashboard: Dashboard }, changed?: string[]) => void;
  /** The dashboard changed under the panel: load the current one; resolves with its version. */
  onReload: () => Promise<number | undefined>;
  /** The widget a hovered summary row stands for. */
  onHover: (id: string | undefined) => void;
  /** The panel is shown (the layouts of `dashboard-start-screen`); while it is not, the component stays mounted (it loads the conversation) and draws nothing. */
  visible: boolean;
  /** The conversation as the page needs it to choose a layout: whether it is loaded, how many messages it has, whether a turn is on screen (running or failed). */
  onConversation: (c: { id: string | undefined; settled: boolean; count: number; turn: boolean }) => void;
  /** The first request, sent from the start screen: a new `n` sends `text` at once (the panel opens, expanded or as a sheet, with the message and the running answer). */
  first?: { text: string; n: number } | undefined;
  /** The panel has taken `first`: the page forgets it. */
  onFirstTaken: () => void;
  /** The first request has an answer or failed. */
  onFirstDone: () => void;
}

export function AskAi(p: AskAiProps) {
  const { api, me } = useEnv();
  const admin = me?.role === "admin";
  const id = p.record?.id;
  const version = p.record?.version ?? 1;
  // the dashboard this panel's first request just stored has no conversation to load: its thread is the turns this panel adds, so a load cannot answer over them
  const stored = useRef<string | undefined>(undefined);
  const [chat, reloadChat] = useLoad((s) => (!id || stored.current === id ? Promise.resolve(undefined) : api.getChat(id, s)), [id]);
  const [messages, setMessages] = useState<Item[]>([]);
  const [turn, setTurn] = useState<Turn>();
  const [text, setText] = useState("");
  const [unread, setUnread] = useState(false);
  const [open, setOpen] = useState(false);
  const [undone, setUndone] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<string>();
  const [working, setWorking] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const seq = useRef(0);
  const live = useRef(true);
  // StrictMode mounts, unmounts and mounts again: the flag is set on every mount, not only once
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // the box holds what is typed, and on a draft the message is kept in the tab's memory for the next draft
  const typed = (t: string) => {
    setText(t);
    if (!id) carried.text = t;
  };

  // the stored conversation: a reload, or another person's turns, show the same thread
  useEffect(() => {
    if (chat.state === "ok" && chat.data) setMessages(chat.data.messages.map((m) => ({ key: m.id, m, fresh: false })));
  }, [chat]);
  useEffect(() => {
    if (id && stored.current === id) {
      stored.current = undefined;
      return;
    }
    setMessages([]);
    setTurn(undefined);
    setNote(undefined);
    setText("");
  }, [id]);

  const loaded = chat.state === "ok";
  const widgets = p.record?.dashboard.widgets ?? [];
  const hidden = p.sheet ? !open : p.collapsed;
  const hiddenNow = useRef(hidden);
  hiddenNow.current = hidden;
  const titleOf = (wid: string) => {
    const w = widgets.find((x) => x.id === wid);
    return w ? canvasTitle(w) : wid;
  };

  // what the page needs to choose its layout
  const settled = chat.state !== "loading";
  // the stored messages count from the load itself: `messages` is filled by an effect a render later, and a layout must not flash between the two
  const count = Math.max(chat.state === "ok" && chat.data ? chat.data.messages.length : 0, messages.length);
  useEffect(() => {
    p.onConversation({ id, settled, count, turn: turn !== undefined });
    // the callback is the page's setter
  }, [id, settled, count, turn !== undefined]);
  // the first request, from the start screen: the panel opens at once with the message and the running answer, and the box takes focus
  useEffect(() => {
    if (!p.first) return;
    if (p.sheet) setOpen(true);
    else if (p.collapsed) p.onCollapsedChange(false);
    const text = p.first.text;
    // taken exactly once: a remount of the panel (the sheet width is crossed) must not send it again
    p.onFirstTaken();
    void send(text, version, undefined, true);
    window.setTimeout(() => box.current?.focus(), 0);
    // only a new first request
  }, [p.first?.n]);
  // "Change" on an assumption: the sentence goes in the box, with the caret at its end
  useEffect(() => {
    if (!p.draft) return;
    setText(p.draft.text);
    if (p.sheet) setOpen(true);
    else if (p.collapsed) p.onCollapsedChange(false);
    const t = window.setTimeout(() => {
      const el = box.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }, 0);
    return () => window.clearTimeout(t);
    // only a new draft
  }, [p.draft?.n]);
  useEffect(() => {
    if (p.sheet && open) box.current?.focus();
  }, [p.sheet, open]);

  async function send(message: string, base: number, again?: Turn, first?: boolean) {
    if (turn?.status === "thinking" || (!id && !p.onStore)) return;
    const n = seq.current++;
    const t: Turn = { userKey: again?.userKey ?? `u${n}`, asKey: again?.asKey ?? `a${n}`, text: message, ...(again ? (again.widgetId ? { widgetId: again.widgetId } : {}) : p.scope ? { widgetId: p.scope.id } : {}), status: "thinking" };
    setTurn(t);
    setNote(undefined);
    // a sheet closes to show the canvas; the first request from the start screen keeps it open (the answer is in it)
    if (p.sheet && !first) setOpen(false);
    try {
      // a draft's first request stores the dashboard first; the message goes to the stored one
      let target = id ? { id, version: base } : undefined;
      if (!target) {
        // stored even if the person has left the draft meanwhile: the message still goes to it
        try {
          target = await p.onStore!();
        } catch (e) {
          // nothing was stored: the message returns to the box (unless something else was typed there meanwhile) and to the tab's memory
          if (live.current) setText((cur) => (cur.trim() === "" ? message : cur));
          if (carried.text.trim() === "") carried.text = message;
          throw e;
        }
        stored.current = target.id;
      }
      const r = await api.sendChat(target.id, { message, baseVersion: target.version, ...(t.widgetId ? { widgetId: t.widgetId } : {}) });
      // the first request is posted: the box drops the message, unless the person has typed something else since
      if (!id) setText((cur) => (cur.trim() === message ? "" : cur));
      if (!live.current) return;
      if (first) p.onFirstDone();
      if (r.status === "failed") {
        setTurn({ ...t, status: "error", kind: "failed", message: modelFailure[r.error.code] ?? CHAT_FAILED });
        return;
      }
      setMessages((ms) => [...ms, { key: t.userKey, m: r.user, fresh: true }, { key: t.asKey, m: r.assistant, fresh: true }]);
      setTurn(undefined);
      if (r.outcome === "changes" && r.dashboard) p.onRecord({ id: target.id, version: r.version, dashboard: r.dashboard }, r.assistant.detail?.changes?.map((c) => c.id) ?? []);
      if (hiddenNow.current) setUnread(true);
    } catch (e) {
      if (!live.current || isAbort(e)) return;
      if (first) p.onFirstDone();
      if (e instanceof ApiError && e.code === "version_changed") setTurn({ ...t, status: "error", kind: "stale", message: CHAT_CHANGED_DETAIL });
      else if (e instanceof ApiError && e.code === "widget_not_found") setTurn({ ...t, status: "error", kind: "failed", message: "That widget no longer exists." });
      else setTurn({ ...t, status: "error", kind: "failed", message: errorText(e, id ? {} : sourceErrors) });
    }
  }

  const submit = () => {
    const message = text.trim();
    // no send without a source (`sourceId` is required); a draft keeps its text until the store has answered
    if (!message || !p.editor || (!id && !p.sourceId)) return;
    // the box is cleared on send, as for any request; a failed store brings the text back
    setText("");
    if (!id) carried.text = "";
    void send(message, version);
  };

  async function sendAgain(t: Turn) {
    // the dashboard and the thread as they are now, then the same message on the new version
    const [v, h] = await Promise.all([p.onReload(), id ? api.getChat(id).catch(() => undefined) : undefined]);
    if (!live.current) return;
    if (h) setMessages(h.messages.map((m) => ({ key: m.id, m, fresh: false })));
    void send(t.text, v ?? version, t);
  }

  async function undo(m: ChatMessageView) {
    if (!id || m.version === undefined || working) return;
    setWorking(true);
    setNote(undefined);
    try {
      const r = await api.revert(id, m.version - 1);
      setUndone((s) => new Set(s).add(m.id));
      p.onRecord({ id: r.id, version: r.version, dashboard: r.dashboard });
    } catch {
      setNote(CHAT_UNDO_FAILED);
    }
    setWorking(false);
  }

  async function apply(ids: string[]) {
    if (!p.record || working) return;
    setWorking(true);
    setNote(undefined);
    try {
      const r = await api.saveDashboard(p.record.id, p.record.version, withoutWidgets(p.record.dashboard, ids));
      p.onRecord({ id: r.id, version: r.version, dashboard: r.dashboard });
    } catch (e) {
      setNote(e instanceof ApiError && e.status === 409 ? `${CHAT_CHANGED}. ${CHAT_REMOVE_FAILED}` : CHAT_REMOVE_FAILED);
    }
    setWorking(false);
  }

  const last = messages[messages.length - 1];
  const busy = (!!id && !loaded) || turn?.status === "thinking";

  function answer({ key, m, fresh }: Item): ReactNode {
    const lines = m.outcome === "changes" ? restoredLines(m, titleOf) : [];
    const canUndo = p.editor && m.outcome === "changes" && m.version === p.record?.version && !undone.has(m.id);
    const ids = m.detail?.widgets?.map((w) => w.id) ?? [];
    const looked = selectionLine(m.detail?.selection);
    return (
      <ChatMessage key={key} from="assistant" enter={fresh}>
        <span>{m.text}</span>
        {looked && (
          <p className="help chat-selection">
            {looked}
            {admin && m.detail!.selection!.total >= VIEWS_HINT_FROM && (
              <>
                {" "}{VIEWS_HINT}
              </>
            )}
          </p>
        )}
        {m.outcome === "changes" && (
          <>
            <ChatSteps steps={stepsOf(m)} />
            <ChatSummary rows={summaryRows(m, p.record?.dashboard)} onHover={p.onHover} />
            {lines.length > 0 && (
              <p className="help chat-restored">
                Pinned fields were put back:
                {lines.map((l) => (
                  <span key={l} className="chat-restored__line">{l}</span>
                ))}
              </p>
            )}
            {canUndo && <Button size="s" disabled={working} onClick={() => void undo(m)}>Undo</Button>}
            {undone.has(m.id) && <span className="help">Undone</span>}
          </>
        )}
        {m.outcome === "clarify" && last?.m.id === m.id && !turn && p.editor && <ChatOptions options={m.detail?.options ?? []} onPick={(o) => void send(o, version)} />}
        {m.outcome === "propose_remove" && (
          <>
            <ChatSummary rows={removalRows(m, p.record?.dashboard)} onHover={p.onHover} />
            {p.record && removalApplied(ids, p.record.dashboard) ? (
              <span className="help">Removed</span>
            ) : (
              p.editor && <Button size="s" variant="primary" disabled={working} onClick={() => void apply(ids)}>Apply</Button>
            )}
          </>
        )}
      </ChatMessage>
    );
  }

  const rows: ReactNode[] = messages.map((it) =>
    it.m.role === "user" ? (
      <ChatMessage key={it.key} from="user" enter={it.fresh}>
        {it.m.actor && !it.m.actor.you && it.m.actor.label && <span className="help chat-author">{it.m.actor.label}</span>}
        {it.m.text}
      </ChatMessage>
    ) : (
      answer(it)
    ),
  );
  if (turn) {
    rows.push(
      <ChatMessage key={turn.userKey} from="user" enter>
        {turn.text}
      </ChatMessage>,
      <ChatMessage key={turn.asKey} from="assistant" enter>
        {turn.status === "thinking" ? (
          <ChatSteps steps={stepsOf(undefined)} />
        ) : (
          <>
            <span role="alert">{turn.kind === "stale" ? CHAT_CHANGED : turn.message}</span>
            {turn.kind === "stale" && <span className="help">{turn.message}</span>}
            <Button size="s" onClick={() => (turn.kind === "stale" ? void sendAgain(turn) : void send(turn.text, version, turn))}>
              {turn.kind === "stale" ? "Send again" : "Retry"}
            </Button>
          </>
        )}
      </ChatMessage>,
    );
  }

  const state = turn ? turn.status : "idle";
  const placeholder = p.scope ? "Describe a change to this widget" : widgets.length === 0 ? CHAT_NEW_PROMPT : "Ask for a change";

  if (!p.visible) return null;
  return (
    <>
      {p.sheet && !open && (
        <Button className="chat-open" variant="primary" icon={<SparklesIcon />} aria-expanded={false} onClick={() => { setOpen(true); setUnread(false); }}>
          Ask AI
          {unread && <span className="pl-chat__unread chat-open__dot" role="img" aria-label="New answer" />}
        </Button>
      )}
      <ChatPanel
        state={state}
        collapsed={hidden}
        onCollapsedChange={(c) => {
          if (p.sheet) setOpen(!c);
          else p.onCollapsedChange(c);
          if (!c) setUnread(false);
        }}
        unread={unread}
        sheet={p.sheet}
        footer={
          p.editor ? (
            <>
              {note && <Notice tone="error">{note}</Notice>}
              {p.scope && <ScopeChip title={p.scope.title} onClear={p.onClearScope} />}
              <MessageBox label="Message to Ask AI" placeholder={placeholder} value={text} onChange={typed} onSend={submit} busy={busy} caption={REQUEST_VISIBLE} textareaRef={box} maxLength={2000} />
            </>
          ) : (
            <p className="help">You can view this conversation but can’t send messages.</p>
          )
        }
      >
        {chat.state === "error" && (
          <div className="chat-intro">
            <Notice tone="error">{CHAT_LOAD_FAILED}</Notice>
            <Button size="s" onClick={reloadChat}>Try again</Button>
          </div>
        )}
        <ChatLog scrollKey={`${messages.length}:${turn?.status ?? ""}`}>{rows}</ChatLog>
      </ChatPanel>
    </>
  );
}
