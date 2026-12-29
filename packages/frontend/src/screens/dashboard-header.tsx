import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { IconButton, PencilIcon, TrashIcon, VersionGroup, VersionRow } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useCopy, useCopyLink } from "../copy.js";
import { useCan, useEnv, useJobs } from "../env.js";
import { useLoad } from "../hooks.js";
import { CountsReader, dashboardDeleteText, type JobCounts } from "../job-counts.js";
import { BUILDING_FIRST, RESTORE_FAILED, RESTORE_FAILED_TITLE, SETTINGS_CONFLICT, clock, dateLabel, dayLabel, errorText, fullTime, quoted, relativeTime, serverTokenName } from "../messages.js";
import { entryText } from "../canvas/history.js";
import { titleOf } from "../canvas/index.js";
import { atLeast, type Dashboard, type DashboardAccess, type RequestFilter, type VersionEntry } from "../types.js";
import { chosenFilterTexts, dashboardText, type WidgetCopy } from "./dashboard-copy.js";
import { ConfirmDelete, Dialog, DialogBody, Menu, MenuDivider, MenuItem, Notice, Skeleton } from "../ui/index.js";
import { ReportDialog } from "./report-dialog.js";
import { ShareDialog } from "./share-dialog.js";

/** The title limit of the catalog. */
export const TITLE_MAX = 120;
const COPY = " (copy)";
export const copyTitle = (title: string) => `${title.slice(0, TITLE_MAX - COPY.length)}${COPY}`;

export interface HeaderRecord {
  id: string;
  version: number;
  title: string;
  sourceId?: string;
  dashboard: Dashboard;
  access?: DashboardAccess;
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * What the dashboard page adds to the screen: the metadata row, the "⋯" menu named "Dashboard actions", the inline rename and the dialogs.
 * Rename saves a new version with `PUT`; Duplicate stores a copy with `POST` and opens it; both are the existing endpoints.
 */
export function useDashboardHeader(p: {
  record: HeaderRecord | null;
  sourceName: string;
  /** The list that names the source is still loading: the meta row keeps its height and is empty, so its text does not move when the name comes. */
  sourcePending?: boolean;
  /** The source's View data page when the caller can open it (the source is in their list): the name in the meta row is a link to it; else plain text. */
  sourceHref?: string;
  /** The caller may use the dashboard's source (unknown counts as yes): a copy is a new dashboard on it. */
  hasUse?: boolean;
  updatedAt: string | undefined;
  onRecord: (r: { id: string; version: number; dashboard: Dashboard }) => void;
  /** The dashboard's source is restricted (a restricted row of the source list, or not listed): Share cannot open the dashboard. */
  sourceRestricted?: boolean;
  /** The mode or the level changed in the Share dialog: the new `access` of the dashboard. */
  onAccess?: (access: DashboardAccess) => void;
  /** The Share dialog got `404 dashboard_not_found`: show the page's not-found screen. */
  onGone?: () => void;
  /** The first request is running and the dashboard has no widget yet: the meta row reads "<source> · building the first widgets". */
  building?: boolean;
  /** The start screen is shown for this stored dashboard: no meta row (it appears with the first request). */
  hideMeta?: boolean;
  /** The dashboard filters the person has chosen, as the canvas keeps them (what the inspector's Copy for AI sends too). */
  filters?: { current: RequestFilter[] };
}) {
  const { api, now, navigate, replace, me } = useEnv();
  const role = useCan("editor");
  const { record } = p;
  // the role is the ceiling, the level on this dashboard the filter
  const editor = role && atLeast(record?.access, "edit");
  // Email report… needs the job screens: a known editor or admin role
  const jobs = useJobs();
  const [renaming, setRenaming] = useState(false);
  const [dialog, setDialog] = useState<"history" | "delete" | "report" | "share">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // the counts the delete dialog was opened with: written once, never changed while it is shown
  const [counts, setCounts] = useState<JobCounts | null>(null);
  const reader = useRef<{ id: string; r: CountsReader } | undefined>(undefined);
  const readerOf = (id: string) => (reader.current?.id === id ? reader.current.r : (reader.current = { id, r: new CountsReader(() => api.dashboardJobCounts(id)) }).r);
  const link = useCopyLink(record?.id ?? "");
  const forAi = useCopy("Copy for AI", async () => {
    if (!record) throw new Error("no dashboard");
    // the widgets' own texts, asked together with the filters chosen now; a Filter has no query worth reading on its own
    const filters = p.filters?.current;
    const widgets = record.dashboard.widgets.filter((w) => w.component !== "Filter");
    const got: WidgetCopy[] = await Promise.all(
      widgets.map((w) =>
        api.copyTexts(record.id, w.id, undefined, filters).then(
          (texts) => ({ title: titleOf(w), texts }),
          (error: unknown) => ({ title: titleOf(w), error }),
        ),
      ),
    );
    const labelOf = (id: string) => {
      const f = record.dashboard.widgets.find((w) => w.id === id);
      return f && f.component === "Filter" ? f.props.label : id;
    };
    const text = dashboardText(record.title, got, chosenFilterTexts(filters ?? [], labelOf));
    if (text === undefined) throw new Error("no widget could be copied");
    return text;
  });

  async function duplicate() {
    if (!record || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const fresh = await api.getDashboard(record.id);
      const copy = await api.createDashboard(fresh.sourceId, { ...fresh.dashboard, title: copyTitle(fresh.title) });
      navigate(`#/dashboards/${encodeURIComponent(copy.id)}`);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  }

  async function remove() {
    if (!record) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.deleteDashboard(record.id);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) {
        setBusy(false);
        return setError(errorText(e));
      }
    }
    replace("#/dashboards");
  }

