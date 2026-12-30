import { useEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { humanField } from "@paneloom/catalog/describe-query";
import { choiceRows, readableQueryDetails } from "@paneloom/catalog/reading";
import { Button, ChevronDownIcon, ChevronRightIcon, ChoiceSource, CloseIcon, CopyButton, DownloadIcon, Notice, PencilIcon, ScrollArea, UndoIcon } from "@paneloom/design-system";
import { isAbort, type ExportedFile } from "../api.js";
import { useCanEdit, useEnv } from "../env.js";
import { columnsRead, mine, ruleLine, rulesHref, rulesOf, useValueRules } from "../value-rules.js";
import { RemoveRulesDialog } from "../remove-rules-dialog.js";
import { useLoad } from "../hooks.js";
import {
  CHANGE_BUTTON,
  CHEAPER_HEADING,
  CHEAPER_INTRO,
  CHOICES_EMPTY,
  CHOICES_HEADING,
  CHOICES_SUBTITLE,
  COPY_LOAD_FAILED,
  EXPORT_BUSY,
  EXPORT_CANCEL,
  EXPORT_HEADING,
  EXPORT_PREPARING,
  NOT_RUN,
  VIEW_HINT_WHY,
  SET_MANUALLY,
  exportCut,
  exportDone,
  exportFailure,
  exportHelp,
  indexHintLine,
  indexHintWhy,
  suggestedSqlLabel,
  viewHintLine,
  setBy,
  changeNote,
} from "../messages.js";
import type { Hints, RequestFilter, RunResult, SourceView } from "../types.js";
import { kpiValue } from "./money.js";
import { periodText } from "./period.js";
import { withAppliedPeriod } from "./effective.js";
import { fieldsOf } from "./settings-model.js";
import { engineLabel } from "../source-meta.js";

const COLLAPSED = 5;
export function QueryTab({
  dashboardId,
  version,
  widget,
  result,
  hints,
  filters,
  onChangeNote,
  onChangeField,
  focusPeriod,
  sourceList,
}: {
  dashboardId: string;
  /** The dashboard version shown: the choices are asked again when it changes. */
  version: number;
  widget: Widget;
  result: RunResult | undefined;
  /** The suggested SQL held with the widget's last answer; the section is absent without it. */
  hints?: Hints;
  /** The dashboard filters with a value: Copy for AI and Copy SQL carry them, so the text is that of what is on screen. */
  filters?: RequestFilter[];
  /** "Change" on an assumption: the sentence goes to the Ask AI box, scoped to this widget. */
  onChangeNote: (instruction: string) => void;
  /** "Change" on the direction line: opens the Edit tab with the matching Settings field focused (`polarity` or `polarity:<alias>`). */
  onChangeField: (field: string) => void;
  /** "Change period" of the empty state asked for the Period row: its "Change" button (or its text for a viewer) takes focus. A new number asks again. */
  focusPeriod?: number;
  /** The sources the page already loaded: with it the Source row is final at once and the tab reads nothing. */
  sourceList?: SourceView[];
}) {
  const { api, me, navigate } = useEnv();
  const editor = useCanEdit();
  const valueRules = useValueRules();
  const [undoing, setUndoing] = useState<{ table: string; column: string }>();
  const [read] = useLoad(async (signal) => (sourceList ? { sources: sourceList } : api.listSources(signal)), [sourceList]);
  const sources = sourceList ? ({ state: "ok", data: { sources: sourceList } } as const) : read;
  const shown = withAppliedPeriod(widget, result);
  const details = readableQueryDetails(shown);
  const source = sources.state === "ok" ? sources.data.sources.find((s) => s.key === widget.query.source) : undefined;
  // no provisional name while the list is read: a no-break space holds the row's height, so the final text replaces nothing visible
  const sourceText = sources.state === "loading" ? "\u00a0" : source ? `${source.name} · ${engineLabel(source)}` : humanField(widget.query.source);
  // fetched on click, never kept: what is copied is always the text of the current version
  const copy = (pick: "forAi" | "sql") => async () => (await api.copyTexts(dashboardId, widget.id, undefined, filters))[pick];
  // an assumption that the model said is about the spellings of a column (`spellings`) is hidden while that column has a rule: the rule row says it; one with no entry stays
  // by index, so two equal sentences are not both hidden; until the rules are read a widget with entries shows neither those rows nor the rule rows, so nothing is swapped after the first paint
  const waiting = (widget.spellings ?? []).length > 0 && !valueRules.ready;
  const hiddenIndexes = new Set(
    (widget.spellings ?? [])
      .filter((e) => [widget.query.table, ...(widget.query.joins ?? []).map((j) => j.table)].some((t) => rulesOf(valueRules.rules, t, e.column).length > 0))
      .map((e) => e.assumption),
  );
  const spellingIndexes = new Set((widget.spellings ?? []).map((e) => e.assumption));
  const rows = choiceRows(widget, { period: true }).filter((r) => r.kind !== "assumption" || r.index === undefined || !(waiting ? spellingIndexes : hiddenIndexes).has(r.index));
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusPeriod === undefined) return;
    const row = root.current?.querySelector<HTMLElement>('[data-choice="period"]');
    if (!row) return;
    row.scrollIntoView?.({ block: "nearest" });
    (row.querySelector<HTMLElement>("button") ?? row).focus();
  }, [focusPeriod]);
  // who pinned each pinned path; only asked when the widget has pins, and a person's badge waits for the answer
  const pins = (widget.pinned ?? []).join(",");
  const [choices] = useLoad(async (signal) => (pins === "" ? { pinned: [] } : api.getChoices(dashboardId, widget.id, signal)), [dashboardId, widget.id, version, pins]);
  /** The badge of a row: the AI's at once; a person's by what the server says, "You" for the caller. */
  function badge(row: (typeof rows)[number]) {
    if (row.who === "ai") return <ChoiceSource who="ai" />;
    if (choices.state === "loading") return null;
    const path = fieldsOf(widget).find((f) => f.id === row.field)?.paths[0];
    const by = choices.state === "ok" ? choices.data.pinned.find((c) => c.path === path)?.by : undefined;
    if (by?.you) return <ChoiceSource who="you" />;
    return <ChoiceSource who="you" label={by ? setBy(by.label) : SET_MANUALLY} />;
  }

  // one row per column the widget reads that has active rules, before the other rows; the model's own lines stay below it unchanged
  const ruleRows = waiting ? [] : columnsRead(widget.query).flatMap((c) => {
    const list = rulesOf(valueRules.rules, c.table, c.column);
    if (list.length === 0) return [];
    const newest = list.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
    return [{ ...c, list, newest }];
  });
  const toSource = (c: { table: string; column: string }, edit: boolean) => valueRules.sourceId && navigate(rulesHref(valueRules.sourceId, c, edit));
  const undoRow = undoing && ruleRows.find((c) => c.table === undoing.table && c.column === undoing.column);

  return (
    <div className="query-tab" ref={root}>
      <div className="actions">
        <CopyButton label="Copy for AI" size="sm" getText={copy("forAi")} loadFailed={COPY_LOAD_FAILED} />
      </div>

      <section aria-labelledby="qt-choices">
        <h3 id="qt-choices">{CHOICES_HEADING}</h3>
        <p className="help">{CHOICES_SUBTITLE}</p>
        {rows.length === 0 && ruleRows.length === 0 ? (
          waiting ? null : <p>{CHOICES_EMPTY}</p>
        ) : (
          <ul className="choices__list">
            {ruleRows.map((c) => (
              <li key={`rule-${c.table}.${c.column}`} data-choice="value-rule">
                <span>{ruleLine(c.column, c.list)}</span>
                <ChoiceSource who="you" {...(!mine(c.newest, me) && { label: setBy(c.newest.actor?.label ?? "") })} />
                <div className="choices__actions">
                  {editor ? (
                    <>
                      <Button variant="ghost" size="s" icon={<PencilIcon />} aria-label={`${CHANGE_BUTTON}: ${ruleLine(c.column, c.list)}`} onClick={() => toSource(c, c.list.length === 1)}>
                        {CHANGE_BUTTON}
                      </Button>
                      <Button variant="ghost" size="s" icon={<UndoIcon />} aria-label={`Undo: ${ruleLine(c.column, c.list)}`} onClick={() => setUndoing(c)}>
                        Undo
                      </Button>
                    </>
                  ) : (
                    <Button variant="ghost" size="s" icon={<ChevronRightIcon />} aria-label={`Show: ${ruleLine(c.column, c.list)}`} onClick={() => toSource(c, false)}>
                      Show
                    </Button>
                  )}
                </div>
              </li>
            ))}
            {rows.map((row, i) => (
              <li key={`${row.kind}-${row.field ?? ""}-${i}`} data-choice={row.kind} tabIndex={row.kind === "period" ? -1 : undefined}>
                <span>{row.text}</span>
                {badge(row)}
                {editor && (
                  <Button
                    variant="ghost"
                    size="s"
                    icon={<PencilIcon />}
                    aria-label={`${CHANGE_BUTTON}: ${row.text}`}
                    onClick={() => (row.field === undefined || row.kind === "period" ? onChangeNote(changeNote(row.text)) : onChangeField(row.field))}
                  >
                    {CHANGE_BUTTON}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {undoRow && valueRules.sourceId && (
        <RemoveRulesDialog
          sourceId={valueRules.sourceId}
          csv={source?.type === "csv"}
          rules={undoRow.list}
          onClose={(changed) => {
            if (changed) valueRules.changed(undoRow.table, undoRow.column);
            setUndoing(undefined);
          }}
        />
      )}

      <section aria-labelledby="qt-details">
        <h3 id="qt-details">Query details</h3>
        <dl className="query-details">
          <Row k="Source" v={sourceText} />
          <Row k="Period" v={periodText(shown)} />
          {details.dateColumn !== null && <Row k="Date column" v={details.dateColumn} />}
          <Row k="Filters" v={details.filters.join("; ") || "None"} />
          {details.joins !== null && <Row k="Joins" v={details.joins} />}
          {result?.dashboardFilters && result.dashboardFilters.applied.length > 0 && <Row k="Dashboard filter" v={result.dashboardFilters.applied.map((a) => a.text).join("; ")} />}
          <Row k="Aggregation" v={details.aggregation} />
          {details.grouping !== null && <Row k="Grouping" v={details.grouping} />}
          {details.sort !== null && <Row k="Sort" v={details.sort} />}
          {details.limit !== null && <Row k="Limit" v={details.limit} />}
          {result && <Row k="Result" v={resultText(widget, result)} />}
        </dl>
      </section>

      <section aria-labelledby="qt-sql">
        <div className="query-tab__head">
          <h3 id="qt-sql">SQL</h3>
          <CopyButton label="Copy SQL" size="sm" variant="ghost" getText={copy("sql")} loadFailed={COPY_LOAD_FAILED} />
        </div>
        {result ? <Sql sql={result.displaySql ?? result.sql} /> : <p>{NOT_RUN}</p>}
      </section>

      <section aria-labelledby="qt-params">
        <h3 id="qt-params">Parameters</h3>
        {!result ? (
          <p>{NOT_RUN}</p>
        ) : result.params.length ? (
          <ul className="query-params">
            {result.params.map((p, i) => (
              <li key={i}>
                <span>{`$${i + 1}`}</span>
                <span>{typeof p === "object" ? JSON.stringify(p) : String(p)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>No parameters.</p>
        )}
      </section>

      {widget.component !== "Filter" && hints && <CheaperSection hints={hints} tables={[widget.query.table, ...(widget.query.joins ?? []).map((j) => j.table)]} />}

      {widget.component !== "Filter" && <ExportSection key={widget.id} dashboardId={dashboardId} widgetId={widget.id} limit={widget.query.limit} filters={filters} />}

      <p className="help">Read-only. Paneloom runs SELECT queries only, and query results are never sent to the model.</p>
    </div>
  );
}

/** Suggested SQL for someone who can change the database: text only, copied by the button, never sent anywhere. */
function CheaperSection({ hints, tables }: { hints: Hints; tables: string[] }) {
  const block = (key: string, line: string, why: string, sql: string, label: string) => (
    <div className="query-tab__hint" key={key}>
      <p>{line}</p>
      <p className="help">{why}</p>
      <ScrollArea as="pre" className="query-tab__sql" role="region" tabIndex={0} aria-label={suggestedSqlLabel(line)}><code>{sql}</code></ScrollArea>
      <CopyButton label={label} size="sm" getText={() => sql} />
    </div>
  );
  return (
    <section aria-labelledby="qt-cheaper">
      <h3 id="qt-cheaper">{CHEAPER_HEADING}</h3>
      <p className="help">{CHEAPER_INTRO}</p>
      {hints.indexes.map((h, i) => block(`i${i}`, indexHintLine(h.table, h.columns), indexHintWhy(h.table, h.rows), h.sql, "Copy index SQL"))}
      {hints.view && block("view", viewHintLine(tables), VIEW_HINT_WHY, hints.view.sql, "Copy view SQL")}
    </section>
  );
}

type Format = "csv" | "xlsx";
type Export = { kind: "idle" } | { kind: "busy"; format: Format } | { kind: "done"; name: string; rows: number | undefined; truncated: boolean } | { kind: "failed"; text: string };

/** Saves a Blob through a detached link; the object URL is revoked after 10 s. */
function save({ blob, filename }: ExportedFile) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function ExportSection({ dashboardId, widgetId, limit, filters }: { dashboardId: string; widgetId: string; limit: number; filters: RequestFilter[] | undefined }) {
  const { api } = useEnv();
  const [state, setState] = useState<Export>({ kind: "idle" });
  const ctl = useRef<AbortController | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  const busy = state.kind === "busy";
  const pressed = useRef<Format | undefined>(undefined);
  useEffect(() => () => ctl.current?.abort(), []);
  // the pressed button was disabled and the Cancel button goes away: focus returns to the pressed one, never to the page
  useEffect(() => {
    if (!busy && pressed.current) box.current?.querySelector<HTMLElement>(`[data-format="${pressed.current}"]`)?.focus();
  }, [busy]);

  async function start(format: Format) {
    if (ctl.current) return; // one download at a time
    const mine = (ctl.current = new AbortController());
    pressed.current = format;
    setState({ kind: "busy", format });
    try {
      const file = await api.exportWidget(dashboardId, widgetId, format, filters, mine.signal);
      save(file);
      setState({ kind: "done", name: file.filename, rows: file.rows, truncated: file.truncated });
    } catch (e) {
      if (mine.signal.aborted && isAbort(e)) {
        // cancelled by the person (or the section went away): no message
        setState({ kind: "idle" });
      } else setState({ kind: "failed", text: exportFailure(e) });
    } finally {
      ctl.current = undefined;
    }
  }

  const button = (format: Format, label: string) => (
    <Button
      data-format={format}
      variant="secondary"
      size="s"
      icon={<DownloadIcon />}
      disabled={busy}
      aria-busy={busy}
      onClick={() => void start(format)}
    >
      {state.kind === "busy" && state.format === format ? EXPORT_PREPARING : label}
    </Button>
  );
  return (
    <section aria-labelledby="qt-export">
      <h3 id="qt-export">{EXPORT_HEADING}</h3>
      <p className="help">{exportHelp(limit)}</p>
      <div className="query-tab__export" ref={box}>
        {button("csv", "Download CSV")}
        {button("xlsx", "Download Excel")}
        {busy && (
          <Button variant="ghost" size="s" icon={<CloseIcon />} onClick={() => ctl.current?.abort()}>
            {EXPORT_CANCEL}
          </Button>
        )}
      </div>
      <p role="status" className="help">
        {busy ? EXPORT_BUSY : state.kind === "done" ? exportDone(state.name, state.rows) : ""}
      </p>
      {state.kind === "done" && state.truncated && <Notice tone="warning">{exportCut(state.rows)}</Notice>}
      {state.kind === "failed" && <Notice tone="error">{state.text}</Notice>}
    </section>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="query-details__row">
    <dt>{k}</dt>
    <dd>{v}</dd>
  </div>
);

function Sql({ sql }: { sql: string }) {
  const [open, setOpen] = useState(false);
  const lines = sql.split("\n");
  const long = lines.length > COLLAPSED;
  return (
    <>
      <ScrollArea as="pre" className="query-tab__sql" role="region" tabIndex={0} aria-label="Query text">{long && !open ? lines.slice(0, COLLAPSED).join("\n") : sql}</ScrollArea>
      {long && (
        <Button
          variant="ghost"
          size="s"
          icon={<ChevronDownIcon className={open ? "pl-icon query-tab__flip" : "pl-icon"} />}
          onClick={() => setOpen(!open)}
        >
          {open ? "Show less" : `Show full query · ${lines.length} lines`}
        </Button>
      )}
    </>
  );
}

const rowsText = (n: number) => (n === 1 ? "1 row" : `${n} rows`);

/** "7 rows", "1 row", "7 rows · first 7 rows only"; a currency KPI whose value is shown without cents adds its exact value ("1 row · €1,344,500.00"). */
function resultText(widget: Widget, result: RunResult): string {
  const base = `${rowsText(result.rowCount)}${result.truncated ? ` · first ${rowsText(result.rowCount)} only` : ""}`;
  if (widget.component !== "KpiCard" || result.rowCount !== 1) return base;
  const exact = kpiValue(widget, result).exact;
  return exact === undefined ? base : `${base} · ${exact}`;
}
