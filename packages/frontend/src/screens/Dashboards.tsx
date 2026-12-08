import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DashboardCard, EmptyState, FilterSelect, LinkIcon, SearchField, TrashIcon } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { ADD_DATA_LINE, useCopyLink } from "../copy.js";
import { useLoad } from "../hooks.js";
import { dashboardDeleteText, useCountsReaders, type JobCounts } from "../job-counts.js";
import { NEUTRAL_SOURCE, SETTINGS_CONFLICT, errorText, fullTime, quoted, relativeTime } from "../messages.js";
import { atLeast, type DashboardSummary } from "../types.js";
import { NewDashboardButton } from "../new-dashboard.js";
import { thumbnailRows } from "../thumbnail-rows.js";
import { compareRows, matchLine, onSource, searchRow, searchWords, sourceChoices, type Sort } from "../dashboard-search.js";
import { dashboardsHash, rememberDashboards } from "../router.js";
import { copyTitle, TITLE_MAX } from "./dashboard-header.js";
import { Button, ConfirmDelete, LinkButton, Menu, MenuDivider, MenuItem, Notice, Screen, Skeleton } from "../ui/index.js";

const NO_ROWS: DashboardSummary[] = [];
const NO_NAMES = new Map<string, string>();
const SORTS = [{ value: "updated", label: "Last updated" }, { value: "name", label: "Name A–Z" }];

