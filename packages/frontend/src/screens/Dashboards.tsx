import { useEffect, useRef, useState } from "react";
import { LayoutThumbnail, LinkIcon, TrashIcon } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useCopyLink } from "../copy.js";
import { useLoad } from "../hooks.js";
import { SETTINGS_CONFLICT, errorText, quoted, relativeTime } from "../messages.js";
import type { DashboardSummary } from "../types.js";
import { copyTitle } from "./dashboard-header.js";
import { Button, ConfirmDelete, LinkButton, Menu, MenuDivider, MenuItem, Name, Notice, Screen, Skeleton } from "../ui/index.js";

export function Dashboards() {
  const { api, now, navigate } = useEnv();
  const editor = useCan("editor");
  const [load, reload, set] = useLoad(async (s) => {
    const [d, src] = await Promise.all([api.listDashboards(s), api.listSources(s)]);
    return { dashboards: d.dashboards, names: new Map(src.sources.map((x) => [x.id, x.name])), sources: src.sources.length };
  }, []);
  const [target, setTarget] = useState<{ id: string; title: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // the card whose title is being edited, and the one whose action failed
  const [renaming, setRenaming] = useState<string>();
  const [actionError, setActionError] = useState<string>();

  /** Rename saves a new version with `PUT`, Duplicate stores a copy with `POST` and opens it: the same two calls as the dashboard page's menu. */
  async function rename(id: string, title: string) {
    if (load.state !== "ok") return;
    setActionError(undefined);
    try {
      const fresh = await api.getDashboard(id);
      await api.saveDashboard(id, fresh.version, { ...fresh.dashboard, title });
      set({ ...load.data, dashboards: load.data.dashboards.map((d) => (d.id === id ? { ...d, title, updatedAt: new Date(now()).toISOString() } : d)) });
    } catch (e) {
      setActionError(e instanceof ApiError && e.status === 409 ? SETTINGS_CONFLICT : errorText(e));
    }
    setRenaming(undefined);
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
    <Screen title="Dashboards">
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
          load.data.sources === 0 ? (
            <>
              <p>
                <strong>Connect data first</strong>
              </p>
              <p>
                A dashboard is built on a data source. <a href="#/sources">Go to Sources</a>
              </p>
            </>
          ) : (
            <>
              <p>No dashboards yet.</p>
              {editor && (
                <LinkButton variant="primary" href="#/dashboards/new">
                  New dashboard
                </LinkButton>
              )}
            </>
          )
        ) : (
          <ul className="dcards">
            {load.data.dashboards.map((d) => (
              <li key={d.id} className="dcard">
                <div className="dcard__thumb">
                  <LayoutThumbnail widgets={d.layout} />
                </div>
                <div className="dcard__body">
                  <h2 className="dcard__title">
                    {renaming === d.id ? (
                      <CardRename id={d.id} title={d.title} onSave={(t) => void rename(d.id, t)} onCancel={() => setRenaming(undefined)} />
                    ) : (
                      <a className="dcard__link" data-dcard={d.id} href={`#/dashboards/${encodeURIComponent(d.id)}`}>
                        {d.title}
                      </a>
                    )}
                  </h2>
                  <p className="help">{load.data.names.get(d.sourceId) ?? ""}</p>
                  <p className="help">
                    {`${d.widgetCount} ${d.widgetCount === 1 ? "widget" : "widgets"} · Updated `}
                    <time dateTime={d.updatedAt} title={new Date(d.updatedAt).toLocaleString("en-US")}>
                      {relativeTime(new Date(d.updatedAt).getTime(), now())}
                    </time>
                  </p>
                </div>
                <CardMenu summary={d} editor={editor} onRename={() => setRenaming(d.id)} onDuplicate={() => void duplicate(d.id)} onDelete={() => setTarget({ id: d.id, title: d.title })} />
              </li>
            ))}
          </ul>
        ))}
      {target && (
        <ConfirmDelete
          title={`Delete ${quoted(target.title)}?`}
          text={
            <>
              This removes <Name>{target.title}</Name> and its history. This can’t be undone.
            </>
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

/** The card's "⋯": a sibling of the card's link (a button inside a link is invalid), shown on hover and on focus within the card. */
function CardMenu({ summary, editor, onRename, onDuplicate, onDelete }: { summary: DashboardSummary; editor: boolean; onRename: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const { text, copy } = useCopyLink(summary.id);
  return (
    <div className="dcard__menu">
      <Menu label={`Actions for ${summary.title}`}>
        {editor && <MenuItem onSelect={onRename}>Rename</MenuItem>}
        {editor && <MenuItem onSelect={onDuplicate}>Duplicate</MenuItem>}
        <MenuItem icon={<LinkIcon />} keepOpen onSelect={copy}>
          {text}
        </MenuItem>
        {editor && (
          <>
            <MenuDivider />
            <MenuItem icon={<TrashIcon />} tone="danger" onSelect={onDelete}>
              Delete dashboard
            </MenuItem>
          </>
        )}
      </Menu>
    </div>
  );
}

/** The card's title as an input: Enter saves, Escape or leaving the field cancels; focus goes back to the title's link. */
function CardRename({ id, title, onSave, onCancel }: { id: string; title: string; onSave: (title: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  // the field is gone: focus goes back to the title's link
  useEffect(() => () => void requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-dcard="${CSS.escape(id)}"]`)?.focus()), [id]);
  const t = draft.trim();
  return (
    <input
      ref={input}
      className="title-input title-input--card"
      aria-label="Dashboard title"
      value={draft}
      maxLength={120}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => !done.current && onCancel()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          done.current = true;
          onCancel();
        } else if (e.key === "Enter") {
          e.preventDefault();
          done.current = true;
          if (t === "" || t === title) onCancel();
          else onSave(t);
        }
      }}
    />
  );
}
