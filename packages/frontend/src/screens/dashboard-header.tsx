import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconButton, PencilIcon, TrashIcon } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useCopy, useCopyLink } from "../copy.js";
import { useCan, useEnv, useJobs } from "../env.js";
import { useLoad } from "../hooks.js";
import { SETTINGS_CONFLICT, errorText, history, quoted, relativeTime } from "../messages.js";
import { titleOf } from "../canvas/index.js";
import { atLeast, type Dashboard, type DashboardAccess, type RequestFilter, type VersionEntry } from "../types.js";
import { chosenFilterTexts, dashboardText, type WidgetCopy } from "./dashboard-copy.js";
import { ConfirmDelete, Dialog, DialogBody, Menu, MenuDivider, MenuItem, Notice, Skeleton } from "../ui/index.js";
import { ReportDialog } from "./report-dialog.js";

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
  /** The caller may use the dashboard's source (unknown counts as yes): a copy is a new dashboard on it. */
  hasUse?: boolean;
  updatedAt: string | undefined;
  onRecord: (r: { id: string; version: number; dashboard: Dashboard }) => void;
  /** The dashboard filters the person has chosen, as the canvas keeps them (what the inspector's Copy for AI sends too). */
  filters?: { current: RequestFilter[] };
}) {
  const { api, now, navigate, replace } = useEnv();
  const role = useCan("editor");
  const { record } = p;
  // the role is the ceiling, the level on this dashboard the filter
  const editor = role && atLeast(record?.access, "edit");
  // Email report… needs the job screens: a known editor or admin role
  const jobs = useJobs();
  const [renaming, setRenaming] = useState(false);
  const [dialog, setDialog] = useState<"history" | "delete" | "report">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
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
      const r = await api.saveDashboard(record.id, record.version, { ...record.dashboard, title });
      p.onRecord({ id: r.id, version: r.version, dashboard: r.dashboard });
      setRenaming(false);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? SETTINGS_CONFLICT : errorText(e));
    }
    setBusy(false);
  }

  const meta: ReactNode = record && (
    <>
      {p.sourceName && `${p.sourceName} · `}
      {plural(record.dashboard.widgets.length, "widget")}
      {p.updatedAt && (
        <>
          {" · Updated "}
          <time dateTime={p.updatedAt} title={new Date(p.updatedAt).toLocaleString("en-US")}>
            {relativeTime(new Date(p.updatedAt).getTime(), now())}
          </time>
        </>
      )}
    </>
  );

  // three groups (app-navigation "Dashboard page header"): copy and email; rename, duplicate and history; delete
  const actions = record && (
    <>
      {editor && !renaming && <IconButton icon={<PencilIcon />} aria-label="Rename dashboard" onClick={() => setRenaming(true)} />}
      <Menu label="Dashboard actions">
        <MenuItem keepOpen onSelect={link.copy}>
          {link.text}
        </MenuItem>
        <MenuItem keepOpen onSelect={forAi.copy}>
          {forAi.text}
        </MenuItem>
        {editor && jobs && <MenuItem onSelect={() => setDialog("report")}>Email report…</MenuItem>}
        <MenuDivider />
        {editor && <MenuItem onSelect={() => setRenaming(true)}>Rename</MenuItem>}
        {role && p.hasUse !== false && <MenuItem onSelect={() => void duplicate()}>Duplicate</MenuItem>}
        <MenuItem onSelect={() => setDialog("history")}>Version history</MenuItem>
        {editor && (
          <>
            <MenuDivider />
            <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => setDialog("delete")}>
              Delete dashboard
            </MenuItem>
          </>
        )}
      </Menu>
    </>
  );

  const titleEditor = renaming && record && <RenameField title={record.title} busy={busy} onSave={(t) => void rename(t)} onCancel={() => { setRenaming(false); setError(undefined); }} />;

  const overlays = (
    <>
      {error && dialog !== "delete" && <Notice tone="error">{error}</Notice>}
      {dialog === "history" && record && <VersionHistory id={record.id} onClose={() => setDialog(undefined)} />}
      {dialog === "report" && record && <ReportDialog dashboardId={record.id} onClose={() => setDialog(undefined)} onSaved={() => setDialog(undefined)} />}
      {dialog === "delete" && record && (
        <ConfirmDelete
          title={`Delete ${quoted(record.title)}?`}
          text={
            "The dashboard and its version history will be deleted. This can’t be undone."
          }
          confirm="Delete dashboard"
          busy={busy}
          error={error}
          onConfirm={() => void remove()}
          onCancel={() => { setDialog(undefined); setError(undefined); }}
        />
      )}
    </>
  );
  return { meta, actions, titleEditor: titleEditor || undefined, overlays };
}

/** The title as an input: Enter or leaving the field saves (an empty or unchanged value cancels), Escape cancels. */
function RenameField({ title, busy, onSave, onCancel }: { title: string; busy: boolean; onSave: (t: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  // one save or cancel per opening: Enter, then the blur it causes, must not save twice; a failed save re-arms the field
  const done = useRef(false);
  // Enter and Escape close the field from the keyboard: then the heading takes focus; a blur keeps the focus where the user put it
  const byKey = useRef(false);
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
  useEffect(
    () => () => {
      requestAnimationFrame(() => {
        const a = document.activeElement;
        if (byKey.current || !a || a === document.body) document.querySelector<HTMLElement>("main h1")?.focus();
      });
    },
    [],
  );
  const t = draft.trim();
  const commit = (key: boolean) => {
    if (done.current) return;
    done.current = true;
    byKey.current = key;
    if (t === "" || t === title) onCancel();
    else onSave(t);
  };
  return (
    <input
      ref={input}
      className="title-input"
      aria-label="Dashboard title"
      value={draft}
      maxLength={TITLE_MAX}
      disabled={busy}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (!busy && document.hasFocus()) commit(false);
      }}
      onKeyDown={(e) => {
        // an Enter or Escape that ends an IME composition is not a save or a cancel
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape") {
          e.preventDefault();
          done.current = true;
          byKey.current = true;
          onCancel();
        } else if (e.key === "Enter") {
          e.preventDefault();
          commit(true);
        }
      }}
    />
  );
}

const reasonText = (e: VersionEntry): string =>
  e.reason === "generate" ? history.created(e.request ?? "") : e.reason === "edit" ? history.aiEdit(e.request ?? "") : e.reason === "create" ? "Created" : e.reason === "revert" ? "Restored an earlier version" : "Saved";

/** The dashboard's versions, newest first, read-only (a widget's own History in its inspector can undo). */
function VersionHistory({ id, onClose }: { id: string; onClose: () => void }) {
  const { api, now } = useEnv();
  const [load] = useLoad((s) => api.listVersions(id, undefined, s), [id]);
  return (
    <Dialog type="confirm" role="dialog" title="Version history" onClose={onClose}>
      <DialogBody>
        {load.state === "loading" && <Skeleton />}
        {load.state === "error" && <Notice tone="error">The history could not be loaded.</Notice>}
        {load.state === "ok" && (
          <ul className="history__list">
            {load.data.versions.map((v) => (
              <li key={v.version}>
                <span>{`Version ${v.version}: ${reasonText(v)}`}</span>
                <span className="help" title={new Date(v.createdAt).toLocaleString("en-US")}>
                  {relativeTime(new Date(v.createdAt).getTime(), now())}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DialogBody>
    </Dialog>
  );
}
