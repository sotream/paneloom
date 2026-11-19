import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { Widget } from "@paneloom/catalog";
import { LineChart as DsLineChart } from "@paneloom/design-system";
import type { RunResult } from "../types.js";
import { labelsFor, lineModel } from "./line-model.js";
import { ChartTableView } from "./widgets.js";
import { useDrawOnce } from "./motion.js";

type Line = Extract<Widget, { component: "LineChart" }>;

/** Used while the body's size is unknown (no ResizeObserver): the 6x4 body of the design. */
const DEFAULT_SIZE = { width: 568, height: 252 };

/**
 * The design-system line chart. The body is measured (the chart draws at explicit pixels); the legend, the end labels or neither, and
 * how many series are drawn, follow from the size and the number of series. `table` is the view state of the header's "Show as table" button (the frame owns it); `onTable` sets it ("Show as chart").
 */
export function LineChart({ widget, result, table = false, onTable = () => undefined, drawn, threshold }: { widget: Line; result: RunResult; table?: boolean; onTable?: (table: boolean) => void; /** The frame's flag that the first draw has played. */ drawn?: MutableRefObject<boolean>; /** The threshold of the alert form that is open ("Alert: above 24"). */ threshold?: { value: number; label: string; bad: "above" | "below" } | undefined }) {
  const own = useRef(false);
  const draw = useDrawOnce(drawn ?? own, !table);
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
        <ChartTableView widget={widget} result={result} onTable={onTable} />
      ) : (
        <div className="line-chart__box" ref={ref}>
          <div className="line-chart__fill">
          {size && size.width > 0 && size.height > 0 && (() => {
            const { size: kind, labels, shown } = labelsFor(size.width, size.height, m.total, widget.layout.h);
            const hidden = m.total - shown;
            return (
              <DsLineChart
                width={size.width}
                height={size.height}
                draw={draw}
                size={kind}
                labels={labels}
                series={m.series.slice(0, shown)}
                xLabels={m.xLabels}
                {...(m.xYears && { xYears: m.xYears })}
                titles={m.titles}
                formatY={m.formatY}
                partial={m.partial}
                {...(threshold && { threshold: { value: threshold.value, label: threshold.label, bad: threshold.bad } })}
                ariaLabel={`${title}: ${m.xLabels.length} points`}
                {...(hidden > 0 && { note: { summary: `Showing ${shown} of ${m.total} series` } })}
              />
            );
          })()}
          </div>
        </div>
      )}
    </div>
  );
}
