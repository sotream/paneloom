import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { lastDashboardsHash } from "../router.js";
import { ApiError, isAbort } from "../api.js";
import { DashboardCanvas, titleOf } from "../canvas/index.js";
import { AskAi } from "../chat/panel.js";
import { COLLAPSED_KEY, NEW_DASHBOARD_SOURCE_KEY, carried, defaultSource, emptyDashboard, PANEL_WIDTH, SHEET_BELOW, STRIP_WIDTH, readStored, writeStored } from "../chat/model.js";
import { IconButton, PencilIcon } from "@paneloom/design-system";
import { AccessContext, useCan, useEnv } from "../env.js";
import { useLoad, useMedia, useTopbarHeight } from "../hooks.js";
import { BUILDING_FIRST, NEUTRAL_SOURCE, errorText, sourceErrors } from "../messages.js";
import { byNameNatural } from "../chat/source-picker.js";
import { clearDraftSource, draftSourceFromCard } from "../new-dashboard.js";
import { atLeast, type DashboardRecord, type RequestFilter, type SourceView } from "../types.js";
import { ValueRulesContext, useValueRulesState } from "../value-rules.js";
import { Button, Notice, Screen, Skeleton } from "../ui/index.js";
import { RenameField, useDashboardHeader } from "./dashboard-header.js";
import { NotFound } from "./NotFound.js";
import { EmptyForViewer, IdeaCanvas, StartScreen } from "./start-screen.js";
import { beginSwitch, cancelMotion, motionActive, reducedMotion, whenMotionDone } from "./start-motion.js";

type Shown = Pick<DashboardRecord, "id" | "version" | "dashboard" | "layoutRevision"> & { title: string; sourceId?: string; updatedAt?: string; sourceLocked?: boolean; access?: DashboardRecord["access"] };

const UNTITLED = "Untitled dashboard";

/**
 * A dashboard page: the Ask AI panel on the left, the canvas, the inspector on the right. `#/dashboards/new` (no `id`) is a draft: nothing is stored until its first
 * request, which stores it on the chosen source with the typed title, puts the address of the stored one in place and sends the request to it. While a stored dashboard
 * has no widget its source may be changed (the same dashboard moves; the server fixes the source once a widget has been).
 */
