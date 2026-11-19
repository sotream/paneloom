import { useId, useState } from "react";
import { FormField, JobTable, PlusIcon, TextField, TrashIcon, WebhookRow } from "@paneloom/design-system";
import { ApiError, type WebhookView } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { DELETE_WEBHOOK, IN_USE_TEXT, ROTATED_TITLE, WEBHOOKS_OFF, hostText, oldSecretLine, refusalText, secretText, serverErrors, usedByText } from "../job-texts.js";
import type { JobsSettings } from "../types.js";
import { Button, ConfirmDelete, Dialog, DialogFooter, Menu, MenuDivider, MenuItem, Notice, Skeleton, TokenValue } from "../ui/index.js";

type Secret = { title: string; secret: string; name: string; host: string; until?: string | null };

/** Settings · Webhooks (settings-screen "The Webhooks tab"): the list for an editor and an admin; only an admin adds and changes destinations. Never a URL. */
export function Webhooks({ jobs }: { jobs: JobsSettings | undefined }) {
  const { api, now } = useEnv();
  const admin = useCan("admin");
  const [load, reload] = useLoad((s) => api.listWebhooks(s), []);
  const [form, setForm] = useState<{ mode: "add" } | { mode: "rename" | "url"; hook: WebhookView }>();
  const [secret, setSecret] = useState<Secret>();
  const [deleting, setDeleting] = useState<WebhookView>();
  const [deleteError, setDeleteError] = useState<{ text: string; jobs?: { id: string; kind: string; name: string }[] }>();
  const [note, setNote] = useState<{ tone: "success" | "warning" | "error"; text: string }>();
  const hosts = jobs?.webhooks.allowedHosts.join(", ") ?? "";
  const off = jobs !== undefined && !jobs.webhooks.available;

  async function test(w: WebhookView) {
    setNote(undefined);
    try {
      const r = await api.testWebhook(w.id);
      // interim: waiting for the designer (6.4)
      setNote(r.status === "sent" ? { tone: "success", text: `A test was posted to ${w.name}.` } : { tone: "error", text: r.status === "blocked" ? `The test to ${w.name} was blocked by this server's rules.` : `The test to ${w.name} failed.` });
    } catch (e) {
      const t = refusalText(e, "webhook");
      setNote({ tone: t.tone, text: t.text });
    }
  }
  async function rotate(w: WebhookView) {
    setNote(undefined);
    try {
      const r = await api.rotateWebhook(w.id);
      setSecret({ title: ROTATED_TITLE, secret: r.secret, name: r.name, host: hostText(r), until: r.previousSecretUntil });
      reload();
    } catch (e) {
      const t = refusalText(e, "webhook");
      setNote({ tone: t.tone, text: t.text });
    }
  }

  const rows = load.state === "ok" ? [...load.data.webhooks].sort((a, b) => a.name.localeCompare(b.name)) : [];
  return (
    <section aria-labelledby="webhooks-heading" className="webhooks-tab">
      <div className="webhooks-tab__head">
        <h2 id="webhooks-heading" tabIndex={-1}>Webhooks</h2>
        {admin && (
          <Button icon={<PlusIcon />} onClick={() => setForm({ mode: "add" })}>
            Add webhook
          </Button>
        )}
      </div>
      <p>{off ? WEBHOOKS_OFF : `Alerts and reports can post to these addresses. Each request is signed with the destination's secret. Only these hosts are allowed on this server: ${hosts}.`}</p>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      {load.state === "loading" && <Skeleton />}
      {load.state === "error" && (
        <>
          <Notice tone="error">The webhooks could not be loaded.</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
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
                      <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => setDeleting(w)}>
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
          onClose={() => setForm(undefined)}
          onSaved={(r) => {
            setForm(undefined);
            if ("secret" in r && typeof r.secret === "string") setSecret({ title: "Webhook added", secret: r.secret, name: r.name, host: hostText(r) });
            reload();
          }}
        />
      )}
      {secret && <SecretDialog s={secret} now={now()} onDone={() => setSecret(undefined)} />}
      {deleting && (
        <ConfirmDelete
          {...DELETE_WEBHOOK(deleting.name)}
          error={deleteError?.jobs ? undefined : deleteError?.text}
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
                const jobs = e instanceof ApiError && e.code === "webhook_in_use" && Array.isArray(e.body?.["jobs"]) ? (e.body["jobs"] as { id: string; kind: string; name: string }[]) : undefined;
                setDeleteError(jobs ? { text: IN_USE_TEXT, jobs } : { text: refusalText(e, "webhook").text });
              },
            );
          }}
        >
          {deleteError?.jobs && (
            <div role="alert">
              <p>{IN_USE_TEXT}</p>
              <ul>
                {deleteError.jobs.map((j) => (
                  <li key={j.id}>{`${j.name} (${j.kind === "report" ? "report" : "alert"})`}</li>
                ))}
              </ul>
            </div>
          )}
        </ConfirmDelete>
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
  // interim: waiting for the designer (6.5): the Rename dialog
  const title = p.mode === "add" ? "Add webhook" : p.mode === "url" ? "Change URL" : `Rename ${hook?.name ?? ""}`;
  const confirm = p.mode === "add" ? "Add webhook" : p.mode === "url" ? "Change URL" : "Rename";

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
      const r = serverErrors(e, "webhook");
      setErrors(r.fields);
      if (r.notice) setNotice(r.notice);
      focusInvalid();
    }
  }
  const focusInvalid = () => setTimeout(() => document.querySelector<HTMLElement>('.pl-dialog [aria-invalid="true"]')?.focus());
  return (
    <Dialog type="webhook" title={title} dirty={name !== (hook?.name ?? "") || url !== ""} onClose={p.onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {withName && (
          <FormField label="Name" help="Editors see this name when they pick where an alert goes." error={errors["name"]}>
            {(c) => <TextField {...c} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}
          </FormField>
        )}
        {withUrl && (
          <FormField label="URL" help={`HTTPS only, on an allowed host: ${p.hosts}. The URL is stored encrypted and is never shown again.`} error={errors["url"]}>
            {(c) => <TextField {...c} type="url" autoComplete="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} />}
          </FormField>
        )}
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        <DialogFooter>
          <Button onClick={p.onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {confirm}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

/** The signing secret, shown once: no Close, no Escape, only Done. Copy has the focus. */
function SecretDialog({ s, now, onDone }: { s: Secret; now: number; onDone: () => void }) {
  const body = useId();
  return (
    <Dialog type="webhook-secret" title={s.title} describedBy={body}>
      <div id={body}>
        <p>Copy the signing secret now. You won’t see it again. Your receiver uses it to check the X-Paneloom-Signature header of every request.</p>
        {s.until && <p>{oldSecretLine(s.until, now)}</p>}
      </div>
      <TokenValue value={s.secret} copyable meta={`${s.name} · ${s.host}`} />
      <DialogFooter>
        <Button variant="primary" onClick={onDone}>
          Done
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
