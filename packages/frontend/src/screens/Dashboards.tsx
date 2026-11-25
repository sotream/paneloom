import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DashboardCard, DatabaseIcon, EmptyState, LayoutGridIcon, LinkIcon, TrashIcon } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useCopyLink } from "../copy.js";
import { useLoad } from "../hooks.js";
import { NEUTRAL_SOURCE, SETTINGS_CONFLICT, errorText, quoted, relativeTime } from "../messages.js";
import { atLeast, type DashboardSummary } from "../types.js";
import { NewDashboardButton } from "../new-dashboard.js";
import { copyTitle, TITLE_MAX } from "./dashboard-header.js";
import { Button, ConfirmDelete, LinkButton, Menu, MenuDivider, MenuItem, Notice, Screen, Skeleton } from "../ui/index.js";

export function Dashboards() {
  const { api, now, navigate } = useEnv();
  const editor = useCan("editor");
  const admin = useCan("admin");
  const [load, reload, set] = useLoad(async (s) => {
    const [d, src] = await Promise.all([api.listDashboards(s), api.listSources(s)]);
    return { dashboards: d.dashboards, names: new Map(src.sources.map((x) => [x.id, x.name])), sources: src.sources.length };
  }, []);
  const [target, setTarget] = useState<{ id: string; title: string }>();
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
    <Screen title="Dashboards" width="page">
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
          <ul className="pl-card-grid pl-card-grid--dashboards">
            {load.data.dashboards.map((d) => (
              <li key={d.id}>
                <DashboardCard
                  name={d.title}
                  href={`#/dashboards/${encodeURIComponent(d.id)}`}
                  widgets={d.layout}
                  widgetCount={d.widgetCount}
                  restricted={d.restricted === true}
                  source={load.data.names.get(d.sourceId) ?? NEUTRAL_SOURCE}
                  updated={
                    <time dateTime={d.updatedAt} title={new Date(d.updatedAt).toLocaleString("en-US")}>
                      {relativeTime(new Date(d.updatedAt).getTime(), now())}
                    </time>
                  }
                  menu={<CardMenu summary={d} editor={editor} onRename={() => setRenaming(d.id)} onDuplicate={() => void duplicate(d.id)} onDelete={() => setTarget({ id: d.id, title: d.title })} />}
                  renaming={renaming === d.id ? <CardRename title={d.title} onSave={(t, byKey) => void rename(d.id, t, byKey)} onCancel={(byKey) => endRename(d.id, byKey)} /> : undefined}
                />
              </li>
            ))}
          </ul>
        ))}
      {target && (
        <ConfirmDelete
          title={`Delete ${quoted(target.title)}?`}
          text={
            "The dashboard and its version history will be deleted. This can’t be undone."
          }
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
      <EmptyState icon={<LayoutGridIcon />} heading="No dashboards yet">
        Dashboards your team creates will appear here.
      </EmptyState>
    );
  // only an admin can add a source: an editor is told to ask, with no button
  if (!hasSources && !admin)
    return (
      <EmptyState icon={<DatabaseIcon />} heading="No data yet">
        Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here.
      </EmptyState>
    );
  if (!hasSources)
    return (
      <EmptyState icon={<LayoutGridIcon />} heading="Add your data" actions={<LinkButton href="#/sources">Add your data</LinkButton>}>
        Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database.
      </EmptyState>
    );
  return (
    <EmptyState icon={<LayoutGridIcon />} heading="Build your first dashboard" actions={<NewDashboardButton>New dashboard</NewDashboardButton>}>
      Describe what you want to see. Paneloom picks the widgets and shows the query behind every number.
    </EmptyState>
  );
}

/** The card's "⋯": a sibling of the card's link (a button inside a link is invalid), shown on hover and on focus within the card. */
function CardMenu({ summary, editor, onRename, onDuplicate, onDelete }: { summary: DashboardSummary; editor: boolean; onRename: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const { text, copy } = useCopyLink(summary.id);
  // the role is the ceiling, the row's level the filter (no level: an older server, the role alone); Duplicate makes the caller's own copy of what they can see
  const changes = editor && atLeast(summary.level === undefined ? undefined : { level: summary.level }, "edit");
  return (
    <Menu label={`Actions for ${summary.title}`}>
      {changes && <MenuItem onSelect={onRename}>Rename</MenuItem>}
      {editor && <MenuItem onSelect={onDuplicate}>Duplicate</MenuItem>}
      <MenuItem icon={<LinkIcon />} keepOpen onSelect={copy}>
        {text}
      </MenuItem>
      {changes && (
        <>
          <MenuDivider />
          <MenuItem icon={<TrashIcon />} tone="danger" onSelect={onDelete}>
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
