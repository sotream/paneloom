import { useId, useState } from "react";
import { EmptyState, FormField, JobTable, PlusIcon, TextField, TrashIcon, WebhookRow } from "@paneloom/design-system";
import { ApiError, type WebhookView } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { DELETE_WEBHOOK, IN_USE_LEAD, IN_USE_TITLE, ROTATED_TITLE, hostText, oldSecretLine, refusalText, rowResult, secretText, serverErrors, testResultLines, usedByText, webhooksOffBody, WEBHOOKS_OFF_TITLE, NO_WEBHOOKS, noWebhooksText } from "../job-texts.js";
import type { JobsSettings } from "../types.js";
import { destinationsCount } from "../job-counts.js";
import { Button, ConfirmDelete, focusToolbarAction, Count, Dialog, DialogBody, DialogFooter, Menu, MenuDivider, MenuItem, Notice, Skeleton, TokenValue } from "../ui/index.js";
import { RowResult, named, type RowNote } from "./Alerts.js";

type Secret = { title: string; secret: string; name: string; host: string; until?: string | null };

/** Settings · Webhooks (settings-screen "The Webhooks tab"): the list for an editor and an admin; only an admin adds and changes destinations. Never a URL. */
export function Webhooks({ jobs, adding, onAdd, onAddClose }: { jobs: JobsSettings | undefined; adding: boolean; onAdd: () => void; onAddClose: () => void }) {
  const { api, now } = useEnv();
  const admin = useCan("admin");
  const [load, reload] = useLoad((s) => api.listWebhooks(s), []);
  const [own, setOwn] = useState<{ mode: "rename" | "url"; hook: WebhookView }>();
  // "Add webhook" is the first item of the toolbar row; the dialog is Settings' to open and close, so its request comes in as `adding`
  const form: { mode: "add" } | { mode: "rename" | "url"; hook: WebhookView } | undefined = own ?? (adding ? { mode: "add" } : undefined);
  const setForm = (f: typeof own) => setOwn(f);
  const closeForm = () => {
    setOwn(undefined);
    onAddClose();
  };
  const [secret, setSecret] = useState<Secret>();
  const [deleting, setDeleting] = useState<WebhookView>();
  const [deleteError, setDeleteError] = useState<string>();
  // the "is in use" variant: the names of the alerts, then the reports, that use the destination
  const [inUse, setInUse] = useState<{ hook: WebhookView; names: string[] }>();
  const [note, setNote] = useState<RowNote>();
  const hosts = jobs?.webhooks.allowedHosts.join(", ") ?? "";
  const off = jobs !== undefined && !jobs.webhooks.available;

  const fail = (w: WebhookView, e: unknown) => {
    const t = refusalText(e, "webhook");
    setNote({ tone: t.tone, lines: [rowResult(w.name, t.text)] });
  };
  async function test(w: WebhookView) {
    setNote(undefined);
    try {
      const r = await api.testWebhook(w.id);
      // one channel: the rule of a job's test, its class the blocked rule (`reason`) where there is one
      const t = testResultLines([{ channel: "webhook", target: w.id, status: r.status, class: r.class, ...(r.reason !== undefined && { reason: r.reason }) }], [], [w.name], hosts);
      setNote({ tone: t.tone, lines: named(w.name, t.lines) });
    } catch (e) {
      fail(w, e);
    }
  }
  /** Delete: the plain dialog when nothing uses it; the "is in use" variant straight away when `usedBy` counts a job, with no `DELETE`. */
  async function askDelete(w: WebhookView) {
    setNote(undefined);
    if (!w.usedBy || w.usedBy.alerts + w.usedBy.reports === 0) return setDeleting(w);
    try {
      const [alerts, reports] = await Promise.all([api.listAlerts(), api.listReports()]);
      setInUse({ hook: w, names: [...alerts, ...reports].filter((j) => j.webhookIds.includes(w.id)).map((j) => j.name) });
    } catch (e) {
      fail(w, e);
    }
  }
  async function rotate(w: WebhookView) {
    setNote(undefined);
    try {
      const r = await api.rotateWebhook(w.id);
      setSecret({ title: ROTATED_TITLE, secret: r.secret, name: r.name, host: hostText(r), until: r.previousSecretUntil });
      reload();
    } catch (e) {
      fail(w, e);
    }
  }

  const rows = load.state === "ok" ? [...load.data.webhooks].sort((a, b) => a.name.localeCompare(b.name)) : [];
  const empty = load.state === "ok" && rows.length === 0 && !off;
  return (
    <section aria-labelledby="webhooks-heading" className={off ? "webhooks-tab webhooks-tab--off" : "webhooks-tab"}>
      <div className="webhooks-tab__head">
        <h2 id="webhooks-heading" tabIndex={-1} className="pl-sr">Webhooks</h2>
        <p className="tab-intro">{`Alerts and reports can post to ${off ? "webhook" : "these"} addresses. Each request is signed with the destination's secret.${off ? "" : ` Only these hosts are allowed on this server: ${hosts}.`}`}</p>
      </div>
      {load.state === "ok" && rows.length > 0 && !off && (
        <div className="screen-toolbar">
          {admin && jobs?.webhooks.available && <Button icon={<PlusIcon />} onClick={onAdd}>Add webhook</Button>}
          <Count>{destinationsCount(rows.length)}</Count>
        </div>
      )}
      {off && (
        <Notice tone="info" role="none" title={WEBHOOKS_OFF_TITLE}>
          {webhooksOffBody(admin)}
        </Notice>
      )}
      {note && <RowResult note={note} onClose={() => setNote(undefined)} />}
      {load.state === "loading" && <Skeleton />}
      {load.state === "error" && (
        <>
          <Notice tone="error">The webhooks could not be loaded.</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {empty && (
        <EmptyState heading={NO_WEBHOOKS} actions={admin ? <Button variant="primary" icon={<PlusIcon />} onClick={onAdd}>Add webhook</Button> : undefined}>
          {noWebhooksText(hosts)}
        </EmptyState>
      )}
      {load.state === "ok" && rows.length > 0 && (
        <div className="jobs-table">
          <JobTable label="Webhooks" header={<WebhookRow header />}>
            {rows.map((w) => (
              <WebhookRow
                key={w.id}
                name={w.name}
                host={hostText(w)}
                usedBy={usedByText(w.usedBy)}
                secret={secretText(w, now())}
                {...(admin && {
                  menu: (
                    <Menu label={`Actions for ${w.name}`}>
                      <MenuItem onSelect={() => void test(w)}>Send test</MenuItem>
                      <MenuItem onSelect={() => setForm({ mode: "rename", hook: w })}>Rename</MenuItem>
                      <MenuItem onSelect={() => setForm({ mode: "url", hook: w })}>Change URL</MenuItem>
                      <MenuItem onSelect={() => void rotate(w)}>Rotate secret</MenuItem>
                      <MenuDivider />
                      <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => void askDelete(w)}>
                        Delete
                      </MenuItem>
                    </Menu>
                  ),
                })}
              />
            ))}
          </JobTable>
        </div>
      )}
      {form && (
        <WebhookForm
          {...form}
          hosts={hosts}
          onClose={closeForm}
          onSaved={(r) => {
            closeForm();
            if ("secret" in r && typeof r.secret === "string") setSecret({ title: "Webhook added", secret: r.secret, name: r.name, host: hostText(r) });
            reload();
          }}
        />
      )}
      {secret && (
        <SecretDialog
          s={secret}
          onDone={() => {
            setSecret(undefined);
            focusToolbarAction();
          }}
        />
      )}
      {inUse && (
        <Dialog type="danger" title={IN_USE_TITLE(inUse.hook.name)} describedBy="webhook-in-use" onClose={() => setInUse(undefined)}>
          <DialogBody>
            <div id="webhook-in-use" className="dialog-text">
              <p>
                {IN_USE_LEAD}
                {inUse.names.map((n, i) => (
                  <span key={i}>
                    {i > 0 && ", "}
                    <strong>{n}</strong>
                  </span>
                ))}
                .
              </p>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button onClick={() => setInUse(undefined)}>Close</Button>
          </DialogFooter>
        </Dialog>
      )}
      {deleting && (
        <ConfirmDelete
          {...DELETE_WEBHOOK(deleting.name, hostText(deleting))}
          confirm="Delete webhook"
          error={deleteError}
          onCancel={() => {
            setDeleting(undefined);
            setDeleteError(undefined);
          }}
          onConfirm={() => {
            api.deleteWebhook(deleting.id).then(
              () => {
                setDeleting(undefined);
                setDeleteError(undefined);
                reload();
                document.getElementById("webhooks-heading")?.focus();
              },
              (e) => {
                // a job attached since the list was read: the same "is in use" variant, with the refusal's jobs
                const jobs = e instanceof ApiError && e.code === "webhook_in_use" && Array.isArray(e.body?.["jobs"]) ? (e.body["jobs"] as { kind: string; name: string }[]) : undefined;
                if (!jobs) return setDeleteError(refusalText(e, "webhook").text);
                setInUse({ hook: deleting, names: [...jobs].sort((a, b) => Number(a.kind === "report") - Number(b.kind === "report")).map((j) => j.name) });
                setDeleting(undefined);
                setDeleteError(undefined);
              },
            );
          }}
        />
      )}
    </section>
  );
}

/** Add webhook, Change URL (the same dialog without the old URL; the secret stays) and Rename. */
function WebhookForm(p: ({ mode: "add" } | { mode: "rename" | "url"; hook: WebhookView }) & { hosts: string; onClose: () => void; onSaved: (r: WebhookView & { secret?: string }) => void }) {
  const { api } = useEnv();
  const hook = p.mode === "add" ? undefined : p.hook;
  const [name, setName] = useState(hook?.name ?? "");
  const [url, setUrl] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: "warning" | "error"; text: string }>();
  const [busy, setBusy] = useState(false);
  const withName = p.mode !== "url";
  const withUrl = p.mode !== "rename";
  const title = p.mode === "add" ? "Add webhook" : p.mode === "url" ? "Change URL" : "Rename webhook";
  const confirm = p.mode === "add" ? "Add webhook" : p.mode === "url" ? "Change URL" : "Save";

  async function submit() {
    if (busy) return;
    const local: Record<string, string> = {};
    if (withName && name.trim() === "") local["name"] = "Enter a name for this destination.";
    if (withUrl && url.trim() === "") local["url"] = "Enter the URL of the receiver.";
    setNotice(undefined);
    setErrors(local);
    if (Object.keys(local).length) return focusInvalid();
    setBusy(true);
    try {
      const r = p.mode === "add" ? await api.createWebhook({ name: name.trim(), url: url.trim() }) : await api.updateWebhook(hook!.id, withName ? { name: name.trim() } : { url: url.trim() });
      setBusy(false);
      p.onSaved(r);
    } catch (e) {
      setBusy(false);
      const r = serverErrors(e, "webhook", [], p.hosts);
      setErrors(r.fields);
      if (r.notice) setNotice(r.notice);
      focusInvalid();
    }
  }
  const focusInvalid = () => setTimeout(() => document.querySelector<HTMLElement>('.pl-dialog [aria-invalid="true"]')?.focus());
  const content = (
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <DialogBody>
          {withName && (
            <FormField label="Name" {...(p.mode === "add" && { help: "Editors see this name when they pick where an alert goes." })} error={errors["name"]}>
              {(c) => <TextField {...c} {...(p.mode === "rename" && { "data-autofocus": true })} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}
            </FormField>
          )}
          {withUrl && (
            <FormField label="URL" help={`HTTPS only, on an allowed host: ${p.hosts}. The URL is stored encrypted and is never shown again.`} error={errors["url"]}>
              {(c) => <TextField {...c} type="url" autoComplete="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} />}
            </FormField>
          )}
          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        </DialogBody>
        <DialogFooter>
          <Button onClick={p.onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {confirm}
          </Button>
        </DialogFooter>
      </form>
  );
  // Rename is a `confirm` dialog; Add webhook and Change URL are `webhook` dialogs (the mode does not change while the dialog is open)
  return p.mode === "rename" ? (
    <Dialog type="confirm" title={title} onClose={p.onClose}>
      {content}
    </Dialog>
  ) : (
    <Dialog type="webhook" title={title} dirty={name !== (hook?.name ?? "") || url !== ""} onClose={p.onClose}>
      {content}
    </Dialog>
  );
}

/** The signing secret, shown once: no Close, no Escape, only Done. Copy has the focus. */
function SecretDialog({ s, onDone }: { s: Secret; onDone: () => void }) {
  const body = useId();
  return (
    <Dialog type="webhook-secret" title={s.title} describedBy={body}>
      <DialogBody>
        <div id={body}>
          <p>Copy the signing secret now. You won’t see it again. Your receiver uses it to check the X-Paneloom-Signature header of every request.</p>
          {s.until && <p>{oldSecretLine(s.until)}</p>}
        </div>
        <TokenValue value={s.secret} copyable meta={`${s.name} · ${s.host}`} />
      </DialogBody>
      <DialogFooter>
        <Button variant="primary" onClick={onDone}>
          Done
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
