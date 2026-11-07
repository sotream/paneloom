import { useId, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { Button, Table } from "../ui/index.js";
import type { RunResult } from "../types.js";
import { formatCell, formatValue, type NumberFormat } from "./format.js";
import { barRects, linePaths, niceTicks, scale } from "./math.js";

type Line = Extract<Widget, { component: "LineChart" }>;
type Bar = Extract<Widget, { component: "BarChart" }>;

const W = 600;
const H = 300;
const M = { l: 64, r: 16, t: 12, b: 44 };
const PW = W - M.l - M.r;
const PH = H - M.t - M.b;
const DASH = ["", "6 3", "2 3", "8 3 2 3", "1 4"];

function useShape(widget: Line | Bar, result: RunResult) {
  const dim = result.columns.find((c) => c.kind === "dimension") ?? result.columns[0];
  const measures = result.columns.filter((c) => c.kind === "measure" && c !== dim);
  const bucket = widget.query.dimensions.find((d) => d.alias === dim?.alias)?.bucket;
  const labels = result.rows.map((r) => formatCell(dim ? r[dim.alias] : "", bucket));
  const values = measures.map((m) => result.rows.map((r) => Number(r[m.alias]) || 0));
  return { dim, measures, labels, values };
}

function ChartTable({ result, widget }: { result: RunResult; widget: Line | Bar }) {
  return (
    <Table
      head={result.columns.map((c) => c.alias)}
      rows={result.rows.map((r) =>
        result.columns.map((c) => formatCell(r[c.alias], widget.query.dimensions.find((d) => d.alias === c.alias)?.bucket)),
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
  widget: Line | Bar;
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
          <text key={i} x={xAt(i)} y={PH + 16} textAnchor="middle">{l}</text>
        ),
      )}
    </g>
  );
}

export function LineChart({ widget, result }: { widget: Line; result: RunResult }) {
  const { measures, labels, values } = useShape(widget, result);
  const fmt = (n: number) => formatValue(n, widget.props.yFormat as NumberFormat | undefined);
  const all = values.flat();
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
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

export function BarChart({ widget, result }: { widget: Bar; result: RunResult }) {
  const { measures, labels, values } = useShape(widget, result);
  const id = useId().replace(/\W/g, "");
  const horizontal = widget.props.variant === "horizontal";
  const stacked = widget.props.variant === "stacked";
  const fmt = (n: number) => formatValue(n, widget.props.yFormat as NumberFormat | undefined);
  const top = stacked ? Math.max(0, ...labels.map((_, c) => values.reduce((a, s) => a + Math.max(0, s[c] ?? 0), 0))) : Math.max(0, ...values.flat());
  const low = stacked ? Math.min(0, ...labels.map((_, c) => values.reduce((a, s) => a + Math.min(0, s[c] ?? 0), 0))) : Math.min(0, ...values.flat());
  const ticks = niceTicks(low, top);
  const domain: [number, number] = [ticks[0] ?? 0, ticks[ticks.length - 1] ?? 1];
  const box = { w: PW, h: PH };
  const rects = barRects(values, box, domain, { horizontal, stacked });
  const n = labels.length;
  const band = (horizontal ? PH : PW) / (n || 1);
  const title = widget.props.title ?? "Bar chart";
  const color = (i: number) => `var(--data-series-${(i % 5) + 1})`;
  return (
    <Frame widget={widget} result={result}>
      {() => (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${n} bars`} className="chart-svg">
            <defs>
              {measures.map((_, i) => (
                <pattern key={i} id={`${id}-p${i}`} width="8" height="8" patternUnits="userSpaceOnUse">
                  <rect width="8" height="8" fill={color(i)} />
                  {i % 5 === 1 && <path d="M0 8L8 0" stroke="var(--color-surface-default)" strokeWidth="2" />}
                  {i % 5 === 2 && <circle cx="4" cy="4" r="1.5" fill="var(--color-surface-default)" />}
                  {i % 5 === 3 && <path d="M0 0L8 8M0 8L8 0" stroke="var(--color-surface-default)" strokeWidth="1.5" />}
                  {i % 5 === 4 && <path d="M0 4H8" stroke="var(--color-surface-default)" strokeWidth="2" />}
                </pattern>
              ))}
            </defs>
            <g transform={`translate(${M.l} ${M.t})`}>
              <Axes
                ticks={ticks}
                yScale={horizontal ? scale(domain, [0, PW]) : scale(domain, [PH, 0])}
                fmt={fmt}
                labels={labels}
                xAt={(i) => i * band + band / 2}
                horizontal={horizontal}
              />
              {rects.map((r) => (
                <rect key={`${r.series}-${r.cat}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={`url(#${id}-p${r.series})`} data-series={r.series} />
              ))}
            </g>
          </svg>
          {(widget.props.showLegend || measures.length > 1) && <Legend names={measures.map((m) => m.alias)} patterns />}
        </>
      )}
    </Frame>
  );
}
