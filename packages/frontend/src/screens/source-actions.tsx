import { useContext, useMemo, useState, type FormEvent } from "react";
import { ApiError } from "../api.js";
import { useEnv, ReplaceWarningContext } from "../env.js";
import { useLoad } from "../hooks.js";
import { sourceJobsSentence, useCountsReaders, type JobCounts } from "../job-counts.js";
import { currencyExample, currencyMatch, currencyOptions, suggestedCurrencies } from "../currencies.js";
import { CURRENCY_ALL, CURRENCY_FIELD, CURRENCY_HINT, CURRENCY_NONE_HINT, CURRENCY_ITEM, RENAME_ITEM, CURRENCY_NONE, CURRENCY_SAVE_FAILED, CURRENCY_SEARCH, CURRENCY_SUGGESTED, currencyNoMatch, currencyTitle, dashboardsTouched, errorText, quoted } from "../messages.js";
import type { SourceView } from "../types.js";
import { ReplaceFile } from "./ReplaceFile.js";
import { replacedText, type ReplaceResult } from "./replace-result.js";
import { ShareDialog } from "./share-dialog.js";
import { TrashIcon } from "@paneloom/design-system";
import { Button, ConfirmDelete, Dialog, DialogBody, DialogFooter, Menu, MenuDivider, MenuItem, Name, Notice, SelectInput } from "../ui/index.js";

/** An optional currency: the searchable select, "None" first (value "" is none), a live example in the hint. `stored` is the source's code, kept as a row when it is outside the list. */
export function CurrencySelect({ value, onChange, disabled, stored, autofocus }: { value: string; onChange: (v: string) => void; disabled?: boolean; stored?: string | null; autofocus?: boolean }) {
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

/**
 * The ⋯ menu of a source with its dialogs: one for the card on Sources and the source page. The screen keeps its own data and says what to do
 * with each change; renaming is edited by the screen, in its own place.
 */
export function useSourceActions({
  onRename,
  onChanged,
  onRemoved,
  onReload,
  onReplaced,
}: {
  onRename: (s: SourceView) => void;
  onChanged: (u: Partial<SourceView> & { id: string }) => void;
  /** Deleted here, or found to be gone. */
  onRemoved: (id: string) => void;
  onReload: () => void;
  onReplaced?: () => void;
}) {
  const { api, me, navigate } = useEnv();
  const [deleting, setDeleting] = useState<SourceView>();
  // the job counts the source delete dialog was opened with: written once, never changed while it is shown
  const [deleteCounts, setDeleteCounts] = useState<JobCounts | null>(null);
  const readerFor = useCountsReaders();
  const reader = (id: string) => readerFor(id, () => api.sourceJobCounts(id));
  const [currencyOf, setCurrencyOf] = useState<SourceView>();
  const [accessOf, setAccessOf] = useState<SourceView>();
  const [replacing, setReplacing] = useState<SourceView>();
  // the result of the last replacement: a success is this screen's (gone when the person leaves the page), a warning lives above the screen (see `ReplaceWarningContext`)
  const [replaced, setReplaced] = useState<ReplaceResult>();
  const { warning, setWarning } = useContext(ReplaceWarningContext);

  const menu = (s: SourceView) => (
    <Menu label={`Actions for ${s.name}`} onOpen={s.dashboardCount === 0 ? undefined : () => reader(s.id).start()}>
      <MenuItem onSelect={() => onRename(s)}>{RENAME_ITEM}</MenuItem>
      <MenuItem onSelect={() => setCurrencyOf(s)}>{CURRENCY_ITEM}</MenuItem>
      {s.type === "csv" && (
        <MenuItem onSelect={() => setReplacing(s)}>Replace file</MenuItem>
      )}
      {me?.kind === "user" && <MenuItem onSelect={() => setAccessOf(s)}>Access…</MenuItem>}
      <MenuItem onSelect={() => navigate(`#/alerts/activity?source=${encodeURIComponent(s.id)}`)}>Activity</MenuItem>
      <MenuDivider />
      <MenuItem
        icon={<TrashIcon />}
        tone="danger"
        onSelect={() =>
          s.dashboardCount === 0
            ? (setDeleteCounts(null), setDeleting(s))
            : reader(s.id).press((c) => {
                setDeleteCounts(c);
                setDeleting(s);
              })
        }
      >
        Delete source
      </MenuItem>
    </Menu>
  );

  const dialogs = (
    <>
      {currencyOf && (
        <CurrencyDialog
          source={currencyOf}
          onCancel={() => setCurrencyOf(undefined)}
          onSaved={(u) => {
            onChanged(u);
            setCurrencyOf(undefined);
          }}
        />
      )}
      {accessOf && (
        <ShareDialog
          target={{ kind: "source", id: accessOf.id, name: accessOf.name }}
          onClose={() => setAccessOf(undefined)}
          onChanged={(mode) => (mode ? onChanged({ id: accessOf.id, restricted: mode === "restricted" }) : onReload())}
        />
      )}
      {replacing && (
        <ReplaceFile
          source={replacing}
          onCancel={() => setReplacing(undefined)}
          onGone={() => {
            onRemoved(replacing.id);
            setReplacing(undefined);
          }}
          onDone={({ source: u, changes, dashboards }) => {
            onChanged(u);
            // either result replaces the one before
            if (changes.widgetsAffected > 0) {
              setReplaced(undefined);
              setWarning({ kind: "broken", sourceId: u.id, widgets: changes.widgetsAffected, dashboards });
            } else {
              setWarning(undefined);
              setReplaced({ kind: "ok", sourceId: u.id, text: replacedText(u.name, u.dataset?.rowCount ?? changes.rows, u.dataset?.columns.length ?? 0) });
            }
            setReplacing(undefined);
            onReplaced?.();
          }}
        />
      )}
      {deleting && (
        <DeleteSource
          source={deleting}
          counts={deleteCounts}
          onCancel={() => setDeleting(undefined)}
          onDeleted={() => {
            setDeleting(undefined);
            onRemoved(deleting.id);
          }}
        />
      )}
    </>
  );

  return { menu, dialogs, result: warning ?? replaced };
}
