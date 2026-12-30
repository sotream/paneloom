import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { aliasName } from "@paneloom/catalog/reading";
import { AlertItem, AlertsPanel, Disclosure, FormField, Menu, MenuDivider, MenuItem, PauseIcon, PlayIcon, RecipientsField, SegmentedControl, SendIcon, TextField, TrashIcon } from "@paneloom/design-system";
import type { AlertBody, AlertView, JobDisplay, Operator, WebhookView } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import {
  COOLDOWNS, DELETE_ALERT, EMAIL_OFF, FOR_CHECKS, NO_DATA_HINT, OPERATORS, POINT_HINT, QUIET_HINT, RENOTIFY, RESET_HINT, TRIGGER_HINT, advancedSummary, badSide, byAlertOrder, canResume, checkOptions,
  formatValue, hostText, itemDetail, jobNotice, jobState, measureText, nowHint, refusalText, ruleText, runNowText, serverErrors, testResultLines, thresholdLabel, toStored, toTyped, warningText, webhooksOff,
  withStored,
} from "../job-texts.js";
import type { JobsSettings, RunResult } from "../types.js";
import { ConfirmDelete, Notice, PlainSelect, SelectInput, Skeleton, Button } from "../ui/index.js";
import { kpiValue } from "./money.js";

type Alertable = Extract<Widget, { component: "KpiCard" | "LineChart" }>;
export const isAlertable = (w: Widget): w is Alertable => w.component === "KpiCard" || w.component === "LineChart";

/** The threshold a line chart shows while the alert form is open. */
export type ThresholdPreview = { widgetId: string; value: number; label: string; bad: "above" | "below" };

/** How the widget formats its numbers, as the alert view's `display` says it. */
export function displayOf(w: Alertable, result: RunResult | undefined): JobDisplay {
  const p = w.props as { format?: JobDisplay["format"]; yFormat?: JobDisplay["format"]; decimals?: number; unit?: string };
  return { format: (w.component === "KpiCard" ? p.format : p.yFormat) ?? "number", decimals: p.decimals ?? null, unit: p.unit ?? null, currency: result?.currency ?? null };
}
const measuresOf = (w: Alertable) => w.query.measures.map((m) => ({ alias: m.alias, label: aliasName(w, m.alias) }));
/** "When <label>": a KPI card names itself, a line chart names the measure. */
const labelOf = (w: Alertable, title: string, measure: string | undefined) => (w.component === "KpiCard" ? title : (measuresOf(w).find((m) => m.alias === measure)?.label ?? measuresOf(w)[0]?.label ?? title));

type Note = { tone: "info" | "success" | "warning" | "error"; title?: string; lines: string[] };
const NoteView = ({ n }: { n: Note }) => (
  <Notice tone={n.tone} {...(n.title && { title: n.title })}>
    {n.lines.length === 1 ? n.lines[0] : n.lines.map((l) => <div key={l}>{l}</div>)}
  </Notice>
);

/** Run now and Send test of a saved alert, as one note. */
async function action(api: ReturnType<typeof useEnv>["api"], a: AlertView, kind: "run" | "test", label: string, names: Map<string, string>, hosts: string): Promise<Note> {
  try {
    if (kind === "run") {
      const r = await api.runAlert(a.id);
      const t = runNowText(label, r, a.onNoData);
      return { tone: t.tone, title: "Run now", lines: [t.text] };
    }
    const r = await api.testAlert(a.id);
    const t = testResultLines(r.results, a.recipients, a.webhookIds.map((id) => names.get(id) ?? "Webhook"), hosts);
    return { tone: t.tone, title: "Send test", lines: t.lines };
  } catch (e) {
    const t = refusalText(e);
    return { tone: t.tone, lines: [t.text] };
  }
}

