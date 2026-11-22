import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, ChatLog, ChatMessage, ChatOptions, ChatPanel, ChatSteps, ChatSummary, MessageBox, ScopeChip, SparklesIcon } from "@paneloom/design-system";
import { ApiError, isAbort } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { CHAT_CHANGED, CHAT_CHANGED_DETAIL, CHAT_DRAFT_SAVED, CHAT_FAILED, CHAT_LOAD_FAILED, CHAT_NEW_LINE, CHAT_NEW_PROMPT, CHAT_REMOVE_FAILED, CHAT_UNDO_FAILED, REQUEST_VISIBLE, errorText, modelFailure, sourceErrors } from "../messages.js";
import type { ChatMessageView, Dashboard, SourceView } from "../types.js";
import { Notice, SelectInput } from "../ui/index.js";
import { AddSource } from "../screens/Sources.js";
import { VIEWS_DOC, VIEWS_HINT, VIEWS_HINT_FROM, carried, removalApplied, restoredLines, selectionLine, stepsOf, summaryRows, withoutWidgets } from "./model.js";

type Item = { key: string; m: ChatMessageView; fresh: boolean };
/** The turn in flight or failed: the person's message and the assistant's slot, which become stored messages (same keys) when the answer arrives. */
type Turn = { userKey: string; asKey: string; text: string; widgetId?: string; status: "thinking" } | { userKey: string; asKey: string; text: string; widgetId?: string; status: "error"; kind: "stale" | "failed"; message: string };

