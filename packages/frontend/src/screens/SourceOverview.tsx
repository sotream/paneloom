import { useContext, useLayoutEffect, useRef, useState } from "react";
import { ColumnRow, Identifier, pageColumnWidths, hasInvisibleDifference, spellingText } from "@paneloom/design-system";
import { RowRules } from "./row-rules-list.js";
import { ValueRules } from "./value-rules-list.js";
import { ApiError } from "../api.js";
import { useEnv, ReplaceWarningContext } from "../env.js";
import { useLoad } from "../hooks.js";
import { errorText, fullTime, readFailures, relativeTime, RENAME_FAILED, SETTING_NOT_SAVED, SETTINGS_INVALID, SOURCE_NAME_LABEL } from "../messages.js";
import { sourceMeta, sourceTime } from "../source-meta.js";
import type { SchemaColumn, SchemaView, SettingsView, SourceView } from "../types.js";
import { Button, Notice, Screen, Skeleton, Switch, Table } from "../ui/index.js";
import { CardRename } from "./card-rename.js";
import { NotFound } from "./NotFound.js";
import { ReplaceNotice } from "./replace-result.js";
import { useSourceActions } from "./source-actions.js";

const cut = (v: unknown) => {
  const s = String(v);
  return s.length > 40 ? `${s.slice(0, 40)}…` : s;
};

/** The meta line of the source page: a CSV says it is a file and when it was uploaded, or updated. */
function pageMeta(s: SourceView, now: number) {
  if (s.type !== "csv") return sourceMeta(s);
  const { word, at } = sourceTime(s);
  return (
    <>
      {`${sourceMeta(s).replace(/^CSV/, "CSV file")} · ${word} `}
      <time dateTime={at} title={fullTime(at)}>
        {relativeTime(new Date(at).getTime(), now)}
      </time>
    </>
  );
}

/** The sample values of a column: `, ` between them; a value with an invisible difference is in quotes and the monospace style, so `"Kyiv ", kyiv` does not read as a typo. */
function sampleCells(values: readonly unknown[]) {
  if (!values.some((v) => hasInvisibleDifference(String(v)))) return values.map(cut).join(", ");
  return values.map((v, i) => (
    <span key={i}>
      {i > 0 && ", "}
      {hasInvisibleDifference(String(v)) ? <span className="pl-t-code">{spellingText(cut(v))}</span> : cut(v)}
    </span>
  ));
}

/** The text of a Sample values cell as it is drawn, for the column's width. */
const sampleText = (values: readonly unknown[]) => values.map((v) => (hasInvisibleDifference(String(v)) ? spellingText(cut(v)) : cut(v))).join(", ");

/** The narrowest Sample values gets before the table scrolls inside its frame, and the narrowest frame (560 less its border). */
const MIN_SAMPLES_WIDTH = 120;
const MIN_TABLE_WIDTH = 558;
// the designer's narrowest Column and "Hide from model" columns, each with the 16 px gap after it
const COLUMN_WIDTH = 160;
const HIDE_WIDTH = 128;

/** Why a column the built-in pattern hides is hidden (the pattern also catches names like `card_type`). */
const PATTERN_REASON = "Always hidden: the name looks like a password, token or card number.";

/**
 * The list after one switch: on adds `table.column` (once); off removes `column`, `table.column` and `*.column`, so a bare entry of an older list goes too.
 * The settings list is one for the server: `orders.email` hides the column in every source that has an `orders` table.
 */
export function nextHidden(list: readonly string[], table: string, column: string, hide: boolean): string[] {
  const entry = `${table}.${column}`;
  if (hide) return list.includes(entry) ? [...list] : [...list, entry];
  return list.filter((e) => e !== column && e !== entry && e !== `*.${column}`);
}

