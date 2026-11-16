import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, isAbort } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { currencyGroups } from "../currencies.js";
import {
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
  errorText,
  KEY_EMPTY,
  KEY_HELP,
  KEY_INVALID,
  KEY_PATTERN,
  NAME_EMPTY,
} from "../messages.js";
import type { SourceView } from "../types.js";
import { FileDrop, FormField, TextField, TrashIcon } from "@paneloom/design-system";
import "./forms.css";
import { Badge, Button, ConfirmDelete, Dialog, Menu, MenuDivider, MenuItem, Notice, Screen, SelectInput, TextInput } from "../ui/index.js";

const KEY_TAKEN = "That key is already used.";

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
      {failed && <Notice tone="danger">{CURRENCY_SAVE_FAILED}</Notice>}
    </div>
  );
}

export function Sources() {
  const { api } = useEnv();
  const admin = useCan("admin");
  const [load, reload, set] = useLoad((signal) => api.listSources(signal), []);
  const [dialog, setDialog] = useState<"pg" | "csv" | SourceView | null>(null);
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
      {load.state === "loading" && <Notice>Loading sources...</Notice>}
      {load.state === "error" && (
        <>
          <Notice tone="danger">The sources could not be loaded.</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {load.state === "ok" && sources.length === 0 && (
        <p>{admin ? "No data source yet. Connect a PostgreSQL database or upload a CSV file to start." : "No data source yet. Ask an admin to connect one."}</p>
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
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [schema, setSchema] = useState("");
  const [currency, setCurrency] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const keyBad = key !== "" && !KEY_PATTERN.test(key);
  const ok = KEY_PATTERN.test(key) && name.trim() !== "" && url !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      onDone(await api.createSource({ key, name, type: "postgres", url, ...(schema ? { schema } : {}), ...(currency ? { currency } : {}) }));
    } catch (err) {
      setUrl("");
      setError(
        errorText(err, {
          source_key_taken: KEY_TAKEN,
          "409": KEY_TAKEN,
          source_unreachable: "Could not connect with these details. Check the URL, the role and the schema.",
          "422": "Could not connect with these details. Check the URL, the role and the schema.",
          "400": "Some details are not valid.",
        }),
      );
      setBusy(false);
    }
  }

  return (
    <Dialog title="Connect PostgreSQL" onClose={onCancel}>
      <form onSubmit={(e) => void submit(e)}>
        {error && <Notice tone="danger">{error}</Notice>}
        <TextInput
          label="Key"
          help="Lowercase letters, digits, underscore, up to 32."
          error={keyBad ? KEY_HELP : undefined}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          maxLength={64}
        />
        <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <TextInput
          label="Connection URL"
          type="password"
          autoComplete="off"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <TextInput label="Schema" help="Defaults to public" value={schema} onChange={(e) => setSchema(e.target.value)} />
        <CurrencySelect label={CURRENCY_LABEL} help={CURRENCY_HELP} value={currency} onChange={setCurrency} />
        <p className="help">Use a read-only role. Adapt this statement:</p>
        <pre>
          {"CREATE ROLE paneloom_reader LOGIN PASSWORD '...'; GRANT USAGE ON SCHEMA public TO paneloom_reader; GRANT SELECT ON ALL TABLES IN SCHEMA public TO paneloom_reader;"}
        </pre>
        <div className="actions">
          <Button type="submit" variant="primary" disabled={!ok || busy}>
            Connect
          </Button>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}

function UploadForm({ onDone, onCancel }: { onDone: (s: SourceView) => void; onCancel: () => void }) {
  const { api } = useEnv();
  const [file, setFile] = useState<File>();
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("");
  const [busy, setBusy] = useState<AbortController>();
  const [notice, setNotice] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  // a key or name the server refused: it clears when the person edits that field
  const [keyServer, setKeyServer] = useState<string>();
  const [nameServer, setNameServer] = useState<string>();
  // a field shows its own error after its first blur (when not empty) or after the first submit
  const [keyShown, setKeyShown] = useState(false);
  const [nameShown, setNameShown] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const keyInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const refocusFile = useRef(false);
  const fileInput = () => form.current?.querySelector<HTMLInputElement>("input[type=file]");

  const keyError = keyServer ?? (keyShown ? (key === "" ? KEY_EMPTY : KEY_PATTERN.test(key) ? undefined : KEY_INVALID) : undefined);
  const nameError = nameServer ?? (nameShown && name.trim() === "" ? NAME_EMPTY : undefined);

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
    const f = files[0];
    setFile(f);
    setFileError(undefined);
    const base = f.name.replace(/\.[^.]*$/, "");
    setName(base);
    setNameServer(undefined);
    setKey(KEY_PATTERN.test(base.toLowerCase()) ? base.toLowerCase() : "");
    setKeyServer(undefined);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setKeyShown(true);
    setNameShown(true);
    setNotice(undefined);
    if (!file) setFileError(CSV_REQUIRED);
    // focus goes to the first invalid control, in document order
    if (!file) return fileInput()?.focus();
    if (!KEY_PATTERN.test(key)) return keyInput.current?.focus();
    if (name.trim() === "") return nameInput.current?.focus();
    const ctl = new AbortController();
    setBusy(ctl);
    try {
      onDone(await api.uploadCsv(file, key, name, ctl.signal, currency || undefined));
    } catch (err) {
      setBusy(undefined);
      if (isAbort(err)) {
        refocusFile.current = true;
        return;
      }
      const f = csvFailure(err);
      if (f.at === "file") setFileError(f.text);
      else if (f.at === "key") {
        setKeyServer(f.text);
        keyInput.current?.focus();
      } else if (f.at === "name") {
        setNameServer(f.text);
        nameInput.current?.focus();
      } else setNotice(f.text);
    }
  }

  return (
    <Dialog title="Upload CSV" onClose={onCancel}>
      <form ref={form} className="form-stack" noValidate onSubmit={(e) => void submit(e)}>
        {notice && <Notice tone="danger">{notice}</Notice>}
        <FormField label="CSV file" required help={CSV_HINT} {...(fileError !== undefined && { error: fileError })}>
          {(c) => <FileDrop {...c} accept=".csv,text/csv" file={file ?? null} uploading={!!busy} onFiles={onFiles} onCancel={() => busy?.abort()} />}
        </FormField>
        <FormField label="Key" required {...(keyError !== undefined && { error: keyError })}>
          {(c) => (
            <TextField
              {...c}
              ref={keyInput}
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                setKeyServer(undefined);
              }}
              onBlur={() => key !== "" && setKeyShown(true)}
            />
          )}
        </FormField>
        <FormField label="Name" required {...(nameError !== undefined && { error: nameError })}>
          {(c) => (
            <TextField
              {...c}
              ref={nameInput}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameServer(undefined);
              }}
              onBlur={() => name !== "" && setNameShown(true)}
            />
          )}
        </FormField>
        <CurrencySelect label={CURRENCY_LABEL} help={CURRENCY_HELP} value={currency} onChange={setCurrency} />
        <p className="help">The file is stored in this server's sandbox database. Formulas are not run.</p>
        <div className="actions">
          <Button type="submit" variant="primary" disabled={!!busy}>
            Upload
          </Button>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Titles listed in the dialog; the count (and the button) are always exact. */
