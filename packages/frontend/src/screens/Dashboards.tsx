import { useState } from "react";
import { ApiError } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { errorText } from "../messages.js";
import { Button, ConfirmDelete, Notice, Screen, Skeleton } from "../ui/index.js";

export function Dashboards() {
  const { api } = useEnv();
  const editor = useCan("editor");
  const [load, reload, set] = useLoad(async (s) => {
    const [d, src] = await Promise.all([api.listDashboards(s), api.listSources(s)]);
    return { dashboards: d.dashboards, names: new Map(src.sources.map((x) => [x.id, x.name])) };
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
          <Notice tone="danger">The dashboards could not be loaded.</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {load.state === "ok" &&
        (load.data.dashboards.length === 0 ? (
          <p>
            No dashboards yet. {editor && <a href="#/build">Build one</a>}
          </p>
        ) : (
          <ul className="list">
            {load.data.dashboards.map((d) => (
              <li key={d.id} className="list-item">
                <span className="grow">
                  <a href={`#/build/${encodeURIComponent(d.id)}`}>{d.title}</a>
                  <span className="help">{load.data.names.get(d.sourceId) ?? ""}</span>
                  <span className="help">{`Updated ${new Date(d.updatedAt).toLocaleString("en-US")}`}</span>
                </span>
                {editor && (
                  <Button variant="danger" aria-label={`Delete ${d.title}`} onClick={() => setTarget({ id: d.id, title: d.title })}>
                    Delete
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ))}
      {target && (
        <ConfirmDelete
          title={`Delete ${target.title}?`}
          text="This removes the dashboard and its history."
          busy={busy}
          error={error}
          onConfirm={() => void remove(target.id)}
          onCancel={() => setTarget(undefined)}
        />
      )}
    </Screen>
  );
}
