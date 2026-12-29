import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { deriveSourceKey } from "@paneloom/catalog/source-key";
import { ApiError, isAbort, type ConnectionFields } from "../api.js";
import { useCan, useEnv, ReplaceWarningContext } from "../env.js";
import { useLoad } from "../hooks.js";
import { sourceJobsSentence, sourcesCount, useCountsReaders, type JobCounts } from "../job-counts.js";
import { currencyExample, currencyMatch, currencyOptions, suggestedCurrencies } from "../currencies.js";
import { issueMessage, issuePaths, useFormPolicy, type Rule } from "../forms.js";
import {
  CSV_ACCEPT,
  CA_BEGIN,
  CA_HINT,
  CA_INVALID,
  CA_MAX_CHARS,
  CONNECT_FAILED,
  connectFailure,
  connectFocus,
  CSV_REQUIRED,
  CSV_UPLOAD_HINT,
  UPLOAD_NAME_HINT,
  csvFailure,
  csvFileProblem,
  CURRENCY_ALL,
  CURRENCY_FIELD,
  CURRENCY_HINT,
  CURRENCY_NONE_HINT,
  CURRENCY_ITEM,
  RENAME_FAILED,
  RENAME_ITEM,
  SOURCE_NAME_LABEL,
  CURRENCY_NONE,
  CURRENCY_SAVE_FAILED,
  CURRENCY_SEARCH,
  CURRENCY_SUGGESTED,
  currencyNoMatch,
  currencyTitle,
  dashboardsTouched,
  DATABASE_EMPTY,
  DATABASE_HINT_MYSQL,
  DATABASE_INVALID,
  errorText,
  GENERIC,
  HOST_EMPTY,
  HOST_INVALID,
  NAME_EMPTY,
  NAME_HINT,
  PASSWORD_EMPTY,
  PORT_INVALID,
  quoted,
  RATE_LIMITED,
  relativeTime,
  ROLE_WRITABLE,
  SCHEMA_HINT,
  SCHEMA_INVALID,
  COST_GUARD_UNAVAILABLE,
  fullTime,
  SSL_MODES,
  TEST_CONNECTED,
  TEST_NOTHING,
  testCanRead,
  testNothing,
  USER_EMPTY,
  USER_HINT,
} from "../messages.js";
import type { SourceView } from "../types.js";
import { nameFromFile } from "../source-name.js";
import { NewDashboardButton } from "../new-dashboard.js";
import { ADD_DATA_LINE } from "../copy.js";
import { ReplaceFile } from "./ReplaceFile.js";
import { CardRename } from "./card-rename.js";
import { ReplaceNotice, replacedText } from "./replace-result.js";
import { ShareDialog } from "./share-dialog.js";
import { DatabaseIcon, EmptyState, FileTextIcon, PlugZapIcon, PlusIcon, SegmentedControl, SourceCard, TrashIcon } from "@paneloom/design-system";
import { sourceMeta } from "../source-meta.js";
import { Button, ConfirmDelete, Count, Dialog, DialogBody, DialogFooter, FileInput, Menu, MenuDivider, MenuItem, Name, Notice, PasswordInput, Screen, SelectInput, TextArea, TextInput } from "../ui/index.js";

const NAME_RULE: Rule = { empty: NAME_EMPTY };
const UPLOAD_RULES = { name: NAME_RULE };
/** The hint under Name: the designer's sentence, and once there is a name the key the server will derive (the same function, over the keys the page has loaded). */
const nameHint = (name: string, keys: readonly string[]) => (name.trim() === "" ? NAME_HINT : `${NAME_HINT} Key: ${deriveSourceKey(name, keys)}`);