export interface AskAiProps {
  /** The stored dashboard; null on a draft (`#/dashboards/new`), which is stored by its first request (`onStore`). */
  record: { id: string; version: number; dashboard: Dashboard } | null;
  /** The sources the picker lists, the remembered one first. */
  sources: SourceView[];
  /** The chosen source; "" while none is chosen (a draft): the box is then disabled. */
  sourceId: string;
  /** Present while the source may still be chosen (a draft, or an empty dashboard): the picker changes it. */
  onSource?: (id: string) => void;
  /** A draft's first request: stores the dashboard (the draft's title, its source) and resolves with it. */
  onStore?: () => Promise<{ id: string; version: number }>;
  /** With no source at all, an admin's Add source: the source it adds is chosen by the draft. */
  onAdded?: (s: SourceView) => void;
  /** The sources are loaded (an empty list means none, not "not yet"): only then does a draft say there is none. */
  sourcesLoaded: boolean;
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
    if (!id) setText(carried.text);
  }, [id]);

  const loaded = chat.state === "ok";
  const widgets = p.record?.dashboard.widgets ?? [];
  // a draft is always new (until its first request is on screen as a turn)
  const isNew = !turn && (!id || (loaded && messages.length === 0 && widgets.length === 0));
  // the picker stays on a draft whatever the last turn did (a failed store leaves the page a draft)
  const pickSource = (!id || isNew) && p.editor && !!p.onSource;
  const hidden = p.sheet ? !open : p.collapsed;
  const hiddenNow = useRef(hidden);
  hiddenNow.current = hidden;
  const titleOf = (wid: string) => {
    const w = widgets.find((x) => x.id === wid);
    return w && "title" in w.props && typeof w.props.title === "string" ? w.props.title : wid;
  };
  const source = p.sources.find((s) => s.id === p.sourceId);

  // a new dashboard puts the person in the box; a sheet opens for it
  useEffect(() => {
    if (!isNew || !p.editor) return;
    if (p.sheet) setOpen(true);
    else if (p.collapsed) p.onCollapsedChange(false);
    box.current?.focus();
    // once per new dashboard
  }, [isNew]);
  // a source chosen on a draft: the box is enabled now, and takes the caret
  useEffect(() => {
    if (!id && p.sourceId && p.editor) box.current?.focus();
  }, [p.sourceId]);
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

  const suggestionsOn = isNew && p.editor && !!p.sourceId;
  const [suggestions] = useLoad((s) => (suggestionsOn ? api.suggestions(p.sourceId, s).catch((e: unknown) => (isAbort(e) ? Promise.reject(e) : { suggestions: [] as string[] })) : Promise.resolve({ suggestions: [] as string[] })), [p.sourceId, suggestionsOn]);

  async function send(message: string, base: number, again?: Turn) {
    if (turn?.status === "thinking" || (!id && !p.onStore)) return;
    const n = seq.current++;
    const t: Turn = { userKey: again?.userKey ?? `u${n}`, asKey: again?.asKey ?? `a${n}`, text: message, ...(again ? (again.widgetId ? { widgetId: again.widgetId } : {}) : p.scope ? { widgetId: p.scope.id } : {}), status: "thinking" };
    setTurn(t);
    setNote(undefined);
    if (p.sheet) setOpen(false);
    try {
      // a draft's first request stores the dashboard first; the message goes to the stored one
      let target = id ? { id, version: base } : undefined;
      if (!target) {
        // stored even if the person has left the draft meanwhile: the message still goes to it
        target = await p.onStore!();
        stored.current = target.id;
        // the first send leaves the tab's memory at once: the message is stored with its dashboard (the answer follows; a failure shows in the chat with Retry)
        if (carried.text.trim() === message) carried.text = "";
      }
      const r = await api.sendChat(target.id, { message, baseVersion: target.version, ...(t.widgetId ? { widgetId: t.widgetId } : {}) });
      // the first request is posted: the box drops the message, unless the person has typed something else since
      if (!id) setText((cur) => (cur.trim() === message ? "" : cur));
      if (!live.current) return;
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
      if (e instanceof ApiError && e.code === "version_changed") setTurn({ ...t, status: "error", kind: "stale", message: CHAT_CHANGED_DETAIL });
      else if (e instanceof ApiError && e.code === "widget_not_found") setTurn({ ...t, status: "error", kind: "failed", message: "That widget no longer exists." });
      else setTurn({ ...t, status: "error", kind: "failed", message: errorText(e, id ? {} : sourceErrors) });
    }
  }

  const submit = () => {
    const message = text.trim();
    // no send without a source (`sourceId` is required); a draft keeps its text until the store has answered
    if (!message || !p.editor || (!id && !p.sourceId)) return;
    if (id) setText("");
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
                {" "}{VIEWS_HINT}{" "}
                <a href={VIEWS_DOC} target="_blank" rel="noreferrer">Read about views</a>
              </>
            )}
          </p>
        )}
        {m.outcome === "changes" && (
          <>
            <ChatSteps steps={stepsOf(m)} />
            <ChatSummary rows={summaryRows(m)} onHover={p.onHover} />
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
            <ChatSummary rows={(m.detail?.widgets ?? []).map((w) => ({ id: w.id, title: w.title, action: "Remove" }))} onHover={p.onHover} />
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

  const state = turn ? turn.status : isNew ? "new" : "idle";
  const placeholder = p.scope ? "Describe a change to this widget" : isNew ? CHAT_NEW_PROMPT : "Ask for a change";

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
              {pickSource &&
                (p.sources.length === 0 ? (
                  // nothing is said while the list is loading or failed (the page shows that)
                  !p.sourcesLoaded ? null : p.onAdded ? (
                    <AddSource keys={p.sources.map((s) => s.key)} onAdded={p.onAdded} />
                  ) : (
                    <p className="help">Ask an admin to connect a database or upload a CSV file.</p>
                  )
                ) : (
                  <SelectInput label="Data source" value={p.sourceId} disabled={!p.onSource || working} onChange={(e) => p.onSource?.(e.target.value)}>
                    {/* copy pending #523 (the picker's placeholder while none is chosen) */}
                    {!p.sourceId && <option value="" disabled>Choose a source</option>}
                    {p.sources.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </SelectInput>
                ))}
              {source && (
                <div className="pl-chip pl-t-label">
                  <span className="pl-sr">Data source: </span>
                  <span className="pl-chip__title" title={source.name}>{source.name}</span>
                </div>
              )}
              <MessageBox label="Message to Ask AI" placeholder={placeholder} value={text} onChange={typed} onSend={submit} busy={busy} noSource={!p.sourceId} caption={REQUEST_VISIBLE} textareaRef={box} maxLength={2000} />
            </>
          ) : (
            <p className="help">You can view this conversation but can’t send messages.</p>
          )
        }
      >
        {p.editor && (isNew || !id) && (
          <div className="chat-intro">
            <div className="chat-intro__text">
              {isNew && <h3 className="chat-intro__prompt pl-t-heading">{CHAT_NEW_PROMPT}</h3>}
              {isNew && <p className="chat-intro__line pl-t-body">{CHAT_NEW_LINE}</p>}
              {!id && <p className="chat-intro__line pl-t-body">{CHAT_DRAFT_SAVED}</p>}
            </div>
            {isNew && suggestions.state === "ok" && suggestions.data.suggestions.length > 0 && (
              <div className="chat-intro__suggestions" role="group" aria-label="Suggestions">
                {suggestions.data.suggestions.map((s) => (
                  <Button
                    key={s}
                    size="s"
                    onClick={() => {
                      typed(s);
                      box.current?.focus();
                    }}
                  >
                    {s}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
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
