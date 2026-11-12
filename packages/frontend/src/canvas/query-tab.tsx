import { useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { queryDetails } from "@paneloom/catalog/describe-query";
import { directionLines, storedAssumptions } from "@paneloom/catalog/reading";
import { Button, CopyButton } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { COPY_LOAD_FAILED, NOT_RUN, NO_NOTES, POLARITY_CONFLICT, errorText } from "../messages.js";
import type { Dashboard, RunResult } from "../types.js";
import { Notice, SelectInput } from "../ui/index.js";
import { periodText } from "./period.js";

const COLLAPSED = 5;
const DIRECTIONS = [
  { value: "higher_is_better", label: "Higher is better" },
  { value: "lower_is_better", label: "Lower is better" },
  { value: "neutral", label: "Neutral" },
] as const;
type Direction = (typeof DIRECTIONS)[number]["value"];

export function QueryTab({
  dashboardId,
  version,
  dashboard,
  widget,
  result,
  onChangeNote,
  onSaved,
  onConflict,
}: {
  dashboardId: string;
  version: number;
  dashboard: Dashboard;
  widget: Widget;
  result: RunResult | undefined;
  /** "Change" on an assumption: opens the Edit tab with this text in the field. */
  onChangeNote: (instruction: string) => void;
  onSaved: (version: number, dashboard: Dashboard) => void;
  /** A save met a newer version: the canvas reloads. */
  onConflict: () => void;
}) {
  const { api } = useEnv();
  const editor = useCan("editor");
  const [sources] = useLoad((signal) => api.listSources(signal), []);
  const details = queryDetails(widget.query);
  const source = sources.state === "ok" ? sources.data.sources.find((s) => s.key === widget.query.source) : undefined;
  const sourceText = source ? `${source.name} · ${source.type === "csv" ? "CSV" : "PostgreSQL"}` : widget.query.source;
  // fetched on click, never kept: what is copied is always the text of the current version
  const copy = (pick: "forAi" | "sql") => async () => (await api.copyTexts(dashboardId, widget.id))[pick];
  const notes = storedAssumptions(widget);
  const generated = directionLines(widget);

  return (
    <div className="query-tab">
      <div className="actions">
        <CopyButton label="Copy for AI" getText={copy("forAi")} loadFailed={COPY_LOAD_FAILED} />
      </div>

      <section aria-labelledby="qt-assumptions">
        <h3 id="qt-assumptions">Assumptions</h3>
        <p className="help">What the AI decided on its own. Check these first.</p>
        {notes.length === 0 && generated.length === 0 ? (
          <p>{NO_NOTES}</p>
        ) : (
          <ul>
            {notes.map((n, i) => (
              <li key={i}>
                <span>{n}</span>
                {editor && (
                  <Button variant="ghost" size="s" aria-label={`Change: ${n}`} onClick={() => onChangeNote(`Change this: "${n}". Instead: `)}>
                    Change
                  </Button>
                )}
              </li>
            ))}
            {generated.map((line, i) => (
              <li key={`direction-${i}`}>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}
        {widget.component === "KpiCard" && (
          <Direction dashboardId={dashboardId} version={version} dashboard={dashboard} widget={widget} editor={editor} onSaved={onSaved} onConflict={onConflict} />
        )}
      </section>

      <section aria-labelledby="qt-details">
        <h3 id="qt-details">Query details</h3>
        <dl className="query-details">
          <Row k="Source" v={sourceText} />
          <Row k="Period" v={periodText(widget)} />
          <Row k="Filters" v={details.filters.join("; ") || "None"} />
          <Row k="Aggregation" v={details.aggregation} />
          {details.grouping !== null && <Row k="Grouping" v={details.grouping} />}
          {details.sort !== null && <Row k="Sort" v={details.sort} />}
          {details.limit !== null && <Row k="Limit" v={details.limit} />}
          {result && <Row k="Result" v={`${result.rowCount} rows${result.truncated ? ` · first ${result.rowCount} rows only` : ""}`} />}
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

/** The direction of a KPI card. A person sets it by hand; the choice is pinned so later AI edits keep it. */
function Direction({
  dashboardId,
  version,
  dashboard,
  widget,
  editor,
  onSaved,
  onConflict,
}: {
  dashboardId: string;
  version: number;
  dashboard: Dashboard;
  widget: Widget;
  editor: boolean;
  onSaved: (version: number, dashboard: Dashboard) => void;
  onConflict: () => void;
}) {
  const { api } = useEnv();
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [failure, setFailure] = useState<string>();
  const current: Direction = (widget.props as { polarity?: Direction }).polarity ?? "neutral";

  async function save(value: Direction) {
    if (value === current) return;
    setBusy(true);
    setConflict(false);
    setFailure(undefined);
    const next: Dashboard = {
      ...dashboard,
      widgets: dashboard.widgets.map((w) =>
        w.id === widget.id ? ({ ...w, props: { ...w.props, polarity: value }, pinned: [...new Set([...(w.pinned ?? []), "/props/polarity"])] } as Widget) : w,
      ),
    };
    try {
      const r = await api.saveDashboard(dashboardId, version, next);
      onSaved(r.version, r.dashboard);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setConflict(true);
        onConflict();
      } else setFailure(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="query-tab__direction">
      {editor && (
        <SelectInput label="Change direction" value={current} disabled={busy} onChange={(e) => void save(e.target.value as Direction)}>
          {DIRECTIONS.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </SelectInput>
      )}
      {conflict && <Notice tone="warn">{POLARITY_CONFLICT}</Notice>}
      {failure && <Notice tone="danger">{failure}</Notice>}
    </div>
  );
}
