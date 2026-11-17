import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, isAbort } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { currencyGroups } from "../currencies.js";
import { issuePaths, useFormPolicy, type Rule } from "../forms.js";
import {
  CSV_ACCEPT,
  CSV_HINT,
  CSV_REQUIRED,
  csvFailure,
  csvFileProblem,
  CURRENCY_COMMON,
  CURRENCY_HELP,
  CURRENCY_LABEL,
  CURRENCY_NONE,
  CURRENCY_OTHERS,
  CURRENCY_SAVE_FAILED,
  DETAILS_INVALID,
  errorText,
  KEY_EMPTY,
  KEY_INVALID,
  KEY_PATTERN,
  KEY_TAKEN,
  NAME_EMPTY,
  quoted,
  ROLE_WRITABLE,
  SOURCE_UNREACHABLE,
  URL_EMPTY,
} from "../messages.js";
import type { SourceView } from "../types.js";
import { ReplaceFile } from "./ReplaceFile.js";
import { TrashIcon } from "@paneloom/design-system";
import { Badge, Button, ConfirmDelete, Dialog, DialogFooter, FileInput, Menu, MenuDivider, MenuItem, Name, Notice, PaneloomLogo, PasswordInput, Screen, SelectInput, TextInput } from "../ui/index.js";

const KEY_RULE: Rule = { empty: KEY_EMPTY, format: (v) => (KEY_PATTERN.test(v) ? undefined : KEY_INVALID) };
const UPLOAD_RULES = { key: KEY_RULE, name: { empty: NAME_EMPTY } };
const CONNECT_RULES = { key: KEY_RULE, name: { empty: NAME_EMPTY }, url: { empty: URL_EMPTY } };

