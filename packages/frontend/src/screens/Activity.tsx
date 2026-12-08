import { Fragment, useMemo, useRef, useState } from "react";
import { ActivityCode, ActivityDay, ActivityRow, ActivityTable, Button as DsButton, RunDetail, RunDetails, SearchableSelect, type SelectOption } from "@paneloom/design-system";
import type { ActivityEntry } from "../api.js";
import { ACTIVITY_FAILED, ACTIVITY_NONE, ACTIVITY_NO_MATCH, KIND_WORDS, byText, dashboardCell, eventLines, kindText, statusView, tookText } from "../activity-texts.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { dayText } from "../messages.js";
import { clock, dayHeading } from "../job-texts.js";
import { Button, CopyButton, NativeSelect, Notice, Skeleton } from "../ui/index.js";

/** Settings · Activity (activity-log): the audit log for an admin, read only. It sends only `GET` requests and shows a fixed set of fields, never `actor.id`. */
export function Activity() {
  const { api } = useEnv();
  const [kind, setKind] = useState("");
  const [dashboardId, setDashboardId] = useState("");
  const [dash, reloadDash] = useLoad(async (s) => (await api.listAllDashboards(s)).sort((a, b) => a.title.localeCompare(b.title)), []);
  const titles = useMemo(() => new Map(dash.state === "ok" ? dash.data.map((d) => [d.id, d.title]) : []), [dash]);
  const filtered = kind !== "" || dashboardId !== "";
  const clear = () => {
    setKind("");
    setDashboardId("");
  };
  return (
    <section aria-label="Activity" className="activity-tab">
      <div className="screen-toolbar">
        <div className="activity-filters">
          <NativeSelect aria-label="Event" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">All events</option>
            {KIND_WORDS.map(([k, word]) => (
              <option key={k} value={k}>{word}</option>
            ))}
          </NativeSelect>
          <SearchableSelect
            label="Dashboard"
            value={dashboardId}
            onChange={setDashboardId}
            leading={{ value: "", label: "All dashboards" }}
            options={dashboardOptions(dash.state === "ok" ? dash.data : [])}
            searchLabel="Search dashboards"
            noMatch="No dashboards match"
          />
        </div>
      </div>
      {dash.state === "loading" && <Skeleton />}
      {dash.state === "error" && <Failed onRetry={reloadDash} />}
      {dash.state === "ok" && <ActivityList kind={kind} dashboardId={dashboardId} titles={titles} filtered={filtered} onClear={clear} />}
    </section>
  );
}

/** The dashboards by title; when two or more share a title each of them shows its creation date as secondary text, and a unique title shows none. */
function dashboardOptions(dashboards: { id: string; title: string; createdAt?: string }[]): SelectOption[] {
  const count = new Map<string, number>();
  for (const d of dashboards) count.set(d.title, (count.get(d.title) ?? 0) + 1);
  return dashboards.map((d) => ({ value: d.id, label: d.title, ...((count.get(d.title) ?? 0) > 1 && d.createdAt && { trailing: dayText(d.createdAt) }) }));
}

function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <>
      <Notice tone="error">{ACTIVITY_FAILED}</Notice>
      <Button onClick={onRetry}>Try again</Button>
    </>
  );
}