export function Dashboard({ id, alerts, widget }: { id?: string; /** A deep link to a widget's alerts. */ alerts?: { widgetId: string; alertId?: string } | undefined; /** `?widget=<id>`: scroll to that widget and peek it once, then the address drops it. */ widget?: string | undefined }) {
  const { api, me, replace, now } = useEnv();
  const editor = useCan("editor");
  const admin = useCan("admin");
  const [sources, reloadSources, setSourceList] = useLoad((s) => api.listSources(s), []);
  const [shown, setShown] = useState<Shown | null>(null);
  const [sourceId, setSourceId] = useState("");
  const [notFound, setNotFound] = useState(false);
  // the dashboard on screen answered the unknown-id 404 (deleted, or access taken away): back to the list through the not-found screen
  const [gone, setGone] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [createError, setCreateError] = useState<string>();
  // the draft: the source chosen in it (undefined: not chosen by the draft) and its typed title
  const [draftSource, setDraftSource] = useState<string>();
  const [draftTitle, setDraftTitle] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  // the field of the start screen (a draft keeps it in the tab's memory too)
  const [startText, setStartText] = useState(() => carried.text);
  // the first request was sent from the start screen: the page is in the panel layout from then on (until the person leaves it)
  const [started, setStarted] = useState(false);
  const [first, setFirst] = useState<{ text: string; n: number; plain?: boolean; keep?: boolean }>();
  // the first request is running: the canvas stays empty and the meta row says so
  const [building, setBuilding] = useState(false);
  // what the Ask AI component knows of the conversation, for the choice of layout
  const [conv, setConv] = useState<{ id: string | undefined; settled: boolean; count: number; turn: boolean; waiting: boolean; covering: boolean }>();
  const [reloadKey, setReloadKey] = useState(0);
  const valueRules = useValueRulesState(id ? shown?.sourceId : undefined, (sid, signal) => api.valueRules(sid, signal), me);
  const [scopeId, setScopeId] = useState<string>();
  const [hoverId, setHoverId] = useState<string>();
  const [lowIds, setLowIds] = useState<ReadonlySet<string>>(new Set());
  // the peek of a hovered or focused chat row; a click or Enter holds it for about 1 s, and it stays while the pointer or focus is still on a row
  const hold = useRef<number | undefined>(undefined);
  const over = useRef<string | undefined>(undefined);
  /** The row that has focus (the pointer is tracked by `over`), if any. */
  const focused = () => document.activeElement?.closest("[data-row-id]")?.getAttribute("data-row-id") ?? undefined;
  const peek = (pid: string | undefined) => {
    over.current = pid;
    if (pid !== undefined) {
      window.clearTimeout(hold.current);
      hold.current = undefined;
      setHoverId(pid);
    } else if (hold.current === undefined) setHoverId(focused());
  };
  const reveal = (pid: string) => {
    const el = document.querySelector(`.canvas-layout [data-widget-id="${CSS.escape(pid)}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setHoverId(pid);
    window.clearTimeout(hold.current);
    hold.current = window.setTimeout(() => {
      hold.current = undefined;
      setHoverId(over.current ?? focused());
    }, 1000);
  };
  useEffect(() => () => window.clearTimeout(hold.current), []);
  // `#/dashboards/<id>?widget=<widgetId>`: once the dashboard is on screen, scroll to the widget and hold its peek (a widget that is not there is ignored); the address drops the widget, so Back and a reload do not scroll again
  useEffect(() => {
    if (!id || !widget || shown?.id !== id) return;
    if (shown.dashboard.widgets.some((w) => w.id === widget)) reveal(widget);
    replace(`#/dashboards/${encodeURIComponent(id)}`);
  }, [id, widget, shown?.id]);
  const [washed, setWashed] = useState<{ ids: string[]; scrolled: boolean }>();
  // whether the person scrolled the page since the running turn began (the chat log's own scroll does not reach `window`)
  const scrolled = useRef(false);
  useEffect(() => {
    if (!conv?.turn) return;
    scrolled.current = false;
    const onScroll = () => (scrolled.current = true);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, [conv?.turn]);
  // a text for the panel's box, for the dashboard it was asked on: the panel of another one must not open for it
  const [draft, setDraft] = useState<{ text: string; n: number; idea?: boolean; for: string | undefined }>();
  const [collapsed, setCollapsedState] = useState(() => readStored(COLLAPSED_KEY) === "1");
  const setCollapsed = (c: boolean) => {
    setCollapsedState(c);
    writeStored(COLLAPSED_KEY, c ? "1" : "0");
  };
  const wide = useMedia(`(min-width: ${SHEET_BELOW}px)`);
  const topbar = useTopbarHeight();
  const moving = useRef(false);
  // the page on screen: a draft's store that answers after the person has left must not move the address or the page
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // leaving the page ends a motion that is playing
      cancelMotion();
    };
  }, []);

  const list = sources.state === "ok" ? sources.data.sources : [];
  // a draft's source ("The source of a draft"): the one it was opened on or chose, else the most recently used in this browser, else the most recently added;
  // a source counts only while the list has it (one that was removed or is not visible is not chosen)
  const chosen = draftSource && list.some((s) => s.id === draftSource) ? draftSource : undefined;
  const draftPick = chosen ?? defaultSource(list, readStored(NEW_DASHBOARD_SOURCE_KEY));
  // the picker lists the sources by name in natural order; none is put first
  const ordered = [...list].sort(byNameNatural);
  // the list holds the sources the caller may use: a dashboard whose source is not in it cannot be generated or edited with AI by this caller (unknown until the list is loaded)
  const sourceKnown = !shown?.sourceId || list.some((s) => s.id === shown.sourceId);
  const hasUse = sources.state !== "ok" || sourceKnown;
  // the dashboard's own source name is not available when the source is not visible: a neutral label stands in
  const sourceName = sources.state === "ok" && shown?.sourceId && !sourceKnown ? NEUTRAL_SOURCE : (list.find((s) => s.id === shown?.sourceId)?.name ?? "");

  // Open by id (not for a dashboard this screen just created).
  useEffect(() => {
    if (!id) {
      // a draft: nothing is stored; it takes the source a source card named, and the title kept in this tab
      setShown(null);
      setDraftSource(draftSourceFromCard());
      setDraftTitle(carried.title);
      setStartText(carried.text);
      setEditingTitle(false);
      setStarted(false);
      setBuilding(false);
      setDraft(undefined);
      return;
    }
    // the dashboard this page's own first request stored is already on screen (and its conversation is this page's)
    if (shown?.id === id) return;
    setDraft(undefined);
    // another dashboard: the last answer's changes are not washed or scrolled to on it
    setWashed(undefined);
    setStarted(false);
    setBuilding(false);
    const c = new AbortController();
    setNotFound(false);
    setLoadError(false);
    api.getDashboard(id, c.signal).then(
      (r) => {
        setShown({ id: r.id, version: r.version, layoutRevision: r.layoutRevision ?? 0, dashboard: r.dashboard, title: r.title, sourceId: r.sourceId, updatedAt: r.updatedAt, ...(r.sourceLocked !== undefined && { sourceLocked: r.sourceLocked }), ...(r.access && { access: r.access }) });
        setSourceId(r.sourceId);
      },
      (e: unknown) => {
        if (isAbort(e)) return;
        if (e instanceof ApiError && e.status === 404) setNotFound(true);
        else setLoadError(true);
      },
    );
    return () => c.abort();
    // `shown` is read to skip a reload; only the route id and a retry should restart it.
  }, [id, api, reloadKey]);

  useEffect(() => {
    setGone(false);
    if (!id) return;
    return api.onDashboardGone((gid) => gid === id && setGone(true));
  }, [id, api]);

  // a draft's first request: the dashboard is stored with the typed title on the chosen source; the address becomes the stored one's, and the request goes to it
  async function store(): Promise<DashboardRecord> {
    const sid = draftPick;
    if (!sid) throw new Error("no source chosen");
    const r = await api.createDashboard(sid, emptyDashboard(draftTitle.trim() || UNTITLED));
    clearDraftSource();
    writeStored(NEW_DASHBOARD_SOURCE_KEY, sid);
    carried.title = "";
    const apply = () => {
      if (!mounted.current) return;
      setSourceId(sid);
      setShown({ id: r.id, version: r.version, layoutRevision: r.layoutRevision ?? 0, dashboard: r.dashboard, title: r.title, sourceId: sid, updatedAt: new Date(now()).toISOString() });
      replace(`#/dashboards/${encodeURIComponent(r.id)}`);
    };
    // the page takes the stored dashboard after the motion of the switch (the request itself is not held): the header must not change under a moving name
    if (motionActive()) void whenMotionDone().then(apply);
    else apply();
    return r;
  }

  // an admin's Add source on a draft with no source: the source is listed and chosen here (it stays in Sources)
  const addedSource = (s: SourceView) => {
    if (sources.state === "ok") setSourceList({ ...sources.data, sources: [...sources.data.sources, { dashboardCount: 0, ...s }] });
    setDraftSource(s.id);
  };
  // the same on a stored dashboard that has no widget yet: the new source is chosen as if it were picked from the list
  const addedToStored = (s: SourceView) => {
    if (sources.state === "ok") setSourceList({ ...sources.data, sources: [...sources.data.sources, { dashboardCount: 0, ...s }] });
    void changeSource(s.id);
  };

  const typedTitle = (t: string) => {
    setDraftTitle(t);
    carried.title = t;
  };

  const typedStart = (t: string) => {
    setStartText(t);
    if (!id) carried.text = t;
  };
  // the first request, from the start screen: the page switches to the panel layout at once (no animation); the field is cleared and the panel sends it
  const startFirst = (text: string, plain?: boolean) => {
    // the start content is copied to a layer first; the page then changes under it (at once, in this call), and the motion plays on the new layout
    const plan = beginSwitch(text, reducedMotion() || !wide || collapsed);
    flushSync(() => {
      typedStart("");
      setStarted(true);
      setBuilding(true);
      setFirst((f) => ({ text, n: (f?.n ?? 0) + 1, ...(plain && { plain }) }));
    });
    try {
      plan?.run();
    } catch (e) {
      // a motion that cannot start must not hold the answer
      cancelMotion();
      throw e;
    }
  };

  // the source of a dashboard with no widget: a save of its empty document with the new source (the server keeps it fixed once a widget has been)
  async function changeSource(sid: string): Promise<boolean> {
    if (!shown || moving.current || sid === sourceId) return false;
    moving.current = true;
    setCreateError(undefined);
    try {
      const r = await api.moveDashboard(shown.id, shown, shown.dashboard, sid);
      setSourceId(sid);
      setShown((s) => (s ? { ...s, id: r.id, version: r.version, layoutRevision: r.layoutRevision ?? 0, dashboard: r.dashboard, title: r.title, sourceId: r.sourceId, updatedAt: new Date(now()).toISOString() } : s));
      moving.current = false;
      return true;
    } catch (e) {
      setCreateError(errorText(e, sourceErrors));
    }
    moving.current = false;
    return false;
  }

  // "A source change in the chat": the server moves the dashboard without a version; the page takes the new source at once (the line, the meta line and the ideas read it)
  async function changeSourceInChat(sid: string): Promise<boolean> {
    if (!shown) return false;
    const r = await api.changeDashboardSource(shown.id, shown.version, sid);
    setSourceId(r.sourceId);
    setShown((s) => (s ? { ...s, sourceId: r.sourceId, ...(r.access && { access: r.access }) } : s));
    return r.chatCleared;
  }
  // the chat was cleared with the change (a restricted old source): the start screen again, with the request in its field
  const backToStart = (request: string) => {
    // the panel's count is told in the same batch, so the first render is already the start screen
    setConv((c) => c && { ...c, count: 0, turn: false });
    setStarted(false);
    setBuilding(false);
    typedStart(request);
  };
  // a source stored from the chat's menu is listed here; the panel then chooses it
  const addedToList = (s: SourceView) => {
    if (sources.state === "ok") setSourceList({ ...sources.data, sources: [...sources.data.sources, { dashboardCount: 0, ...s }] });
  };

  // a new version (a chat turn, an undo, an applied removal, a manual save, a rename) is dated now: the list answers with the server's time when the page is next opened
  const onRecord = (r: Pick<DashboardRecord, "id" | "version" | "dashboard" | "layoutRevision">, changed?: string[]) => {
    setShown((s) => (s ? { ...s, ...r, title: r.dashboard.title, updatedAt: new Date(now()).toISOString(), sourceLocked: s.sourceLocked || r.dashboard.widgets.length > 0 } : s));
    if (changed && changed.length > 0) setWashed({ ids: changed, scrolled: scrolled.current });
  };
  async function reload(): Promise<number | undefined> {
    if (!shown) return undefined;
    try {
      const r = await api.getDashboard(shown.id);
      setShown((s) => (s ? { ...s, id: r.id, version: r.version, layoutRevision: r.layoutRevision ?? 0, dashboard: r.dashboard, title: r.title, updatedAt: r.updatedAt, sourceLocked: (r.sourceLocked ?? s.sourceLocked ?? false) || r.dashboard.widgets.length > 0, ...(r.access && { access: r.access }) } : s));
      return r.version;
    } catch {
      return undefined;
    }
  }
  // ---- the layout: a function of the widgets, the conversation and whether the person can send ("When the start screen shows")
  const widgetCount = shown?.dashboard.widgets.length ?? 0;
  const canSend = editor && (!id || (atLeast(shown?.access, "edit") && hasUse));
  const convHere = conv !== undefined && conv.id === id;
  const hasConv = started || (convHere && (conv.count > 0 || conv.turn));
  // loading: a stored dashboard is not laid out before it and its conversation are loaded; start: no widget, no conversation, can send; conv: no widget and a conversation
  // (the first request included); viewer: no widget, no conversation, cannot send
  type Layout = "loading" | "dashboard" | "start" | "conv" | "viewer" | "none";
  let layout: Layout;
  if (!id) layout = !editor ? "none" : started ? "conv" : "start";
  else if (!shown) layout = "loading";
  else if (widgetCount > 0) layout = "dashboard";
  else if (sources.state === "loading" || !(started || (convHere && conv.settled))) layout = "loading";
  else layout = hasConv ? "conv" : canSend ? "start" : "viewer";
  const panelShown = layout === "dashboard" || layout === "conv";
  const startSourceId = id ? sourceId : draftPick;
  const draftSourceName = list.find((s) => s.id === draftPick)?.name ?? "";
  // an idea card on an emptied dashboard puts its text in the panel's box (the panel opens first)
  const ideaToPanel = (text: string) => setDraft((d) => ({ text, n: (d?.n ?? 0) + 1, idea: true, for: id }));
  // the trigger of the start screen changes the source of a draft, or moves a stored dashboard that never had a widget (the server fixes it once one has been)
  const changeable = !id || (canSend && !shown?.sourceLocked && list.length > 0);

  // the canvas keeps the dashboard filters; the menu's Copy for AI reads them when it is clicked
  const chosenFilters = useRef<RequestFilter[]>([]);
  const header = useDashboardHeader({
    record: id ? shown : null,
    sourceName,
    sourcePending: sources.state === "loading" && !!shown?.sourceId,
    ...(sources.state === "ok" && shown?.sourceId && sourceKnown && { sourceHref: `#/sources/${encodeURIComponent(shown.sourceId)}` }),
    hasUse,
    updatedAt: shown?.updatedAt,
    onRecord,
    // an open source is visible to every role, so a source that is not in the list (and the list is loaded) is restricted
    sourceRestricted: sources.state === "ok" && !!shown?.sourceId && (!sourceKnown || list.find((s) => s.id === shown.sourceId)?.restricted === true),
    onGone: () => setGone(true),
    onAccess: (access) => setShown((s) => (s ? { ...s, access } : s)),
    filters: chosenFilters,
    building: building && widgetCount === 0,
    hideMeta: layout === "start" || layout === "loading",
  });

  // one panel per dashboard, so a late answer of dashboard A cannot touch B's field; a draft's own first request moves the address to the dashboard it stored and keeps its panel
  const panelKey = useRef({ id, key: id ?? "new" });
  if (panelKey.current.id !== id) panelKey.current = { id, key: panelKey.current.id === undefined && shown?.id === id ? panelKey.current.key : (id ?? "new") };

  if (gone || notFound) return <NotFound kind="dashboard" />;

  const scopeWidget = scopeId ? shown?.dashboard.widgets.find((w) => w.id === scopeId) : undefined;
  const sheet = !wide;
  const panel = sheet || !panelShown ? 0 : collapsed ? STRIP_WIDTH : PANEL_WIDTH;
  const draftUntitled = draftTitle.trim() === "";

  return (
    <AccessContext.Provider value={shown?.access}>
    <ValueRulesContext.Provider value={valueRules}>
    <div className="dash-page" style={{ "--pl-topbar": `${topbar}px` } as React.CSSProperties}>
      {(shown || (!id && editor)) && (
        <Side sheet={sheet} top={topbar} hidden={!panelShown}>
        <AskAi
          key={panelKey.current.key}
          record={shown ? { id: shown.id, version: shown.version, layoutRevision: shown.layoutRevision, dashboard: shown.dashboard } : null}
          sourceId={id ? sourceId : draftPick}
          {...(!id && { onStore: store })}
          editor={canSend}
          scope={scopeWidget && { id: scopeWidget.id, title: titleOf(scopeWidget), type: scopeWidget.component as string }}
          onClearScope={() => setScopeId(undefined)}
          draft={draft?.for === id ? draft : undefined}
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}
          sheet={sheet}
          visible={panelShown}
          onConversation={setConv}
          first={first}
          onFirstTaken={() => setFirst(undefined)}
          onFirstDone={() => setBuilding(false)}
          onRecord={onRecord}
          onReload={reload}
          onHover={peek}
          onReveal={reveal}
          onOpenHistory={header.openHistory}
          lowIds={lowIds}
          sources={ordered}
          sourceLocked={shown?.sourceLocked === true}
          onChangeSource={changeSourceInChat}
          onBackToStart={backToStart}
          {...(admin && { onSourceAdded: addedToList })}
        />
        </Side>
      )}
      <Screen
        title={id ? (shown?.title ?? "Dashboard") : draftTitle.trim() || UNTITLED}
        {...(!id &&
          editor && {
            // a draft's header: the title as text (the placeholder in `text-subtle` while none is typed), the pencil after it, no link back and no menu; the meta row comes with the first request
            nested: true,
            titleSubtle: draftUntitled,
            ...(started && { back: { label: "Dashboards", href: lastDashboardsHash() } }),
            ...(started && { meta: building ? <>{draftSourceName && <><a href={`#/sources/${encodeURIComponent(draftPick)}`}>{draftSourceName}</a>{" · "}</>}{BUILDING_FIRST}</> : draftSourceName }),
            ...(editingTitle
              ? { titleEditor: <RenameField title={draftTitle} busy={false} placeholder={UNTITLED} onSave={(t) => { typedTitle(t); setEditingTitle(false); }} onCancel={() => setEditingTitle(false)} /> }
              : { titleAction: <IconButton icon={<PencilIcon />} aria-label="Rename dashboard" onClick={() => setEditingTitle(true)} />, onTitleClick: () => setEditingTitle(true) }),
          })}
        width="canvas"
        {...(id && { back: { label: "Dashboards", href: lastDashboardsHash() } })}
        {...(id && shown?.title === UNTITLED && { titleSubtle: true })}
        {...(id && shown && { meta: header.meta, menu: header.actions, titleEditor: header.titleEditor, titleAction: header.titleAction, onTitleClick: header.onTitleClick })}
      >
        {id && header.overlays}
        {/* not above a dashboard that is drawn already: its widgets would jump up when the sources arrive */}
        {sources.state === "loading" && layout !== "dashboard" && <Skeleton label="Loading sources..." />}
        {sources.state === "error" && (
          <>
            <Notice tone="error">The sources could not be loaded.</Notice>
            <Button onClick={reloadSources}>Try again</Button>
          </>
        )}
        {!editor && !id && (
          <p>
            Your role can view dashboards but not build them. <a href="#/dashboards">Go to Dashboards</a>
          </p>
        )}
        {createError && (
          <>
            <Notice tone="error">{createError}</Notice>
            <Button onClick={() => setCreateError(undefined)}>Try again</Button>
          </>
        )}
        {loadError && (
          <>
            <Notice tone="error">The dashboard could not be loaded.</Notice>
            <Button onClick={() => setReloadKey((n) => n + 1)}>Try again</Button>
          </>
        )}
        {id && !loadError && layout === "loading" && sources.state !== "loading" && <Skeleton label="Loading dashboard..." />}
        {layout === "start" && sources.state === "ok" && (
          <StartScreen
            sources={ordered}
            admin={admin}
            sourceId={startSourceId}
            changeable={changeable}
            text={startText}
            onText={typedStart}
            onSource={(sid) => (id ? changeSource(sid) : void setDraftSource(sid))}
            onAdded={admin ? (id ? addedToStored : addedSource) : undefined}
            onSend={startFirst}
          />
        )}
        {layout === "viewer" && <EmptyForViewer />}
        {layout === "conv" && !building && (canSend ? <IdeaCanvas sourceId={startSourceId} waiting={convHere && conv.waiting} onPick={ideaToPanel} /> : <EmptyForViewer />)}
        {shown && panelShown && (
          <DashboardCanvas
            key={shown.id}
            record={shown}
            onRecord={onRecord}
            panelWidth={panel}
            scopeId={scopeId}
            onScope={setScopeId}
            hoverId={hoverId}
            onLowChange={setLowIds}
            washed={washed}
            covered={conv?.covering === true}
            filtersRef={chosenFilters}
            alertsLink={alerts}
            sourceList={sources.state === "ok" ? list : undefined}
            onAsk={(widgetId, text, keep) => {
              setScopeId(widgetId);
              setDraft((d) => ({ text, n: (d?.n ?? 0) + 1, for: id, ...(keep && { keep }) }));
            }}
          />
        )}
      </Screen>
    </div>
    </ValueRulesContext.Provider>
    </AccessContext.Provider>
  );
}

/** Beside the page the panel sticks under the app header and is as tall as what is left of the window; as a sheet it is fixed and takes no room. `hidden`: the panel is not shown (it stays mounted, so its conversation is known). */
function Side({ sheet, top, hidden, children }: { sheet: boolean; top: number; hidden: boolean; children: ReactNode }) {
  // one element in both modes, so crossing the sheet width does not remount the panel (and lose a running turn); as a sheet it takes no box of its own (`display: contents`)
  return (
    <div className="dash-chat" hidden={hidden} data-sheet={sheet ? "true" : undefined} style={sheet ? { display: "contents" } : { top, height: `calc(100vh - ${top}px)` }}>
      {children}
    </div>
  );
}
