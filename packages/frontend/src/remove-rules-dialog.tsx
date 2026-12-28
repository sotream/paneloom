import { useRef, useState } from "react";
import { spellingText } from "@paneloom/design-system";
import { ApiError } from "./api.js";
import { useEnv } from "./env.js";
import { useLoad } from "./hooks.js";
import type { ValueRuleView } from "./types.js";
import { ConfirmDelete } from "./ui/index.js";

export const NOT_SAVED = "The change was not saved. Try again.";
const SHOWN = 5;

/** `“a” and “b”`, `“a”, “b” and “c”`, or the first five and "and N more". */
function quoted(values: readonly string[]): string {
  const names = values.slice(0, SHOWN).map((v) => `“${v}”`);
  if (values.length > SHOWN) return `${names.join(", ")} and ${values.length - SHOWN} more`;
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** What the removal of these rules of one column does, in the words of `source-screens` "What the removal dialog says". */
export function removalText(rules: readonly ValueRuleView[], dashboards: number, csv: boolean): string {
  const stays = csv ? "Your file stays as it is." : "Your database stays as it is.";
  const one = rules.length === 1 ? rules[0]! : undefined;
  if (one && !one.active) return stays;
  const values = one?.values.map((v) => v.value) ?? [];
  const first =
    values.length === 0 ? "They will show as separate values again."
    : values.length === 1 ? `“${spellingText(values[0]!)}” will show again as stored.`
    : `${quoted(values)} will show as separate values again.`;
  const changes = dashboards > 0 ? ` The numbers will change in ${dashboards} ${dashboards === 1 ? "dashboard" : "dashboards"}.` : "";
  return `${first}${changes} ${stays}`;
}

/**
 * The confirm dialog of `Remove rule` and of a Choices `Undo` (all the rules of a column): nothing is sent until the danger button. A failure stays in the dialog.
 * `onClose(changed)`: `changed` when at least one rule was removed.
 */
export function RemoveRulesDialog({ sourceId, csv, rules, onClose, onFailed }: { sourceId: string; csv: boolean; rules: readonly ValueRuleView[]; onClose: (changed: boolean) => void; onFailed?: () => void }) {
  const { api } = useEnv();
  // as they were when it opened: a rule removed by this dialog does not leave its title
  const [asked] = useState(rules);
  // the count is read again: a dashboard may have changed since the list was
  const [now] = useLoad((s) => api.valueRules(sourceId, s), [sourceId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const removed = useRef(new Set<string>());
  const first = asked[0]!;
  const dashboards = (now.state === "ok" ? now.data.rules.find((r) => r.id === first.id)?.dashboards : undefined) ?? first.dashboards;

  async function confirm() {
    setBusy(true);
    setError(undefined);
    try {
      for (const r of asked) {
        if (removed.current.has(r.id)) continue;
        await api.removeValueRule(sourceId, r.id).catch((e: unknown) => {
          // already gone is what was asked for
          if (!(e instanceof ApiError && e.status === 404)) throw e;
        });
        removed.current.add(r.id);
      }
      onClose(true);
    } catch {
      setError(NOT_SAVED);
      setBusy(false);
      onFailed?.();
    }
  }

  return (
    <ConfirmDelete
      title={asked.length === 1 ? `Remove the rule “${first.name}”?` : `Separate all ${asked.length} groups in “${first.column}”?`}
      text={removalText(asked, dashboards, csv)}
      confirm={asked.length === 1 ? "Remove rule" : "Separate"}
      busy={busy}
      {...(error && { error })}
      onConfirm={() => void confirm()}
      onCancel={() => onClose(removed.current.size > 0)}
    />
  );
}
