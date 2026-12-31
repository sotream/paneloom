import { useState } from "react";
import { Button, Dialog, DialogBody, DialogFooter, FilterOption, SearchField, ValueCard, groupedCount, spellingText } from "@paneloom/design-system";
import { ApiError, nameTakenMessage } from "../api.js";
import { nameError } from "../chat/findings.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { NOT_SAVED } from "../remove-rules-dialog.js";
import type { MergeOption, ValueRuleView } from "../types.js";
import { TextInput } from "../ui/index.js";

const rowsOf = (values: ValueRuleView["values"]): number => values.reduce((n, v) => n + v.rows, 0);
const keyOf = (o: MergeOption): string => o.ruleId ?? `value:${o.value}`;
const loose = (s: string): string => s.trim().replace(/\s+/g, " ").toLowerCase();

/** The option a refused name belongs to: the exact name or spelling first, then ignoring case and spaces. */
function holding(options: readonly MergeOption[], name: string): MergeOption | undefined {
  const has = (o: MergeOption, f: (s: string) => string) => [o.name, ...o.values.map((v) => v.value)].some((s) => f(s) === f(name));
  return options.find((o) => has(o, (s) => s)) ?? options.find((o) => has(o, loose));
}

/** The effect line of a merge (`source-screens`). */
export function mergeEffect(rows: number, dashboards: number, csv: boolean): string {
  const changes = dashboards > 0 ? ` The numbers will change in ${dashboards} ${dashboards === 1 ? "dashboard" : "dashboards"}.` : "";
  return `${groupedCount(rows)} rows will count as one value.${changes} Your ${csv ? "file" : "database"} stays as it is.`;
}

/**
 * "Merge with…" of a value rule: pick values of the column, then see what will be counted together. Nothing is sent before `Merge`.
 * `taken`: a refused name, which opens step 2 with the value that holds it.
 */
export function MergeValuesDialog({ sourceId, csv, rule, taken, onClose, onMerged }: { sourceId: string; csv: boolean; rule: ValueRuleView; taken?: string | undefined; onClose: () => void; onMerged: () => void }) {
  const { api } = useEnv();
  const [load] = useLoad((s) => api.mergeOptions(sourceId, rule.id, s), [sourceId, rule.id]);
  const [picked, setPicked] = useState<ReadonlySet<string>>();
  const [chosen, setStep] = useState<1 | 2>();
  const [query, setQuery] = useState("");
  const [typed, setTyped] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ name?: string; other?: string }>({});

  const options = load.state === "ok" ? load.data.options : [];
  const refused = taken === undefined ? undefined : holding(options, taken);
  const keys = picked ?? new Set(refused ? [keyOf(refused)] : []);
  const step = chosen ?? (refused ? 2 : 1);
  const picks = options.filter((o) => keys.has(keyOf(o)));
  // the rule itself first in the title; the list is largest first
  const all = [{ name: rule.name, values: rule.values }, ...picks].sort((a, b) => rowsOf(b.values) - rowsOf(a.values));
  const name = typed ?? all[0]!.name;
  const title = step === 1 ? `Merge “${rule.name}” with…` : picks.length === 1 ? `Merge “${rule.name}” and “${picks[0]!.name}”?` : `Merge ${picks.length + 1} values?`;
  const shown = options.filter((o) => !query.trim() || [o.name, ...o.values.map((v) => v.value)].some((s) => loose(s).includes(loose(query))));

  // a refused name opens at step 2: nothing is shown until its value is known, or step 1 would flash first
  if (taken !== undefined && load.state === "loading") return null;

  async function merge() {
    setBusy(true);
    setError({});
    try {
      await api.mergeValueRule(sourceId, rule.id, { with: picks.map((o) => (o.ruleId ? { ruleId: o.ruleId } : { value: o.value! })), name: name.trim() });
      onMerged();
    } catch (e) {
      const line = nameTakenMessage(e);
      setError(line ? { name: line } : { other: NOT_SAVED });
      setBusy(false);
    }
  }

  return (
    <Dialog type="webhook" title={title} onClose={onClose} dirty={keys.size > 0}>
      {step === 1 ? (
        <>
          <SearchField value={query} onChange={setQuery} placeholder={`Search values in “${rule.column}”`} autoFocus={chosen === 1} />
          <DialogBody>
            {/* marks the dialog for its place in the window (ui.css) */}
            <span className="merge-values" hidden />
            {load.state === "loading" && <p role="status">Loading values…</p>}
            {load.state === "error" && <p role="alert">{load.error instanceof ApiError && typeof load.error.body?.["message"] === "string" ? load.error.body["message"] : "The values could not be read."}</p>}
            {load.state === "ok" && shown.length === 0 && <p>{query.trim() ? `No values match “${query.trim()}”.` : "No values found."}</p>}
            {shown.length > 0 && (
              <div role="group" aria-label="Values" className="merge-values__options">
                {shown.map((o) => (
                  <FilterOption
                    key={keyOf(o)}
                    label={spellingText(o.name)}
                    checked={keys.has(keyOf(o))}
                    count={rowsOf(o.values)}
                    showCount
                    unit={rowsOf(o.values) === 1 ? "row" : "rows"}
                    tabIndex={0}
                    onToggle={() => {
                      const next = new Set(keys);
                      if (!next.delete(keyOf(o))) next.add(keyOf(o));
                      setPicked(next);
                      setStep(chosen ?? 1);
                    }}
                  />
                ))}
              </div>
            )}
          </DialogBody>
          <DialogFooter start={<span role="status" className="merge-values__selected pl-t-label">{keys.size} selected</span>}>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={picks.length === 0} onClick={() => setStep(2)}>
              Continue
            </Button>
          </DialogFooter>
        </>
      ) : (
        <>
          <DialogBody>
            <span className="merge-values" hidden />
            <ul className="merge-values__list">
              {all.map((v) => (
                <li key={v.name + v.values[0]?.value}>
                  <ValueCard name={spellingText(v.name)} rows={`${groupedCount(rowsOf(v.values))} ${rowsOf(v.values) === 1 ? "row" : "rows"}`} spellings={v.values} />
                </li>
              ))}
            </ul>
          </DialogBody>
          <TextInput
            label="Name shown on charts"
            value={name}
            maxLength={100}
            autoFocus={chosen === 2}
            error={nameError(name) ?? error.name ?? ""}
            onChange={(e) => {
              setTyped(e.target.value);
              setError({});
            }}
          />
          <p>{mergeEffect(all.reduce((n, v) => n + rowsOf(v.values), 0), load.state === "ok" ? load.data.dashboards : 0, csv)}</p>
          {error.other && <p className="value-rule__error" role="alert">{error.other}</p>}
          <DialogFooter
            start={
              <Button
                variant="ghost"
                onClick={() => {
                  setPicked(keys);
                  setStep(1);
                }}
              >
                Back
              </Button>
            }
          >
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={busy || !!nameError(name)} onClick={() => void merge()}>
              Merge
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  );
}
