import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button, ChatActions, ChatRemoveRow, FindingActions, FindingCard, RowFindingCard, FindingLine, FindingSummary, ChatEnded, ChatLog, ChatMessage, ChatNote, ChatOptions, ChatPanel, ChatSourceLine, ChatSummary, ChatTurn, ChatWorking, ChatWorkingMark, MessageBox, ScopeChip, SparklesIcon } from "@paneloom/design-system";
import { ApiError, nameTakenMessage, isAbort } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { useValueRules } from "../value-rules.js";
import { singularNoun, tableNoun } from "@paneloom/catalog/describe-query";
import { FindingRowsDialog, rowCardText, rowCardTitle } from "./row-finding.js";
import { layoutOf, nameError, type FindingBlock, type FindingButton } from "./findings.js";
import { useIdeasMenu } from "./ideas-menu.js";
import { SourceTrigger } from "./source-picker.js";
import { CHAT_CHANGED, CHAT_LOAD_FAILED, CHAT_PICK_FAILED, CHAT_PLACEHOLDER, CHAT_PLACEHOLDER_NEW, CHAT_REMOVE_FAILED, CHAT_STALE, CHAT_STOPPED, CHAT_UNDO_FAILED, CHAT_WAIT_UNDO, REMOTE_ASK_ADMIN, REQUEST_VISIBLE, coverageText, errorText, readFailures, serverTokenName, sourceErrors, roomLine } from "../messages.js";
import type { ChatMessageView, Dashboard, FindingDetailView, RowFindingDetailView, SourceView } from "../types.js";
import { Notice } from "../ui/index.js";
import { titleOf as canvasTitle } from "../canvas/index.js";
import { VIEWS_HINT, VIEWS_HINT_FROM, asksAboutData, carried, dataIdeas, modelFailureOf, removalDone, removalRows, requestFailureOf, restoredLines, selectionLine, summaryRows, withoutWidgets, type Failure } from "./model.js";
import { whenMotionDone } from "../screens/start-motion.js";

type Item = { key: string; m: ChatMessageView; fresh: boolean };
/**
 * The turn in flight, stopped or failed: the person's message and the assistant's slot, which become stored messages (same keys) when the answer arrives.
 * `stopped` is not a failure (the person pressed Stop); `error` carries how it failed (`failure`: the message, whether Retry can help, whether it links to Settings).
 */
type Turn = { userKey: string; asKey: string; text: string; widgetId?: string; widget?: { title: string; type: string } } & (
  | { status: "thinking" }
  | { status: "stopped" }
  | { status: "error"; kind: "stale" | "failed"; failure: Failure }
);

