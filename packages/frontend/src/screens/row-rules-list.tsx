import { useState } from "react";
import { rowsPhrase } from "@paneloom/catalog/describe-query";
import { Button } from "@paneloom/design-system";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { serverTokenName } from "../messages.js";
import type { RowRuleView } from "../types.js";
import { Dialog, DialogBody, DialogFooter, Notice, Table } from "../ui/index.js";

const changes = (r: RowRuleView, csv: boolean) =>
  `${r.dashboards > 0 ? `The numbers will change in ${r.dashboards} ${r.dashboards === 1 ? "dashboard" : "dashboards"}. ` : ""}Your ${csv ? "file" : "database"} stays as it is.`;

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
      await api.removeRowRule(sourceId, r.id);
      setGone((s) => new Set(s).add(r.id));
      close();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="excluded-rows">
      <h2 id="excluded-rows">Excluded rows</h2>
      <Table
        head={["Column", "Excluded", "Rows", "Excluded by", ...(canEdit ? [<span className="sr-only">Actions</span>] : [])]}
        body={rules.map((r) => (
          <tr key={r.id} className="row-rule" data-inactive={r.active ? undefined : "true"}>
            <td>{csv ? r.column : `${r.table}.${r.column}`}</td>
            <td>{r.test === "after_today" ? "Dated after today" : r.value?.toLocaleString("en-US")}</td>
            <td>{r.rows.toLocaleString("en-US")}</td>
            <td>{r.actor && serverTokenName(r.actor.label)}</td>
            {canEdit && (
              <td>
                <Button variant="secondary" size="s" onClick={() => setAsking(r)}>Include again</Button>
              </td>
            )}
          </tr>
        ))}
      />
      {asking && (
        <Dialog type="confirm" title={`Include ${rowsPhrase(asking.table, asking.column, asking.test, asking.value, asking.rows)} again?`} onClose={close}>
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
