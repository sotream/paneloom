import { useEffect, useMemo, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { DayPicker, DialogBody, FormField, PlayIcon, RecipientsField, SegmentedControl, SendIcon, TextField } from "@paneloom/design-system";
import type { ReportBody, ReportSchedule, ReportView, WebhookView } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { CARDS_HINT, EMAIL_OFF, PREVIEW_HINT, hostText, jobNotice, ordinal, refusalText, serverErrors, testResultLines, warningText } from "../job-texts.js";
import { titleOf } from "../canvas/index.js";
import { currentZone, zoneMatches, zoneOptions } from "../time-zones.js";
import { atLeast } from "../types.js";
import { Button, Dialog, DialogFooter, Notice, SelectInput } from "../ui/index.js";

type Note = { tone: "info" | "success" | "warning" | "error"; title?: string; lines: string[] };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const byLayout = (a: Widget, b: Widget) => a.layout.row - b.layout.row || a.layout.col - b.layout.col;

/**
 * The report dialog (alerts-screens "The report dialog"): "Email report" for a new one, "Edit report" for a saved one. Opening it runs nothing: the preview is read
 * when "Preview email" is pressed (`previewOnOpen` is that press, made from a row's ⋯). Preview email and Send test exist once the report is saved. `dashboardId`
 * chooses a dashboard in a new report (the dashboard menu's "Email report…"); that Dashboard, and an existing report's, is read-only.
 */
export function ReportDialog({ report, dashboardId: chosen, previewOnOpen = false, onClose, onSaved }: { report?: ReportView; dashboardId?: string; previewOnOpen?: boolean; onClose: () => void; onSaved: () => void }) {
  const { api } = useEnv();
  const admin = useCan("admin");
  const [setup] = useLoad(async (s) => {
    const [settings, dashboards, hooks] = await Promise.all([api.getSettings(s), api.listDashboards(s), api.listWebhooks(s).catch(() => ({ webhooks: [] as WebhookView[] }))]);
    return { jobs: settings.jobs, dashboards: dashboards.dashboards.filter((d) => atLeast(d.level ? { level: d.level } : undefined, "edit")), webhooks: hooks.webhooks };
  }, []);
  const [dirty, setDirty] = useState(false);
  const [name, setName] = useState(report?.name ?? "");
  const [dashboardId, setDashboardId] = useState(report?.dashboardId ?? chosen ?? "");
  const [choose, setChoose] = useState(!!report?.widgetIds);
  const [cards, setCards] = useState<string[]>(report?.widgetIds ?? []);
  const [frequency, setFrequency] = useState<ReportSchedule["frequency"]>(report?.schedule.frequency ?? "daily");
  const [weekdays, setWeekdays] = useState<number[]>(report?.schedule.weekdays ?? [1]);
  const [dayOfMonth, setDayOfMonth] = useState<number | "last">(report?.schedule.dayOfMonth ?? 1);
  const [time, setTime] = useState(report?.schedule.time ?? "08:00");
  const own = useMemo(() => currentZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  // the zone is held under its current name; a stored old name is kept for the save until a different zone is chosen
  const [timezone, setTimezone] = useState(currentZone(report?.timezone ?? own));
  const zones = useMemo(() => zoneOptions(typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [], own, report?.timezone, new Date()), [own]);
  const [recipients, setRecipients] = useState<string[]>(report?.recipients ?? []);
  const [hooks, setHooks] = useState<string[]>(report?.webhookIds ?? []);
  const [errors, setErrors] = useState<{ fields: Record<string, string>; indexes: Record<string, number[]> }>({ fields: {}, indexes: {} });
  const [note, setNote] = useState<Note>();
  const [preview, setPreview] = useState<{ subject: string | null; text: string | null }>();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    setDirty(true);
    set(v);
  };

  const ok = setup.state === "ok" ? setup.data : undefined;
  const firstDashboard = ok?.dashboards[0]?.id;
  useEffect(() => {
    if (!dashboardId && firstDashboard) setDashboardId(firstDashboard);
  }, [firstDashboard]);
  // the KPI cards of the chosen dashboard, in layout order
  const [doc] = useLoad(async (s) => (dashboardId ? api.getDashboard(dashboardId, s) : undefined), [dashboardId]);
  const kpis = doc.state === "ok" && doc.data ? doc.data.dashboard.widgets.filter((w) => w.component === "KpiCard").sort(byLayout) : [];
  useEffect(() => {
    if (ask) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [ask]);
  const ran = useRef(false);
  useEffect(() => {
    if (previewOnOpen && report && !ran.current) {
      ran.current = true;
      void action("run");
    }
  }, []);

  const jobs = ok?.jobs;
  const webhooks = jobs?.webhooks.available ? (ok?.webhooks ?? []) : [];
  // only the fields of the frequency, weekdays in order: a stored schedule is compared in the same shape, so an untouched one is no change
  const shape = (f: ReportSchedule["frequency"], t: string, w: number[], d: number | "last"): ReportSchedule => ({ frequency: f, time: t, ...(f === "weekly" && { weekdays: [...w].sort((a, b) => a - b) }), ...(f === "monthly" && { dayOfMonth: d }) });
  const schedule = shape(frequency, time, weekdays, dayOfMonth);

  function body(): ReportBody {
    const all: ReportBody = { name: name.trim(), widgetIds: choose ? cards : null, schedule, timezone: report && currentZone(report.timezone) === timezone ? report.timezone : timezone, recipients, webhookIds: hooks };
    if (!report) return { ...all, dashboardId };
    const was: ReportBody = { name: report.name, widgetIds: report.widgetIds, schedule: shape(report.schedule.frequency, report.schedule.time, report.schedule.weekdays ?? [1], report.schedule.dayOfMonth ?? 1), timezone: report.timezone, recipients: report.recipients, webhookIds: report.webhookIds };
    return Object.fromEntries(Object.entries(all).filter(([k, v]) => !same(v, was[k as keyof ReportBody]))) as ReportBody;
  }

  async function submit() {
    if (busy) return;
    setNote(undefined);
    const local: Record<string, string> = {};
    if (name.trim() === "") local["name"] = "Enter a name for this report.";
    if (!TIME.test(time)) local["time"] = "Enter a time as HH:MM, like 08:30.";
    if (choose && cards.length === 0) local["widgetIds"] = "Pick at least one card.";
    if (Object.keys(local).length) {
      setErrors({ fields: local, indexes: {} });
      setAsk((n) => n + 1);
      return;
    }
    const b = body();
    if (report && Object.keys(b).length === 0) return onClose();
    setBusy(true);
    try {
      await (report ? api.updateReport(report.id, b) : api.createReport(b));
      setBusy(false);
      onSaved();
    } catch (e) {
      setBusy(false);
      const r = serverErrors(e, "report", jobs?.email.allowedDomains ?? []);
      if (!jobs?.email.available && r.fields["recipients"]) {
        r.notice = { tone: "error", text: r.fields["recipients"] };
        delete r.fields["recipients"];
      }
      setErrors(r);
      if (r.notice) setNote({ tone: r.notice.tone, lines: [r.notice.text] });
      setAsk((n) => n + 1);
    }
  }

  async function action(kind: "run" | "test") {
    if (!report) return;
    setBusy(true);
    setNote(undefined);
    try {
      if (kind === "run") {
        const r = await api.runReport(report.id);
        setPreview({ subject: r.subject, text: r.text });
      } else {
        const r = await api.testReport(report.id);
        const names = new Map((ok?.webhooks ?? []).map((w) => [w.id, w.name]));
        const t = testResultLines(r.results, report.recipients, report.webhookIds.map((id) => names.get(id) ?? "Webhook"), jobs?.webhooks.allowedHosts.join(", "));
        setNote({ tone: t.tone, title: "Send test", lines: t.lines });
      }
    } catch (e) {
      const t = refusalText(e, "report");
      setNote({ tone: t.tone, lines: [t.text] });
    }
    setBusy(false);
  }

  // the dashboard is fixed from the dashboard menu and for a saved report: shown read-only
  const fixed = !!report || !!chosen;
  const shown = report?.dashboardTitle ?? ok?.dashboards.find((d) => d.id === dashboardId)?.title ?? "";
  const err = (f: string) => errors.fields[f];
  const why = report && jobNotice(report, admin);
  // the dialog opens once its lists are there, so its first field takes focus
  if (setup.state === "loading") return null;
  return (
    <Dialog type="report" title={report ? "Edit report" : "Email report"} dirty={dirty} onClose={onClose}>
      {setup.state === "error" && <Notice tone="error">The dashboards could not be loaded.</Notice>}
        <form
          ref={form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <DialogBody>
            {why && (
              <Notice tone={why.tone} role="none">
                {why.text}
              </Notice>
            )}
            {report?.warnings.map((w) => (
              <Notice key={w.channel} tone="warning" role="none">
                {warningText(w)}
              </Notice>
            ))}
            <FormField label="Name" error={err("name")}>
              {(c) => <TextField {...c} maxLength={80} placeholder="e.g. Weekly sales summary" value={name} onChange={(e) => touch(setName)(e.target.value)} />}
            </FormField>
            <SelectInput label="Dashboard" error={err("dashboardId")} value={dashboardId} readOnly={fixed} readOnlyText={shown} onChange={(e) => {
              touch(setDashboardId)(e.target.value);
              setCards([]);
            }}>
              {report && !ok?.dashboards.some((d) => d.id === report.dashboardId) && <option value={report.dashboardId}>{report.dashboardTitle ?? "Dashboard"}</option>}
              {ok?.dashboards.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </SelectInput>
            <div className="report-cards">
              <SegmentedControl label="Cards" options={[{ value: "all", label: "All KPI cards" }, { value: "choose", label: "Choose cards" }]} value={choose ? "choose" : "all"} onChange={(v) => touch(setChoose)(v === "choose")} />
              {choose &&
                kpis.map((w) => (
                  <label key={w.id} className="pl-check-row pl-t-label">
                    <input
                      type="checkbox"
                      className="pl-check"
                      checked={cards.includes(w.id)}
                      disabled={!cards.includes(w.id) && cards.length >= 12}
                      onChange={(e) => touch(setCards)(e.target.checked ? [...cards, w.id] : cards.filter((c) => c !== w.id))}
                    />
                    <span>{titleOf(w)}</span>
                  </label>
                ))}
              <p className={err("widgetIds") ? "pl-field__line pl-field__line--error pl-t-caption" : "pl-field__line pl-t-caption"}>{err("widgetIds") ?? CARDS_HINT}</p>
            </div>
            <SegmentedControl label="Repeat" options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} value={frequency} onChange={(v) => touch(setFrequency)(v as ReportSchedule["frequency"])} />
            {frequency === "weekly" && (
              <div className="report-days">
                <span className="pl-field__label pl-t-label">Days</span>
                <DayPicker value={weekdays} onChange={touch(setWeekdays)} />
                {err("weekdays") && <p className="pl-field__line pl-field__line--error pl-t-caption">{err("weekdays")}</p>}
              </div>
            )}
            {frequency === "monthly" && (
              <SelectInput label="Day of month" error={err("dayOfMonth")} value={String(dayOfMonth)} onChange={(e) => touch(setDayOfMonth)(e.target.value === "last" ? "last" : Number(e.target.value))}>
                {Array.from({ length: 28 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {ordinal(i + 1)}
                  </option>
                ))}
                <option value="last">Last day</option>
              </SelectInput>
            )}
            <div className="report-when">
              <div className="report-when__time">
                <FormField label="Time" error={err("time")}>
                  {(c) => <TextField {...c} inputMode="numeric" placeholder="08:30" value={time} onChange={(e) => touch(setTime)(e.target.value)} />}
                </FormField>
              </div>
              <div className="report-when__zone">
                <SelectInput
                  searchable
                  label="Time zone"
                  error={err("timezone")}
                  options={zones}
                  value={timezone}
                  onChange={touch(setTimezone)}
                  suggested={[own]}
                  sectionLabels={{ suggested: "Your time zone", rest: "All time zones" }}
                  searchLabel="Search time zones"
                  noMatch={(q) => `No time zones match “${q}”.`}
                  match={zoneMatches}
                  valueText={(o) => (o.trailing ? `${o.label} · ${o.trailing}` : o.label)}
                />
              </div>
            </div>
            {jobs?.email.available === false ? (
              <Notice tone="info" role="none">
                {EMAIL_OFF}
              </Notice>
            ) : (
              <RecipientsField value={recipients} onChange={touch(setRecipients)} allowedDomains={jobs?.email.allowedDomains ?? []} error={err("recipients")} invalidIndexes={errors.indexes["recipients"] ?? []} />
            )}
            {webhooks.length > 0 && (
              <fieldset className="alert-hooks">
                <legend className="pl-field__label pl-t-label">Webhooks</legend>
                {webhooks.map((w) => (
                  <label key={w.id} className="pl-check-row pl-t-label">
                    <input type="checkbox" className="pl-check" checked={hooks.includes(w.id)} disabled={!hooks.includes(w.id) && hooks.length >= 3} onChange={(e) => touch(setHooks)(e.target.checked ? [...hooks, w.id] : hooks.filter((h) => h !== w.id))} />
                    <span>{w.name}</span>
                    <span className="pl-check-row__meta">{hostText(w)}</span>
                  </label>
                ))}
                {err("webhookIds") && <p className="pl-field__line pl-field__line--error pl-t-caption">{err("webhookIds")}</p>}
              </fieldset>
            )}
            {report && preview && (
              <FormField label="Preview" help={PREVIEW_HINT}>
                {(c) => (
                  <pre id={c.id} aria-describedby={c["aria-describedby"]} tabIndex={0} className="report-preview pl-t-code">
                    {`Subject: ${preview.subject ?? ""}\n\n${preview.text ?? ""}`}
                  </pre>
                )}
              </FormField>
            )}
            {note && (
              <Notice tone={note.tone} {...(note.title && { title: note.title })}>
                {note.lines.length === 1 ? note.lines[0] : note.lines.map((l) => <div key={l}>{l}</div>)}
              </Notice>
            )}
          </DialogBody>
          <DialogFooter
            start={
              report ? (
                <div className="report-actions">
                  <Button variant="link" icon={<PlayIcon />} disabled={busy} onClick={() => void action("run")}>
                    Preview email
                  </Button>
                  <Button variant="link" icon={<SendIcon />} disabled={busy} onClick={() => void action("test")}>
                    Send test
                  </Button>
                </div>
              ) : undefined
            }
          >
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" disabled={busy || (!report && name.trim() === "")}>
              {report ? "Save" : "Create report"}
            </Button>
          </DialogFooter>
        </form>
    </Dialog>
  );
}
