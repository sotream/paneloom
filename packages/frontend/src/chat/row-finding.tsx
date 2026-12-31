/** A finding about unusual rows (`leave-out-chat`): the words of its card and the `Show rows` dialog. */
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { rowsPhrase } from "@paneloom/catalog/describe-query";
import { Skeleton } from "@paneloom/design-system";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import type { ChatMessageView, RowFindingDetailView } from "../types.js";
import { Dialog, DialogBody, DialogFooter, Notice } from "../ui/index.js";

const count = (n: number) => n.toLocaleString("en-US");
const NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?$/;

export const rowCardTitle = (d: RowFindingDetailView) => (d.test === "after_today" ? "After today" : count(d.value!));

export function rowCardText(d: RowFindingDetailView, csv: boolean): string {
  const one = d.count === 1;
  const raise = d.test === "nines" ? `${one ? "It raises" : "They raise"} the ${d.agg === "sum" ? "total" : "averages"}. ` : "";
  const others = d.others ? ` and ${d.others} ${d.others === 1 ? "other" : "others"}` : "";
  return `${raise}Excluding ${one ? "it" : "them"} changes the numbers in this dashboard${others}. The ${one ? "row stays" : "rows stay"} in your ${csv ? "file" : "database"}, so you can include ${one ? "it" : "them"} again.`;
}

/** The rows of a finding as stored: the finding's column first and marked, it stays when the table scrolls sideways. `actions`: `Keep` and `Exclude`; Close, Esc and the scrim change nothing. */
export function FindingRowsDialog({ dashboardId, message, csv, actions, onClose }: { dashboardId: string; message: ChatMessageView; csv: boolean; actions: ReactNode; onClose: () => void }) {
  const { api } = useEnv();
  const d = message.detail as unknown as RowFindingDetailView;
  const [load] = useLoad((s) => api.findingRows(dashboardId, message.id, s), [dashboardId, message.id]);
  const total = load.state === "ok" ? load.data.total : d.count;
  // ponytail: told by the values (a database sends big integers and decimals as text), not by the column's type; a text column of plain digits is right-aligned too
  const numeric = load.state === "ok" ? load.data.columns.map((_, k) => { const v = load.data.rows.map((r) => r[k]).filter((x) => x !== null); return v.length > 0 && v.every((x) => typeof x === "number" || (typeof x === "string" && NUMBER.test(x))); }) : [];
  const yesNo = csv && load.state === "ok" && load.data.rows.some((r) => r.some((v) => typeof v === "boolean"));
  const note = load.state === "ok" && (
    <span className="finding-rows__note pl-t-label">
      {total > load.data.rows.length ? `First ${load.data.rows.length} of ${count(total)} rows.` : total === 1 ? "1 row." : `All ${count(total)} rows.`} Values as in the {csv ? "file" : "database"}{yesNo ? "; yes/no values are shown as true/false" : ""}.
    </span>
  );
  // on the body: the chat panel makes a stacking context of its own, and the widgets would paint over the dialog
  return createPortal(
    <Dialog type="rows" title={rowsPhrase(d.table, d.column, d.test, d.value, total)} onClose={onClose}>
      <DialogBody>
        {load.state === "loading" && <Skeleton />}
        {load.state === "error" && <Notice tone="error">The rows could not be read.</Notice>}
        {load.state === "ok" && (
          <>
            <div className="finding-rows pl-table-frame pl-table-frame--wide" role="region" tabIndex={0} aria-label="Rows">
              <table>
                <thead>
                  <tr>{load.data.columns.map((c, i) => <th key={c} scope="col" data-num={numeric[i] ? "true" : undefined}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {load.data.rows.map((r, i) => (
                    <tr key={i}>{r.map((v, k) => <td key={k} data-num={numeric[k] ? "true" : undefined} className={k === 0 ? "pl-t-body-strong" : undefined}>{v === null ? <span className="finding-rows__none">{"\u2014"}</span> : String(v)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </DialogBody>
      {(note || actions) && <DialogFooter start={note}>{actions && <div className="pl-dialog__actions">{actions}</div>}</DialogFooter>}
    </Dialog>,
    document.body,
  );
}
