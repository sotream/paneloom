import { useEffect, useRef, useState } from "react";
import { aliasName } from "@paneloom/catalog/reading";
import { AlertRow, CloseIcon, EmptyState, IconButton, JobTable, MailIcon, PauseIcon, PlayIcon, PlusIcon, ReportRow, RotateCcwIcon, SendIcon, TrashIcon } from "@paneloom/design-system";
import type { AlertView, ReportView } from "../api.js";
import { useCan, useEnv, useJobs } from "../env.js";
import { useLoad } from "../hooks.js";
import { needLabel, useAttention } from "../attention.js";
import {
  DELETE_ALERT, DELETE_REPORT, REPORTS_EMPTY_LINE, byAlertOrder, byReportOrder, canResume, checksText, conditionText, errorClassText, jobState, lastSentCell,
  lastValueCell, measureText, nextCell, refusalText, rowResult, runNowText, scheduleText, testResultLines,
} from "../job-texts.js";
import { Button, ConfirmDelete, Count, Menu, MenuDivider, MenuItem, Notice, Screen, Skeleton } from "../ui/index.js";
import { alertsCount, reportsCount } from "../job-counts.js";
import { Activity } from "./Activity.js";
import { NotFound } from "./NotFound.js";
import { ReportDialog } from "./report-dialog.js";
import { RunHistory } from "./run-history.js";

/** The measure an alert watches, as a row names it: a KPI card by its title, a line chart by the measure. */
const measureOf = (a: AlertView) => {
  if (a.widget === null) return errorClassText("widget_gone");
  if (a.widget?.component === "LineChart" && a.measure) return aliasName({ component: "LineChart", props: {} } as never, a.measure);
  return a.widget?.title ?? "Value";
};
const contextOf = (a: AlertView) => `${a.dashboardTitle ?? "Dashboard"} · ${a.widget === null ? errorClassText("widget_gone") : (a.widget?.title ?? "Untitled widget")}`;

export type RowNote = { tone: "info" | "success" | "warning" | "error"; lines: string[] };

/** The result of a row's ⋯ action, above the table (alerts-screens "The result of a row's action"): `role=status` for info and success, `role=alert` for warning and error; it closes with its button or is replaced by the next result. */
export function RowResult({ note, onClose }: { note: RowNote; onClose: () => void }) {
  return (
    <div className="row-result">
      <Notice tone={note.tone}>{note.lines.length === 1 ? note.lines[0] : note.lines.map((l) => <div key={l}>{l}</div>)}</Notice>
      <IconButton className="row-result__close" aria-label="Close" icon={<CloseIcon />} onClick={onClose} />
    </div>
  );
}
/** The lines of a result after "<name>: ". */
export const named = (name: string, lines: string[]): string[] => [rowResult(name, lines[0] ?? ""), ...lines.slice(1)];

type Tab = "alerts" | "reports" | "activity";

/** `#/alerts` and `#/alerts/reports`: an editor's and an admin's; `#/alerts/activity`: an admin's. Anyone else gets the not-found page and makes no call. */
export function Alerts({ tab, source }: { tab: Tab; source?: string | undefined }) {
  const { me } = useEnv();
  const jobs = useJobs();
  if (me === undefined)
    return (
      <Screen title="Monitoring" width="page" list tabs={{ label: "Monitoring", items: [{ id: "alerts", label: "Alerts" }, { id: "reports", label: "Reports" }], value: tab, onChange: () => {} }}>
        <Skeleton />
      </Screen>
    );
  if (!jobs || (tab === "activity" && me.role !== "admin")) return <NotFound />;
  return <AlertsPage tab={tab} source={source} />;
}