/** An optional currency: the searchable select, "None" first (value "" is none), a live example in the hint. `stored` is the source's code, kept as a row when it is outside the list. */
function CurrencySelect({ value, onChange, disabled, stored, autofocus }: { value: string; onChange: (v: string) => void; disabled?: boolean; stored?: string | null; autofocus?: boolean }) {
  const options = useMemo(() => currencyOptions(stored), [stored]);
  const suggested = useMemo(() => suggestedCurrencies(navigator.language), []);
  return (
    <SelectInput
      searchable
      label={CURRENCY_FIELD}
      help={value ? `${CURRENCY_HINT} ${currencyExample(value)}` : `${CURRENCY_NONE_HINT} ${currencyExample(null)}`}
      options={options}
      value={value}
      onChange={onChange}
      disabled={disabled}
      leading={{ value: "", label: CURRENCY_NONE }}
      suggested={suggested}
      sectionLabels={{ suggested: CURRENCY_SUGGESTED, rest: CURRENCY_ALL }}
      searchLabel={CURRENCY_SEARCH}
      noMatch={currencyNoMatch}
      match={currencyMatch}
      valueText={(o) => (o.value === "" ? o.label : `${o.value} · ${o.label}`)}
      {...(autofocus && { "data-autofocus": true as const })}
    />
  );
}

/** "Changes how money looks on N dashboards: <at most three names> and K more." The names come from the dashboards of the source; while loading or after a failure the line has none. */
function TouchedDashboards({ source, n }: { source: SourceView; n: number }) {
  const { api } = useEnv();
  const [load] = useLoad(async (signal) => (await api.listDashboards(signal, source.id)).dashboards.map((d) => d.title), [source.id]);
  return <p>{dashboardsTouched(n, load.state === "ok" ? load.data : [])}</p>;
}

