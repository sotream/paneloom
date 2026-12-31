import { count } from "../replace-model.js";
import type { ReplaceDashboard } from "../types.js";
import { Notice } from "../ui/index.js";

/** What a finished replacement leaves on the Sources page: `ok` (nothing broke) or the widgets that stopped working, by dashboard. The warning is kept above the screen, the success one by the screen. */
export type ReplaceResult = { sourceId?: string } & ({ kind: "ok"; text: string } | { kind: "broken"; widgets: number; dashboards: ReplaceDashboard[] });

export const replacedText = (name: string, rows: number, columns: number) => `Replaced the file of ${name}. ${count(rows, "row")}, ${count(columns, "column")}.`;

/**
 * The Notice of "The result of a replacement stays on the Sources page": a `role="status"` message with no close button. A warning names each dashboard with a link
 * that opens it at its first broken widget; the lines scroll past 240 px. It holds no file name and no column name.
 */
export function ReplaceNotice({ result }: { result: ReplaceResult }) {
  if (result.kind === "ok") {
    return (
      <div className="replace-result">
        <Notice tone="success" role="status">
          {result.text}
        </Notice>
      </div>
    );
  }
  return (
    <div className="replace-result">
      <Notice tone="warning" role="status" title={`File replaced. ${count(result.widgets, "widget")} stopped working`}>
        <p>Open a dashboard to fix them:</p>
        <ul className="replace-result__lines" tabIndex={0} aria-label="Dashboards with widgets to fix">
          {result.dashboards.map((d) => (
            <li key={d.id}>
              <a href={`#/dashboards/${encodeURIComponent(d.id)}?widget=${encodeURIComponent(d.widgets[0]?.id ?? "")}`}>{d.title}</a>
              {`: ${d.widgets.map((w) => w.title).join(", ")}`}
            </li>
          ))}
        </ul>
      </Notice>
    </div>
  );
}
