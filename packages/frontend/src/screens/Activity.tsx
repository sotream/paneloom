import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ActivityCode, ActivityDay, ActivityRow, ActivityTable, Button as DsButton, RunDetail, RunDetails, SearchableSelect, type SelectOption } from "@paneloom/design-system";
import type { ActivityEntry } from "../api.js";
import { ACTIVITY_FAILED, ACTIVITY_NONE, ACTIVITY_NO_MATCH, KIND_WORDS, byText, eventLines, eventTitle, statusView, tookText, whereCell } from "../activity-texts.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { dayText } from "../messages.js";
import { clock, dayHeading } from "../job-texts.js";
import { Button, CopyButton, Notice, PlainSelect, Skeleton } from "../ui/index.js";

const TOGGLES = '[aria-label="Activity"] [aria-expanded]';

/** Monitoring · Activity (activity-log): the audit log for an admin, read only. It sends only `GET` requests and shows a fixed set of fields, never `actor.id`. */
export function Activity({ source }: { source?: string | undefined }) {
  const { api, replace } = useEnv();
  const [kind, setKind] = useState("");
  // the Where choice: "" everywhere, "d:<dashboard id>" or "s:<source id>"
  const [where, setWhere] = useState(source ? `s:${source}` : "");
  // `?source=` (a source card's menu) is applied once, then the address drops it
  useEffect(() => {
    if (!source) return;
    setWhere(`s:${source}`);
    replace("#/alerts/activity");
  }, [source, replace]);
  const [things, reloadThings] = useLoad(async (s) => {
    const [dashboards, { sources }] = await Promise.all([api.listAllDashboards(s), api.listSources(s)]);
    return { dashboards: dashboards.sort((a, b) => a.title.localeCompare(b.title)), sources: [...sources].sort((a, b) => a.name.localeCompare(b.name)) };
  }, []);
  const data = things.state === "ok" ? things.data : undefined;
  const titles = useMemo(() => new Map(data?.dashboards.map((d) => [d.id, d.title])), [data]);
  const sourceNames = useMemo(() => new Map(data?.sources.map((x) => [x.id, x.name])), [data]);
  const filtered = kind !== "" || where !== "";
  const clear = () => {
    setKind("");
    setWhere("");
  };
  const dashboards = dashboardOptions(data?.dashboards ?? []);
  const taken = new Set(dashboards.map((d) => d.label));
  const sources: SelectOption[] = (data?.sources ?? []).map((x) => ({ value: `s:${x.id}`, label: x.name, ...(taken.has(x.name) && { trailing: "Source" }) }));
  // the first group is the "suggested" one; with no dashboard the sources take its place, so they keep their heading
  const [first, rest] = dashboards.length > 0 ? [dashboards, sources] : [sources, dashboards];
  return (
    <section aria-label="Activity" className="activity-tab">
      <div className="screen-toolbar">
        <div className="activity-filters">
          <PlainSelect label="Event" value={kind} onChange={setKind}>
            <option value="">All events</option>
            {KIND_WORDS.map(([k, word]) => (
              <option key={k} value={k}>{word}</option>
            ))}
          </PlainSelect>
          <SearchableSelect
            label="Where"
            value={where}
            onChange={setWhere}
            leading={{ value: "", label: "Everywhere" }}
            options={[...first, ...rest]}
            suggested={first.map((o) => o.value)}
            sectionLabels={dashboards.length > 0 ? { suggested: "Dashboards", rest: "Sources" } : { suggested: "Sources", rest: "Dashboards" }}
            searchLabel="Search dashboards and sources"
            noMatch="Nothing matches"
          />
        </div>
      </div>
      {things.state === "loading" && <Skeleton />}
      {things.state === "error" && <Failed onRetry={reloadThings} />}
      {data && <ActivityList kind={kind} where={where} titles={titles} sources={sourceNames} filtered={filtered} onClear={clear} />}
    </section>
  );
}

/** The dashboards by title; when two or more share a title each of them shows its creation date as secondary text, and a unique title shows none. */
function dashboardOptions(dashboards: { id: string; title: string; createdAt?: string }[]): SelectOption[] {
  const count = new Map<string, number>();
  for (const d of dashboards) count.set(d.title, (count.get(d.title) ?? 0) + 1);
  return dashboards.map((d) => ({ value: `d:${d.id}`, label: d.title, ...((count.get(d.title) ?? 0) > 1 && d.createdAt && { trailing: dayText(d.createdAt) }) }));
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
function ActivityList({ kind, where, titles, sources, filtered, onClear }: { kind: string; where: string; titles: ReadonlyMap<string, string>; sources: ReadonlyMap<string, string>; filtered: boolean; onClear: () => void }) {
  const { api, now } = useEnv();
  const id = where.slice(2);
  const filter = { ...(kind && { kind }), ...(where.startsWith("d:") && { dashboardId: id }), ...(where.startsWith("s:") && { sourceId: id }) };
  const [load, reload] = useLoad((s) => api.listActivity(filter, s), [kind, where]);
  const fkey = `${kind}|${where}`;
  const [olderAll, setOlder] = useState<{ key: string; runs: ActivityEntry[]; next: string | null }>();
  const older = olderAll?.key === fkey ? olderAll : undefined;
  const prev = useRef<{ runs: ActivityEntry[]; next: string | null } | undefined>(undefined);
  if (load.state === "ok") prev.current = load.data;
  const base = load.state === "ok" ? load.data : prev.current;
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  // the button is disabled while it reads (and gone after the last page): focus goes to the first of the rows it brought, once they are drawn
  const firstNew = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (firstNew.current === undefined) return;
    document.querySelectorAll<HTMLElement>(TOGGLES)[firstNew.current]?.focus();
    firstNew.current = undefined;
  }, [older]);
  // a failed read: back to the button, which lost focus while disabled
  useEffect(() => {
    if (more === "error") document.querySelector<HTMLElement>(".activity-more button")?.focus();
  }, [more]);
  const flip = (id: string) => setOpen((s) => new Set(s.has(id) ? [...s].filter((x) => x !== id) : [...s, id]));

  if (load.state === "error") return <Failed onRetry={reload} />;
  if (!base) return <Skeleton />;
  const entries = [...base.runs, ...(older?.runs ?? [])];
  const next = older ? older.next : base.next;
  if (entries.length === 0)
    return filtered ? (
      <div className="activity-empty">
        <p>{ACTIVITY_NO_MATCH}</p>
        <DsButton variant="ghost" icon={null} onClick={() => { onClear(); document.querySelector<HTMLElement>(".activity-filters button")?.focus(); }}>Clear filters</DsButton>
      </div>
    ) : (
      <p className="activity-empty">{ACTIVITY_NONE}</p>
    );

  async function loadOlder(before: string) {
    setMore("loading");
    try {
      const page = await api.listActivity({ ...filter, before });
      firstNew.current = document.querySelectorAll(TOGGLES).length;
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
          event={eventLines(e)}
          by={byText(e.actor)}
          dashboard={whereCell(e, titles, sources)}
          status={{ text: status.text, error: status.error }}
          took={tookText(e.durationMs)}
          open={open.has(e.id)}
          onToggle={() => flip(e.id)}
          toggleLabel={`Details of the ${time} ${eventTitle(e)}`}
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
      {sql && <ActivityCode action={<CopyButton label="Copy SQL" variant="ghost" size="sm" noIcon getText={() => e.copySql ?? sql} />}>{sql}</ActivityCode>}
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