/** "Currency of “<name>”": the field, what the change touches, Save and Cancel. Save sends one `PATCH` only when the value changed; a failure keeps the old value and says so, and the dialog stays open. */
function CurrencyDialog({ source, onSaved, onCancel }: { source: SourceView; onSaved: (s: SourceView) => void; onCancel: () => void }) {
  const { api } = useEnv();
  const stored = source.currency ?? "";
  const [value, setValue] = useState(stored);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (value === stored) return onCancel();
    setBusy(true);
    setFailed(false);
    try {
      onSaved(await api.setSourceCurrency(source.id, value === "" ? null : value));
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  const n = source.dashboardCount ?? 0;
  return (
    <Dialog type="currency" title={currencyTitle(source.name)} dirty={value !== stored} onClose={onCancel}>
      <form noValidate onSubmit={(e) => void save(e)}>
        <DialogBody>
          {failed && <Notice tone="error">{CURRENCY_SAVE_FAILED}</Notice>}
          <CurrencySelect value={value} stored={source.currency} disabled={busy} autofocus onChange={setValue} />
          {n > 0 && <TouchedDashboards source={source} n={n} />}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Save
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

export function Sources() {
  const { api, now, me, navigate } = useEnv();
  const admin = useCan("admin");
  const editor = useCan("editor");
  const [load, reload, set] = useLoad(async (signal) => ({ sources: (await api.listSources(signal)).sources }), []);
  const [dialog, setDialog] = useState<"postgres" | "mysql" | "csv" | SourceView | null>(null);
  // the job counts the source delete dialog was opened with: written once, never changed while it is shown
  const [deleteCounts, setDeleteCounts] = useState<JobCounts | null>(null);
  const readerFor = useCountsReaders();
  const reader = (id: string) => readerFor(id, () => api.sourceJobCounts(id));
  const [currencyOf, setCurrencyOf] = useState<SourceView>();
  const [accessOf, setAccessOf] = useState<SourceView>();
  const [replacing, setReplacing] = useState<SourceView>();
  // the result of the last replacement: a success is this screen's (gone when the person leaves the page), a warning lives above the screen (see `ReplaceWarningContext`)
  const [replaced, setReplaced] = useState<string>();
  const { warning, setWarning } = useContext(ReplaceWarningContext);
  const result = warning ?? (replaced !== undefined ? ({ kind: "ok", text: replaced } as const) : undefined);
  const [focusId, setFocusId] = useState<string>();
  // the source just added is washed once (`SourceCard` `isNew`) and takes focus
  const [newId, setNewId] = useState<string>();
  const items = useRef(new Map<string, HTMLLIElement>());
  // the card whose name is being edited, and the failure of the last save
  const [renaming, setRenaming] = useState<string>();
  const [renameError, setRenameError] = useState(false);
  const [saving, setSaving] = useState(false);
  const refocus = useRef<string | undefined>(undefined);
  const endRename = (id: string, byKey: boolean) => {
    if (byKey) refocus.current = id;
    setRenaming((r) => (r === id ? undefined : r));
  };
  // the name link takes focus back after Enter or Escape, once the input is gone
  useLayoutEffect(() => {
    if (renaming !== undefined || refocus.current === undefined) return;
    document.querySelector<HTMLElement>(`.pl-scard__link[href="#/sources/${encodeURIComponent(refocus.current)}"]`)?.focus();
    refocus.current = undefined;
  }, [renaming]);
  const sources = load.state === "ok" ? load.data.sources : [];
  // the list as of the last render: a save that finishes later updates this one, not the list its call started with
  const latest = useRef(sources);
  latest.current = sources;
  const setSources = (next: SourceView[] | ((list: SourceView[]) => SourceView[])) =>
    load.state === "ok" && set({ ...load.data, sources: typeof next === "function" ? next(latest.current) : next });

  useEffect(() => {
    if (focusId) items.current.get(focusId)?.focus();
  }, [focusId, sources.length]);

  const added = (s: SourceView) => {
    setSources([...sources, { dashboardCount: 0, ...s }]);
    setFocusId(s.id);
    setNewId(s.id);
    setDialog(null);
  };

  async function rename(id: string, name: string, byKey: boolean) {
    setRenameError(false);
    setSaving(true);
    try {
      const u = await api.renameSource(id, name);
      setSources((list) => list.map((x) => (x.id === id ? { ...x, ...u } : x)));
    } catch {
      setRenameError(true);
    }
    setSaving(false);
    endRename(id, byKey);
  }

  /** "Uploaded 2 h ago · Used in 2 dashboards": a CSV was uploaded, a database connected; "Not used yet" for none; the count is `dashboardCount` of the list. */
  const status = (s: SourceView) => {
    const n = s.dashboardCount;
    return (
      <>
        {s.type === "csv" ? "Uploaded " : "Connected "}
        <time dateTime={s.createdAt} title={fullTime(s.createdAt)}>
          {relativeTime(new Date(s.createdAt).getTime(), now())}
        </time>
        {n !== undefined && !(n === 0 && s.id === focusId) && ` · ${n === 0 ? "Not used yet" : `Used in ${n} ${n === 1 ? "dashboard" : "dashboards"}`}`}
      </>
    );
  };

  return (
    <Screen
      title="Sources"
      width="wide"
      list
      toolbar={
        (result || (load.state === "ok" && sources.length > 0)) && (
          <>
            {result && <ReplaceNotice result={result} />}
            {load.state === "ok" && sources.length > 0 && (
              <>
                {admin && <AddSourceMenu onChoose={setDialog} align="start" />}
                <Count>{sourcesCount(sources.length)}</Count>
              </>
            )}
          </>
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
      {load.state === "ok" && sources.length === 0 && (
        <>
          {admin ? (
            <EmptyState
              illustration="paneloom-04"
              heading="Add your data"
              actions={
                <>
                  <Button variant="primary" onClick={() => setDialog("postgres")}>
                    Connect Postgres
                  </Button>
                  <Button onClick={() => setDialog("csv")}>Upload CSV</Button>
                </>
              }
            >
              {ADD_DATA_LINE}
            </EmptyState>
          ) : (
            <EmptyState illustration="paneloom-02" heading="No sources yet">
              Ask an admin to connect a database or upload a CSV file.
            </EmptyState>
          )}
        </>
      )}
      {renameError && <Notice tone="error">{RENAME_FAILED}</Notice>}
      {sources.length > 0 && (
        <ul className="pl-card-grid">
          {sources.map((s) => (
            <li
              key={s.id}
              tabIndex={-1}
              className="source-item"
              onAnimationEnd={() => s.id === newId && setNewId(undefined)}
              ref={(el) => {
                if (el) items.current.set(s.id, el);
                else items.current.delete(s.id);
              }}
            >
              <SourceCard
                name={s.name}
                type={s.type}
                href={`#/sources/${encodeURIComponent(s.id)}`}
                linkLabel={`View data of ${s.name}`}
                renaming={renaming === s.id ? <CardRename disabled={saving} label={SOURCE_NAME_LABEL} maxLength={80} title={s.name} onSave={(t, byKey) => void rename(s.id, t, byKey)} onCancel={(byKey) => endRename(s.id, byKey)} /> : undefined}
                isNew={s.id === newId}
                meta={[sourceMeta(s), status(s)]}
                notice={[
                  ...(s.warnings ?? [])
                    .filter((w) => w.code === "role_can_create")
                    .map((w) => (
                      <Notice key={w.code} tone="warning" role="none">{`This role can create tables in ${w.schema}. Use a role that can only read.`}</Notice>
                    )),
                ]}
                action={
                  editor && (
                    <NewDashboardButton variant="secondary" size="s" icon={<PlusIcon />} sourceId={s.id} label={`Create dashboard on ${s.name}`}>
                      Create dashboard
                    </NewDashboardButton>
                  )
                }
                menu={
                  admin && (
                    <Menu label={`Actions for ${s.name}`} onOpen={s.dashboardCount === 0 ? undefined : () => reader(s.id).start()}>
                      <MenuItem onSelect={() => (setRenameError(false), setRenaming(s.id))}>{RENAME_ITEM}</MenuItem>
                      <MenuItem onSelect={() => setCurrencyOf(s)}>{CURRENCY_ITEM}</MenuItem>
                      {s.type === "csv" && (
                        <MenuItem
                          onSelect={() => setReplacing(s)}
                        >
                          Replace file
                        </MenuItem>
                      )}
                      {me?.kind === "user" && <MenuItem onSelect={() => setAccessOf(s)}>Access…</MenuItem>}
                      <MenuItem onSelect={() => navigate(`#/alerts/activity?source=${encodeURIComponent(s.id)}`)}>Activity</MenuItem>
                      <MenuDivider />
                      <MenuItem icon={<TrashIcon />} tone="danger"
                        onSelect={() =>
                          s.dashboardCount === 0
                            ? (setDeleteCounts(null), setDialog(s))
                            : reader(s.id).press((c) => {
                                setDeleteCounts(c);
                                setDialog(s);
                              })
                        }
                      >
                        Delete source
                      </MenuItem>
                    </Menu>
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}
      {currencyOf && (
        <CurrencyDialog
          source={currencyOf}
          onCancel={() => setCurrencyOf(undefined)}
          onSaved={(u) => {
            setSources(sources.map((x) => (x.id === u.id ? { ...x, ...u } : x)));
            setCurrencyOf(undefined);
          }}
        />
      )}
      {accessOf && (
        <ShareDialog
          target={{ kind: "source", id: accessOf.id, name: accessOf.name }}
          onClose={() => setAccessOf(undefined)}
          onChanged={(mode) => (mode ? setSources(sources.map((x) => (x.id === accessOf.id ? { ...x, restricted: mode === "restricted" } : x))) : reload())}
        />
      )}
      {replacing && (
        <ReplaceFile
          source={replacing}
          onCancel={() => setReplacing(undefined)}
          onGone={() => {
            setSources(sources.filter((x) => x.id !== replacing.id));
            setReplacing(undefined);
          }}
          onDone={({ source: u, changes, dashboards }) => {
            setSources(sources.map((x) => (x.id === u.id ? { ...x, ...u } : x)));
            // either result replaces the one before
            if (changes.widgetsAffected > 0) {
              setReplaced(undefined);
              setWarning({ kind: "broken", widgets: changes.widgetsAffected, dashboards });
            } else {
              setWarning(undefined);
              setReplaced(replacedText(u.name, u.dataset?.rowCount ?? changes.rows, u.dataset?.columns.length ?? 0));
            }
            setReplacing(undefined);
          }}
        />
      )}
      {(dialog === "postgres" || dialog === "mysql" || dialog === "csv") && <AddSourceDialog choice={dialog} keys={sources.map((x) => x.key)} onDone={added} onCancel={() => setDialog(null)} />}
      {dialog && typeof dialog === "object" && (
        <DeleteSource
          source={dialog}
          counts={deleteCounts}
          onCancel={() => setDialog(null)}
          onDeleted={() => {
            setSources(sources.filter((x) => x.id !== dialog.id));
            setDialog(null);
          }}
        />
      )}
    </Screen>
  );
}

/** An IPv6 literal has at least two colons and only hex digits, colons and dots (brackets allowed); the server judges the rest. */
const IPV6 = /^\[?[0-9a-f:.]+\]?$/i;
const HOST_RULE: Rule = {
  empty: HOST_EMPTY,
  format: (v) => (/\s|:\/\/|[/@?#]/.test(v) || (v.includes(":") && !(IPV6.test(v) && v.split(":").length > 2)) ? HOST_INVALID : undefined),
};
const PORT_RULE: Rule = { empty: PORT_INVALID, format: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 65535 ? undefined : PORT_INVALID) };
const CA_RULE: Rule = { format: (v) => (v.trimStart().startsWith(CA_BEGIN) && v.length <= CA_MAX_CHARS ? undefined : CA_INVALID) };
const BASE_RULES = { host: HOST_RULE, port: PORT_RULE, database: { empty: DATABASE_EMPTY }, user: { empty: USER_EMPTY }, password: { empty: PASSWORD_EMPTY } };
const TEST_KEYS = ["host", "port", "database", "user", "password"] as const;
/** A `400` that names one of these paths is the error of that field: the form field, the sentence, and whether the field is inside "Advanced". */
const FIELD_OF_PATH: Record<string, { key: "name" | "host" | "port" | "database" | "user" | "password" | "schema" | "ca"; text: string; advanced: boolean }> = {
  "/name": { key: "name", text: NAME_EMPTY, advanced: false },
  "/host": { key: "host", text: HOST_INVALID, advanced: false },
  "/port": { key: "port", text: PORT_INVALID, advanced: false },
  "/database": { key: "database", text: DATABASE_INVALID, advanced: false },
  "/user": { key: "user", text: USER_EMPTY, advanced: false },
  "/password": { key: "password", text: PASSWORD_EMPTY, advanced: false },
  "/schema": { key: "schema", text: SCHEMA_INVALID, advanced: true },
  "/caCertificate": { key: "ca", text: CA_INVALID, advanced: true },
};
/** The engines of the Connect dialog: the Type option, the title and the port the Port field holds until a port is typed. */
const ENGINES = {
  postgres: { label: "PostgreSQL", title: "Connect PostgreSQL", port: "5432" },
  mysql: { label: "MySQL or MariaDB", title: "Connect MySQL or MariaDB", port: "3306" },
} as const;
type Engine = keyof typeof ENGINES;
const ENGINE_OPTIONS = (Object.keys(ENGINES) as Engine[]).map((value) => ({ value, label: ENGINES[value].label }));

/** The three ways of "Add source" (the Sources page's menu, and the draft's). */
export type AddChoice = "postgres" | "mysql" | "csv";

/** The "Add source" menu: the Sources page's three ways, the choice goes to `onChoose`. */
export function AddSourceMenu({ onChoose, align }: { onChoose: (c: AddChoice) => void; align?: "start" | "end" }) {
  return (
    <Menu label="Add source" trigger="button" text="Add source" icon={<PlusIcon />} {...(align && { align })}>
      <MenuItem leadingIcon={<FileTextIcon />} onSelect={() => onChoose("csv")}>
        CSV file
      </MenuItem>
      <MenuItem leadingIcon={<DatabaseIcon />} onSelect={() => onChoose("postgres")}>
        PostgreSQL
      </MenuItem>
      <MenuItem leadingIcon={<DatabaseIcon />} onSelect={() => onChoose("mysql")}>
        MySQL or MariaDB
      </MenuItem>
    </Menu>
  );
}

/** The dialog of a chosen way: the same forms as the Sources page; a source it adds is stored in Sources by the same calls. */
export function AddSourceDialog({ choice, keys, onDone, onCancel }: { choice: AddChoice; keys: readonly string[]; onDone: (s: SourceView) => void; onCancel: () => void }) {
  return choice === "csv" ? <UploadForm keys={keys} onDone={onDone} onCancel={onCancel} /> : <ConnectForm engine={choice} keys={keys} onDone={onDone} onCancel={onCancel} />;
}

type Result = { tone: "success" | "warning" | "error"; title: string; text: string; extra?: string };

function ConnectForm({ engine, keys, onDone, onCancel }: { engine: Engine; keys: readonly string[]; onDone: (s: SourceView) => void; onCancel: () => void }) {
  const { api } = useEnv();
  // the type the person chose in the "Add source" menu; the Type control can change it here
  const [type, setType] = useState<Engine>(engine);
  const [ssl, setSsl] = useState("");
  const [currency, setCurrency] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState<"test" | "connect">();
  const [result, setResult] = useState<Result>();
  // where focus goes after the render that follows a request: a field's `name`, or the pressed button (`test`, `connect`)
  const [focus, setFocus] = useState<{ to: string; n: number }>();
  const caShown = ssl === "" || ssl === "verify-full";
  const f = useFormPolicy({ name: NAME_RULE, ...BASE_RULES, ...(caShown && { ca: CA_RULE }) }, { name: "", host: "", port: ENGINES[engine].port, database: "", user: "", password: "", schema: "", ca: "" });
  const running = useRef<AbortController | undefined>(undefined);
  // a typed value or a chosen option: a click on the scrim then does not close the dialog (and lose it)
  const dirty = ssl !== "" || currency !== "" || Object.entries(f.values).some(([k, v]) => v !== (k === "port" ? ENGINES[type].port : ""));
  const pg = type === "postgres";

  /** Another type: the title and the fields follow, nothing typed changes; the Port field follows only while it holds the default of the old type. */
  const chooseType = (next: Engine) => {
    setResult(undefined);
    if (f.values.port === ENGINES[type].port) f.set("port", ENGINES[next].port);
    setType(next);
  };

  // Cancel, Escape and Close end a test that is still running
  useEffect(() => () => running.current?.abort(), []);
  useEffect(() => {
    if (focus) f.form.current?.querySelector<HTMLElement>(`[name="${focus.to}"]`)?.focus();
  }, [focus]);
  const focusOn = (to: string) => setFocus((p) => ({ to, n: (p?.n ?? 0) + 1 }));

  /** A field of the form: any change makes the shown result stale. */
  const field = (k: keyof typeof f.values) => {
    const p = f.field(k);
    return { ...p, name: k === "ca" ? "caCertificate" : k, onChange: (e: Parameters<typeof p.onChange>[0]) => (setResult(undefined), p.onChange(e)) };
  };

  const fields = (): ConnectionFields & { type: Engine } => {
    const v = f.values;
    return {
      type,
      host: v.host,
      port: Number(v.port),
      database: v.database,
      user: v.user,
      password: v.password,
      ...(pg && v.schema ? { schema: v.schema } : {}),
      ...(ssl ? { sslmode: ssl as NonNullable<ConnectionFields["sslmode"]> } : {}),
      ...(caShown && v.ca.trim() !== "" ? { caCertificate: v.ca } : {}),
    };
  };

  /** A failed Test or Connect: the password is emptied; a `400` on a field is that field's error, anything else is the Notice above the buttons. */
  function failed(err: unknown, pressed: "test" | "connect") {
    f.clear("password");
    setBusy(undefined);
    const hit = err instanceof ApiError && err.status === 400 ? issuePaths(err).map((p) => FIELD_OF_PATH[p]).find(Boolean) : undefined;
    if (hit) {
      if (hit.advanced) setAdvanced(true);
      return f.fail(hit.key, (hit.key === "ca" && issueMessage(err, "/caCertificate")) || hit.text);
    }
    if (err instanceof ApiError && err.status === 422 && err.code === "source_role_writable") {
      setResult({ tone: "error", title: CONNECT_FAILED, text: ROLE_WRITABLE });
      return focusOn(pressed);
    }
    if (err instanceof ApiError && err.status === 422) {
      const r = connectFailure(err.body?.["reason"], { host: f.values.host, caSent: caShown && f.values.ca.trim() !== "", plugin: err.body?.["plugin"] });
      setResult({ tone: "error", title: CONNECT_FAILED, text: r.text });
      const at = connectFocus[r.reason];
      if (at?.advanced) setAdvanced(true);
      return focusOn(at?.field ?? pressed);
    }
    setResult({ tone: "error", title: CONNECT_FAILED, text: err instanceof ApiError && err.status === 429 ? RATE_LIMITED : errorText(err, { "400": GENERIC }) });
    focusOn(pressed);
  }

  async function connect(e: FormEvent) {
    e.preventDefault();
    if (busy || !f.submit()) return;
    setResult(undefined);
    setBusy("connect");
    try {
      onDone(await api.createSource({ name: f.values.name, ...fields(), ...(currency ? { currency } : {}) }));
    } catch (err) {
      failed(err, "connect");
    }
  }

  async function test() {
    if (busy || !f.submit([...TEST_KEYS, ...(caShown ? (["ca"] as const) : [])])) return;
    setResult(undefined);
    const ctl = new AbortController();
    running.current = ctl;
    setBusy("test");
    try {
      const r = await api.testSource(fields(), ctl.signal);
      setBusy(undefined);
      const user = f.values.user;
      setResult(
        r.tables > 0
          ? { tone: "success", title: TEST_CONNECTED, text: testCanRead(user, r.tables, r.truncated === true), ...(r.capabilities?.estimate === false && { extra: COST_GUARD_UNAVAILABLE }) }
          : { tone: "warning", title: TEST_NOTHING, text: testNothing(user) },
      );
      focusOn("test");
    } catch (err) {
      if (isAbort(err)) return;
      failed(err, "test");
    }
  }

  const sslHint = SSL_MODES.find((m) => m.value === ssl)?.hint;
  return (
    <Dialog type="connect" title={ENGINES[type].title} dirty={dirty} onClose={onCancel}>
      <form ref={f.form} noValidate onSubmit={(e) => void connect(e)}>
        <DialogBody>
          <SegmentedControl label="Type" options={ENGINE_OPTIONS} value={type} disabled={!!busy} onChange={(v) => chooseType(v as Engine)} />
          <TextInput label="Name" required help={nameHint(f.values.name, keys)} {...field("name")} />
          <div className="field-row">
            <TextInput label="Host" required {...field("host")} />
            <TextInput label="Port" required inputMode="numeric" {...field("port")} />
          </div>
          <TextInput label="Database" required {...(!pg && { help: DATABASE_HINT_MYSQL })} {...field("database")} />
          <TextInput label="User" required help={USER_HINT} {...field("user")} />
          <PasswordInput label="Password" required autoComplete="off" noun="password" {...field("password")} />
          <details className="advanced" open={advanced} onToggle={(e) => setAdvanced(e.currentTarget.open)}>
            <summary className="pl-t-control">Advanced</summary>
            <div className="advanced__fields">
              {pg && <TextInput label="Schema" optional help={SCHEMA_HINT} {...field("schema")} />}
              <SelectInput label="SSL mode" help={sslHint} name="sslmode" value={ssl} onChange={(v) => (setResult(undefined), setSsl(v))}>
                {SSL_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </SelectInput>
              {caShown && <TextArea label="CA certificate" optional help={CA_HINT} rows={6} spellCheck={false} className="pl-t-code" {...field("ca")} />}
              <CurrencySelect value={currency} onChange={setCurrency} />
            </div>
          </details>
          {result && (
            <Notice tone={result.tone} title={result.title}>
              {result.extra ? <p>{result.text}</p> : result.text}
              {result.extra && <p>{result.extra}</p>}
            </Notice>
          )}
        </DialogBody>
        <DialogFooter
          start={
            <Button variant="link" name="test" icon={<PlugZapIcon />} disabled={!!busy} onClick={() => void test()}>
              {busy === "test" ? "Testing..." : "Test connection"}
            </Button>
          }
        >
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" name="connect" variant="primary" disabled={!!busy}>
            Connect
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function UploadForm({ keys, onDone, onCancel }: { keys: readonly string[]; onDone: (s: SourceView) => void; onCancel: () => void }) {
  const { api } = useEnv();
  const f = useFormPolicy(UPLOAD_RULES, { name: "" });
  const [file, setFile] = useState<File>();
  const [currency, setCurrency] = useState("");
  const [busy, setBusy] = useState<AbortController>();
  const [notice, setNotice] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const refocusFile = useRef(false);
  // a chosen file, a typed value or a chosen currency: a click on the scrim then does not close the dialog
  const dirty = !!file || currency !== "" || Object.values(f.values).some((v) => v !== "");
  const fileInput = () => f.form.current?.querySelector<HTMLInputElement>("input[type=file]");
  // Escape, Close and Cancel end an upload that is still running
  const cancel = () => {
    busy?.abort();
    onCancel();
  };

  // while it uploads the submit button is disabled: focus goes to Cancel, not to the page
  useEffect(() => {
    const a = document.activeElement;
    if (busy && (!a || a === document.body || (a as HTMLButtonElement).disabled)) f.form.current?.querySelector<HTMLElement>(".pl-dialog__footer button:not([disabled])")?.focus();
  }, [busy]);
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
    f.set("name", nameFromFile(picked.name));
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
      onDone(await api.uploadCsv(file, f.values.name, ctl.signal, currency || undefined));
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
    <Dialog type="upload" title="Upload CSV" dirty={dirty} onClose={cancel}>
      <form ref={f.form} noValidate onSubmit={(e) => void submit(e)}>
        <DialogBody>
          {notice && <Notice tone="error">{notice}</Notice>}
          <FileInput label="File" required help={CSV_UPLOAD_HINT} accept={CSV_ACCEPT} file={file ?? null} uploading={!!busy} onFiles={onFiles} onCancel={() => busy?.abort()} {...(fileError !== undefined && { error: fileError })} />
          <TextInput label="Name" required help={nameHint(f.values.name, keys).replace(NAME_HINT, UPLOAD_NAME_HINT)} {...f.field("name")} />
          <CurrencySelect value={currency} onChange={setCurrency} />
        </DialogBody>
        <DialogFooter>
          <Button onClick={cancel}>Cancel</Button>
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
function DeleteSource({ source, counts, onCancel, onDeleted }: { source: SourceView; counts: JobCounts | null; onCancel: () => void; onDeleted: () => void }) {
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
  const jobs = sourceJobsSentence(counts);
  const rest = `${source.type === "csv" ? "The uploaded data is removed too." : "This removes the connection."} This can’t be undone.`;
  const inline = list !== undefined && n > 0 && n <= INLINE_MAX && !list.some((d) => d.title.includes(","));
  const loading = list === undefined && load.state === "loading";
  return (
    <ConfirmDelete
      title={`Delete ${quoted(source.name)}?`}
      text={
        inline ? (
          <>
            {lead} <Name>{list.map((d) => d.title).join(", ")}</Name>. {jobs && `${jobs} `}{rest}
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
          <p>{jobs && `${jobs} `}{rest}</p>
        </>
      )}
      {loading && <p>{rest}</p>}
    </ConfirmDelete>
  );
}