/**
 * The inspector's Alerts tab (alerts-screens "The Alerts tab"): the widget's alerts, the empty view and the forms. `alerts` are the widget's, from the dashboard's one
 * list (`undefined` while it loads); `onChanged` reads that list again after any write. `openId` opens that alert's form once the list is there (a deep link): an id that is
 * not in the list (unknown, of another widget, hidden) opens the list.
 */
export function AlertsTab({ dashboardId, widget, title, result, alerts, failed, openId, onChanged, onRetry, onPreview }: {
  dashboardId: string;
  widget: Alertable;
  title: string;
  result: RunResult | undefined;
  alerts: AlertView[] | undefined;
  failed?: boolean;
  openId?: string | undefined;
  onChanged: () => Promise<void>;
  onRetry: () => void;
  onPreview: (p: ThresholdPreview | undefined) => void;
}) {
  const { api, now } = useEnv();
  const admin = useCan("admin");
  const [setup] = useLoad(async (s) => {
    const [settings, hooks] = await Promise.all([api.getSettings(s), api.listWebhooks(s).catch(() => ({ webhooks: [] as WebhookView[] }))]);
    return { jobs: settings.jobs, webhooks: hooks.webhooks };
  }, []);
  const [view, setView] = useState<{ mode: "list" } | { mode: "new" } | { mode: "edit"; id: string }>({ mode: "list" });
  const [note, setNote] = useState<Note>();
  const [deleting, setDeleting] = useState<AlertView>();
  const [deleteError, setDeleteError] = useState<string>();
  const root = useRef<HTMLDivElement>(null);
  // where focus goes after the view changes: "new" (the New alert button), an alert id (its item), "heading" (after a delete), "name" (a form opened)
  const [focus, setFocus] = useState<string>();
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !alerts) return;
    opened.current = true;
    if (openId && alerts.some((a) => a.id === openId)) {
      setView({ mode: "edit", id: openId });
      setFocus("name");
    }
  }, [alerts, openId]);
  useLayoutEffect(() => {
    if (!focus || !root.current) return;
    const el =
      focus === "name" ? root.current.querySelector<HTMLElement>("input")
      : focus === "new" ? [...root.current.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === "New alert")
      : focus === "heading" ? root.current.querySelector<HTMLElement>("h3")
      : [...root.current.querySelectorAll<HTMLElement>(".pl-alert-item")].find((li) => li.querySelector(".pl-alert-item__name")?.textContent === alerts?.find((a) => a.id === focus)?.name)?.querySelector<HTMLElement>(".pl-alert-item__open");
    if (!el) return;
    if (focus === "heading") el.setAttribute("tabindex", "-1");
    el.focus();
    setFocus(undefined);
  });
  // the threshold goes when the form closes or the tab goes
  useEffect(() => () => onPreview(undefined), []);

  if (failed) {
    return (
      <>
        <Notice tone="error">The alerts could not be loaded.</Notice>
        <Button onClick={onRetry}>Try again</Button>
      </>
    );
  }
  if (!alerts || setup.state === "loading") return <Skeleton label="Loading alerts..." />;
  const jobs: JobsSettings = (setup.state === "ok" && setup.data.jobs) || { email: { available: true, allowedDomains: [] }, webhooks: { available: false, allowedHosts: [] }, minPeriodMinutes: 5 };
  const webhooks = setup.state === "ok" && jobs.webhooks.available ? setup.data.webhooks : [];
  const names = new Map(webhooks.map((w) => [w.id, w.name]));
  const hosts = jobs.webhooks.allowedHosts.join(", ");
  const display = displayOf(widget, result);
  const sorted = [...alerts].sort(byAlertOrder);
  const editing = view.mode === "edit" ? alerts.find((a) => a.id === view.id) : undefined;
  const back = (to?: string) => {
    onPreview(undefined);
    setView({ mode: "list" });
    setFocus(to ?? (view.mode === "edit" ? view.id : "new"));
  };

  if (view.mode === "new" || editing) {
    return (
      <div ref={root}>
        <AlertForm
          key={editing?.id ?? "new"}
          dashboardId={dashboardId}
          widget={widget}
          title={title}
          result={result}
          alert={editing}
          jobs={jobs}
          webhooks={webhooks}
          names={names}
          admin={admin}
          onBack={() => back()}
          onSaved={async (a) => {
            await onChanged();
            back(editing ? a.id : "new");
          }}
          onPreview={onPreview}
        />
      </div>
    );
  }

  const menu = (a: AlertView) => (
    <Menu label={`Actions for ${a.name}`}>
      <MenuItem leadingIcon={<PlayIcon />} onSelect={() => void action(api, a, "run", measureText(labelOf(widget, title, a.measure), a.point), names, hosts).then(setNote)}>Run now</MenuItem>
      <MenuItem leadingIcon={<SendIcon />} onSelect={() => void action(api, a, "test", "", names, hosts).then(setNote)}>Send test</MenuItem>
      {(a.enabled || canResume(a, admin)) && (
        <MenuItem
          leadingIcon={a.enabled ? <PauseIcon /> : <PlayIcon />}
          onSelect={() => {
            setNote(undefined);
            api.updateAlert(a.id, { enabled: !a.enabled }).then(onChanged, (e) => setNote({ ...refusalText(e), lines: [refusalText(e).text] }));
          }}
        >
          {a.enabled ? "Pause" : "Resume"}
        </MenuItem>
      )}
      <MenuDivider />
      <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => setDeleting(a)}>
        Delete alert
      </MenuItem>
    </Menu>
  );
  return (
    <div ref={root} className="alerts-tab">
      {note && <NoteView n={note} />}
      <AlertsPanel
        view={sorted.length ? "list" : "empty"}
        onNew={() => {
          setNote(undefined);
          setView({ mode: "new" });
          setFocus("name");
        }}
      >
        {sorted.map((a) => (
            <AlertItem
              key={a.id}
              state={jobState(a)}
              name={a.name}
              rule={ruleText(a, display)}
              detail={itemDetail(a, display, now()) ?? ""}
              {...(a.failedChecks !== undefined && { failedChecks: a.failedChecks })}
              onOpen={() => {
                setNote(undefined);
                setView({ mode: "edit", id: a.id });
                setFocus("name");
              }}
              menu={menu(a)}
            />
        ))}
      </AlertsPanel>
      {deleting && (
        <ConfirmDelete
          {...DELETE_ALERT(deleting.name)}
          confirm="Delete alert"
          error={deleteError}
          onCancel={() => {
            setDeleting(undefined);
            setDeleteError(undefined);
          }}
          onConfirm={() => {
            api.deleteAlert(deleting.id).then(
              async () => {
                setDeleting(undefined);
                setDeleteError(undefined);
                await onChanged();
                setFocus("heading");
              },
              (e) => setDeleteError(refusalText(e).text),
            );
          }}
        />
      )}
    </div>
  );
}