/** An optional currency: "None", the common codes, then every other code. `value` "" is none. */
function CurrencySelect({ label, value, onChange, disabled, help }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; help?: string }) {
  const { common, others } = currencyGroups();
  return (
    <SelectInput label={label} {...(help !== undefined && { help })} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="">{CURRENCY_NONE}</option>
      <optgroup label={CURRENCY_COMMON}>
        {common.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </optgroup>
      <optgroup label={CURRENCY_OTHERS}>
        {others.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </optgroup>
    </SelectInput>
  );
}

/** One source's currency: a select that saves at once for an admin, text for everyone else. A failure keeps the old value. */
function SourceCurrency({ source, admin, onChanged }: { source: SourceView; admin: boolean; onChanged: (s: SourceView) => void }) {
  const { api } = useEnv();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!admin) return source.currency ? <span className="help">{`${CURRENCY_LABEL}: ${source.currency}`}</span> : null;
  async function change(v: string) {
    setBusy(true);
    setFailed(false);
    try {
      onChanged(await api.setSourceCurrency(source.id, v === "" ? null : v));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="source-currency">
      <CurrencySelect label={`${CURRENCY_LABEL} of ${source.name}`} value={source.currency ?? ""} disabled={busy} onChange={(v) => void change(v)} />
      {failed && <Notice tone="error">{CURRENCY_SAVE_FAILED}</Notice>}
    </div>
  );
}

export function Sources() {
  const { api } = useEnv();
  const admin = useCan("admin");
  const [load, reload, set] = useLoad((signal) => api.listSources(signal), []);
  const [dialog, setDialog] = useState<"pg" | "csv" | SourceView | null>(null);
  const [replacing, setReplacing] = useState<SourceView>();
  const [replaced, setReplaced] = useState<string>();
  const [focusId, setFocusId] = useState<string>();
  const items = useRef(new Map<string, HTMLLIElement>());
  const sources = load.state === "ok" ? load.data.sources : [];

  useEffect(() => {
    if (focusId) items.current.get(focusId)?.focus();
  }, [focusId, sources.length]);

  const added = (s: SourceView) => {
    set({ sources: [...sources, s] });
    setFocusId(s.id);
    setDialog(null);
  };

  return (
    <Screen
      title="Sources"
      actions={
        load.state === "ok" && admin && (
          <div className="actions">
            <Button onClick={() => setDialog("pg")}>
              Connect PostgreSQL
            </Button>
            <Button onClick={() => setDialog("csv")}>Upload CSV</Button>
          </div>
        )
      }
    >
      {load.state === "loading" && <p role="status">Loading sources...</p>}
      {load.state === "error" && (
        <>
          <Notice tone="error">The sources could not be loaded.</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {replaced && <p role="status">{replaced}</p>}
      {load.state === "ok" && sources.length === 0 && (
        <>
          <PaneloomLogo />
          <p>{admin ? "No data source yet. Connect a PostgreSQL database or upload a CSV file to start." : "No data source yet. Ask an admin to connect one."}</p>
        </>
      )}
      {sources.length > 0 && (
        <ul className="list">
          {sources.map((s) => (
            <li
              key={s.id}
              tabIndex={-1}
              className="list-item"
              ref={(el) => {
                if (el) items.current.set(s.id, el);
                else items.current.delete(s.id);
              }}
            >
              <span className="grow">
                <strong>{s.name}</strong>
                {s.warnings?.filter((w) => w.code === "role_can_create").map((w) => (
                  <Notice key={w.code} tone="warning" role="none">{`This role can create tables in ${w.schema}. Use a role that can only read.`}</Notice>
                ))}
                {s.dataset && <span className="help">{`${s.dataset.rowCount} rows, ${s.dataset.columns.length} columns`}</span>}
              </span>
              <Badge>{s.type === "csv" ? "CSV" : "PostgreSQL"}</Badge>
              <SourceCurrency source={s} admin={admin} onChanged={(u) => set({ sources: sources.map((x) => (x.id === u.id ? u : x)) })} />
              <a href={`#/sources/${encodeURIComponent(s.id)}`} aria-label={`View data of ${s.name}`}>
                View data
              </a>
              {admin && (
                <Menu label={`Actions for ${s.name}`}>
                  <MenuItem href={`#/sources/${encodeURIComponent(s.id)}`}>View data</MenuItem>
                  {s.type === "csv" && <MenuItem onSelect={() => { setReplaced(undefined); setReplacing(s); }}>Replace file</MenuItem>}
                  <MenuDivider />
                  <MenuItem icon={<TrashIcon />} tone="danger" onSelect={() => setDialog(s)}>
                    Delete source
                  </MenuItem>
                </Menu>
              )}
            </li>
          ))}
        </ul>
      )}
      {replacing && (
        <ReplaceFile
          source={replacing}
          onCancel={() => setReplacing(undefined)}
          onGone={() => {
            set({ sources: sources.filter((x) => x.id !== replacing.id) });
            setReplacing(undefined);
          }}
          onDone={(u) => {
            set({ sources: sources.map((x) => (x.id === u.id ? u : x)) });
            setReplaced(`Replaced the file of ${u.name}. ${u.dataset?.rowCount ?? 0} rows, ${u.dataset?.columns.length ?? 0} columns.`);
            setReplacing(undefined);
          }}
        />
      )}
      {dialog === "pg" && <ConnectForm onDone={added} onCancel={() => setDialog(null)} />}
      {dialog === "csv" && <UploadForm onDone={added} onCancel={() => setDialog(null)} />}
      {dialog && typeof dialog === "object" && (
        <DeleteSource
          source={dialog}
          onCancel={() => setDialog(null)}
          onDeleted={() => {
            set({ sources: sources.filter((x) => x.id !== dialog.id) });
            setDialog(null);
          }}
        />
      )}
    </Screen>
  );
}

function ConnectForm({ onDone, onCancel }: { onDone: (s: SourceView) => void; onCancel: () => void }) {
  const { api } = useEnv();
  const f = useFormPolicy(CONNECT_RULES, { key: "", name: "", url: "", schema: "" });
  const [currency, setCurrency] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // a typed value or a chosen currency: a click on the scrim then does not close the dialog (and lose it)
  const dirty = currency !== "" || Object.values(f.values).some((v) => v !== "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !f.submit()) return;
    const { key, name, url, schema } = f.values;
    setBusy(true);
    setError(undefined);
    try {
      onDone(await api.createSource({ key, name, type: "postgres", url, ...(schema ? { schema } : {}), ...(currency ? { currency } : {}) }));
    } catch (err) {
      f.clear("url");
      setBusy(false);
      const paths = issuePaths(err);
      if (err instanceof ApiError && (err.code === "source_key_taken" || err.status === 409)) f.fail("key", KEY_TAKEN);
      else if (paths.includes("/key")) f.fail("key", KEY_INVALID);
      else if (paths.includes("/name")) f.fail("name", NAME_EMPTY);
      else {
        setError(errorText(err, { source_unreachable: SOURCE_UNREACHABLE, source_role_writable: ROLE_WRITABLE, "422": SOURCE_UNREACHABLE, "400": DETAILS_INVALID }));
        f.refocus();
      }
    }
  }

  return (
    <Dialog type="connect" title="Connect PostgreSQL" dirty={dirty} onClose={onCancel}>
      <form ref={f.form} noValidate onSubmit={(e) => void submit(e)}>
        {error && <Notice tone="error">{error}</Notice>}
        <TextInput label="Key" required help="Lowercase letters, digits, underscore, up to 32." maxLength={64} {...f.field("key")} />
        <TextInput label="Name" required maxLength={80} {...f.field("name")} />
        <PasswordInput label="Connection URL" required autoComplete="off" noun="password" {...f.field("url")} />
        <TextInput label="Schema" optional help="Defaults to public" {...f.field("schema")} />
        <CurrencySelect label={CURRENCY_LABEL} help={CURRENCY_HELP} value={currency} onChange={setCurrency} />
        <p>Use a read-only role. Adapt this statement:</p>
        <pre>
          {"CREATE ROLE paneloom_reader LOGIN PASSWORD '...'; GRANT USAGE ON SCHEMA public TO paneloom_reader; GRANT SELECT ON ALL TABLES IN SCHEMA public TO paneloom_reader;"}
        </pre>
        <DialogFooter>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Connect
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function UploadForm({ onDone, onCancel }: { onDone: (s: SourceView) => void; onCancel: () => void }) {
  const { api } = useEnv();
  const f = useFormPolicy(UPLOAD_RULES, { key: "", name: "" });
  const [file, setFile] = useState<File>();
  const [currency, setCurrency] = useState("");
  const [busy, setBusy] = useState<AbortController>();
  const [notice, setNotice] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const refocusFile = useRef(false);
  // a chosen file, a typed value or a chosen currency: a click on the scrim then does not close the dialog
  const dirty = !!file || currency !== "" || Object.values(f.values).some((v) => v !== "");
  const fileInput = () => f.form.current?.querySelector<HTMLInputElement>("input[type=file]");

  // after Cancel the Cancel button is gone: focus goes to the file control
  useEffect(() => {
    if (!busy && refocusFile.current) {
      refocusFile.current = false;
      fileInput()?.focus();
    }
  }, [busy]);

  function onFiles(files: File[]) {
    const problem = csvFileProblem(files);
    setNotice(undefined);
    if (problem || !files[0]) {
      setFile(undefined);
      setFileError(problem);
      return;
    }
    const picked = files[0];
    setFile(picked);
    setFileError(undefined);
    const base = picked.name.replace(/\.[^.]*$/, "");
    f.set("name", base);
    f.set("key", KEY_PATTERN.test(base.toLowerCase()) ? base.toLowerCase() : "");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setNotice(undefined);
    const valid = f.submit();
    if (!file) {
      setFileError(CSV_REQUIRED);
      return fileInput()?.focus(); // the file control comes first in the document
    }
    if (!valid) return;
    const ctl = new AbortController();
    setBusy(ctl);
    try {
      onDone(await api.uploadCsv(file, f.values.key, f.values.name, ctl.signal, currency || undefined));
    } catch (err) {
      setBusy(undefined);
      if (isAbort(err)) {
        refocusFile.current = true;
        return;
      }
      const failure = csvFailure(err);
      if (failure.at === "file") setFileError(failure.text);
      else if (failure.at === "form") setNotice(failure.text);
      if (failure.at === "file" || failure.at === "form") f.refocus();
      else f.fail(failure.at, failure.text);
    }
  }

  return (
    <Dialog type="upload" title="Upload CSV" dirty={dirty} onClose={onCancel}>
      <form ref={f.form} noValidate onSubmit={(e) => void submit(e)}>
        {notice && <Notice tone="error">{notice}</Notice>}
        <FileInput label="CSV file" required help={CSV_HINT} accept={CSV_ACCEPT} file={file ?? null} uploading={!!busy} onFiles={onFiles} onCancel={() => busy?.abort()} {...(fileError !== undefined && { error: fileError })} />
        <TextInput label="Key" required {...f.field("key")} />
        <TextInput label="Name" required {...f.field("name")} />
        <CurrencySelect label={CURRENCY_LABEL} help={CURRENCY_HELP} value={currency} onChange={setCurrency} />
        <p>The file is stored in this server's sandbox database. Formulas are not run.</p>
        <DialogFooter>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!!busy}>
            Upload
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

/** Titles listed in the dialog; the count (and the button) are always exact. */
const LIST_CAP = 100;
/** Up to this many titles (none with a comma in it) are one bold run inside the sentence; more are the list. */
const INLINE_MAX = 5;
const plural = (n: number) => `${n} ${n === 1 ? "dashboard" : "dashboards"}`;

/** What deleting a source takes with it, shown before the person confirms: the dashboards (loaded here) and, for a CSV, the uploaded data. */
function DeleteSource({ source, onCancel, onDeleted }: { source: SourceView; onCancel: () => void; onDeleted: () => void }) {
  const { api } = useEnv();
  const [load] = useLoad(async (signal) => (await api.listDashboards(signal, source.id)).dashboards.map((d) => ({ id: d.id, title: d.title })), [source.id]);
  const [changed, setChanged] = useState<{ id: string; title: string }[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState(false);
  const list = changed ?? (load.state === "ok" ? load.data : undefined);
  async function remove() {
    if (!list) return;
    setBusy(true);
    setError(undefined);
    setNotice(false);
    try {
      await api.deleteSource(source.id, list.length);
      onDeleted();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return onDeleted();
      setBusy(false);
      const fresh = err instanceof ApiError && err.code === "dashboards_changed" ? err.body?.["dashboards"] : undefined;
      if (Array.isArray(fresh)) {
        setChanged(fresh.map((d: { id: string; title: string }) => ({ id: String(d.id), title: String(d.title) })));
        setNotice(true);
      } else setError(errorText(err));
    }
  }
  const n = list?.length ?? 0;
  const lead = `${plural(n)} ${n === 1 ? "uses" : "use"} this source and will be deleted too:`;
  const rest = `${source.type === "csv" ? "The uploaded data is removed too." : "This removes the connection."} This can’t be undone.`;
  const inline = list !== undefined && n > 0 && n <= INLINE_MAX && !list.some((d) => d.title.includes(","));
  const loading = list === undefined && load.state === "loading";
  return (
    <ConfirmDelete
      title={`Delete ${quoted(source.name)}?`}
      text={
        inline ? (
          <>
            {lead} <Name>{list.map((d) => d.title).join(", ")}</Name>. {rest}
          </>
        ) : list && n > 0 ? (
          lead
        ) : loading ? (
          "Loading dashboards..."
        ) : (
          rest
        )
      }
      confirm={n === 0 ? "Delete source" : `Delete source and ${plural(n)}`}
      busy={busy}
      disabled={list === undefined}
      error={error ?? (load.state === "error" && !changed ? "The dashboards of this source could not be loaded." : undefined)}
      warning={notice ? "The dashboards changed. Check the list and confirm again." : undefined}
      onConfirm={() => void remove()}
      onCancel={onCancel}
    >
      {list && n > 0 && !inline && (
        <>
          <ul className="dialog-list" tabIndex={0} aria-label="Dashboards that will be deleted">
            {list.slice(0, LIST_CAP).map((d) => (
              <li key={d.id}>
                <Name>{d.title}</Name>
              </li>
            ))}
            {n > LIST_CAP && <li>{`and ${n - LIST_CAP} more`}</li>}
          </ul>
          <p>{rest}</p>
        </>
      )}
      {loading && <p>{rest}</p>}
    </ConfirmDelete>
  );
}