  async function rename(title: string) {
    if (!record) return;
    setBusy(true);
    setError(undefined);
    try {
      const r = await api.saveDashboard(record.id, record, { ...record.dashboard, title });
      p.onRecord({ id: r.id, version: r.version, dashboard: r.dashboard });
      setRenaming(false);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? SETTINGS_CONFLICT : errorText(e));
    }
    setBusy(false);
  }

  // Share… is for a person's session (no access screen in `token` mode) holding `manage`; a dashboard with no `level` has no Share…
  const manager = role && me?.kind === "user" && record?.access?.level === "manage";
  // a grant limits someone whose role could edit: the page says so (a viewer is view-only everywhere, the chat caption says it)
  const limited = record?.access?.level === "view" && (me?.role === "editor" || me?.role === "admin");

  const name = p.sourceHref ? <a href={p.sourceHref}>{p.sourceName}</a> : p.sourceName;
  const meta: ReactNode = record && !p.hideMeta && (p.sourcePending ? "\u00a0" : p.building ? (
    <>
      {p.sourceName && <>{name}{" · "}</>}
      {BUILDING_FIRST}
    </>
  ) : (
    <>
      {p.sourceName && <>{name}{" · "}</>}
      {record.dashboard.widgets.length === 0 ? "no widgets yet" : plural(record.dashboard.widgets.length, "widget")}
      {p.updatedAt && record.dashboard.widgets.length > 0 && (
        <>
          {" · Updated "}
          <time dateTime={p.updatedAt} title={fullTime(p.updatedAt)}>
            {relativeTime(new Date(p.updatedAt).getTime(), now())}
          </time>
        </>
      )}
      {limited && " · You can view this dashboard but not edit it"}
    </>
  ));

  // three groups (app-navigation "Dashboard page header"): copy and email; rename, duplicate and history; delete
  const actions = record && (
    <>
      <Menu
        label="Dashboard actions"
        onOpen={() => {
          if (!editor || !record) return;
          readerOf(record.id).start();
        }}
      >
        <MenuItem keepOpen onSelect={link.copy}>
          {link.text}
        </MenuItem>
        <MenuItem keepOpen onSelect={forAi.copy}>
          {forAi.text}
        </MenuItem>
        {manager && <MenuItem onSelect={() => setDialog("share")}>Share…</MenuItem>}
        {editor && jobs && <MenuItem onSelect={() => setDialog("report")}>Email report…</MenuItem>}
        <MenuDivider />
        {editor && <MenuItem onSelect={() => setRenaming(true)}>Rename</MenuItem>}
        {role && p.hasUse !== false && <MenuItem onSelect={() => void duplicate()}>Duplicate</MenuItem>}
        <MenuItem onSelect={() => setDialog("history")}>Version history</MenuItem>
        {editor && (
          <>
            <MenuDivider />
            <MenuItem icon={<TrashIcon />} tone="danger"
              onSelect={() =>
                readerOf(record.id).press((c) => {
                  setCounts(c);
                  setDialog("delete");
                })
              }
            >
              Delete dashboard
            </MenuItem>
          </>
        )}
      </Menu>
    </>
  );

  // the pencil sits after the title (the header's `titleAction`); a click on the title opens the same field
  const titleAction = record && editor && !renaming && <IconButton icon={<PencilIcon />} aria-label="Rename dashboard" onClick={() => setRenaming(true)} />;
  const onTitleClick = record && editor && !renaming ? () => setRenaming(true) : undefined;

  const titleEditor = renaming && record && <RenameField title={record.title} busy={busy} onSave={(t) => void rename(t)} onCancel={() => { setRenaming(false); setError(undefined); }} />;

  const overlays = (
    <>
      {error && dialog !== "delete" && <Notice tone="error">{error}</Notice>}
      {dialog === "history" && record && <VersionHistory id={record.id} dashboard={record.dashboard} canRestore={atLeast(record.access, "edit")} onRecord={p.onRecord} onClose={() => setDialog(undefined)} />}
      {dialog === "share" && record && <ShareDialog target={{ kind: "dashboard", id: record.id, title: record.title, sourceRestricted: p.sourceRestricted === true }} onMode={p.onAccess} onGone={p.onGone} onClose={() => setDialog(undefined)} />}
      {dialog === "report" && record && <ReportDialog dashboardId={record.id} onClose={() => setDialog(undefined)} onSaved={() => setDialog(undefined)} />}
      {dialog === "delete" && record && (
        <ConfirmDelete
          title={`Delete ${quoted(record.title)}?`}
          text={dashboardDeleteText(counts)}
          confirm="Delete dashboard"
          busy={busy}
          error={error}
          onConfirm={() => void remove()}
          onCancel={() => { setDialog(undefined); setError(undefined); }}
        />
      )}
    </>
  );
  return { meta, actions, titleAction: titleAction || undefined, onTitleClick, titleEditor: titleEditor || undefined, overlays, openHistory: () => setDialog("history") };
}

