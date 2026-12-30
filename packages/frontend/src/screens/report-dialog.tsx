import { useEffect, useMemo, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { DayPicker, DialogBody, FormField, PlayIcon, RecipientsField, SegmentedControl, SendIcon, TextField, Tooltip, type SelectOption } from "@paneloom/design-system";
import type { ReportBody, ReportSchedule, ReportView, WebhookView } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { CANT_SEND_ADMIN, CANT_SEND_EDITOR, CANT_SEND_TITLE, CARDS_HINT, EMAIL_OFF, FIELD_TEXT, NOTHING_CAN_SEND, PREVIEW_HINT, REPORT_DASHBOARD_NONE, REPORT_DASHBOARD_NONE_CARDS, REPORT_DASHBOARD_NOTE, REPORT_NO_KPI, hostText, jobNotice, ordinal, refusalText, reportNoMatch, serverErrors, testResultLines, warningText } from "../job-texts.js";
import { dateLabel, dateTimeLabel } from "../messages.js";
import { titleOf } from "../canvas/index.js";
import { currentZone, zoneMatches, zoneOptions } from "../time-zones.js";
import { atLeast, type DashboardSummary, type SourceView } from "../types.js";
import { Button, Dialog, DialogFooter, Notice, SelectInput } from "../ui/index.js";

type Note = { tone: "info" | "success" | "warning" | "error"; title?: string; lines: string[] };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

type Row = SelectOption & { text: string };
/**
 * The rows of the Dashboard select (alerts-screens "The Dashboard select"): the dashboards with a KPI card, newest change first (ties by name, then id). The trailing text is
 * "<source> · <day>"; a row that shares title, source and day with another also shows the time, and so does its trigger text.
 */
export function dashboardRows(dashboards: DashboardSummary[], sources: SourceView[], nowMs: number): Row[] {
  const names = new Map(sources.map((s) => [s.id, s.name]));
  const list = dashboards
    .filter((d) => d.layout.some((i) => i.type === "KpiCard"))
    .map((d) => {
      const ms = Date.parse(d.updatedAt);
      return { d, ms, source: names.get(d.sourceId) ?? "", day: dateLabel(ms, nowMs) };
    })
    .sort((a, b) => (b.ms || 0) - (a.ms || 0) || (a.d.title < b.d.title ? -1 : a.d.title > b.d.title ? 1 : 0) || (a.d.id < b.d.id ? -1 : 1));
  const key = (x: (typeof list)[number]) => JSON.stringify([x.d.title, x.source, x.day]);
  const count = new Map<string, number>();
  for (const x of list) count.set(key(x), (count.get(key(x)) ?? 0) + 1);
  return list.map((x) => {
    const timed = (count.get(key(x)) ?? 0) > 1;
    const when = timed ? dateTimeLabel(x.ms, nowMs) : x.day;
    return { value: x.d.id, label: x.d.title, trailing: [x.source, when].filter(Boolean).join(" · "), terms: [[x.source, when].filter(Boolean).join(" · ")], text: [x.d.title, x.source, ...(timed ? [when] : [])].filter(Boolean).join(" · ") };
  });
}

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
    const [settings, dashboards, hooks, sources] = await Promise.all([api.getSettings(s), api.listDashboards(s), api.listWebhooks(s).catch(() => ({ webhooks: [] as WebhookView[] })), api.listSources(s).catch(() => ({ sources: [] as SourceView[] }))]);
    const editable = dashboards.dashboards.filter((d) => atLeast(d.level ? { level: d.level } : undefined, "edit"));
    return { jobs: settings.jobs, dashboards: editable, rows: dashboardRows(editable, sources.sources, Date.now()), webhooks: hooks.webhooks };
  }, []);
  const [dirty, setDirty] = useState(false);
  const [name, setName] = useState(report?.name ?? "");
  const [chosenId, setDashboardId] = useState(report?.dashboardId ?? chosen ?? "");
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
  // the first dashboard is the choice until another is made: derived, so the first paint already shows its name
  const dashboardId = chosenId || ok?.rows[0]?.value || "";
  // the KPI cards of the chosen dashboard, in layout order
  const [doc] = useLoad(async (s) => (dashboardId ? api.getDashboard(dashboardId, s) : undefined), [dashboardId]);
  const kpis = doc.state === "ok" && doc.data ? doc.data.dashboard.widgets.filter((w) => w.component === "KpiCard").sort(byLayout) : [];
  // only the ids that are KPI cards of the dashboard are shown as checked and sent (a deleted card's id would be a 422 not_reportable)
  const kpiIds = new Set(kpis.map((w) => w.id));
  const picked = doc.state === "ok" && doc.data ? cards.filter((c) => kpiIds.has(c)) : cards;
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
  const noChannel = !!jobs && !jobs.email.available && webhooks.length === 0;
  // only the fields of the frequency, weekdays in order: a stored schedule is compared in the same shape, so an untouched one is no change
  const shape = (f: ReportSchedule["frequency"], t: string, w: number[], d: number | "last"): ReportSchedule => ({ frequency: f, time: t, ...(f === "weekly" && { weekdays: [...w].sort((a, b) => a - b) }), ...(f === "monthly" && { dayOfMonth: d }) });
  const schedule = shape(frequency, time, weekdays, dayOfMonth);

  function body(): ReportBody {
    const all: ReportBody = { name: name.trim(), widgetIds: noKpi ? (report?.widgetIds ?? null) : choose ? picked : null, schedule, timezone: report && currentZone(report.timezone) === timezone ? report.timezone : timezone, recipients, webhookIds: hooks };
    if (!report) return { ...all, dashboardId };
    const was: ReportBody = { name: report.name, widgetIds: report.widgetIds, schedule: shape(report.schedule.frequency, report.schedule.time, report.schedule.weekdays ?? [1], report.schedule.dayOfMonth ?? 1), timezone: report.timezone, recipients: report.recipients, webhookIds: report.webhookIds };
    return Object.fromEntries(Object.entries(all).filter(([k, v]) => !same(v, was[k as keyof ReportBody]))) as ReportBody;
  }

  async function submit() {
    if (busy || noChannel) return;
    setNote(undefined);
    const local: Record<string, string> = {};
    if (name.trim() === "") local["name"] = "Enter a name for this report.";
    if (!TIME.test(time)) local["time"] = "Enter a time as HH:MM, like 08:30.";
    if (choose && picked.length === 0 && !noKpi) local["widgetIds"] = "Pick at least one card.";
    // a channel exists but nothing is chosen: said here, so no request is sent
    const noRecipient = recipients.length === 0 && hooks.length === 0;
    if (noRecipient && jobs?.email.available) local["recipients"] = FIELD_TEXT["recipients"]!;
    if (Object.keys(local).length) {
      setErrors({ fields: local, indexes: {} });
      setAsk((n) => n + 1);
      return;
    }
    if (noRecipient) {
      setErrors({ fields: {}, indexes: {} });
      setNote({ tone: "error", lines: [FIELD_TEXT["recipients"]!] });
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
    if (!report || (kind === "test" && noChannel)) return;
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
  const none = !fixed && ok?.rows.length === 0; // no dashboard to report on
  // the dashboard has no KPI card: said in place of the cards; a report in the `no_widgets` error says it in its error Notice
  // read from the layouts already loaded, so it is right on the first paint (the per-dashboard read only gives the checkboxes)
  const listed = ok?.dashboards.find((d) => d.id === dashboardId);
  const noKpi = !none && !!dashboardId && ((!!listed && !listed.layout.some((i) => i.type === "KpiCard")) || (doc.state === "ok" && !!doc.data && kpis.length === 0));
  const errorNotice = !!report && report.enabled && report.state === "error" && report.lastErrorClass === "no_widgets";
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
            {noChannel && (
              <Notice tone="warning" title={report ? CANT_SEND_TITLE.saved : CANT_SEND_TITLE.new} role="none">
                {admin ? (
                  <>
                    {CANT_SEND_ADMIN[0]}
                    <a href="#/settings/webhooks">{CANT_SEND_ADMIN[1]}</a>
                    {CANT_SEND_ADMIN[2]}
                  </>
                ) : (
                  CANT_SEND_EDITOR
                )}
              </Notice>
            )}
            {why && (
              <Notice tone={why.tone} role="none">
                {why.text}
              </Notice>
            )}
            {!noChannel && report?.warnings.map((w) => (
              <Notice key={w.channel} tone="warning" role="none">
                {warningText(w)}
              </Notice>
            ))}
            <FormField label="Name" error={err("name")}>
              {(c) => <TextField {...c} maxLength={80} placeholder="e.g. Weekly sales summary" value={name} onChange={(e) => touch(setName)(e.target.value)} />}
            </FormField>
            {fixed ? (
              <SelectInput label="Dashboard" error={err("dashboardId")} value={dashboardId} readOnly readOnlyText={shown} />
            ) : (
              <SelectInput
                searchable
                label="Dashboard"
                error={err("dashboardId")}
                options={ok?.rows ?? []}
                value={dashboardId}
                readOnly={none}
                readOnlyText={REPORT_DASHBOARD_NONE}
                onChange={(v) => {
                  touch(setDashboardId)(v);
                  setCards([]);
                }}
                note={REPORT_DASHBOARD_NOTE}
                searchLabel="Search dashboards"
                noMatch={reportNoMatch}
                valueText={(o) => o.text}
                match={(o, q) => [o.label, ...(o.terms ?? [])].some((t) => t.toLowerCase().includes(q.toLowerCase()))}
              />
            )}
            {none || (noKpi && !errorNotice) ? (
              <p className="pl-t-body report-no-cards">{none ? REPORT_DASHBOARD_NONE_CARDS : REPORT_NO_KPI}</p>
            ) : noKpi ? null : (
            <div className="report-cards">
              <SegmentedControl label="Cards" options={[{ value: "all", label: "All KPI cards" }, { value: "choose", label: "Choose cards" }]} value={choose ? "choose" : "all"} onChange={(v) => touch(setChoose)(v === "choose")} />
              {/* until the dashboard is read the rows are invisible placeholders (one per KPI card in the loaded layout), so the list takes its space at once and nothing shifts */}
              {choose && (
                <div className="report-cards__list">
                  {doc.state === "loading" &&
                    Array.from({ length: listed?.layout.filter((i) => i.type === "KpiCard").length ?? 0 }, (_, i) => (
                      <label key={i} className="pl-check-row pl-t-label" aria-hidden="true" style={{ visibility: "hidden" }}>
                        <input type="checkbox" className="pl-check" disabled tabIndex={-1} />
                        <span className="pl-t-body">&nbsp;</span>
                      </label>
                    ))}
                  {kpis.map((w) => (
                    <label key={w.id} className="pl-check-row pl-t-label">
                      <input
                        type="checkbox"
                        className="pl-check"
                        checked={picked.includes(w.id)}
                        disabled={!picked.includes(w.id) && picked.length >= 12}
                        onChange={(e) => touch(setCards)(e.target.checked ? [...picked, w.id] : picked.filter((c) => c !== w.id))}
                      />
                      <span className="pl-t-body">{titleOf(w)}</span>
                    </label>
                  ))}
                </div>
              )}
              <p className={err("widgetIds") ? "pl-field__line pl-field__line--error pl-t-label" : "pl-field__line pl-t-label"}>{err("widgetIds") ?? CARDS_HINT}</p>
            </div>
            )}
            <SegmentedControl label="Repeat" options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} value={frequency} onChange={(v) => touch(setFrequency)(v as ReportSchedule["frequency"])} />
            {frequency === "weekly" && (
              <div className="report-days">
                <span className="pl-field__label pl-t-label">Days</span>
                <DayPicker value={weekdays} onChange={touch(setWeekdays)} />
                {err("weekdays") && <p className="pl-field__line pl-field__line--error pl-t-caption">{err("weekdays")}</p>}
              </div>
            )}
            {frequency === "monthly" && (
              <SelectInput label="Day of month" error={err("dayOfMonth")} value={String(dayOfMonth)} onChange={(v) => touch(setDayOfMonth)(v === "last" ? "last" : Number(v))}>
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
            {noChannel ? null : jobs?.email.available === false ? (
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
                    <span className="pl-t-body">{w.name}</span>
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
                  {noChannel ? (
                    <Tooltip text={NOTHING_CAN_SEND}>
                      <Button variant="link" icon={<SendIcon />} aria-disabled="true">
                        Send test
                      </Button>
                    </Tooltip>
                  ) : (
                    <Button variant="link" icon={<SendIcon />} disabled={busy} onClick={() => void action("test")}>
                      Send test
                    </Button>
                  )}
                </div>
              ) : undefined
            }
          >
            <Button onClick={onClose}>Cancel</Button>
            {noChannel ? (
              <Tooltip text={NOTHING_CAN_SEND}>
                <Button variant="primary" type="submit" aria-disabled="true" onClick={(e) => e.preventDefault()}>
                  {report ? "Save" : "Create report"}
                </Button>
              </Tooltip>
            ) : (
              <Button variant="primary" type="submit" disabled={busy || (!report && (name.trim() === "" || none || noKpi))}>
                {report ? "Save" : "Create report"}
              </Button>
            )}
          </DialogFooter>
        </form>
    </Dialog>
  );
}
