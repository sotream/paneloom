import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError, isAbort } from "../api.js";
import { DashboardCanvas, titleOf } from "../canvas/index.js";
import { AskAi } from "../chat/panel.js";
import { COLLAPSED_KEY, emptyDashboard, LAST_SOURCE_KEY, PANEL_WIDTH, SHEET_BELOW, STRIP_WIDTH, readStored, writeStored } from "../chat/model.js";
import { AccessContext, useCan, useEnv } from "../env.js";
import { useLoad, useMedia, useTopbarHeight } from "../hooks.js";
import { NEUTRAL_SOURCE, errorText, sourceErrors } from "../messages.js";
import { setCreating } from "../new-dashboard.js";
import { atLeast, type DashboardRecord, type RequestFilter } from "../types.js";
import { Button, Notice, Screen, Skeleton } from "../ui/index.js";
import { useDashboardHeader } from "./dashboard-header.js";
import { NotFound } from "./NotFound.js";

type Shown = Pick<DashboardRecord, "id" | "version" | "dashboard"> & { title: string; sourceId?: string; updatedAt?: string; sourceLocked?: boolean; access?: DashboardRecord["access"] };

const UNTITLED = "Untitled dashboard";

/**
 * A dashboard page: the Ask AI panel on the left, the canvas, the inspector on the right. `#/dashboards/new` (no `id`) creates the empty dashboard on the source
 * last used (the first one the first time), puts the address of the new one in place and leaves the panel to say what to do next; while the dashboard has no widget its
 * source may be changed (the same dashboard moves; the server fixes the source once a widget has been).
 */
export function Dashboard({ id, alerts }: { id?: string; /** A deep link to a widget's alerts. */ alerts?: { widgetId: string; alertId?: string } | undefined }) {
  const { api, replace, now } = useEnv();
  const editor = useCan("editor");
  const [sources, reloadSources] = useLoad((s) => api.listSources(s), []);
  const [shown, setShown] = useState<Shown | null>(null);
  const [sourceId, setSourceId] = useState("");
  const [notFound, setNotFound] = useState(false);
  // the dashboard on screen answered the unknown-id 404 (deleted, or access taken away): back to the list through the not-found screen
  const [gone, setGone] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [createError, setCreateError] = useState<string>();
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
  const creating = useRef(false);

  const list = sources.state === "ok" ? sources.data.sources : [];
  // the list holds the sources the caller may use: a dashboard whose source is not in it cannot be generated or edited with AI by this caller (unknown until the list is loaded)
  const sourceKnown = !shown?.sourceId || list.some((s) => s.id === shown.sourceId);
  const hasUse = sources.state !== "ok" || sourceKnown;
  // the dashboard's own source name is not available when the source is not visible: a neutral label stands in
  const sourceName = sources.state === "ok" && shown?.sourceId && !sourceKnown ? NEUTRAL_SOURCE : (list.find((s) => s.id === shown?.sourceId)?.name ?? "");

  // Open by id (not for a dashboard this screen just created).
  useEffect(() => {
    if (!id) {
      setShown(null);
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

  async function create(sid: string) {
    creating.current = true;
    setCreating(true);
    setSourceId(sid);
    setCreateError(undefined);
    try {
      const r = await api.createDashboard(sid, emptyDashboard(UNTITLED));
      writeStored(LAST_SOURCE_KEY, sid);
      setShown({ id: r.id, version: r.version, dashboard: r.dashboard, title: r.title, sourceId: sid, updatedAt: new Date(now()).toISOString() });
      replace(`#/dashboards/${encodeURIComponent(r.id)}`);
    } catch (e) {
      setCreateError(errorText(e, sourceErrors));
    }
    creating.current = false;
    setCreating(false);
  }

  // `#/dashboards/new`: the empty dashboard, on the last source used
  useEffect(() => {
    if (id || !editor || sources.state !== "ok" || shown || creating.current || createError) return;
    const first = sources.data.sources;
    const last = readStored(LAST_SOURCE_KEY);
    const pick = first.find((s) => s.id === last) ?? first[0];
    if (pick) void create(pick.id);
    // `create` only reads state it sets itself
  }, [id, editor, sources, shown, createError]);

  // nothing is being created (the dashboard is shown, the create failed, or there is no source or no right to create): the New dashboard buttons are free again
  useEffect(() => {
    if (id || !editor || shown || createError || sources.state === "error" || (sources.state === "ok" && list.length === 0)) setCreating(false);
  }, [id, editor, shown, createError, sources.state, list.length]);

  // the source of a dashboard with no widget: a save of its empty document with the new source (the server keeps it fixed once a widget has been)
  async function changeSource(sid: string) {
    if (!shown || creating.current || sid === sourceId) return;
    creating.current = true;
    setCreateError(undefined);
    try {
      const r = await api.moveDashboard(shown.id, shown.version, shown.dashboard, sid);
      writeStored(LAST_SOURCE_KEY, sid);
      setSourceId(sid);
      setShown((s) => (s ? { ...s, id: r.id, version: r.version, dashboard: r.dashboard, title: r.title, sourceId: r.sourceId, updatedAt: new Date(now()).toISOString() } : s));
    } catch (e) {
      setCreateError(errorText(e, sourceErrors));
    }
    creating.current = false;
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
  const ready = !!shown || (editor && !id && sources.state === "ok" && list.length > 0 && !createError);

  return (
    <AccessContext.Provider value={shown?.access}>
    <div className="dash-page" style={{ "--pl-topbar": `${topbar}px` } as React.CSSProperties}>
      {(shown || (ready && !id)) && (
        <Side sheet={sheet} top={topbar}>
        <AskAi
          record={shown ? { id: shown.id, version: shown.version, dashboard: shown.dashboard } : null}
          sources={list}
          sourceId={sourceId}
          {...(editor && shown && shown.dashboard.widgets.length === 0 && !shown.sourceLocked && list.length > 0 && { onSource: (sid: string) => void changeSource(sid) })}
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
        width="canvas"
        {...(id && { back: { label: "Dashboards", href: "#/dashboards" } })}
        {...(id && shown && { meta: header.meta, menu: header.actions, titleEditor: header.titleEditor })}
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
        {editor && !id && sources.state === "ok" && list.length === 0 && (
          <p>
            Connect a data source first. <a href="#/sources">Go to Sources</a>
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
            {shown.dashboard.widgets.length === 0 && <p className="dash-empty">This dashboard is empty. Describe the dashboard you want in the Ask AI panel.</p>}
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
          ready && !loadError && !createError && !id && <Skeleton label="Creating your dashboard..." />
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