/** The title as an input: Enter or leaving the field saves (an empty or unchanged value cancels), Escape cancels. */
export function RenameField({ title, busy, onSave, onCancel, placeholder }: { title: string; busy: boolean; onSave: (t: string) => void; onCancel: () => void; placeholder?: string }) {
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  // one save or cancel per opening: Enter, then the blur it causes, must not save twice; a failed save re-arms the field
  const done = useRef(false);
  const wasBusy = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  useEffect(() => {
    if (busy) {
      wasBusy.current = true;
      return;
    }
    done.current = false;
    // a failed save from Enter leaves nothing focused (the field was disabled): the user can retry; a focus the user moved stays where it is
    const a = document.activeElement;
    if (wasBusy.current && (!a || a === document.body)) input.current?.focus();
  }, [busy]);
  // a field closed from the keyboard leaves nothing focused: then the heading takes focus; a focus the user has moved meanwhile stays where it is
  useEffect(
    () => () => {
      requestAnimationFrame(() => {
        const a = document.activeElement;
        if (!a || a === document.body) document.querySelector<HTMLElement>("main h1")?.focus();
      });
    },
    [],
  );
  const t = draft.trim();
  const commit = () => {
    if (done.current) return;
    done.current = true;
    if (t === "" || t === title) onCancel();
    else onSave(t);
  };
  return (
    <input
      ref={input}
      className="title-input"
      aria-label="Dashboard title"
      {...(placeholder && { placeholder })}
      value={draft}
      maxLength={TITLE_MAX}
      disabled={busy}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (!busy && document.hasFocus()) commit();
      }}
      onKeyDown={(e) => {
        // an Enter or Escape that ends an IME composition is not a save or a cancel
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape") {
          e.preventDefault();
          done.current = true;
          onCancel();
        } else if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      }}
    />
  );
}

/** What a version did, as its row says it ("Restored an earlier version" until the list says which version a revert restored). */
function versionText(e: VersionEntry, dashboard: Dashboard, nowMs: number): string {
  if (e.reason === "revert") {
    if (!e.restoredFrom) return "Restored an earlier version";
    const at = new Date(e.restoredFrom.createdAt).getTime();
    return `Restored the version from ${dateLabel(at, nowMs)}, ${clock(at)}`;
  }
  if (e.reason === "create") return "Created";
  if (e.reason === "save" && !e.change) return "Saved";
  return entryText(e, dashboard.widgets.find((w) => w.id === e.widgetId)).text;
}

