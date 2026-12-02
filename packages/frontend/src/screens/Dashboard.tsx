import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError, isAbort } from "../api.js";
import { DashboardCanvas, titleOf } from "../canvas/index.js";
import { AskAi } from "../chat/panel.js";
import { COLLAPSED_KEY, carried, emptyDashboard, PANEL_WIDTH, SHEET_BELOW, STRIP_WIDTH, readStored, writeStored } from "../chat/model.js";
import { IconButton, Illustration, PencilIcon } from "@paneloom/design-system";
import { AccessContext, useCan, useEnv } from "../env.js";
import { useLoad, useMedia, useTopbarHeight } from "../hooks.js";
import { NEUTRAL_SOURCE, errorText, sourceErrors } from "../messages.js";
import { byNameNatural } from "../chat/source-picker.js";
import { clearDraftSource, draftSourceFromCard } from "../new-dashboard.js";
import { atLeast, type DashboardRecord, type RequestFilter, type SourceView } from "../types.js";
import { Button, Notice, Screen, Skeleton } from "../ui/index.js";
import { TITLE_MAX, useDashboardHeader } from "./dashboard-header.js";
import { NotFound } from "./NotFound.js";

type Shown = Pick<DashboardRecord, "id" | "version" | "dashboard"> & { title: string; sourceId?: string; updatedAt?: string; sourceLocked?: boolean; access?: DashboardRecord["access"] };

const UNTITLED = "Untitled dashboard";

/**
 * A dashboard page: the Ask AI panel on the left, the canvas, the inspector on the right. `#/dashboards/new` (no `id`) is a draft: nothing is stored until its first
 * request, which stores it on the chosen source with the typed title, puts the address of the stored one in place and sends the request to it. While a stored dashboard
 * has no widget its source may be changed (the same dashboard moves; the server fixes the source once a widget has been).
 */
/** The line of an empty canvas with `paneloom-07` centred 24 px above it. */
function CanvasEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="dash-empty-box">
      <Illustration name="paneloom-07" />
      <p className="dash-empty">{children}</p>
    </div>
  );
}

