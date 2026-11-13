import { useEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { LineChart as DsLineChart } from "@paneloom/design-system";
import { Button, Table } from "../ui/index.js";
import type { RunResult } from "../types.js";
import { categoryText, formatCell } from "../charts/format.js";
import { labelsFor, lineModel } from "./line-model.js";

type Line = Extract<Widget, { component: "LineChart" }>;

/** Used while the body's size is unknown (no ResizeObserver): the 6x4 body of the design. */
const DEFAULT_SIZE = { width: 568, height: 252 };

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

/**
 * The design-system line chart. The body is measured (the chart draws at explicit pixels); the legend, the end labels or neither, and
 * how many series are drawn, follow from the size and the number of series. "Show as table" is view state, as before.
 */
export function LineChart({ widget, result }: { widget: Line; result: RunResult }) {
  const [table, setTable] = useState(false);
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
      <Button variant="link" onClick={() => setTable(!table)}>
        {table ? "Show as chart" : "Show as table"}
      </Button>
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
