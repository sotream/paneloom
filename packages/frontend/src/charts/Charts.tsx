import { useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { Button, Table } from "../ui/index.js";
import type { RunResult } from "../types.js";
import { categoryText, formatCell, formatValue, type NumberFormat } from "./format.js";
import { linePaths, niceTicks, scale } from "./math.js";

type Line = Extract<Widget, { component: "LineChart" }>;

const W = 600;
const H = 300;
const M = { l: 64, r: 16, t: 12, b: 44 };
const PW = W - M.l - M.r;
const PH = H - M.t - M.b;
const DASH = ["", "6 3", "2 3", "8 3 2 3", "1 4"];

function useShape(widget: Line, result: RunResult) {
  const dim = result.columns.find((c) => c.kind === "dimension") ?? result.columns[0];
  const measures = result.columns.filter((c) => c.kind === "measure" && c !== dim);
  const bucket = widget.query.dimensions.find((d) => d.alias === dim?.alias)?.bucket;
  const labels = result.rows.map((r) => (dim ? categoryText(r[dim.alias], bucket, dim.alias) : ""));
  const values = measures.map((m) => result.rows.map((r) => Number(r[m.alias]) || 0));
  return { dim, measures, labels, values };
}

function ChartTable({ result, widget }: { result: RunResult; widget: Line }) {
  return (
    <Table
      head={result.columns.map((c) => c.alias)}
      rows={result.rows.map((r) =>
        result.columns.map((c) => {
          const bucket = widget.query.dimensions.find((d) => d.alias === c.alias)?.bucket;
          return c.kind === "dimension" ? categoryText(r[c.alias], bucket, c.alias) : formatCell(r[c.alias], bucket);
        }),
      )}
    />
  );
}

function Legend({ names, patterns }: { names: string[]; patterns?: boolean }) {
  return (
    <ul className="legend">
      {names.map((n, i) => (
        <li key={n}>
          <svg width="22" height="12" aria-hidden="true">
            <rect width="22" height="12" fill={`var(--data-series-${(i % 5) + 1})`} opacity={patterns ? 0.8 : 0} />
            {!patterns && (
              <line x1="0" x2="22" y1="6" y2="6" stroke={`var(--data-series-${(i % 5) + 1})`} strokeWidth="3" strokeDasharray={DASH[i % 5]} />
            )}
          </svg>
          {n}
        </li>
      ))}
    </ul>
  );
}

function Frame({
  widget,
  result,
  children,
}: {
  widget: Line;
  result: RunResult;
  children: (table: boolean) => React.ReactNode;
}) {
  const [table, setTable] = useState(false);
  return (
    <div className="chart">
      <Button variant="link" onClick={() => setTable(!table)}>
        {table ? "Show as chart" : "Show as table"}
      </Button>
      {table ? <ChartTable result={result} widget={widget} /> : children(false)}
    </div>
  );
}

/** Half the width of the widest x label ("2026-03-02" at font size 11); a label closer to an edge than this is anchored to the edge so it stays inside the plot. */
const EDGE = 34;
export const xAnchor = (x: number): "start" | "middle" | "end" => (x < EDGE ? "start" : x > PW - EDGE ? "end" : "middle");

function Axes({ ticks, yScale, fmt, labels, xAt, horizontal }: {
  ticks: number[];
  yScale: (v: number) => number;
  fmt: (n: number) => string;
  labels: string[];
  xAt: (i: number) => number;
  horizontal?: boolean;
}) {
  const every = Math.max(1, Math.ceil(labels.length / 6));
  return (
    <g className="axes" fontSize="11" fill="currentColor">
      {ticks.map((t) =>
        horizontal ? (
          <g key={t}>
            <line x1={yScale(t)} x2={yScale(t)} y1={0} y2={PH} className="grid" />
            <text x={yScale(t)} y={PH + 16} textAnchor="middle">{fmt(t)}</text>
          </g>
        ) : (
          <g key={t}>
            <line x1={0} x2={PW} y1={yScale(t)} y2={yScale(t)} className="grid" />
            <text x={-8} y={yScale(t) + 4} textAnchor="end">{fmt(t)}</text>
          </g>
        ),
      )}
      {labels.map((l, i) =>
        i % every ? null : horizontal ? (
          <text key={i} x={-8} y={xAt(i) + 4} textAnchor="end">{l.length > 12 ? `${l.slice(0, 11)}…` : l}</text>
        ) : (
          <text key={i} x={xAt(i)} y={PH + 16} textAnchor={xAnchor(xAt(i))}>{l}</text>
        ),
      )}
    </g>
  );
}

export function LineChart({ widget, result }: { widget: Line; result: RunResult }) {
  const { measures, labels, values } = useShape(widget, result);
  const all = values.flat();
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
  // a crowded axis drops the fraction digits of a currency once its values reach 1,000
  const whole = Math.max(0, ...ticks.map(Math.abs)) >= 1000;
  const fmt = (n: number) => formatValue(n, widget.props.yFormat as NumberFormat | undefined, { currency: result.currency, whole });
  const domain: [number, number] = [ticks[0] ?? 0, ticks[ticks.length - 1] ?? 1];
  const paths = linePaths(values, { w: PW, h: PH }, domain);
  const n = labels.length;
  const xAt = (i: number) => (n === 1 ? PW / 2 : (i / (n - 1)) * PW);
  const title = widget.props.title ?? "Line chart";
  return (
    <Frame widget={widget} result={result}>
      {() => (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${n} points`} className="chart-svg">
            <g transform={`translate(${M.l} ${M.t})`}>
              <Axes ticks={ticks} yScale={scale(domain, [PH, 0])} fmt={fmt} labels={labels} xAt={xAt} />
              {paths.map((p, i) => (
                <g key={i} stroke={`var(--data-series-${(i % 5) + 1})`} fill="none">
                  {widget.props.variant === "area" && <polygon points={p.area} fill={`var(--data-series-${(i % 5) + 1})`} fillOpacity="0.15" stroke="none" />}
                  <polyline points={p.points} strokeWidth="2.5" strokeDasharray={DASH[i % 5]} />
                </g>
              ))}
            </g>
          </svg>
          {(widget.props.showLegend || measures.length > 1) && <Legend names={measures.map((m) => m.alias)} />}
        </>
      )}
    </Frame>
  );
}