const LIST_CAP = 100;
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
  return (
    <ConfirmDelete
      title={`Delete ${source.name}?`}
      text={source.type === "csv" ? undefined : "This removes the connection."}
      confirm={list === undefined || list.length === 0 ? "Delete source" : `Delete source and ${plural(list.length)}`}
      busy={busy}
      disabled={list === undefined}
      error={error ?? (load.state === "error" && !changed ? "The dashboards of this source could not be loaded." : undefined)}
      onConfirm={() => void remove()}
      onCancel={onCancel}
    >
      {list === undefined && load.state === "loading" && <p className="help">Loading dashboards...</p>}
      {list && list.length > 0 && (
        <>
          <p>{`${plural(list.length)} ${list.length === 1 ? "uses" : "use"} this source and will be deleted too:`}</p>
          <ul className="dialog-list" tabIndex={0} aria-label="Dashboards that will be deleted">
            {list.slice(0, LIST_CAP).map((d) => (
              <li key={d.id}>{d.title}</li>
            ))}
            {list.length > LIST_CAP && <li>{`and ${list.length - LIST_CAP} more`}</li>}
          </ul>
        </>
      )}
      {source.type === "csv" && <p>The uploaded data is removed too.</p>}
      {notice && <Notice>The dashboards changed. Check the list and confirm again.</Notice>}
    </ConfirmDelete>
  );
}
