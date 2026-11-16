import { useEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { queryDetails } from "@paneloom/catalog/describe-query";
import { choiceRows } from "@paneloom/catalog/reading";
import { Button, ChoiceSource, CopyButton } from "@paneloom/design-system";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { CHANGE_BUTTON, CHOICES_EMPTY, CHOICES_HEADING, CHOICES_SUBTITLE, COPY_LOAD_FAILED, NOT_RUN, SET_MANUALLY, setBy } from "../messages.js";
import type { RequestFilter, RunResult } from "../types.js";
import { kpiValue } from "./money.js";
import { periodText } from "./period.js";
import { withAppliedPeriod } from "./effective.js";
import { fieldsOf } from "./settings-model.js";

const COLLAPSED = 5;
export function QueryTab({
  dashboardId,
  version,
  widget,
  result,
  filters,
  onChangeNote,
  onChangeField,
  focusPeriod,
}: {
  dashboardId: string;
  /** The dashboard version shown: the choices are asked again when it changes. */
  version: number;
  widget: Widget;
  result: RunResult | undefined;
  /** The dashboard filters with a value: Copy for AI and Copy SQL carry them, so the text is that of what is on screen. */
  filters?: RequestFilter[];
  /** "Change" on an assumption: the sentence goes to the Ask AI box, scoped to this widget. */
  onChangeNote: (instruction: string) => void;
  /** "Change" on the direction line: opens the Edit tab with the matching Settings field focused (`polarity` or `polarity:<alias>`). */
  onChangeField: (field: string) => void;
  /** "Change period" of the empty state asked for the Period row: its "Change" button (or its text for a viewer) takes focus. A new number asks again. */
  focusPeriod?: number;
}) {
  const { api } = useEnv();
  const editor = useCan("editor");
  const [sources] = useLoad((signal) => api.listSources(signal), []);
  const shown = withAppliedPeriod(widget, result);
  const details = queryDetails(shown.query);
  const source = sources.state === "ok" ? sources.data.sources.find((s) => s.key === widget.query.source) : undefined;
  const sourceText = source ? `${source.name} · ${source.type === "csv" ? "CSV" : "PostgreSQL"}` : widget.query.source;
  // fetched on click, never kept: what is copied is always the text of the current version
  const copy = (pick: "forAi" | "sql") => async () => (await api.copyTexts(dashboardId, widget.id, undefined, filters))[pick];
  const rows = choiceRows(widget, { period: true });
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

  return (
    <div className="query-tab" ref={root}>
      <div className="actions">
        <CopyButton label="Copy for AI" getText={copy("forAi")} loadFailed={COPY_LOAD_FAILED} />
      </div>

      <section aria-labelledby="qt-choices">
        <h3 id="qt-choices">{CHOICES_HEADING}</h3>
        <p className="help">{CHOICES_SUBTITLE}</p>
        {rows.length === 0 ? (
          <p>{CHOICES_EMPTY}</p>
        ) : (
          <ul>
            {rows.map((row, i) => (
              <li key={`${row.kind}-${row.field ?? ""}-${i}`} data-choice={row.kind} tabIndex={row.kind === "period" ? -1 : undefined}>
                <span>{row.text}</span>
                {badge(row)}
                {editor && (
                  <Button
                    variant="ghost"
                    size="s"
                    aria-label={`${CHANGE_BUTTON}: ${row.text}`}
                    onClick={() => (row.field === undefined || row.kind === "period" ? onChangeNote(`Change this: "${row.text}". Instead: `) : onChangeField(row.field))}
                  >
                    {CHANGE_BUTTON}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="qt-details">
        <h3 id="qt-details">Query details</h3>
        <dl className="query-details">
          <Row k="Source" v={sourceText} />
          <Row k="Period" v={periodText(shown)} />
          <Row k="Filters" v={details.filters.join("; ") || "None"} />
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
          <CopyButton label="Copy SQL" size="sm" getText={copy("sql")} loadFailed={COPY_LOAD_FAILED} />
        </div>
        {result ? <Sql sql={result.displaySql ?? result.sql} /> : <p>{NOT_RUN}</p>}
      </section>

      <section aria-labelledby="qt-params">
        <h3 id="qt-params">Parameters</h3>
        {!result ? (
          <p>{NOT_RUN}</p>
        ) : result.params.length ? (
          <ul>
            {result.params.map((p, i) => (
              <li key={i}>{`$${i + 1}: ${typeof p === "object" ? JSON.stringify(p) : String(p)}`}</li>
            ))}
          </ul>
        ) : (
          <p>No parameters.</p>
        )}
      </section>

      <p className="help">This query is read-only: it runs on a read-only connection.</p>
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="query-details__row">
    <dt>{k}</dt>
    <dd>{v}</dd>
  </div>
);

/** The Lucide `chevron-down` path (ISC licence), inlined: the frontend has no icon package. */
const ChevronDown = ({ open }: { open: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={open ? "pl-icon query-tab__flip" : "pl-icon"}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

function Sql({ sql }: { sql: string }) {
  const [open, setOpen] = useState(false);
  const lines = sql.split("\n");
  const long = lines.length > COLLAPSED;
  return (
    <>
      <pre className="query-tab__sql">{long && !open ? lines.slice(0, COLLAPSED).join("\n") : sql}</pre>
      {long && (
        <Button
          variant="ghost"
          size="s"
          icon={<ChevronDown open={open} />}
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