/** The list for one choice of filters. A change of filters starts again from the first page, and the rows shown stay on screen until the new first page arrives (no collapse and regrow). */
function ActivityList({ kind, dashboardId, titles, filtered, onClear }: { kind: string; dashboardId: string; titles: ReadonlyMap<string, string>; filtered: boolean; onClear: () => void }) {
  const { api, now } = useEnv();
  const filter = { ...(kind && { kind }), ...(dashboardId && { dashboardId }) };
  const [load, reload] = useLoad((s) => api.listActivity(filter, s), [kind, dashboardId]);
  const fkey = `${kind}|${dashboardId}`;
  const [olderAll, setOlder] = useState<{ key: string; runs: ActivityEntry[]; next: string | null }>();
  const older = olderAll?.key === fkey ? olderAll : undefined;
  const prev = useRef<{ runs: ActivityEntry[]; next: string | null } | undefined>(undefined);
  if (load.state === "ok") prev.current = load.data;
  const base = load.state === "ok" ? load.data : prev.current;
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const flip = (id: string) => setOpen((s) => new Set(s.has(id) ? [...s].filter((x) => x !== id) : [...s, id]));

  if (load.state === "error") return <Failed onRetry={reload} />;
  if (!base) return <Skeleton />;
  const entries = [...base.runs, ...(older?.runs ?? [])];
  const next = older ? older.next : base.next;
  if (entries.length === 0)
    return filtered ? (
      <div className="activity-empty">
        <p>{ACTIVITY_NO_MATCH}</p>
        <DsButton variant="ghost" icon={null} onClick={onClear}>Clear filters</DsButton>
      </div>
    ) : (
      <p className="activity-empty">{ACTIVITY_NONE}</p>
    );

  async function loadOlder(before: string) {
    setMore("loading");
    try {
      const page = await api.listActivity({ ...filter, before });
      setOlder((o) => ({ key: fkey, runs: [...(o?.key === fkey ? o.runs : []), ...page.runs], next: page.next }));
      setMore("idle");
    } catch {
      setMore("error");
    }
  }

  const nowMs = now();
  let day = "";
  const rows = entries.map((e) => {
    const heading = dayHeading(e.at, nowMs);
    const head = heading === day ? null : <ActivityDay>{heading}</ActivityDay>;
    day = heading;
    const status = statusView(e);
    const time = clock(e.at);
    return (
      <Fragment key={e.id}>
        {head}
        <ActivityRow
          time={time}
          event={eventLines(e, titles)}
          by={byText(e.actor)}
          dashboard={dashboardCell(e, titles)}
          status={{ text: status.text, error: status.error }}
          took={tookText(e.durationMs)}
          open={open.has(e.id)}
          onToggle={() => flip(e.id)}
          toggleLabel={`Details of the ${time} ${kindText(e.kind)}`}
          details={<Details e={e} />}
        />
      </Fragment>
    );
  });
  return (
    <>
      <ActivityTable label="Activity" header={<ActivityRow header />}>{rows}</ActivityTable>
      {next !== null && (
        <div className="activity-more">
          {more === "error" && <Notice tone="error">{ACTIVITY_FAILED}</Notice>}
          <Button size="s" disabled={more === "loading" || load.state !== "ok"} onClick={() => void loadOlder(next)}>Load older events</Button>
        </div>
      )}
    </>
  );
}

/** The details of an entry: only these fields, each when the entry has it. Never `actor.id`, never anything from outside the entry. */
function Details({ e }: { e: ActivityEntry }) {
  const params = e.params?.map((p, i) => `$${i + 1} = ${typeof p === "string" ? p : JSON.stringify(p)}`);
  const sql = e.displaySql;
  const widget = e.widgetTitle ?? e.widgetId;
  const fields = (params && params.length > 0) || widget || e.model || (e.promptIds && e.promptIds.length > 0) || e.traceId;
  return (
    <>
      {sql && <ActivityCode action={<CopyButton label="Copy SQL" variant="ghost" size="sm" getText={() => e.copySql ?? sql} />}>{sql}</ActivityCode>}
      {fields && (
        <RunDetails>
          {params && params.length > 0 && (
            <RunDetail label="Parameters">
              {params.map((p, i) => (
                <div key={i}>{p}</div>
              ))}
            </RunDetail>
          )}
          {widget && <RunDetail label="Widget">{widget}</RunDetail>}
          {e.model && <RunDetail label="Model">{e.model}</RunDetail>}
          {e.promptIds && e.promptIds.length > 0 && <RunDetail label="Prompt ids">{e.promptIds.join(", ")}</RunDetail>}
          {e.traceId && <RunDetail label="Trace id">{e.traceId}</RunDetail>}
        </RunDetails>
      )}
    </>
  );
}