export function SourceOverview({ id, rules }: { id?: string; /** `?table=&column=`: the Value rules list is scrolled to that column (and `edit` opens its first rule). */ rules?: { table: string; column: string; edit?: true } | undefined }) {
  const { api, me, now, navigate } = useEnv();
  const sid = id ?? "";
  const admin = me?.role === "admin";
  const [showSamples, setShowSamples] = useState(false);
  const [source, reloadSource, setSource] = useLoad((s) => api.getSource(sid, s), [sid]);
  // the ⋯ menu takes its row from the list: only that has `dashboardCount`, which its dialogs say
  const [list, reloadList, setList] = useLoad(async (s) => (admin ? (await api.listSources(s)).sources : []), [sid, admin]);
  const [settings, , setSettings] = useLoad((s) => api.getSettings(s), []);
  // sample values need the server setting too: with it off the switch is off and disabled, and no request asks for them
  const includeSamples = settings.state === "ok" ? settings.data.includeSamples : undefined;
  const samples = showSamples && includeSamples !== false;
  const [schema, reload, setSchema] = useLoad(
    (s) => api.getSchema(sid, samples, s),
    [sid, samples],
  );
  // a switch of "Show sample values" loads again: the tables stay as they were (data and columns) until the new ones arrive, so nothing swaps to "Loading..." and back
  const kept = useRef<{ sid: string; data: SchemaView; samples: boolean } | undefined>(undefined);
  // (the render of the toggle still holds the old answer: `samples` is taken with new data only)
  if (schema.state === "ok" && kept.current?.data !== schema.data) kept.current = { sid, data: schema.data, samples };
  if (schema.state === "error") kept.current = undefined;
  const shown = kept.current?.sid === sid ? kept.current : undefined;
  const gone = [source, schema].some((l) => l.state === "error" && l.error instanceof ApiError && l.error.status === 404);
  // the switch of a column that is being saved shows its new state at once; a failed one shows the error row until the next try
  const [pending, setPending] = useState<{ key: string; hide: boolean }>();
  const [failed, setFailed] = useState<{ key: string; text: string }>();
  const saving = useRef(false);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState(false);
  const [renameBusy, setRenameBusy] = useState(false);
  const refocus = useRef(false);
  // the ⋯ button takes focus back after Enter or Escape, once the input is gone
  useLayoutEffect(() => {
    if (renaming || !refocus.current) return;
    document.querySelector<HTMLElement>("main .pl-page-header button")?.focus();
    refocus.current = false;
  }, [renaming]);
  // a new file: the value rules and excluded rows are read again
  const [version, setVersion] = useState(0);
  const row = list.state === "ok" ? list.data.find((s) => s.id === sid) : undefined;
  // as of the last render: an answer that comes later updates these, not the ones its call started with
  const latest = useRef({ source, list, samples });
  latest.current = { source, list, samples };
  function changed(u: Partial<SourceView>) {
    const { source, list } = latest.current;
    if (source.state === "ok") setSource({ ...source.data, ...u });
    if (list.state === "ok") setList(list.data.map((x) => (x.id === sid ? { ...x, ...u } : x)));
  }
  /** The schema in place: the tables stay until the new ones arrive. */
  async function readSchema() {
    try {
      setSchema(await api.getSchema(sid, latest.current.samples));
    } catch {
      reload();
    }
  }
  const actions = useSourceActions({
    onRename: () => (setRenameError(false), setRenaming(true)),
    onChanged: changed,
    onRemoved: () => navigate("#/sources"),
    onReload: () => (reloadSource(), reloadList()),
    onReplaced: () => (setVersion((v) => v + 1), void readSchema()),
  });
  const { warning } = useContext(ReplaceWarningContext);
  // the warning is kept above the screens: only this source's shows here
  const result = actions.result?.sourceId === sid ? actions.result : warning?.sourceId === sid ? warning : undefined;

  async function rename(name: string, byKey: boolean) {
    setRenameError(false);
    setRenameBusy(true);
    try {
      changed(await api.renameSource(sid, name));
    } catch {
      setRenameError(true);
    }
    setRenameBusy(false);
    refocus.current = byKey;
    setRenaming(false);
  }

  if (gone) return <NotFound kind="source" />;

  /** Hiding is the existing `PUT /settings` with the full list: a Paneloom setting, never a write to the source. */
  async function toggle(table: string, column: string, hide: boolean) {
    if (saving.current || settings.state !== "ok") return;
    const key = `${table}.${column}`;
    const s: SettingsView = settings.data;
    saving.current = true;
    setFailed(undefined);
    setPending({ key, hide });
    try {
      const answer = await api.putSettings({
        includeSamples: s.includeSamples,
        redactColumns: nextHidden(s.redactColumns ?? [], table, column, hide),
        categoryValues: s.categoryValues,
        qualitySignals: s.qualitySignals,
      });
      setSettings(answer);
      // the row takes its state from the schema, which says what the server hides; the setting is saved, so a failed read is not "not saved"
      await readSchema();
    } catch (err) {
      setFailed({ key, text: err instanceof ApiError && err.status === 400 ? SETTINGS_INVALID : SETTING_NOT_SAVED });
    }
    setPending(undefined);
    saving.current = false;
  }

  const csv = source.state === "ok" && source.data.type === "csv";
  // the tables of a source share their column widths, from the longest value across all of them; Sample values is as wide as its longest cell, with no cap
  const columns = shown ? shown.data.tables.flatMap((t) => t.columns) : [];
  const shownSamples = shown?.samples ?? samples;
  const hideHead = admin ? "Hide from model" : "Hidden from model";
  // the reason of a pattern-hidden column is read in the samples cell, so the column is there with samples off too
  const reasons = columns.some((c) => c.redacted === true && c.hiddenBy === "pattern");
  const samplesColumn = shownSamples || reasons;
  const head = samplesColumn ? ["Column", hideHead, "Type", "Sample values"] : ["Column", hideHead, "Type"];
  const natural = pageColumnWidths(
    head.map((header, i) => ({
      header,
      lines: i === 0 ? columns.map((c) => c.name) : i === 1 ? (admin ? [] : ["Always hidden"]) : i === 2 ? columns.map((c) => c.type) : columns.map((c) => (c.redacted === true && c.hiddenBy === "pattern" ? PATTERN_REASON : sampleText(c.samples ?? []))),
      ...(i === 2 && { mono: true }),
      // a quoted spelling is set in the mono font
      ...(i === 3 && { cap: false, mono: columns.some((c) => c.samples?.some((v) => hasInvisibleDifference(String(v)))) }),
    })),
  );
  natural[0] = Math.max(COLUMN_WIDTH, natural[0]!);
  natural[1] = Math.max(HIDE_WIDTH, natural[1]!);
  // with samples the last column takes what the 560 px frame has to spare, and gives way (down to 120 px) when the table is wider than the page
  const total = natural.reduce((a, b) => a + b, 0);
  const widths = samplesColumn ? [...natural.slice(0, 3), natural[3]! + Math.max(0, MIN_TABLE_WIDTH - total)] : natural;
  const minWidth = Math.min(total, total - (natural[3] ?? 0) + MIN_SAMPLES_WIDTH);

  const columnRow = (table: string, c: SchemaColumn) => {
    const key = `${table}.${c.name}`;
    const hidden = pending?.key === key ? pending.hide : c.redacted === true;
    const hiddenBy = c.hiddenBy ?? "setting";
    return (
      <ColumnRow
        key={c.name}
        name={c.name}
        type={c.type}
        admin={admin}
        hidden={hidden}
        {...(hidden && { hiddenBy })}
        showSamples={samplesColumn}
        disabled={settings.state !== "ok"}
        samples={sampleCells(c.samples ?? [])}
        samplesTitle={sampleText(c.samples ?? [])}
        hiddenReason={PATTERN_REASON}
        {...(failed?.key === key && { error: failed.text })}
        onToggle={(hide) => void toggle(table, c.name, hide)}
      />
    );
  };

  return (
    <Screen
      width="page"
      title={source.state === "ok" ? source.data.name : "Source"}
      back={{ label: "Sources", href: "#/sources" }}
      {...(source.state === "ok" && { meta: pageMeta(source.data, now()) })}
      {...(admin && row && { menu: actions.menu(row) })}
      {...(renaming &&
        row && {
          titleEditor: (
            <CardRename
              className="title-input"
              disabled={renameBusy}
              label={SOURCE_NAME_LABEL}
              maxLength={80}
              title={row.name}
              onSave={(t, byKey) => void rename(t, byKey)}
              onCancel={(byKey) => ((refocus.current = byKey), setRenaming(false))}
            />
          ),
        })}
    >
      {result && <ReplaceNotice result={result} />}
      {renameError && <Notice tone="error">{RENAME_FAILED}</Notice>}
      {actions.dialogs}
      {/* sample values are raw rows: the server gives them to editors and admins only, and only while "Send sample values" is on */}
      {me?.role !== "viewer" && (
        <Switch
          label="Show sample values"
          checked={samples}
          disabled={includeSamples === false}
          onChange={(e) => setShowSamples(e.target.checked)}
          {...(includeSamples === false && {
            help: admin ? (
              <>
                Turn on Sample values in <a href="#/settings/data-privacy">Data &amp; privacy</a> to see them here.
              </>
            ) : (
              "Sample values are off on this server. An admin can turn them on in Data & privacy."
            ),
          })}
        />
      )}
      {((schema.state === "loading" && !shown) || source.state === "loading") && <Skeleton />}
      {schema.state === "error" && (
        <>
          <Notice tone="error">{errorText(schema.error, { ...readFailures, "502": "The data source could not be reached." })}</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {shown && source.state !== "loading" && (
        <>
          {shown.data.truncated && <Notice role="none">The list is cut: the source has more tables than are shown.</Notice>}
          {shown.data.tables.map((t) => (
            <section key={t.name} aria-labelledby={csv ? undefined : `t-${t.name}`}>
              {/* a CSV has one table and no heading above it; the table keeps its name for assistive technology */}
              {!csv && (
                <h2 id={`t-${t.name}`}>
                  <Identifier>{t.name}</Identifier>
                  {t.kind === "view" && <span className="view-mark">{" view"}</span>}
                </h2>
              )}
              <Table caption={csv ? t.name : undefined} head={head} widths={widths} wide {...(samplesColumn ? { fill: 3, minWidth } : { fill: 2 })} body={t.columns.map((c) => columnRow(t.name, c))} />
            </section>
          ))}
          {/* the column a link points at is scrolled to once, not again after a new file */}
          <ValueRules key={`values-${version}`} sourceId={sid} csv={csv} focus={version === 0 ? rules : undefined} />
          <RowRules key={`rows-${version}`} sourceId={sid} csv={csv} />
        </>
      )}
    </Screen>
  );
}