/** The search text, the source and the sort come from the address (`#/dashboards?q=&source=&sort=`): typing replaces it, so Back skips the keystrokes. */
export function Dashboards({ q = "", source: sourceParam, sort: sortParam }: { q?: string; source?: string; sort?: "name" }) {
  const { api, now, navigate, replace } = useEnv();
  const editor = useCan("editor");
  const admin = useCan("admin");
  const [load, reload, set] = useLoad(async (s) => {
    const [dashboards, src] = await Promise.all([api.listAllDashboardRows(s), api.listSources(s)]);
    // `token` says which read the order belongs to: a rename changes the rows but not the token, so the card keeps its place
    return { dashboards, names: new Map(src.sources.map((x) => [x.id, x.name])), sources: src.sources.length, token: {} };
  }, []);
  const sort: Sort = sortParam === "name" ? "name" : "updated";
  const searchBox = useRef<HTMLInputElement>(null);
  const rows = load.state === "ok" ? load.data.dashboards : NO_ROWS;
  const names = load.state === "ok" ? load.data.names : NO_NAMES;
  const token = load.state === "ok" ? load.data.token : undefined;
  // the sources the list had when it was read: a chosen source stays chosen after its last dashboard is deleted ("This source has no dashboards."); a source
  // that was not in that list (gone, or the only one) is the default. Deliberately keyed by the read (`token`), not by `rows`.
  const atLoad = useMemo(() => sourceChoices(rows, names), [token]);
  const source = atLoad.length > 1 && atLoad.some((c) => c.value === sourceParam) ? sourceParam : undefined;
  const live = useMemo(() => new Set(sourceChoices(rows, names).map((c) => c.value)), [rows, names]);
  const choices = atLoad.filter((c) => live.has(c.value) || c.value === source);
  const words = searchWords(q);
  useEffect(() => rememberDashboards(dashboardsHash({ q, source: sourceParam, sort: sortParam })), [q, sourceParam, sortParam]);
  const view = (n: { q?: string; source?: string | undefined; sort?: Sort }) =>
    replace(dashboardsHash({ q: n.q ?? q, source: "source" in n ? n.source : source, sort: (n.sort ?? sort) === "name" ? "name" : undefined }));
  // the order is set when the list is read and when the sort, search or source changes, not after a rename (the person is looking at that card)
  // `rows` is left out of the deps on purpose: a rename or a delete changes the rows but must not reorder the cards
  const order = useMemo(() => new Map([...rows].sort(compareRows(sort)).map((r, i) => [r.id, i] as const)), [token, sort, q, sourceParam]);
  const shown = rows
    .filter((r) => onSource(r, source, names))
    .map((r) => ({ row: r, ...searchRow(r, names.get(r.sourceId) ?? NEUTRAL_SOURCE, words) }))
    .filter((m) => m.ok)
    .sort((a, b) => (order.get(a.row.id) ?? 0) - (order.get(b.row.id) ?? 0));
  const narrowed = words.length > 0 || source !== undefined;
  const count = narrowed ? `${shown.length} of ${rows.length} dashboards` : `${rows.length} ${rows.length === 1 ? "dashboard" : "dashboards"}`;
  const clear = () => {
    view({ q: "", source: undefined });
    searchBox.current?.focus();
  };
  const [target, setTarget] = useState<{ id: string; title: string; counts: JobCounts | null }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // the card whose title is being edited, and the one whose action failed
  const [renaming, setRenaming] = useState<string>();
  // the title's link takes focus back once the input is gone: in a layout effect after the commit that shows the link (a frame later is a race with whoever checks focus)
  const refocus = useRef<string | undefined>(undefined);
  const renamingRef = useRef<string | undefined>(undefined);
  renamingRef.current = renaming;
  // byKey: Enter or Escape closed the field, so the link takes focus; a blur keeps the focus where the user put it (unless nothing has it)
  const endRename = (id: string, byKey: boolean) => {
    // another card's field may be open by now (its save was in flight): leave that one
    if (renamingRef.current !== id) return;
    if (byKey) refocus.current = id;
    else
      requestAnimationFrame(() => {
        const a = document.activeElement;
        if (!a || a === document.body) document.querySelector<HTMLElement>(`.pl-dcard__link[href="#/dashboards/${encodeURIComponent(id)}"]`)?.focus();
      });
    setRenaming(undefined);
  };
  useLayoutEffect(() => {
    if (renaming !== undefined || refocus.current === undefined) return;
    document.querySelector<HTMLElement>(`.pl-dcard__link[href="#/dashboards/${encodeURIComponent(refocus.current)}"]`)?.focus();
    refocus.current = undefined;
  }, [renaming]);
  const [actionError, setActionError] = useState<string>();

  /** Rename saves a new version with `PUT`, Duplicate stores a copy with `POST` and opens it: the same two calls as the dashboard page's menu. */
  async function rename(id: string, title: string, byKey: boolean) {
    if (load.state !== "ok") return;
    setActionError(undefined);
    try {
      const fresh = await api.getDashboard(id);
      await api.saveDashboard(id, fresh.version, { ...fresh.dashboard, title });
      set({ ...load.data, dashboards: load.data.dashboards.map((d) => (d.id === id ? { ...d, title, updatedAt: new Date(now()).toISOString() } : d)) });
    } catch (e) {
      setActionError(e instanceof ApiError && e.status === 409 ? SETTINGS_CONFLICT : errorText(e));
    }
    endRename(id, byKey);
  }
  async function duplicate(id: string) {
    setActionError(undefined);
    try {
      const fresh = await api.getDashboard(id);
      const copy = await api.createDashboard(fresh.sourceId, { ...fresh.dashboard, title: copyTitle(fresh.title) });
      navigate(`#/dashboards/${encodeURIComponent(copy.id)}`);
    } catch (e) {
      setActionError(errorText(e));
    }
  }

  async function remove(id: string) {
    if (load.state !== "ok") return;
    setBusy(true);
    setError(undefined);
    try {
      await api.deleteDashboard(id);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) {
        setBusy(false);
        return setError(errorText(err));
      }
    }
    set({ ...load.data, dashboards: load.data.dashboards.filter((d) => d.id !== id) });
    setBusy(false);
    setTarget(undefined);
  }

  return (
    <Screen title="Dashboards" width="page" list>
      {actionError && <Notice tone="error">{actionError}</Notice>}
      {load.state === "loading" && <Skeleton />}
      {load.state === "error" && (
        <>
          <Notice tone="error">The dashboards could not be loaded.</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {load.state === "ok" &&
        (load.data.dashboards.length === 0 ? (
          <EmptyDashboards editor={editor} admin={admin} hasSources={load.data.sources > 0} />
        ) : (
          <>
            <div className="screen-toolbar screen-toolbar--dashboards">
              <SearchField ref={searchBox} className="dashboards-search" value={q} onChange={(v) => view({ q: v })} placeholder="Search dashboards and widgets" />
              {choices.length > 1 && (
                <div className="dashboards-source">
                  <FilterSelect quiet label="Source" options={choices} value={source} onChange={(v) => view({ source: v })} />
                </div>
              )}
              <div className="dashboards-sort">
                <FilterSelect quiet menuEnd noAll label="Sort" options={SORTS} value={sort} onChange={(v) => view({ sort: v === "name" ? "name" : "updated" })} />
              </div>
              <p className="dashboards-count pl-t-label" role="status" aria-live="polite">
                {count}
              </p>
            </div>
            <div>
              {shown.length === 0 ? (
                <EmptyState
                  showIllustration={false}
                  illustration="paneloom-01"
                  heading="No dashboards found"
                  actions={<Button onClick={clear}>{words.length === 0 ? "Clear source" : source === undefined ? "Clear search" : "Clear search and source"}</Button>}
                >
                  {words.length === 0 ? "This source has no dashboards." : `Nothing matches ${quoted(q.trim())}. Try another word or a widget name.`}
                </EmptyState>
              ) : (
          <ul className="pl-card-grid pl-card-grid--dashboards">
            {shown.map(({ row: d, widgets }) => (
              <li key={d.id}>
                <DashboardCard
                  name={d.title}
                  href={`#/dashboards/${encodeURIComponent(d.id)}`}
                  widgets={thumbnailRows(d.layout)}
                  widgetCount={d.widgetCount}
                  restricted={d.restricted === true}
                  {...(d.brokenWidgets ? { needsEditing: d.brokenWidgets } : {})}
                  match={widgets.length ? matchLine(widgets) : undefined}
                  source={load.data.names.get(d.sourceId) ?? NEUTRAL_SOURCE}
                  updated={
                    <time dateTime={d.updatedAt} title={fullTime(d.updatedAt)}>
                      {relativeTime(new Date(d.updatedAt).getTime(), now())}
                    </time>
                  }
                  menu={<CardMenu summary={d} editor={editor} onRename={() => setRenaming(d.id)} onDuplicate={() => void duplicate(d.id)} onDelete={(counts) => setTarget({ id: d.id, title: d.title, counts })} />}
                  renaming={renaming === d.id ? <CardRename title={d.title} onSave={(t, byKey) => void rename(d.id, t, byKey)} onCancel={(byKey) => endRename(d.id, byKey)} /> : undefined}
                />
              </li>
            ))}
          </ul>
              )}
            </div>
          </>
        ))}
      {target && (
        <ConfirmDelete
          title={`Delete ${quoted(target.title)}?`}
          text={dashboardDeleteText(target.counts)}
          confirm="Delete dashboard"
          busy={busy}
          error={error}
          onConfirm={() => void remove(target.id)}
          onCancel={() => setTarget(undefined)}
        />
      )}
    </Screen>
  );
}

/** No dashboard: with a source an editor is asked to build the first one; with none an admin is sent to Sources and an editor is told to ask an admin; anyone else is told where dashboards will appear. */
function EmptyDashboards({ editor, admin, hasSources }: { editor: boolean; admin: boolean; hasSources: boolean }) {
  if (!editor)
    return (
      <EmptyState illustration="paneloom-03" heading="No dashboards yet">
        Dashboards your team creates will appear here.
      </EmptyState>
    );
  // only an admin can add a source: an editor is told to ask, with no button
  if (!hasSources && !admin)
    return (
      <EmptyState illustration="paneloom-02" heading="No data yet">
        Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here.
      </EmptyState>
    );
  if (!hasSources)
    return (
      <EmptyState illustration="paneloom-02" heading="Add your data" actions={<LinkButton href="#/sources">Add your data</LinkButton>}>
        {ADD_DATA_LINE}
      </EmptyState>
    );
  return (
    <EmptyState illustration="paneloom-01" heading="Build your first dashboard" actions={<NewDashboardButton>New dashboard</NewDashboardButton>}>
      Describe what you want to see. Paneloom picks the widgets and shows the query behind every number.
    </EmptyState>
  );
}

/** The card's "⋯": a sibling of the card's link (a button inside a link is invalid), shown on hover and on focus within the card. */
function CardMenu({ summary, editor, onRename, onDuplicate, onDelete }: { summary: DashboardSummary; editor: boolean; onRename: () => void; onDuplicate: () => void; onDelete: (counts: JobCounts | null) => void }) {
  const { api } = useEnv();
  const { text, copy } = useCopyLink(summary.id);
  const reader = useCountsReaders()(summary.id, () => api.dashboardJobCounts(summary.id));
  // the role is the ceiling, the row's level the filter (no level: an older server, the role alone); Duplicate makes the caller's own copy of what they can see
  const changes = editor && atLeast(summary.level === undefined ? undefined : { level: summary.level }, "edit");
  return (
    <Menu label={`Actions for ${summary.title}`} onOpen={changes ? reader.start : undefined}>
      {changes && <MenuItem onSelect={onRename}>Rename</MenuItem>}
      {editor && <MenuItem onSelect={onDuplicate}>Duplicate</MenuItem>}
      <MenuItem icon={<LinkIcon />} keepOpen onSelect={copy}>
        {text}
      </MenuItem>
      {changes && (
        <>
          <MenuDivider />
          <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => reader.press(onDelete)}>
            Delete dashboard
          </MenuItem>
        </>
      )}
    </Menu>
  );
}

/** The card's title as an input: Enter or leaving the field saves (an empty or unchanged value cancels), Escape cancels; focus goes back to the title's link after Enter or Escape. */
function CardRename({ title, onSave, onCancel }: { title: string; onSave: (title: string, byKey: boolean) => void; onCancel: (byKey: boolean) => void }) {
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const t = draft.trim();
  // Enter, then the blur it causes, saves once
  const commit = (byKey: boolean) => {
    if (done.current) return;
    done.current = true;
    if (t === "" || t === title) onCancel(byKey);
    else onSave(t, byKey);
  };
  return (
    <input
      ref={input}
      className="title-input--card"
      aria-label="Dashboard title"
      value={draft}
      maxLength={TITLE_MAX}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (document.hasFocus()) commit(false);
      }}
      onKeyDown={(e) => {
        // an Enter or Escape that ends an IME composition is not a save or a cancel
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape") {
          e.preventDefault();
          done.current = true;
          onCancel(true);
        } else if (e.key === "Enter") {
          e.preventDefault();
          commit(true);
        }
      }}
    />
  );
}