/** The dashboard's versions in groups by day, newest first; the current one has no Restore, an older one restores through `api.revert` with no confirmation (a holder below `edit` has none). */
function VersionHistory({ id, dashboard, canRestore, onRecord, onClose }: { id: string; dashboard: Dashboard; canRestore: boolean; onRecord: (r: { id: string; version: number; dashboard: Dashboard }) => void; onClose: () => void }) {
  const { api, now } = useEnv();
  const [load, reload, set] = useLoad((s) => api.listVersions(id, undefined, s), [id]);
  const [restoring, setRestoring] = useState<number>();
  const [failed, setFailed] = useState(false);
  const anchor = useRef<{ version: number; top: number } | undefined>(undefined);
  // after the refreshed list is drawn and before it is painted: put the anchor row back at its old place on screen
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = undefined;
    if (!a || load.state !== "ok") return;
    const body = document.querySelector<HTMLElement>('[role="dialog"] .pl-dialog__body');
    const row = body?.querySelectorAll(".pl-version-row")[load.data.versions.findIndex((v) => v.version === a.version)];
    if (body && row) body.scrollTop += row.getBoundingClientRect().top - a.top;
  }, [load]);
  async function restore(version: number) {
    setRestoring(version);
    setFailed(false);
    // keep the place in the list without relying on CSS scroll anchoring (Safari has none): the pressed row stays where it is on screen, unless the list is at its top
    const body = document.querySelector<HTMLElement>('[role="dialog"] .pl-dialog__body');
    const idx = load.state === "ok" ? load.data.versions.findIndex((v) => v.version === version) : -1;
    const row = idx >= 0 ? body?.querySelectorAll(".pl-version-row")[idx] : undefined;
    anchor.current = body && row && body.scrollTop > 0 ? { version, top: row.getBoundingClientRect().top } : undefined;
    try {
      const r = await api.revert(id, version);
      onRecord({ id: r.id, version: r.version, dashboard: r.dashboard });
      await api.listVersions(id).then(set, reload);
      // the pressed button is gone: focus goes to Close (one dialog is open)
      document.querySelector<HTMLElement>('[role="dialog"] .pl-dialog__close')?.focus();
    } catch {
      setFailed(true);
    }
    setRestoring(undefined);
  }
  const groups: { day: string; rows: VersionEntry[] }[] = [];
  if (load.state === "ok") {
    for (const v of load.data.versions) {
      const day = dayLabel(new Date(v.createdAt).getTime(), now());
      if (groups[groups.length - 1]?.day === day) groups[groups.length - 1]?.rows.push(v);
      else groups.push({ day, rows: [v] });
    }
  }
  const newest = load.state === "ok" ? load.data.versions[0]?.version : undefined;
  const restoredVersion = load.state === "ok" && load.data.versions[0]?.restoredUnchanged ? load.data.versions[0].restoredFrom?.version : undefined;
  return (
    <Dialog type="list" title="Version history" onClose={onClose}>
      <DialogBody>
        {failed && (
          <Notice tone="error" title={RESTORE_FAILED_TITLE}>
            {RESTORE_FAILED}
          </Notice>
        )}
        {load.state === "loading" && <Skeleton />}
        {load.state === "error" && <Notice tone="error">The history could not be loaded.</Notice>}
        {groups.map((g) => (
          <VersionGroup key={g.day} day={g.day}>
            {g.rows.map((v) => {
              const current = v.version === newest;
              const who = v.reason === "generate" || v.reason === "edit" ? "AI · " : v.actor ? `${v.actor.you ? "You" : serverTokenName(v.actor.label)} · ` : "";
              return (
                <VersionRow
                  key={v.version}
                  text={versionText(v, dashboard, now())}
                  meta={`${who}${clock(new Date(v.createdAt).getTime())}`}
                  current={current}
                  restored={v.version === restoredVersion}
                  onRestore={canRestore && !current ? () => void restore(v.version) : undefined}
                  restoring={restoring === v.version}
                  disabled={restoring !== undefined}
                />
              );
            })}
          </VersionGroup>
        ))}
      </DialogBody>
    </Dialog>
  );
}