export function Dashboard({ id, alerts }: { id?: string; /** A deep link to a widget's alerts. */ alerts?: { widgetId: string; alertId?: string } | undefined }) {
  const { api, replace, now } = useEnv();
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
  const [reloadKey, setReloadKey] = useState(0);
  const [scopeId, setScopeId] = useState<string>();
  const [hoverId, setHoverId] = useState<string>();
  const [washed, setWashed] = useState<{ ids: string[] }>();
  const [draft, setDraft] = useState<{ text: string; n: number }>();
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
    };
  }, []);
  const heading = useRef<HTMLHeadingElement>(null);
  const draftInput = useRef<HTMLInputElement>(null);

  const list = sources.state === "ok" ? sources.data.sources : [];
  // a draft's source: the one it was opened on, else the only source; none otherwise (the box is then disabled)
  // a chosen source counts only while the list has it (a source that was removed or is not visible is not chosen)
  const chosen = draftSource && list.some((s) => s.id === draftSource) ? draftSource : undefined;
  const draftPick = chosen ?? (list.length === 1 ? list[0]!.id : "");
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
      return;
    }
    if (shown?.id === id) return;
    const c = new AbortController();
    setNotFound(false);
    setLoadError(false);
    api.getDashboard(id, c.signal).then(
      (r) => {
        setShown({ id: r.id, version: r.version, dashboard: r.dashboard, title: r.title, sourceId: r.sourceId, updatedAt: r.updatedAt, ...(r.sourceLocked !== undefined && { sourceLocked: r.sourceLocked }), ...(r.access && { access: r.access }) });
        setSourceId(r.sourceId);
      },
      (e: unknown) => {
        if (isAbort(e)) return;
        if (e instanceof ApiError && e.code === "dashboard_not_found") setNotFound(true);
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
    carried.title = "";
    if (mounted.current) {
      setSourceId(sid);
      setShown({ id: r.id, version: r.version, dashboard: r.dashboard, title: r.title, sourceId: sid, updatedAt: new Date(now()).toISOString() });
      replace(`#/dashboards/${encodeURIComponent(r.id)}`);
    }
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

  // the source of a dashboard with no widget: a save of its empty document with the new source (the server keeps it fixed once a widget has been)
  async function changeSource(sid: string) {
    if (!shown || moving.current || sid === sourceId) return;
    moving.current = true;
    setCreateError(undefined);
    try {
      const r = await api.moveDashboard(shown.id, shown.version, shown.dashboard, sid);
      setSourceId(sid);
      setShown((s) => (s ? { ...s, id: r.id, version: r.version, dashboard: r.dashboard, title: r.title, sourceId: r.sourceId, updatedAt: new Date(now()).toISOString() } : s));
    } catch (e) {
      setCreateError(errorText(e, sourceErrors));
    }
    moving.current = false;
  }

  // a new version (a chat turn, an undo, an applied removal, a manual save, a rename) is dated now: the list answers with the server's time when the page is next opened
  const onRecord = (r: Pick<DashboardRecord, "id" | "version" | "dashboard">, changed?: string[]) => {
    setShown((s) => (s ? { ...s, ...r, title: r.dashboard.title, updatedAt: new Date(now()).toISOString(), sourceLocked: s.sourceLocked || r.dashboard.widgets.length > 0 } : s));
    if (changed && changed.length > 0) setWashed({ ids: changed });
  };
  async function reload(): Promise<number | undefined> {
    if (!shown) return undefined;
    try {
      const r = await api.getDashboard(shown.id);
      setShown((s) => (s ? { ...s, id: r.id, version: r.version, dashboard: r.dashboard, title: r.title, updatedAt: r.updatedAt, sourceLocked: (r.sourceLocked ?? s.sourceLocked ?? false) || r.dashboard.widgets.length > 0, ...(r.access && { access: r.access }) } : s));
      return r.version;
    } catch {
      return undefined;
    }
  }
  // the canvas keeps the dashboard filters; the menu's Copy for AI reads them when it is clicked
  const chosenFilters = useRef<RequestFilter[]>([]);
  const header = useDashboardHeader({
    record: id ? shown : null,
    sourceName,
    hasUse,
    updatedAt: shown?.updatedAt,
    onRecord,
    // an open source is visible to every role, so a source that is not in the list (and the list is loaded) is restricted
    sourceRestricted: sources.state === "ok" && !!shown?.sourceId && (!sourceKnown || list.find((s) => s.id === shown.sourceId)?.restricted === true),
    onGone: () => setGone(true),
    onAccess: (access) => setShown((s) => (s ? { ...s, access } : s)),
    filters: chosenFilters,
  });

  if (gone) return <NotFound />;
  if (notFound) {
    return (
      <Screen title="Dashboard not found">
        <p>
          <a href="#/dashboards">Go to Dashboards</a>
        </p>
      </Screen>
    );
  }

  const scopeWidget = scopeId ? shown?.dashboard.widgets.find((w) => w.id === scopeId) : undefined;
  const sheet = !wide;
  const panel = sheet ? 0 : collapsed ? STRIP_WIDTH : PANEL_WIDTH;

  return (
    <AccessContext.Provider value={shown?.access}>
    <div className="dash-page" style={{ "--pl-topbar": `${topbar}px` } as React.CSSProperties}>
      {(shown || (!id && editor)) && (
        <Side sheet={sheet} top={topbar}>
        <AskAi
          record={shown ? { id: shown.id, version: shown.version, dashboard: shown.dashboard } : null}
          sources={ordered}
          sourceId={id ? sourceId : draftPick}
          sourcesLoaded={sources.state === "ok"}
          {...(!id
            ? { onSource: (sid: string) => setDraftSource(sid), onStore: store, ...(admin && { onAdded: addedSource }) }
            : editor && shown && shown.dashboard.widgets.length === 0 && !shown.sourceLocked && list.length > 0 && { onSource: (sid: string) => void changeSource(sid), ...(admin && { onAdded: addedToStored }) })}
          editor={editor && (!id || (atLeast(shown?.access, "edit") && hasUse))}
          scope={scopeWidget && { id: scopeWidget.id, title: titleOf(scopeWidget) }}
          onClearScope={() => setScopeId(undefined)}
          draft={draft}
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}
          sheet={sheet}
          onRecord={onRecord}
          onReload={reload}
          onHover={setHoverId}
        />
        </Side>
      )}
      <Screen
        title={id ? (shown?.title ?? "Dashboard") : "New dashboard"}
        {...(!id && editor && { titleRef: heading })}
        // on a draft the pencil only focuses the title field (nothing is saved or sent)
        {...(!id && editor && { actions: <IconButton icon={<PencilIcon />} aria-label="Rename dashboard" onClick={() => { draftInput.current?.focus(); draftInput.current?.select(); }} /> })}
        width="canvas"
        {...(id && { back: { label: "Dashboards", href: "#/dashboards" } })}
        {...(id && shown && { meta: header.meta, menu: header.actions, titleEditor: header.titleEditor })}
        {...(!id &&
          editor && {
            // the route's heading is the visually hidden "New dashboard" (it takes the navigation focus); the title is the field beside it
            titleEditor: (
              <>
                <h1 ref={heading} tabIndex={-1} className="pl-sr">
                  New dashboard
                </h1>
                <input ref={draftInput} className="title-input" aria-label="Dashboard title" placeholder={UNTITLED} maxLength={TITLE_MAX} value={draftTitle} onChange={(e) => typedTitle(e.target.value)} />
              </>
            ),
          })}
      >
        {id && header.overlays}
        {sources.state === "loading" && <Skeleton label="Loading sources..." />}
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
        {shown ? (
          <>
            {shown.dashboard.widgets.length === 0 && <CanvasEmpty>This dashboard is empty. Describe the dashboard you want in the Ask AI panel.</CanvasEmpty>}
            <DashboardCanvas
              key={shown.id}
              record={shown}
              onRecord={onRecord}
              panelWidth={panel}
              scopeId={scopeId}
              onScope={setScopeId}
              hoverId={hoverId}
              washed={washed}
              filtersRef={chosenFilters}
              alertsLink={alerts}
              onAsk={(widgetId, text) => {
                setScopeId(widgetId);
                setDraft((d) => ({ text, n: (d?.n ?? 0) + 1 }));
              }}
            />
          </>
        ) : (
          // copy pending #523 (a draft's canvas line; the words for "no source" are the panel's, shown while the list is loaded)
          !id && editor && sources.state === "ok" && (
            <CanvasEmpty>
              {draftPick
                ? "This dashboard is empty. Describe the dashboard you want in the Ask AI panel."
                : list.length === 0
                  ? admin
                    ? "Add a source in the Ask AI panel to start."
                    : "Ask an admin to connect a database or upload a CSV file."
                  : "Choose a source in the Ask AI panel to start."}
            </CanvasEmpty>
          )
        )}
      </Screen>
    </div>
    </AccessContext.Provider>
  );
}

/** Beside the page the panel sticks under the app header and is as tall as what is left of the window; as a sheet it is fixed and takes no room. */
function Side({ sheet, top, children }: { sheet: boolean; top: number; children: ReactNode }) {
  return sheet ? <>{children}</> : <div className="dash-chat" style={{ top, height: `calc(100vh - ${top}px)` }}>{children}</div>;
}
