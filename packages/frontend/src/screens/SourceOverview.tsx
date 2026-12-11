import { useRef, useState } from "react";
import { ColumnRow, Identifier, pageColumnWidths, hasInvisibleDifference, spellingText } from "@paneloom/design-system";
import { ValueRules } from "./value-rules-list.js";
import { ApiError } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { errorText, SETTING_NOT_SAVED, SETTINGS_INVALID } from "../messages.js";
import { sourceMeta } from "../source-meta.js";
import type { SchemaColumn, SettingsView } from "../types.js";
import { Button, Notice, Screen, Skeleton, Switch, Table } from "../ui/index.js";
import { NotFound } from "./NotFound.js";

const cut = (v: unknown) => {
  const s = String(v);
  return s.length > 40 ? `${s.slice(0, 40)}…` : s;
};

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
  const { api, me } = useEnv();
  const sid = id ?? "";
  const admin = me?.role === "admin";
  const [showSamples, setShowSamples] = useState(false);
  const [source] = useLoad((s) => api.getSource(sid, s), [sid]);
  const [settings, , setSettings] = useLoad((s) => api.getSettings(s), []);
  // sample values need the server setting too: with it off the switch is off and disabled, and no request asks for them
  const includeSamples = settings.state === "ok" ? settings.data.includeSamples : undefined;
  const samples = showSamples && includeSamples !== false;
  const [schema, reload, setSchema] = useLoad(
    (s) => api.getSchema(sid, samples, s),
    [sid, samples],
  );
  const gone = [source, schema].some((l) => l.state === "error" && l.error instanceof ApiError && l.error.status === 404);
  // the switch of a column that is being saved shows its new state at once; a failed one shows the error row until the next try
  const [pending, setPending] = useState<{ key: string; hide: boolean }>();
  const [failed, setFailed] = useState<{ key: string; text: string }>();
  const saving = useRef(false);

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
      try {
        setSchema(await api.getSchema(sid, samples));
      } catch {
        reload();
      }
    } catch (err) {
      setFailed({ key, text: err instanceof ApiError && err.status === 400 ? SETTINGS_INVALID : SETTING_NOT_SAVED });
    }
    setPending(undefined);
    saving.current = false;
  }

  const csv = source.state === "ok" && source.data.type === "csv";
  // the tables of a source share their column widths, from the longest value across all of them; Samples fills when it is shown
  const columns = schema.state === "ok" ? schema.data.tables.flatMap((t) => t.columns) : [];
  const hideHead = admin ? "Hide from model" : "Hidden from model";
  const head = samples ? ["Column", hideHead, "Type", "Sample values"] : ["Column", hideHead, "Type"];
  const widths = pageColumnWidths(
    head.map((header, i) => ({
      header,
      lines: i === 0 ? columns.map((c) => c.name) : i === 1 ? (admin ? [] : ["Always hidden"]) : i === 2 ? columns.map((c) => c.type) : [],
      ...(i === 2 && { mono: true }),
      ...(i === 3 && { fill: true }),
    })),
  );

  const row = (table: string, c: SchemaColumn) => {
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
        showSamples={samples}
        disabled={settings.state !== "ok"}
        samples={sampleCells(c.samples ?? [])}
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
      {...(source.state === "ok" && { meta: sourceMeta(source.data) })}
    >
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
      {(schema.state === "loading" || source.state === "loading") && <Skeleton />}
      {schema.state === "error" && (
        <>
          <Notice tone="error">{errorText(schema.error, { "502": "The data source could not be reached." })}</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {schema.state === "ok" && source.state !== "loading" && (
        <>
          {schema.data.truncated && <Notice role="none">The list is cut: the source has more tables than are shown.</Notice>}
          {schema.data.tables.map((t) => (
            <section key={t.name} aria-labelledby={csv ? undefined : `t-${t.name}`}>
              {/* a CSV has one table and no heading above it; the table keeps its name for assistive technology */}
              {!csv && (
                <h2 id={`t-${t.name}`}>
                  <Identifier>{t.name}</Identifier>
                  {t.kind === "view" && <span className="view-mark">{" view"}</span>}
                </h2>
              )}
              <Table caption={csv ? t.name : undefined} head={head} widths={widths} {...(samples && { fill: 3 })} body={t.columns.map((c) => row(t.name, c))} />
            </section>
          ))}
          <ValueRules sourceId={sid} csv={csv} focus={rules} />
        </>
      )}
    </Screen>
  );
}
