import { Fragment, useEffect, useRef, useState } from "react";
import { aliasName } from "@paneloom/catalog/reading";
import { Button as GhostButton, ChevronRightIcon, JobState, MailIcon, RunDetail, RunDetails, RunGroup, RunHistoryPanel, RunRow } from "@paneloom/design-system";
import type { AlertView, ReportView, RunView } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import {
  RUNS_FAILED, alertSummary, checkedText, conditionText, dayHeading, deliveryLines, entryTime, errorClassText, foldRuns, itemText, mergeRuns, noRunsText, reportSummary, runChange, runChannels, runNote,
  runStatus, runValue, runsCaption, clock, formatValue,
} from "../job-texts.js";
import { Button, Notice, Skeleton } from "../ui/index.js";

const TOGGLES = ".pl-run-panel__body button[aria-expanded]";

export type RunJob = { kind: "alert"; job: AlertView } | { kind: "report"; job: ReportView };

const labelOf = (a: AlertView) => (a.widget === null ? errorClassText("widget_gone") : a.widget?.component === "LineChart" && a.measure ? aliasName({ component: "LineChart", props: {} } as never, a.measure) : (a.widget?.title ?? "Value"));

/** The run history of one alert or report (run-history): a non-modal panel, read-only; it sends only `GET` requests. */
export function RunHistory({ target, names, hosts, onClose, onPreview }: { target: RunJob; names: ReadonlyMap<string, string>; hosts: string; onClose: () => void; onPreview: (r: ReportView) => void }) {
  const { api, navigate, now } = useEnv();
  const { kind, job } = target;
  const [load, reload] = useLoad((s) => api.listRuns(kind, job.id, 0, s), [kind, job.id]);
  // older pages read with "Load older runs"; the first page is re-read by "Try again"
  const [older, setOlder] = useState<{ runs: RunView[]; next: number | null }>();
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const flip = (id: string) => setOpen((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  const nowMs = now();

  const alert = kind === "alert" ? (job as AlertView) : undefined;
  const report = kind === "report" ? (job as ReportView) : undefined;
  const sum = alert ? alertSummary(alert, labelOf(alert), names, undefined, nowMs) : undefined;
  const rsum = report ? reportSummary(report, names, nowMs) : undefined;
  const subtitle = alert
    ? `Run history · ${alert.dashboardTitle ?? "Dashboard"} · ${alert.widget === null ? errorClassText("widget_gone") : (alert.widget?.title ?? "Untitled widget")}`
    : `Run history · ${report!.dashboardTitle ?? "Dashboard"}${report!.cards === undefined ? "" : ` · ${report!.cards} ${report!.cards === 1 ? "card" : "cards"}`}`;

  // the button is disabled while it reads (and gone after the last page): focus goes to the first of the rows it brought
  // (to the last one when they all folded into a closed group), and back to the button after a failed read
  const firstNew = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (firstNew.current === undefined) return;
    const rows = document.querySelectorAll<HTMLElement>(TOGGLES);
    (rows[firstNew.current] ?? rows[rows.length - 1])?.focus();
    firstNew.current = undefined;
  }, [older]);
  useEffect(() => {
    if (more === "error") document.querySelector<HTMLElement>(".pl-run-panel__more button")?.focus();
  }, [more]);

  async function loadOlder(from: number) {
    setMore("loading");
    try {
      const page = await api.listRuns(kind, job.id, from);
      firstNew.current = document.querySelectorAll(TOGGLES).length;
      setOlder((o) => ({ runs: mergeRuns(o?.runs ?? [], page.runs), next: page.next }));
      setMore("idle");
    } catch {
      setMore("error");
    }
  }

  const summary = (
    <>
      <div className="pl-run-panel__state">
        <JobState state={sum?.state ?? rsum!.state} />
        <span className="pl-t-label">{sum?.since ?? rsum!.last}</span>
      </div>
      <span className="pl-t-label">{sum?.rule ?? rsum!.rule}</span>
    </>
  );

  const ctx = { names };
  const renderRun = (r: RunView) => {
    const status = runStatus(r, kind);
    const time = clock(r.scheduledFor);
    const note = runNote(r, { ...ctx, ...(alert && { renotifyMinutes: alert.renotifyMinutes }), ...(report?.misfireGraceMinutes !== undefined && { graceMinutes: report.misfireGraceMinutes }) });
    const change = alert ? runChange(r) : undefined;
    const lines = deliveryLines(r.deliveries, ctx, hosts);
    return (
      <RunRow
        key={r.id}
        time={time}
        status={status}
        {...(change && { change })}
        value={alert ? runValue(r, "alert", alert, alert.widget?.display) : runValue(r, "report")}
        {...(note && { note })}
        channels={runChannels(r)}
        open={open.has(r.id)}
        onToggle={() => flip(r.id)}
        toggleLabel={`Details of the ${time} run`}
        details={
          <>
            <RunDetails>
              <RunDetail label="Checked">{checkedText(r)}</RunDetail>
              {alert && r.status !== "error" && <RunDetail label="Value">{`${formatValue(r.value ?? null, alert.widget?.display)} (${conditionText(labelOf(alert), alert, alert.widget?.display)})`}</RunDetail>}
              <RunDetail label="Tries">{r.attempts}</RunDetail>
              {lines.map((l, i) => (
                <RunDetail key={i} label={l.label} error={l.error}>{l.text}</RunDetail>
              ))}
              {r.dashboardVersion !== null && <RunDetail label="Dashboard version">{r.dashboardVersion}</RunDetail>}
              {report && r.items && r.items.length > 0 && (
                <RunDetail label="Cards">
                  <ul>
                    {r.items.map((i, k) => (
                      <li key={k}>{`${i.title} ${itemText(i)}`}</li>
                    ))}
                  </ul>
                </RunDetail>
              )}
            </RunDetails>
            <div className="pl-run-panel__action">
              {alert ? (
                <GhostButton variant="ghost" size="s" icon={<ChevronRightIcon />} onClick={() => navigate(`#/dashboards/${encodeURIComponent(alert.dashboardId)}/alerts/${encodeURIComponent(alert.widgetId)}/${encodeURIComponent(alert.id)}`)}>
                  Open widget
                </GhostButton>
              ) : (
                <GhostButton variant="ghost" size="s" icon={<MailIcon />} onClick={() => onPreview(report!)}>
                  Preview this email
                </GhostButton>
              )}
            </div>
          </>
        }
      />
    );
  };

  let body;
  let footer;
  if (load.state === "loading") body = <Skeleton />;
  else if (load.state === "error")
    body = (
      <>
        <Notice tone="error">{RUNS_FAILED}</Notice>
        <Button onClick={reload}>Try again</Button>
      </>
    );
  else {
    const runs = mergeRuns(load.data.runs, older?.runs ?? []);
    const next = older ? older.next : load.data.next;
    if (runs.length === 0) body = <p className="pl-t-label pl-run-panel__empty">{noRunsText(kind, job.nextRunAt)}</p>;
    else {
      let day = "";
      body = foldRuns(runs, kind).map((e) => {
        const first = e.type === "run" ? e.run : e.runs[0]!;
        const heading = dayHeading(first.scheduledFor, nowMs);
        const head = heading === day ? null : <h3 className="pl-run-day pl-t-label">{heading}</h3>;
        day = heading;
        return (
          <Fragment key={`e-${first.id}`}>
          {head}
          {e.type === "run" ? (
            renderRun(e.run)
          ) : (
            <RunGroup time={entryTime(e)} line={e.line} open={open.has(`g-${first.id}`)} onToggle={() => flip(`g-${first.id}`)}>
              {e.runs.map(renderRun)}
            </RunGroup>
          )}
          </Fragment>
        );
      });
      footer = (
        <>
          {next !== null && (
            <div className="pl-run-panel__more">
              {more === "error" && <Notice tone="error">{RUNS_FAILED}</Notice>}
              <Button size="s" disabled={more === "loading"} onClick={() => void loadOlder(next)}>Load older runs</Button>
            </div>
          )}
          <p className="pl-t-caption pl-run-panel__caption">{runsCaption(kind)}</p>
        </>
      );
    }
  }
  return (
    <RunHistoryPanel title={job.name} subtitle={subtitle} summary={summary} footer={footer} onClose={onClose}>
      {body}
    </RunHistoryPanel>
  );
}
