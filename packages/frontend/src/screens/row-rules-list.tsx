import { useState } from "react";
import { rowsPhrase } from "@paneloom/catalog/describe-query";
import { Button as DsButton } from "@paneloom/design-system";
import { Button } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { dateLabel, serverTokenName } from "../messages.js";
import type { RowRuleView } from "../types.js";
import { Dialog, DialogBody, DialogFooter, Notice, Table } from "../ui/index.js";

const changes = (r: RowRuleView, csv: boolean) =>
  `${r.dashboards > 0 ? `The numbers will change in ${r.dashboards} ${r.dashboards === 1 ? "dashboard" : "dashboards"}. ` : ""}Your ${csv ? "file" : "database"} stays as it is.`;

/** The title of the confirmation: with no number when the count is unknown or 0. */
function includeTitle(r: RowRuleView): string {
  // a hidden column: its number of nines is not sent
  if (r.test === "nines" && r.value === null) return "Include these rows again?";
  const phrase = rowsPhrase(r.table, r.column, r.test, r.value, r.rows ?? 0);
  return `Include ${r.rows ? phrase : phrase.replace(/^0 /, "")} again?`;
}

/** The "Excluded rows" list of a source page (`source-screens`): one row per exclusion; an editor or an admin includes the rows again, after a confirmation. */
export function RowRules({ sourceId, csv }: { sourceId: string; csv: boolean }) {
  const { api, me } = useEnv();
  const canEdit = me !== undefined && me.role !== "viewer";
  const [load] = useLoad((s) => api.rowRules(sourceId, s), [sourceId]);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<RowRuleView>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const rules = load.state === "ok" ? load.data.rules.filter((r) => !gone.has(r.id)) : [];
  if (rules.length === 0) return null;

  const close = () => {
    setAsking(undefined);
    setFailed(false);
  };
  async function include(r: RowRuleView) {
    setBusy(true);
    try {
      await api.removeRowRule(sourceId, r.id).catch((e: unknown) => {
        // already gone is what was asked for
        if (!(e instanceof ApiError && e.status === 404)) throw e;
      });
      setGone((s) => new Set(s).add(r.id));
      close();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="excluded-rows" className="row-rules">
      <h2 id="excluded-rows" className="pl-t-heading">Excluded rows</h2>
      <p className="section-description pl-t-body">Dashboards on this source calculate without these rows. The rows stay in the {csv ? "file" : "source"}.</p>
      <Table
        widths={[190, 180, 80, 180, ...(canEdit ? [140] : [])]}
        head={["Column", "Excluded", "Rows", "Excluded by", ...(canEdit ? [<span className="sr-only">Actions</span>] : [])]}
        body={rules.map((r) => (
          <tr key={r.id} className="row-rule" data-inactive={r.active ? undefined : "true"}>
            <td className="pl-t-body-strong">{csv ? r.column : `${r.table}.${r.column}`}</td>
            <td>{r.test === "after_today" ? "Dated after today" : r.value === null ? "" : `Value of ${r.value.toLocaleString("en-US")}`}</td>
            <td className="row-rule__rows pl-t-label">{r.rows?.toLocaleString("en-US")}</td>
            <td className="row-rule__by">{[r.actor && serverTokenName(r.actor.label), dateLabel(Date.parse(r.createdAt), Date.now())].filter(Boolean).join(" · ")}</td>
            {canEdit && (
              <td className="row-rule__action">
                <DsButton variant="ghost" size="s" onClick={() => setAsking(r)}>Include again</DsButton>
              </td>
            )}
          </tr>
        ))}
      />
      {asking && (
        <Dialog type="confirm" title={includeTitle(asking)} onClose={close}>
          <DialogBody>
            <p>{changes(asking, csv)}</p>
            {failed && <Notice tone="error">The change was not saved. Try again.</Notice>}
          </DialogBody>
          <DialogFooter>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={() => void include(asking)}>Include again</Button>
          </DialogFooter>
        </Dialog>
      )}
    </section>
  );
}
