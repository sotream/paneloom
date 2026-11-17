import { useState } from "react";
import { LayoutThumbnail, LinkIcon, TrashIcon } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useCopyLink } from "../copy.js";
import { useLoad } from "../hooks.js";
import { errorText, quoted, relativeTime } from "../messages.js";
import type { DashboardSummary } from "../types.js";
import { Button, ConfirmDelete, LinkButton, Menu, MenuDivider, MenuItem, Name, Notice, Screen, Skeleton } from "../ui/index.js";

export function Dashboards() {
  const { api, now } = useEnv();
  const editor = useCan("editor");
  const [load, reload, set] = useLoad(async (s) => {
    const [d, src] = await Promise.all([api.listDashboards(s), api.listSources(s)]);
    return { dashboards: d.dashboards, names: new Map(src.sources.map((x) => [x.id, x.name])), sources: src.sources.length };
  }, []);
  const [target, setTarget] = useState<{ id: string; title: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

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
                    <a className="dcard__link" href={`#/dashboards/${encodeURIComponent(d.id)}`}>
                      {d.title}
                    </a>
                  </h2>
                  <p className="help">{load.data.names.get(d.sourceId) ?? ""}</p>
                  <p className="help">
                    {`${d.widgetCount} ${d.widgetCount === 1 ? "widget" : "widgets"} · Updated `}
                    <time dateTime={d.updatedAt} title={new Date(d.updatedAt).toLocaleString("en-US")}>
                      {relativeTime(new Date(d.updatedAt).getTime(), now())}
                    </time>
                  </p>
                </div>
                <CardMenu summary={d} editor={editor} onDelete={() => setTarget({ id: d.id, title: d.title })} />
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
function CardMenu({ summary, editor, onDelete }: { summary: DashboardSummary; editor: boolean; onDelete: () => void }) {
  const { text, copy } = useCopyLink(summary.id);
  return (
    <div className="dcard__menu">
      <Menu label={`Actions for ${summary.title}`}>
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