const parseNumber = (t: string): number | undefined => {
  const n = Number(t.trim().replace(/,/g, ""));
  return t.trim() === "" || !Number.isFinite(n) ? undefined : n;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const DEFAULTS = { forChecks: 1, cooldownMinutes: 60, renotifyMinutes: 0, onNoData: "error" as const };

function AlertForm({ dashboardId, widget, title, result, alert, jobs, webhooks, names, admin, onBack, onSaved, onPreview }: {
  dashboardId: string;
  widget: Alertable;
  title: string;
  result: RunResult | undefined;
  alert: AlertView | undefined;
  jobs: JobsSettings;
  webhooks: WebhookView[];
  names: Map<string, string>;
  admin: boolean;
  onBack: () => void;
  onSaved: (a: AlertView) => Promise<void>;
  onPreview: (p: ThresholdPreview | undefined) => void;
}) {
  const { api } = useEnv();
  const line = widget.component === "LineChart";
  const display = displayOf(widget, result);
  const firstMeasure = measuresOf(widget)[0]?.alias;
  const presets = checkOptions(jobs.minPeriodMinutes, alert?.schedule.everyMinutes);
  const [name, setName] = useState(alert?.name ?? "");
  const [named, setNamed] = useState(!!alert);
  const [measure, setMeasure] = useState(alert?.measure ?? firstMeasure);
  const [point, setPoint] = useState<"last" | "previous">(alert?.point ?? "last");
  const [operator, setOperator] = useState<Operator>(alert?.condition.operator ?? "gt");
  const [threshold, setThreshold] = useState(alert ? String(toTyped(alert.condition.threshold, display)) : "");
  const [every, setEvery] = useState(alert?.schedule.everyMinutes ?? (presets.find(([m]) => m === 15) ?? presets[0] ?? [15])[0]);
  const [recipients, setRecipients] = useState<string[]>(alert?.recipients ?? []);
  const [hooks, setHooks] = useState<string[]>(alert?.webhookIds ?? []);
  const [forChecks, setForChecks] = useState(alert?.forChecks ?? DEFAULTS.forChecks);
  const [cooldown, setCooldown] = useState(alert?.cooldownMinutes ?? DEFAULTS.cooldownMinutes);
  const [renotify, setRenotify] = useState(alert?.renotifyMinutes ?? DEFAULTS.renotifyMinutes);
  const [onNoData, setOnNoData] = useState<"error" | "ignore">(alert?.onNoData ?? DEFAULTS.onNoData);
  // open when a field inside holds a value that is not the default
  const [advanced, setAdvanced] = useState(!!alert && (alert.forChecks !== DEFAULTS.forChecks || alert.cooldownMinutes !== DEFAULTS.cooldownMinutes || alert.renotifyMinutes !== DEFAULTS.renotifyMinutes || alert.onNoData !== DEFAULTS.onNoData));
  const [errors, setErrors] = useState<{ fields: Record<string, string>; indexes: Record<string, number[]> }>({ fields: {}, indexes: {} });
  const [note, setNote] = useState<Note>();
  // the Run now result goes under the condition; Send test and the refusals above the footer
  const [runNote, setRunNote] = useState<Note>();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const label = labelOf(widget, title, measure);
  const typed = parseNumber(threshold);
  const opWords = OPERATORS.find((o) => o.value === operator)!;
  const suggested = `${measureText(label, line ? point : undefined)} ${opWords.short}${typed === undefined ? "" : ` ${formatValue(toStored(typed, display), display)}`}`;
  const shownName = named ? name : suggested;

  // the line chart shows the threshold while the form is open
  useEffect(() => {
    if (!line || typed === undefined) return onPreview(undefined);
    const value = toStored(typed, display);
    onPreview({ widgetId: widget.id, value, label: thresholdLabel(operator, formatValue(value, display)), bad: badSide(operator) });
  }, [line, typed, operator, display.format]);
  // after a refused save, focus goes to the first field marked invalid
  useEffect(() => {
    if (ask) box.current?.closest("form")?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [ask]);

  const now = (() => {
    if (!result || alert) return undefined;
    if (widget.component === "KpiCard") return kpiValue(widget, result).value;
    const rows = result.rows;
    const row = rows[rows.length - (point === "previous" ? 2 : 1)];
    const v = row && measure ? Number(row[measure]) : NaN;
    return Number.isFinite(v) ? formatValue(v, display) : undefined;
  })();

  function body(): AlertBody {
    const all: AlertBody = {
      name: shownName.trim(),
      condition: { operator, threshold: toStored(typed ?? NaN, display) },
      schedule: { everyMinutes: every },
      recipients,
      webhookIds: hooks,
      forChecks,
      cooldownMinutes: cooldown,
      renotifyMinutes: renotify,
      onNoData,
      ...(line && { measure: measure ?? "", point }),
    };
    if (!alert) return { ...all, dashboardId, widgetId: widget.id };
    // only the changed keys
    const was: AlertBody = { name: alert.name, condition: alert.condition, schedule: alert.schedule, recipients: alert.recipients, webhookIds: alert.webhookIds, forChecks: alert.forChecks, cooldownMinutes: alert.cooldownMinutes, renotifyMinutes: alert.renotifyMinutes, onNoData: alert.onNoData, ...(line && { measure: alert.measure ?? firstMeasure ?? "", point: alert.point ?? "last" }) };
    return Object.fromEntries(Object.entries(all).filter(([k, v]) => !same(v, was[k as keyof AlertBody]))) as AlertBody;
  }

  async function submit() {
    if (busy) return;
    setNote(undefined);
    const local: Record<string, string> = {};
    if (shownName.trim() === "") local["name"] = "Enter a name for this alert.";
    if (typed === undefined) local["threshold"] = "Enter a number.";
    if (Object.keys(local).length) {
      setErrors({ fields: local, indexes: {} });
      setAsk((n) => n + 1);
      return;
    }
    const b = body();
    if (alert && Object.keys(b).length === 0) return onBack();
    setBusy(true);
    try {
      const saved = alert ? await api.updateAlert(alert.id, b) : await api.createAlert(b);
      setBusy(false);
      await onSaved(saved);
    } catch (e) {
      setBusy(false);
      const r = serverErrors(e, "alert", jobs.email.allowedDomains);
      if (!jobs.email.available && r.fields["recipients"]) {
        r.notice = { tone: "error", text: r.fields["recipients"] };
        delete r.fields["recipients"];
      }
      setErrors(r);
      if (["forChecks", "cooldownMinutes", "renotifyMinutes", "onNoData"].some((f) => r.fields[f])) setAdvanced(true);
      if (r.notice) setNote({ tone: r.notice.tone, lines: [r.notice.text] });
      setAsk((n) => n + 1);
    }
  }

  async function run(kind: "run" | "test") {
    if (!alert || busy) return;
    setBusy(true);
    setNote(undefined);
    setRunNote(undefined);
    const n = await action(api, alert, kind, measureText(labelOf(widget, title, alert.measure), alert.point), names, jobs.webhooks.allowedHosts.join(", "));
    (kind === "run" ? setRunNote : setNote)(n);
    setBusy(false);
  }

  const err = (f: string) => errors.fields[f];
  const select = (opts: [number, string][], value: number, set: (v: number) => void, l: string, help?: string, field?: string, disabled?: (v: number) => boolean) => (
    <SelectInput label={l} help={help} error={field && err(field)} value={String(value)} onChange={(v) => set(Number(v))}>
      {opts.map(([v, t]) => (
        <option key={v} value={v} disabled={disabled?.(v)}>
          {t}
        </option>
      ))}
    </SelectInput>
  );
  const state = alert ? jobState(alert) : undefined;
  const why = alert && jobNotice(alert, admin);
  return (
    <AlertsPanel
      view={alert ? "form-edit" : "form-new"}
      {...(alert && state && { state, name: alert.name })}
      onBack={onBack}
      onSubmit={() => void submit()}
      {...(alert && { onRunNow: () => void run("run"), onSendTest: () => void run("test") })}
      busy={busy}
      notice={note && <NoteView n={note} />}
    >
      <div ref={box} style={{ display: "contents" }}>
        {why && (
          <Notice tone={why.tone} role="none">
            {why.text}
          </Notice>
        )}
        {alert?.warnings.map((w) => (
          <Notice key={w.channel} tone="warning" role="none">
            {warningText(w)}
          </Notice>
        ))}
        <FormField label="Name" error={err("name")}>
          {(c) => (
            <TextField
              {...c}
              maxLength={80}
              value={shownName}
              onChange={(e) => {
                setNamed(true);
                setName(e.target.value);
              }}
            />
          )}
        </FormField>
        {line && (
          <>
            <SelectInput label="Value" error={err("measure")} value={measure ?? ""} onChange={setMeasure}>
              {measuresOf(widget).map((m) => (
                <option key={m.alias} value={m.alias}>
                  {m.label}
                </option>
              ))}
            </SelectInput>
            <div>
              <SegmentedControl label="Point" options={[{ value: "last", label: "Last point" }, { value: "previous", label: "Previous point" }]} value={point} onChange={(v) => setPoint(v as "last" | "previous")} />
              <p className="pl-field__line pl-t-label">{POINT_HINT}</p>
            </div>
          </>
        )}
        <FormField label={`When ${measureText(label, line ? point : undefined)}`} help={alert ? RESET_HINT : nowHint(now)} error={err("threshold")}>
          {(c) => (
            <div className="alert-condition">
              <PlainSelect label="Operator" value={operator} onChange={(v) => setOperator(v as Operator)}>
                {OPERATORS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.words}
                  </option>
                ))}
              </PlainSelect>
              <div className="alert-condition__value">
                <TextField {...c} aria-label="Threshold" inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
              </div>
            </div>
          )}
        </FormField>
        {runNote && <NoteView n={runNote} />}
        {select(presets, every, setEvery, "Check every", undefined, "everyMinutes")}
        {jobs.email.available ? (
          <RecipientsField value={recipients} onChange={setRecipients} allowedDomains={jobs.email.allowedDomains} error={err("recipients")} invalidIndexes={errors.indexes["recipients"] ?? []} />
        ) : (
          <Notice tone="info" role="none">
            {EMAIL_OFF}
          </Notice>
        )}
        {!jobs.webhooks.available && (
          <Notice tone="info" role="none">
            {webhooksOff(admin)}
          </Notice>
        )}
        {webhooks.length > 0 && (
          <fieldset className="alert-hooks" aria-describedby={err("webhookIds") ? "alert-hooks-error" : undefined}>
            <legend className="pl-field__label pl-t-label">Webhooks</legend>
            {webhooks.map((w) => (
              <label key={w.id} className="pl-check-row pl-t-label">
                <input
                  type="checkbox"
                  className="pl-check"
                  checked={hooks.includes(w.id)}
                  disabled={!hooks.includes(w.id) && hooks.length >= 3}
                  onChange={(e) => setHooks(e.target.checked ? [...hooks, w.id] : hooks.filter((h) => h !== w.id))}
                />
                <span className="pl-t-body">{w.name}</span>
                <span className="pl-check-row__meta">{hostText(w)}</span>
              </label>
            ))}
            {err("webhookIds") && (
              <p id="alert-hooks-error" className="pl-field__line pl-field__line--error pl-t-caption">
                {err("webhookIds")}
              </p>
            )}
          </fieldset>
        )}
        <Disclosure label="Advanced" summary={advancedSummary({ forChecks, cooldownMinutes: cooldown, renotifyMinutes: renotify, onNoData })} open={advanced} onOpenChange={setAdvanced}>
          {select(FOR_CHECKS, forChecks, setForChecks, "Trigger after", TRIGGER_HINT, "forChecks")}
          {select(withStored(COOLDOWNS, cooldown), cooldown, setCooldown, "Quiet time after a notice", QUIET_HINT, "cooldownMinutes")}
          {select(withStored(RENOTIFY, renotify), renotify, setRenotify, "Remind while triggered", undefined, "renotifyMinutes", (v) => v > 0 && v < cooldown)}
          <div>
            <SegmentedControl label="When there is no data" options={[{ value: "error", label: "Count as error" }, { value: "ignore", label: "Ignore" }]} value={onNoData} onChange={(v) => setOnNoData(v as "error" | "ignore")} />
            <p className={err("onNoData") ? "pl-field__line pl-field__line--error pl-t-label" : "pl-field__line pl-t-label"}>{err("onNoData") ?? NO_DATA_HINT}</p>
          </div>
        </Disclosure>
      </div>
    </AlertsPanel>
  );
}