function AlertsPage({ tab, source }: { tab: Tab; source?: string | undefined }) {
  const { api, replace, navigate, now } = useEnv();
  const admin = useCan("admin");
  // the tabs carry the same counts as the nav item: the Alerts tab the two alert counts, the Reports tab the report count
  const { counts, refresh } = useAttention();
  const alertCount = counts?.alerts ?? 0;
  const reportCount = counts?.reports ?? 0;
  // the Activity tab reads no alerts and no reports
  const onActivity = tab === "activity";
  const [load, reload] = useLoad(async (s) => {
    if (onActivity) return undefined;
    const [alerts, reports, hooks] = await Promise.all([api.listAlerts(s), api.listReports(s), api.listWebhooks(s).catch(() => ({ webhooks: [] }))]);
    const settings = await api.getSettings(s).catch(() => undefined);
    return { alerts: alerts.sort(byAlertOrder), reports: reports.sort(byReportOrder), names: new Map(hooks.webhooks.map((w) => [w.id, w.name])), hosts: settings?.jobs?.webhooks.allowedHosts.join(", ") ?? "" };
  }, [onActivity]);
  // undefined until the lists are read, and on the render right after leaving Activity
  const data = load.state === "ok" ? load.data : undefined;
  const [note, setNote] = useState<RowNote>();
  const [deleting, setDeleting] = useState<{ kind: "alert" | "report"; id: string; name: string }>();
  const [deleteError, setDeleteError] = useState<string>();
  const [dialog, setDialog] = useState<{ report?: ReportView; preview?: boolean }>();
  // the job whose run history panel is open (run-history)
  const [history, setHistory] = useState<{ kind: "alert" | "report"; id: string }>();
  // the ⋯ button that opened it: the menu is still open when an item is chosen, so it is the one with aria-expanded; two jobs may share a name
  const trigger = useRef<HTMLElement | null>(null);
  const openHistory = (kind: "alert" | "report", id: string, name: string) => {
    trigger.current = [...document.querySelectorAll<HTMLElement>('button[aria-expanded="true"]')].find((b) => b.getAttribute("aria-label") === `Actions for ${name}`) ?? null;
    setHistory({ kind, id });
  };
  const closeHistory = () => {
    setHistory(undefined);
    const t = trigger.current;
    setTimeout(() => t?.isConnected && t.focus(), 0);
  };
  // a panel does not outlive its tab
  useEffect(() => setHistory(undefined), [tab]);
  const runJob = data && history ? (history.kind === "alert" ? data.alerts.find((a) => a.id === history.id) : data.reports.find((r) => r.id === history.id)) : undefined;

  const names = data ? data.names : new Map<string, string>();
  const hosts = data ? data.hosts : "";
  async function act(job: AlertView | ReportView, kind: "alert" | "report", what: "run" | "test" | "toggle") {
    setNote(undefined);
    try {
      if (what === "toggle") {
        await (kind === "alert" ? api.updateAlert(job.id, { enabled: !job.enabled }) : api.updateReport(job.id, { enabled: !job.enabled }));
        refresh();
        return reload();
      }
      if (what === "run") {
        const a = job as AlertView;
        const run = await api.runAlert(a.id);
        refresh();
        const t = runNowText(measureText(measureOf(a), a.point), run, a.onNoData);
        return setNote({ tone: t.tone, lines: [rowResult(a.name, t.row)] });
      }
      const r = await (kind === "alert" ? api.testAlert(job.id) : api.testReport(job.id));
      const t = testResultLines(r.results, job.recipients, job.webhookIds.map((id) => names.get(id) ?? "Webhook"), hosts);
      setNote({ tone: t.tone, lines: named(job.name, t.lines) });
    } catch (e) {
      const t = refusalText(e, kind);
      setNote({ tone: t.tone, lines: [rowResult(job.name, t.text)] });
    }
  }
  // Pause, or Resume where the role may resume (alerts-screens "Who may resume a paused job")
  const toggle = (j: AlertView | ReportView, kind: "alert" | "report") =>
    (j.enabled || canResume(j, admin)) && <MenuItem leadingIcon={j.enabled ? <PauseIcon /> : <PlayIcon />} onSelect={() => void act(j, kind, "toggle")}>{j.enabled ? "Pause" : "Resume"}</MenuItem>;

  // the toolbar row, only while the open tab has an item: the Alerts tab its count (alerts start from a widget, so no action), the Reports tab "New report" and its count
  const toolbar =
    !data || onActivity ? undefined : tab === "alerts" ? (
      data.alerts.length > 0 && <Count>{alertsCount(data.alerts.length, data.alerts.filter((a) => jobState(a) === "triggered").length, data.alerts.filter((a) => jobState(a) === "error").length)}</Count>
    ) : (
      data.reports.length > 0 && (
        <>
          <Button icon={<PlusIcon />} onClick={() => setDialog({})}>New report</Button>
          <Count>{reportsCount(data.reports.length)}</Count>
        </>
      )
    );

  return (
    <Screen
      title="Monitoring"
      width="page"
      list
      tabs={{
        label: "Monitoring",
        items: [
          { id: "alerts", label: "Alerts", count: alertCount, countLabel: needLabel(alertCount) },
          { id: "reports", label: "Reports", count: reportCount, countLabel: needLabel(reportCount) },
          ...(admin ? [{ id: "activity", label: "Activity" }] : []),
        ],
        value: tab,
        onChange: (id) => replace(id === "alerts" ? "#/alerts" : `#/alerts/${id}`),
      }}
      toolbar={toolbar}
    >
        {note && !onActivity && <RowResult note={note} onClose={() => setNote(undefined)} />}
        {onActivity && <Activity source={source} />}
        {!onActivity && !data && load.state !== "error" && <Skeleton />}
        {!onActivity && load.state === "error" && (
          <>
            <Notice tone="error">{tab === "alerts" ? "The alerts could not be loaded." : "The reports could not be loaded."}</Notice>
            <Button onClick={reload}>Try again</Button>
          </>
        )}
        {data && tab === "alerts" &&
          (data.alerts.length === 0 ? (
            <EmptyState page="alerts" onAction={() => navigate("#/dashboards")} />
          ) : (
            <div className="jobs-table">
              <JobTable label="Alerts" header={<AlertRow header />}>
                {data.alerts.map((a) => (
                  <AlertRow
                    key={a.id}
                    state={jobState(a)}
                    name={a.name}
                    context={contextOf(a)}
                    href={`#/dashboards/${encodeURIComponent(a.dashboardId)}/alerts/${encodeURIComponent(a.widgetId)}/${encodeURIComponent(a.id)}`}
                    condition={conditionText(measureOf(a), a, a.widget?.display)}
                    lastValue={lastValueCell(a, a.widget?.display, now())}
                    checks={checksText(a.schedule.everyMinutes)}
                    sendsTo={{ emails: a.recipients.length, webhooks: a.webhookIds.length }}
                    selected={history?.id === a.id}
                    menu={
                      <Menu label={`Actions for ${a.name}`}>
                        <MenuItem leadingIcon={<PlayIcon />} onSelect={() => void act(a, "alert", "run")}>Run now</MenuItem>
                        <MenuItem leadingIcon={<SendIcon />} onSelect={() => void act(a, "alert", "test")}>Send test</MenuItem>
                        <MenuItem leadingIcon={<RotateCcwIcon />} onSelect={() => openHistory("alert", a.id, a.name)}>Run history</MenuItem>
                        {toggle(a, "alert")}
                        <MenuDivider />
                        <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => setDeleting({ kind: "alert", id: a.id, name: a.name })}>
                          Delete alert
                        </MenuItem>
                      </Menu>
                    }
                  />
                ))}
              </JobTable>
            </div>
          ))}
        {data && tab === "reports" &&
          (data.reports.length === 0 ? (
            <EmptyState illustration="paneloom-06" heading="No reports yet" actions={<Button icon={<PlusIcon />} onClick={() => setDialog({})}>New report</Button>}>
              {REPORTS_EMPTY_LINE}
            </EmptyState>
          ) : (
            <div className="jobs-table">
              <JobTable label="Reports" header={<ReportRow header />}>
                {data.reports.map((r) => (
                  <ReportRow
                    key={r.id}
                    state={jobState(r) === "triggered" ? "ok" : (jobState(r) as "ok" | "error" | "paused")}
                    name={r.name}
                    context={`${r.dashboardTitle ?? "Dashboard"}${r.cards === undefined ? "" : ` · ${r.cards} ${r.cards === 1 ? "card" : "cards"}`}`}
                    onOpen={() => setDialog({ report: r })}
                    schedule={{ primary: scheduleText(r.schedule), secondary: r.timezone }}
                    lastSent={lastSentCell(r, now())}
                    next={nextCell(r, now())}
                    sendsTo={{ emails: r.recipients.length, webhooks: r.webhookIds.length }}
                    selected={history?.id === r.id}
                    menu={
                      <Menu label={`Actions for ${r.name}`}>
                        <MenuItem leadingIcon={<MailIcon />} onSelect={() => setDialog({ report: r, preview: true })}>Preview email</MenuItem>
                        <MenuItem leadingIcon={<SendIcon />} onSelect={() => void act(r, "report", "test")}>Send test</MenuItem>
                        <MenuItem leadingIcon={<RotateCcwIcon />} onSelect={() => openHistory("report", r.id, r.name)}>Run history</MenuItem>
                        {toggle(r, "report")}
                        <MenuDivider />
                        <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => setDeleting({ kind: "report", id: r.id, name: r.name })}>
                          Delete report
                        </MenuItem>
                      </Menu>
                    }
                  />
                ))}
              </JobTable>
            </div>
          ))}
      {runJob && history && (
        <RunHistory
          key={runJob.id}
          target={history.kind === "alert" ? { kind: "alert", job: runJob as AlertView } : { kind: "report", job: runJob as ReportView }}
          names={names}
          hosts={hosts}
          onClose={closeHistory}
          onPreview={(r) => setDialog({ report: r, preview: true })}
        />
      )}
      {dialog && (
        <ReportDialog
          {...(dialog.report && { report: dialog.report })}
          previewOnOpen={!!dialog.preview}
          onClose={() => setDialog(undefined)}
          onSaved={() => {
            setDialog(undefined);
            reload();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          {...(deleting.kind === "alert" ? DELETE_ALERT(deleting.name) : DELETE_REPORT(deleting.name))}
          confirm={deleting.kind === "alert" ? "Delete alert" : "Delete report"}
          error={deleteError}
          onCancel={() => {
            setDeleting(undefined);
            setDeleteError(undefined);
          }}
          onConfirm={() => {
            const d = deleting;
            (d.kind === "alert" ? api.deleteAlert(d.id) : api.deleteReport(d.id)).then(
              () => {
                setDeleting(undefined);
                setDeleteError(undefined);
                refresh();
                reload();
                // after a delete, focus goes to the page heading
                document.querySelector<HTMLElement>("h1")?.focus();
              },
              (e) => setDeleteError(refusalText(e, d.kind).text),
            );
          }}
        />
      )}
    </Screen>
  );
}
