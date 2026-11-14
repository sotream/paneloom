import { useEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { LineChart as DsLineChart } from "@paneloom/design-system";
import { Table } from "../ui/index.js";
import type { RunResult } from "../types.js";
import { formatCell } from "../charts/format.js";
import { chartColumnLabel, chartDimensionText, labelsFor, lineModel } from "./line-model.js";

type Line = Extract<Widget, { component: "LineChart" }>;

/** Used while the body's size is unknown (no ResizeObserver): the 6x4 body of the design. */
const DEFAULT_SIZE = { width: 568, height: 252 };

function ChartTable({ result, widget }: { result: RunResult; widget: Line }) {
  return (
    <Table
      head={result.columns.map((c) => chartColumnLabel(c.alias, c.kind === "dimension" ? widget.query.dimensions.find((d) => d.alias === c.alias)?.bucket : undefined))}
      rows={result.rows.map((r) =>
        result.columns.map((c) => {
          const bucket = widget.query.dimensions.find((d) => d.alias === c.alias)?.bucket;
          return c.kind === "dimension" ? chartDimensionText(r[c.alias], bucket, c.alias) : formatCell(r[c.alias], bucket);
        }),
      )}
    />
  );
}

/**
 * The design-system line chart. The body is measured (the chart draws at explicit pixels); the legend, the end labels or neither, and
 * how many series are drawn, follow from the size and the number of series. `table` is the view state of the header's "Show as table" button (the frame owns it).
 */
export function LineChart({ widget, result, table = false }: { widget: Line; result: RunResult; table?: boolean }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(typeof ResizeObserver === "undefined" ? DEFAULT_SIZE : null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.contentRect;
      if (box) setSize({ width: Math.round(box.width), height: Math.round(box.height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [table]);

  const m = lineModel(widget, result);
  const title = widget.props.title ?? "Line chart";
  return (
    <div className="line-chart">
      {table ? (
        <ChartTable result={result} widget={widget} />
      ) : (
        <div className="line-chart__box" ref={ref}>
          {size && size.width > 0 && size.height > 0 && (() => {
            const { size: kind, labels, shown } = labelsFor(size.width, size.height, m.total, widget.layout.h);
            const hidden = m.total - shown;
            return (
              <DsLineChart
                width={size.width}
                height={size.height}
                size={kind}
                labels={labels}
                series={m.series.slice(0, shown)}
                xLabels={m.xLabels}
                {...(m.xYears && { xYears: m.xYears })}
                titles={m.titles}
                formatY={m.formatY}
                partial={m.partial}
                ariaLabel={`${title}: ${m.xLabels.length} points`}
                {...(hidden > 0 && { note: { summary: `Showing ${shown} of ${m.total} series` } })}
              />
            );
          })()}
        </div>
      )}
    </div>
  );
}