export interface AskAiProps {
  /** The stored dashboard; null on a draft (`#/dashboards/new`), which is stored by its first request (`onStore`). */
  record: { id: string; version: number; layoutRevision?: number | undefined; dashboard: Dashboard } | null;
  /** A draft's first request: stores the dashboard (the draft's title, its source) and resolves with it. */
  onStore?: () => Promise<{ id: string; version: number }>;
  /** The chosen source of a draft: a message needs one. */
  sourceId: string;
  editor: boolean;
  /** The selected widget, which limits a message to it. */
  scope?: { id: string; title: string; type: string } | undefined;
  onClearScope: () => void;
  /** Text put in the box (the sentence of "Change" on an assumption); a new `n` puts it again. With `keep` (Ask AI to fix) text already in the box stays. */
  draft?: { text: string; n: number; keep?: boolean; /** The text is an idea card's: the box holds an unedited idea until the person types. */ idea?: boolean } | undefined;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Under 1024 px: a sheet opened by a button. */
  sheet: boolean;
  /** A turn stored a new version (`changed` lists the widgets it added or replaced), an undo or an applied removal replaced the dashboard. */
  onRecord: (r: { id: string; version: number; layoutRevision?: number | undefined; dashboard: Dashboard }, changed?: string[]) => void;
  /** The dashboard changed under the panel: load the current one; resolves with its version. */
  onReload: () => Promise<number | undefined>;
  /** The widget a hovered or focused summary row stands for. */
  onHover: (id: string | undefined) => void;
  /** A click or Enter on a summary row: the canvas scrolls to the widget and holds its peek. */
  onReveal: (id: string) => void;
  /** "Version N" of an answer: opens the dashboard's Version history. */
  onOpenHistory: () => void;
  /** The widgets the canvas shows as low confidence (they have a result): their rows show the assumption. */
  lowIds: ReadonlySet<string>;
  /** The panel is shown (the layouts of `dashboard-start-screen`); while it is not, the component stays mounted (it loads the conversation) and draws nothing. */
  visible: boolean;
  /** The conversation as the page needs it to choose a layout: whether it is loaded, how many messages it has, whether a turn is on screen (running or failed). */
  onConversation: (c: { id: string | undefined; settled: boolean; count: number; turn: boolean; /** The latest stored answer is a question still unanswered ("The canvas while the AI waits for an answer"). */ waiting: boolean; /** The panel is an open sheet, over the canvas. */ covering: boolean }) => void;
  /** The first request, sent from the start screen: a new `n` sends `text` at once (the panel opens, expanded or as a sheet, with the message and the running answer). */
  first?: { text: string; n: number; /** An unedited idea from the start screen. */ plain?: boolean } | undefined;
  /** The panel has taken `first`: the page forgets it. */
  onFirstTaken: () => void;
  /** The first request has an answer or failed. */
  onFirstDone: () => void;
  /** The sources the caller may use, in the order of the picker ("A source change in the chat"). */
  sources: readonly SourceView[];
  /** The dashboard has had a widget: its source can no longer change. */
  sourceLocked: boolean;
  /** Moves the dashboard to another source on the server and the page; resolves with whether the server cleared the chat. */
  onChangeSource: (sourceId: string) => Promise<boolean>;
  /** The chat was cleared by a change of source: the page shows the start screen with this request in its field. */
  onBackToStart: (request: string) => void;
  /** An admin stored a source from the menu: the page lists it (the panel then chooses it). */
  onSourceAdded?: ((s: SourceView) => void) | undefined;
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
  const rules = useValueRules();
  // a pick of a finding is in flight (the row is disabled); the name field open in a card; the findings in a review
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<{ id: string; index: number; value: string; taken?: string }>();
  const [reviewing, setReviewing] = useState<ReadonlySet<string>>(new Set());
  // the finding whose rows are shown in the dialog
  const [showing, setShowing] = useState<ChatMessageView>();
  // the model's provider, from the settings, asked once when a first turn starts: a local one (`ollama`) gets its second working line
  const [provider, setProvider] = useState<string>();
  const asked = useRef(false);
  const abort = useRef<AbortController | undefined>(undefined);
  const storing = useRef(false);
  const [saving, setSaving] = useState(false);
  // the props as of the latest render: a turn outlives the render that started it (a draft has no dashboard to reload until its first request stored one)
  const latest = useRef(p);
  latest.current = p;
  const known = useRef<Item[]>([]);
  known.current = messages;
  const box = useRef<HTMLTextAreaElement>(null);
  const seq = useRef(0);
  // the box holds an idea card's text that the person has not typed in since; the last request sent, and whether it was such an idea or a picked option ("A source change in the chat")
  const ideaInBox = useRef(false);
  const sent = useRef<{ text: string; plain: boolean } | undefined>(undefined);
  const [changing, setChanging] = useState(false);
  const [sourceError, setSourceError] = useState<string>();
  // the server cleared the chat with a source change: the stored messages that were loaded no longer count
  const [cleared, setCleared] = useState(false);
  // the question whose options a source change removed: it no longer counts as one the AI waits on (until a reload)
  const [dropped, setDropped] = useState<string>();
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
    ideaInBox.current = false;
    setText(t);
    if (!id) carried.text = t;
  };
  // the ideas menu of the box ("/" or the Ideas button); a pick that leaves exactly the request in the box is an unedited idea, as if it came from a card
  const menu = useIdeasMenu({
    sourceId: p.sourceId,
    text,
    box,
    maxLength: 2000,
    onText: (t, isIdea) => {
      setText(t);
      ideaInBox.current = isIdea;
      if (!id) carried.text = t;
    },
  });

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
    setCleared(false);
    setSourceError(undefined);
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
  const count = cleared ? messages.length : Math.max(chat.state === "ok" && chat.data ? chat.data.messages.length : 0, messages.length);
  // the latest stored answer, from the load itself for the same reason as `count`; a running, failed or stopped turn stores none, so the canvas does not flash
  const lastAnswer = [...(messages.length > 0 || cleared ? messages.map((i) => i.m) : chat.state === "ok" && chat.data ? chat.data.messages : [])].reverse().find((m) => m.role === "assistant");
  const waiting = lastAnswer?.outcome === "clarify";
  useEffect(() => {
    p.onConversation({ id, settled, count, turn: turn !== undefined, waiting, covering: p.sheet && open });
    // the callback is the page's setter
  }, [id, settled, count, turn !== undefined, p.sheet && open, waiting]);
  // the first request, from the start screen: the panel opens at once with the message and the running answer, and the box takes focus. A layout effect, so the running turn
  // is in the DOM in the same synchronous commit as the panel (the motion of the switch measures it)
  useLayoutEffect(() => {
    if (!p.first) return;
    if (p.sheet) setOpen(true);
    else if (p.collapsed) p.onCollapsedChange(false);
    const text = p.first.text;
    // taken exactly once: a remount of the panel (the sheet width is crossed) must not send it again
    p.onFirstTaken();
    void send(text, version, undefined, true, p.first.plain);
    window.setTimeout(() => box.current?.focus(), 0);
    // only a new first request
  }, [p.first?.n]);
  // "Change" on an assumption: the sentence goes in the box, with the caret at its end
  useEffect(() => {
    if (!p.draft) return;
    const kept = p.draft.keep && text.trim() !== "";
    if (!kept) {
      setText(p.draft.text);
      ideaInBox.current = p.draft.idea === true;
    }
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
  // closing the sheet gives the focus back to the button that opens it
  const reopen = useRef(false);
  useEffect(() => {
    if (open || !reopen.current) return;
    reopen.current = false;
    document.querySelector<HTMLElement>(".chat-open")?.focus();
  }, [open]);

  /** A request that did not reach a result goes back into the field, with the cursor at its end, unless the person typed there meanwhile. */
  function putBack(message: string) {
    if (!live.current) return;
    setText((cur) => (cur.trim() === "" ? message : cur));
    window.setTimeout(() => {
      const el = box.current;
      if (el && el.value === message) el.setSelectionRange(message.length, message.length);
    }, 0);
  }

  async function send(message: string, base: number, again?: Turn, first?: boolean, plain?: boolean) {
    if (turn?.status === "thinking" || (!id && !p.onStore)) return;
    const n = seq.current++;
    const t: Turn = { userKey: again?.userKey ?? `u${n}`, asKey: again?.asKey ?? `a${n}`, text: message, ...(again ? (again.widgetId ? { widgetId: again.widgetId, ...(again.widget && { widget: again.widget }) } : {}) : p.scope ? { widgetId: p.scope.id, widget: { title: p.scope.title, type: p.scope.type } } : {}), status: "thinking" };
    const ctrl = new AbortController();
    abort.current = ctrl;
    if (!again) sent.current = { text: message, plain: plain === true };
    setTurn(t);
    setNote(undefined);
    // Retry and Send again send the request of the bubble; the field keeps what it holds, unless it holds exactly that request (it is then cleared as for any send)
    if (again) setText((cur) => (cur.trim() === message.trim() ? "" : cur));
    if (!asked.current) {
      asked.current = true;
      api.getSettings().then((s) => live.current && setProvider(s.model.provider), () => { asked.current = false; });
    }
    let target = id ? { id, version: base } : undefined;
    // the first request from the start screen goes at once; its answer or its error is shown after the motion of the switch
    const motion = first ? whenMotionDone() : undefined;
    try {
      // a draft's first request stores the dashboard first; the message goes to the stored one
      if (!target) {
        // stored even if the person has left the draft meanwhile: the message still goes to it
        try {
          storing.current = true;
          setSaving(true);
          target = await p.onStore!();
        } catch (e) {
          // nothing was stored: the tab's memory keeps the message too (the field gets it back below, with the failure)
          if (live.current && carried.text.trim() === "") carried.text = message;
          throw e;
        } finally {
          storing.current = false;
          setSaving(false);
        }
        stored.current = target.id;
      }
      const r = await api.sendChat(target.id, { message, baseVersion: target.version, ...(t.widgetId ? { widgetId: t.widgetId } : {}) }, ctrl.signal);
      if (motion) await motion;
      // the first request is posted: the box drops the message, unless the person has typed something else since
      if (!id) setText((cur) => (cur.trim() === message ? "" : cur));
      if (!live.current) return;
      if (first) p.onFirstDone();
      if (r.status === "failed") {
        setTurn({ ...t, status: "error", kind: "failed", failure: modelFailureOf(r.error.code, r.error.status) });
        putBack(message);
        if (hiddenNow.current) setUnread(true);
        return;
      }
      setMessages((ms) => [...ms, { key: t.userKey, m: r.user, fresh: true }, { key: t.asKey, m: r.assistant, fresh: true }, ...(r.finding ? [{ key: r.finding.id, m: r.finding, fresh: true }] : [])]);
      setTurn(undefined);
      if (r.finding || r.assistant.outcome === "propose_merge") void reread(target.id);
      if (r.outcome === "changes" && r.dashboard) p.onRecord({ id: target.id, version: r.version, layoutRevision: 0, dashboard: r.dashboard }, r.assistant.detail?.changes?.map((c) => c.id) ?? []);
      if (hiddenNow.current) setUnread(true);
    } catch (e) {
      if (motion) await motion;
      if (!live.current) return;
      if (first) p.onFirstDone();
      if (isAbort(e)) {
        // Stop: not a failure. The request is back in the field; the conversation is read once, in case the server stored the version before the abort arrived
        setTurn({ ...t, status: "stopped" });
        putBack(message);
        void settleStopped(message, t, target?.id);
      } else if (e instanceof ApiError && e.code === "version_changed") {
        // the new version loads first (the canvas shows what changed); nothing is sent again by itself
        const [, h] = await Promise.all([latest.current.onReload().catch(() => undefined), target ? api.getChat(target.id).catch(() => undefined) : undefined]);
        if (!live.current) return;
        if (h) setMessages(h.messages.map((m) => ({ key: m.id, m, fresh: false })));
        setTurn({ ...t, status: "error", kind: "stale", failure: { message: CHAT_STALE, retry: false } });
        putBack(message);
        if (hiddenNow.current) setUnread(true);
      } else {
        setTurn({ ...t, status: "error", kind: "failed", failure: requestFailureOf(e, id ? readFailures : sourceErrors) });
        putBack(message);
        if (hiddenNow.current) setUnread(true);
      }
    }
  }

  /** A new finding, or a pick, changes which older cards are open: the server says. Only the messages already shown are updated. */
  async function reread(dashboardId: string) {
    const h = await api.getChat(dashboardId).catch(() => undefined);
    if (!live.current || !h) return;
    const byId = new Map(h.messages.map((m) => [m.id, m]));
    setMessages((ms) => ms.map((i) => ({ ...i, m: byId.get(i.m.id) ?? i.m })));
  }

  /** After Stop: one reload of the conversation. A version the server stored before the abort shows as an ordinary answer and the request does not come back. */
  async function settleStopped(message: string, t: Turn, dashboardId: string | undefined) {
    if (!dashboardId) return;
    const before = new Set(known.current.map((i) => i.m.id));
    const h = await api.getChat(dashboardId).catch(() => undefined);
    if (!live.current || !h) return;
    const storedNow = h.messages.some((m) => !before.has(m.id) && m.role === "user" && m.text === message);
    setMessages(h.messages.map((m) => ({ key: m.id, m, fresh: storedNow && !before.has(m.id) })));
    if (!storedNow) return;
    setTurn((cur) => (cur?.userKey === t.userKey && cur.status === "stopped" ? undefined : cur));
    setText((cur) => (cur === message ? "" : cur));
    void latest.current.onReload().catch(() => undefined);
  }

  // Stop is aria-disabled while a draft's dashboard is being stored (the box ignores the click; this guard is the backstop): the dashboard will exist, so the turn then runs on
  const stop = () => {
    if (!storing.current) abort.current?.abort();
  };

  const submit = () => {
    const message = text.trim();
    // no send without a source (`sourceId` is required); a draft keeps its text until the store has answered
    if (!message || !p.editor || (!id && !p.sourceId) || turn?.status === "thinking") return;
    // the box is cleared on send, as for any request; a failed store brings the text back
    setText("");
    if (!id) carried.text = "";
    const plain = ideaInBox.current;
    ideaInBox.current = false;
    void send(message, version, undefined, false, plain);
  };

  /** Chooses another source: the server moves the dashboard, the options go, the last request returns to the box (unless it was an idea or a picked option, or the box has text). */
  async function changeTo(sid: string) {
    if (changing || sid === p.sourceId) return;
    setChanging(true);
    setSourceError(undefined);
    let wiped: boolean;
    try {
      wiped = await p.onChangeSource(sid);
    } catch (e) {
      if (live.current) {
        setSourceError(errorText(e, sourceErrors));
        setChanging(false);
      }
      return;
    }
    if (!live.current) return;
    setChanging(false);
    const lastUser = [...known.current].reverse().find((i) => i.m.role === "user")?.m.text;
    const request = lastUser !== undefined && !(sent.current?.text === lastUser && sent.current.plain) ? lastUser : undefined;
    if (wiped) {
      setMessages([]);
      setCleared(true);
      p.onBackToStart(text.trim() !== "" ? text : (request ?? ""));
      setText("");
      return;
    }
    const asked = known.current[known.current.length - 1]?.m;
    if (asked) setDropped(asked.id);
    // the findings stored before a source change are not open
    setMessages((ms) => ms.map((i, n) => {
      if (i.m.outcome === "propose_merge" || i.m.outcome === "propose_rows") return { ...i, m: { ...i.m, detail: { ...i.m.detail, open: false } } };
      return n === ms.length - 1 && i.m.detail?.options ? { ...i, m: { ...i.m, detail: { ...i.m.detail, options: [] } } } : i;
    }));
    if (request !== undefined && text.trim() === "") {
      ideaInBox.current = false;
      putBack(request);
    }
    window.setTimeout(() => box.current?.focus(), 0);
  }

  /** The pressed button is gone or disabled: focus goes on to the message box, not to the page. A focus the person moved stays. */
  const keepFocus = () => window.setTimeout(() => {
    const a = document.activeElement;
    if (!a || a === document.body) box.current?.focus();
  }, 0);

  async function undo(m: ChatMessageView) {
    if (!id || m.version === undefined || working) return;
    // the pressed button goes away with the answer: the box takes focus at once, before the button is disabled
    box.current?.focus();
    setWorking(true);
    setNote(undefined);
    try {
      const r = await api.revert(id, m.version - 1, undefined, true);
      setUndone((s) => new Set(s).add(m.id));
      p.onRecord({ id: r.id, version: r.version, layoutRevision: r.layoutRevision ?? 0, dashboard: r.dashboard });
      // the server deleted the rules of that version: the widgets that read the column run again without them
      if (m.outcome === "merged" && m.detail?.table && m.detail.column) rules.changed(m.detail.table, m.detail.column);
      // excluded rows count again in every widget of the table
      if (m.outcome === "rows_decided" && m.detail?.table) rules.changed(m.detail.table, "*");
    } catch {
      setNote(CHAT_UNDO_FAILED);
    }
    setWorking(false);
  }

  /** A button of a finding: `Edit name` and the reviews only change what is shown; the others are a pick, applied by the server's code. */
  async function pick(m: ChatMessageView, b: FindingButton, name?: string) {
    if (!id || picking) return;
    const d = m.detail as unknown as FindingDetailView;
    if (b.act === "edit") return setEditing({ id: m.id, index: b.groups[0]!, value: d.groups[b.groups[0]!]!.name });
    if (b.act === "review" || b.act === "reviewTop") {
      setReviewing((s) => new Set(s).add(m.id));
      return void keepFocus();
    }
    const action = b.act === "keep" ? "keep" : b.act === "add" ? "add" : "merge";
    setPicking(true);
    setNote(undefined);
    try {
      const r = await api.pickFinding(id, { messageId: m.id, action, groups: b.groups, ...(name !== undefined && { names: { [b.groups[0]!]: name } }) });
      if (!live.current) return;
      setEditing(undefined);
      setMessages((ms) => [...ms.map((i) => (i.m.id === m.id ? { ...i, m: r.finding } : i)), { key: r.user.id, m: r.user, fresh: true }, { key: r.assistant.id, m: r.assistant, fresh: true }]);
      void reread(id);
      if (action !== "keep") {
        p.onRecord({ id, version: r.version, layoutRevision: 0, dashboard: latest.current.record!.dashboard });
        rules.changed(d.table, d.column);
      }
    } catch (e) {
      if (!live.current) return;
      if (e instanceof ApiError && e.code === "finding_decided") {
        // another pick got there first: the conversation shows its result
        const h = await api.getChat(id).catch(() => undefined);
        if (!live.current) return;
        if (h) setMessages(h.messages.map((x) => ({ key: x.id, m: x, fresh: false })));
        setEditing(undefined);
        rules.changed(d.table, d.column);
      } else {
        const taken = nameTakenMessage(e);
        if (taken && name !== undefined) setEditing((x) => (x ? { ...x, taken } : x));
        else setNote(CHAT_PICK_FAILED);
      }
    }
    setPicking(false);
    keepFocus();
  }

  /** `Keep` or `Exclude` of a row finding, from the card or from the dialog. */
  async function pickRows(m: ChatMessageView, action: "keep" | "leave_out") {
    setShowing(undefined);
    if (!id || picking) return;
    const table = (m.detail as unknown as RowFindingDetailView).table;
    setPicking(true);
    setNote(undefined);
    try {
      const r = await api.pickRows(id, { messageId: m.id, action });
      if (!live.current) return;
      setMessages((ms) => [...ms.map((i) => (i.m.id === m.id ? { ...i, m: r.finding } : i)), { key: r.user.id, m: r.user, fresh: true }, { key: r.assistant.id, m: r.assistant, fresh: true }]);
      if (action === "leave_out") {
        p.onRecord({ id, version: r.version, layoutRevision: 0, dashboard: latest.current.record!.dashboard });
        rules.changed(table, "*");
      }
      keepFocus();
    } catch (e) {
      if (!live.current) return;
      if (e instanceof ApiError && e.code === "finding_decided") {
        const h = await api.getChat(id).catch(() => undefined);
        if (!live.current) return;
        if (h) setMessages(h.messages.map((x) => ({ key: x.id, m: x, fresh: false })));
        rules.changed(table, "*");
      } else setNote(CHAT_PICK_FAILED);
    }
    setPicking(false);
  }

  async function apply(m: ChatMessageView) {
    if (!p.record || working) return;
    setWorking(true);
    setNote(undefined);
    try {
      // `appliesMessageId`: the server keeps the version of this save with the proposal, so "Version N" and Undo are the same after a reload
      const r = await api.saveDashboard(p.record.id, p.record, withoutWidgets(p.record.dashboard, m.detail?.widgets?.map((w) => w.id) ?? []), undefined, m.id);
      setMessages((ms) => ms.map((i) => (i.m.id === m.id ? { ...i, m: { ...i.m, version: r.version } } : i)));
      p.onRecord({ id: r.id, version: r.version, layoutRevision: r.layoutRevision ?? 0, dashboard: r.dashboard });
    } catch (e) {
      setNote(e instanceof ApiError && e.status === 409 ? `${CHAT_CHANGED}. ${CHAT_REMOVE_FAILED}` : CHAT_REMOVE_FAILED);
    }
    setWorking(false);
    keepFocus();
  }

  const last = messages[messages.length - 1];
  // `busy`: the conversation is still loading (not a turn); `running`: a turn is on, the send button is Stop
  const busy = !!id && !loaded;
  const running = turn?.status === "thinking";

  // ideas under an answer about the data: read from mount, in parallel with the conversation, so they are there when the answer first paints (no buttons popping in after it)
  const [suggested] = useLoad(
    (s) => (p.editor && p.sourceId ? api.suggestions(p.sourceId, s).catch((e: unknown) => (isAbort(e) ? Promise.reject(e) : { suggestions: [] })) : Promise.resolve({ suggestions: [] })),
    [p.sourceId, p.editor],
  );
  // the messages as stored, before the effect has copied them into state
  const thread = messages.length > 0 ? messages.map((i) => i.m) : chat.state === "ok" && chat.data ? chat.data.messages : [];
  const lastMsg = thread[thread.length - 1];
  const dataAsked = lastMsg?.role === "assistant" && lastMsg.outcome === "message" && thread[thread.length - 2]?.role === "user" && asksAboutData(thread[thread.length - 2]!.text);
  // the answer to a data question waits for the suggestions read (a reload shows the conversation once it is settled; a fresh answer shows as working until then)
  const holding = p.editor && !!p.sourceId && !turn && dataAsked && suggested.state === "loading";
  const ideas = suggested.state === "ok" && p.editor && dataAsked ? dataIdeas(suggested.data.suggestions, widgets.map(canvasTitle)) : [];

  // an open question: the field asks for the answer (wins over the selected widget's placeholder)
  const asking = !turn && last?.m.outcome === "clarify" && (last.m.detail?.options?.length ?? 0) > 0;

  /** The actions line of an answer that stored a version: "Version N" (opens the Version history), then Undo on the latest change, or "Undone" in its place. */
  function actions(m: ChatMessageView): ReactNode {
    if (m.version === undefined) return null;
    const undoneNow = undone.has(m.id);
    const canUndo = p.editor && m.version === p.record?.version && !undoneNow;
    return (
      <ChatActions
        version={m.version}
        onVersion={p.onOpenHistory}
        undone={undoneNow}
        {...(canUndo && { onUndo: () => void undo(m), undoDisabled: working || running, undoTooltip: running ? CHAT_WAIT_UNDO : "Undo" })}
      />
    );
  }

  // "A source change in the chat": under the latest answer when it is a question or a text, nothing runs, the dashboard never had a widget and there is a source to choose
  const showSourceNow = p.editor && !p.sourceLocked && (!!id || !!p.onStore) && p.sources.some((x) => x.id === p.sourceId) && (p.sources.some((x) => x.id !== p.sourceId) || admin);
  const showSource = showSourceNow && !turn && !!id;
  // the line grows in; a log that scrolls stays at its end while it does (frame by frame, so the newest line never steps)
  const sourceEl = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const log = sourceEl.current?.closest('[role="log"]');
    if (!showSource || !log) return;
    const end = performance.now() + 750;
    let raf = 0;
    const tick = () => {
      log.scrollTop = log.scrollHeight;
      if (performance.now() < end) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [showSource]);

  const sourceChange = (
    <div className="chat-source" ref={sourceEl}>
      <div className="chat-source__inner">
      <ChatSourceLine>
        <SourceTrigger
          sources={p.sources}
          sourceId={p.sourceId}
          onSource={(sid) => void changeTo(sid)}
          button={{ disabled: changing }}
          {...(admin && { onAdded: (s: SourceView) => { p.onSourceAdded?.(s); void changeTo(s.id); } })}
        />
      </ChatSourceLine>
      {sourceError && <p className="field-error" role="alert">{sourceError}</p>}
      </div>
    </div>
  );

  const buttonsOf = (m: ChatMessageView, list: FindingButton[]) =>
    list.map((b) =>
      b.act === "keep" ? (
        <Button key={b.id} variant="ghost" size="s" icon={null} disabled={picking} onClick={() => void pick(m, b)}>{b.label}</Button>
      ) : b.act === "edit" ? (
        <Button key={b.id} variant="ghost" size="s" icon={null} disabled={picking} onClick={() => void pick(m, b)}>{b.label}</Button>
      ) : b.act === "review" || b.act === "reviewTop" ? (
        <Button key={b.id} variant="ghost" size="s" icon={null} disabled={picking} onClick={() => void pick(m, b)}>{b.label}</Button>
      ) : (
        <Button key={b.id} size="s" disabled={picking} onClick={() => void pick(m, b)}>{b.label}</Button>
      ),
    );

  function finding(m: ChatMessageView): ReactNode {
    const d = m.detail as unknown as FindingDetailView;
    // the detail of a column that is hidden now has no groups (the server dropped them for every caller): the text only
    if (!Array.isArray(d.groups)) return null;
    const canAct = p.editor && !turn && d.open === true;
    const blocks = layoutOf(d, { canAct, reviewing: reviewing.has(m.id) });
    return blocks.map((b: FindingBlock) => {
      if (b.kind === "line") return <FindingLine key={b.key}>{b.text}</FindingLine>;
      if (b.kind === "actions") return <FindingActions key={b.key}>{buttonsOf(m, b.buttons)}</FindingActions>;
      if (b.kind === "summary")
        return (
          <FindingSummary key={b.key} headline={b.headline} top={b.top} {...(b.more && { more: b.more })} {...(b.limit && { limit: b.limit })}>
            {b.buttons.length > 0 && <FindingActions>{buttonsOf(m, b.buttons)}</FindingActions>}
          </FindingSummary>
        );
      const open = editing?.id === m.id && editing.index === b.index ? editing : undefined;
      const error = open ? (nameError(open.value) ?? open.taken) : undefined;
      const edit = open && {
        value: open.value,
        onChange: (value: string) => setEditing({ id: open.id, index: open.index, value }),
        onCancel: () => {
          const card = document.activeElement?.closest(".pl-finding");
          setEditing(undefined);
          window.setTimeout(() => [...(card?.querySelectorAll("button") ?? [])].find((x) => x.textContent === "Edit name")?.focus(), 0);
        },
        onSubmit: () => void pick(m, { id: "merge", act: "merge", label: "Merge", groups: [b.index] }, open.value.trim()),
        disabled: picking,
        ...(error && { error }),
      };
      return (
        <Fragment key={b.key}>
          {b.intro && <span>{b.intro}</span>}
          <FindingCard lead={b.lead} name={b.name} rows={b.rows} spellings={b.spellings} variant={b.variant} note={b.note} {...(edit && { edit })}>
            {b.buttons.length > 0 && <FindingActions>{buttonsOf(m, b.buttons)}</FindingActions>}
          </FindingCard>
        </Fragment>
      );
    });
  }

  const canDecide = (m: ChatMessageView) => p.editor && !turn && (m.detail as unknown as RowFindingDetailView).open === true;
  // on the card `Keep` is quiet and `Exclude` secondary; in the rows dialog they are its footer: secondary and primary, 32 px
  const rowButtons = (m: ChatMessageView, inDialog = false) => (
    <>
      <Button variant={inDialog ? "secondary" : "ghost"} size={inDialog ? "m" : "s"} disabled={picking} onClick={() => void pickRows(m, "keep")}>Keep</Button>
      <Button variant={inDialog ? "primary" : "secondary"} size={inDialog ? "m" : "s"} disabled={picking} onClick={() => void pickRows(m, "leave_out")}>Exclude</Button>
    </>
  );
  const csv = p.sources.find((x) => x.id === p.sourceId)?.type === "csv";

  /** The change line of an exclusion: "created_at · 3 tickets" — excluded. */
  function excluded(m: ChatMessageView): ReactNode {
    const d = m.detail as { action?: string; table?: string; column?: string; rows?: number } | null;
    if (d?.action !== "leave_out" || d.rows === undefined || !d.table) return null;
    const noun = tableNoun(d.table);
    return <ChatSummary rows={[{ id: m.id, title: `${d.column} · ${d.rows.toLocaleString("en-US")} ${d.rows === 1 ? singularNoun(noun) : noun}`, action: "excluded", type: "BarChart", inert: true }]} />;
  }

  function answer({ key, m, fresh }: Item): ReactNode {
    if (m.outcome === "propose_rows") {
      const d = m.detail as unknown as RowFindingDetailView;
      return (
        <ChatMessage key={key} from="assistant" enter={fresh}>
          <span>{m.text}</span>
          {d.count !== undefined && (d.test === "after_today" || d.value !== undefined) && (
            <RowFindingCard title={rowCardTitle(d)} rows={`${d.count.toLocaleString("en-US")} of ${d.total.toLocaleString("en-US")} rows`} text={rowCardText(d, csv)}>
              {canDecide(m) && (
                <FindingActions>
                  <Button variant="ghost" size="s" disabled={picking} onClick={() => setShowing(m)}>Show rows</Button>
                  {rowButtons(m)}
                </FindingActions>
              )}
            </RowFindingCard>
          )}
        </ChatMessage>
      );
    }
    if (m.outcome === "rows_decided")
      return (
        <ChatMessage key={key} from="assistant" enter={fresh}>
          <span>{m.text}</span>
          {excluded(m)}
          {actions(m)}
        </ChatMessage>
      );
    if (m.outcome === "propose_merge")
      return (
        <ChatMessage key={key} from="assistant" enter={fresh}>
          <span>{m.text}</span>
          {finding(m)}
        </ChatMessage>
      );
    if (m.outcome === "merged") {
      // the row is stored as "plan · 5 groups — merged": the word after the last dash is the action
      const rows = (Array.isArray(m.detail?.rows) ? m.detail.rows : []).map((t) => {
        const at = t.lastIndexOf(" — ");
        return { id: `${m.id}:${t}`, title: at < 0 ? t : t.slice(0, at), ...(at >= 0 && { action: t.slice(at + 3) }), type: "ValueRule", inert: true };
      });
      return (
        <ChatMessage key={key} from="assistant" enter={fresh}>
          <span>{m.text}</span>
          {rows.length > 0 && <ChatSummary rows={rows} />}
          {actions(m)}
        </ChatMessage>
      );
    }
    const lines = m.outcome === "changes" ? restoredLines(m, titleOf) : [];
    const looked = selectionLine(m.detail?.selection);
    const done = m.outcome === "propose_remove" && removalDone(m, p.record?.dashboard);
    const picks = <ChatSummary rows={m.outcome === "changes" ? summaryRows(m, p.record?.dashboard, p.lowIds) : removalRows(m, p.record?.dashboard, done)} onHover={p.onHover} onActivate={p.onReveal} />;
    return (
      <ChatMessage key={key} from="assistant" enter={fresh}>
        {m.outcome !== "propose_remove" && <span>{m.text}</span>}
        {(m.outcome === "changes" || m.outcome === "propose_remove") && picks}
        {m.outcome === "changes" && m.detail?.repaired && <ChatNote>Fixed an invalid answer before saving.</ChatNote>}
        {m.outcome === "changes" && m.detail?.room !== undefined && <ChatNote>{roomLine(m.detail.room)}</ChatNote>}
        {looked && (
          <ChatNote>
            {looked}
            {admin && m.detail!.selection!.total >= VIEWS_HINT_FROM && (
              <>
                {" "}{VIEWS_HINT}
              </>
            )}
          </ChatNote>
        )}
        {lines.length > 0 && (
          <ChatNote>
            Pinned fields were put back:
            {lines.map((l) => (
              <span key={l} className="chat-restored__line">{l}</span>
            ))}
          </ChatNote>
        )}
        {m.outcome === "changes" && actions(m)}
        {m.outcome === "clarify" && m.id !== dropped && last?.m.id === m.id && !turn && p.editor && (
          // the model's own options win; with none, up to three ideas of the source that the dashboard does not show yet, and "More ideas" opens the menu
          (m.detail?.options?.length ?? 0) > 0
            ? <ChatOptions options={m.detail?.options ?? []} notes={m.detail?.coverage?.map((c) => coverageText(c, m.detail?.coverageYears))} onPick={(o) => void send(o, version, undefined, false, true)} />
            : <ChatOptions options={suggested.state === "ok" ? dataIdeas(suggested.data.suggestions, widgets.map(canvasTitle)) : []} onPick={(o) => void send(o, version, undefined, false, true)} onMoreIdeas={menu.open} />
        )}
        {m.outcome === "message" && last?.m.id === m.id && !turn && ideas.length > 0 && <ChatOptions options={ideas} onPick={(o) => void send(o, version, undefined, false, true)} />}
        {(m.outcome === "clarify" || m.outcome === "message") && last?.m.id === m.id && showSource && sourceChange}
        {m.outcome === "propose_remove" && (
          <>
            {!done && p.editor && last?.m.id === m.id && !turn && (
              <ChatRemoveRow>
                <Button size="s" disabled={working} onClick={() => void apply(m)}>
                  Remove {(m.detail?.widgets?.length ?? 0) === 1 ? "1 widget" : `${m.detail?.widgets?.length ?? 0} widgets`}
                </Button>
              </ChatRemoveRow>
            )}
            {done && actions(m)}
          </>
        )}
      </ChatMessage>
    );
  }

  // a turn is its request and its answer, one group (10 px apart; the log keeps 24 px between groups)
  const groups: { key: string; nodes: ReactNode[] }[] = [];
  const add = (key: string, node: ReactNode, starts: boolean) => {
    if (starts || groups.length === 0) groups.push({ key, nodes: [] });
    groups[groups.length - 1]!.nodes.push(node);
  };
  // while holding, a fresh answer is shown as still working and a reloaded conversation is not shown yet
  const shown = holding ? (messages[messages.length - 1]?.fresh ? messages.slice(0, -1) : []) : messages;
  for (const it of shown) {
    if (it.m.role === "user")
      add(it.key, (
        <ChatMessage key={it.key} from="user" enter={it.fresh} {...(it.m.actor && !it.m.actor.you && it.m.actor.label && { author: serverTokenName(it.m.actor.label) })} {...(it.m.widget && { widget: it.m.widget })}>
          {it.m.text}
        </ChatMessage>
      ), true);
    else add(it.key, answer(it), false);
  }
  if (holding && messages[messages.length - 1]?.fresh)
    add("holding", <ChatMessage key="holding" from="assistant"><ChatWorking local={provider === "ollama"} /></ChatMessage>, false);
  if (turn) {
    add(turn.userKey, <ChatMessage key={turn.userKey} from="user" enter {...(turn.widget && { widget: turn.widget })}>{turn.text}</ChatMessage>, true);
    add(turn.userKey, (
      <ChatMessage key={turn.asKey} from="assistant" enter>
        {turn.status === "thinking" ? (
          <>
            <ChatWorking local={provider === "ollama"} />
            {showSourceNow && <div className="chat-source-reserve" aria-hidden="true" />}
          </>
        ) : turn.status === "stopped" ? (
          <ChatEnded tone="stopped" onRetry={() => void send(turn.text, version, turn)}>{CHAT_STOPPED}</ChatEnded>
        ) : (
          <ChatEnded
            tone="error"
            {...(turn.failure.retry && { onRetry: () => void send(turn.text, version, turn) })}
            {...(turn.kind === "stale" && { action: <Button size="s" variant="secondary" onClick={() => void send(turn.text, version, turn)}>Send again</Button> })}
          >
            {turn.failure.settingsLink ? (
              <>
                {turn.failure.message} {admin ? <>See <a href="#/settings/data-privacy">Settings</a>.</> : REMOTE_ASK_ADMIN}
              </>
            ) : (
              turn.failure.message
            )}
          </ChatEnded>
        )}
      </ChatMessage>
    ), false);
  }
  const rows: ReactNode[] = groups.map((g) => <ChatTurn key={g.key}>{g.nodes}</ChatTurn>);

  const state = turn && turn.status !== "stopped" ? turn.status : "idle";
  const placeholder = asking ? "Or type your answer" : p.scope ? "Describe a change to this widget" : widgets.length === 0 && !turn && messages.length === 0 ? CHAT_PLACEHOLDER_NEW : CHAT_PLACEHOLDER;

  if (!p.visible) return null;
  return (
    <>
      {p.sheet && !open && (
        <Button className="chat-open" variant="primary" icon={<SparklesIcon />} aria-expanded={false} onClick={() => { setOpen(true); setUnread(false); }}>
          Ask AI
          {running ? <ChatWorkingMark /> : unread && <span className="pl-chat__unread chat-open__dot" role="img" aria-label="New answer" />}
        </Button>
      )}
      <ChatPanel
        state={state}
        collapsed={hidden}
        onCollapsedChange={(c) => {
          if (p.sheet) {
            reopen.current = c;
            setOpen(!c);
          } else p.onCollapsedChange(c);
          if (!c) setUnread(false);
        }}
        unread={unread}
        working={running}
        sheet={p.sheet}
        footer={
          p.editor ? (
            <>
              {note && <Notice tone="error">{note}</Notice>}
              {p.scope && <ScopeChip title={p.scope.title} type={p.scope.type} onOpen={() => p.onReveal(p.scope!.id)} onClear={p.onClearScope} />}
              <MessageBox label="Message to Ask AI" placeholder={placeholder} value={text} onChange={typed} onSend={submit} busy={busy} running={running} saving={saving} onStop={stop} caption={REQUEST_VISIBLE} textareaRef={box} maxLength={2000} {...menu.props} />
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
      {showing && id && (
        <FindingRowsDialog dashboardId={id} message={showing} csv={csv} onClose={() => setShowing(undefined)} actions={canDecide(showing) ? rowButtons(showing, true) : null} />
      )}
    </>
  );
}
