import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, CloseIcon, FINDING_CHIPS_MAX, PencilIcon, SettingsRow, TrashIcon, groupedCount, hasInvisibleDifference, spellingText } from "@paneloom/design-system";
import { nameError } from "../chat/findings.js";
import { nameTakenMessage } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import type { ValueRuleView } from "../types.js";
import { TextInput } from "../ui/index.js";

const NOT_SAVED = "The change was not saved. Try again.";
const SAME_NAME = "Same name as another rule. Their rows are counted together.";

/** The spellings of a rule: each with its rows, an invisible difference in quotes and the monospace style (at most 5, then "and k more"). */
function Spellings({ values }: { values: ValueRuleView["values"] }) {
  const shown = values.slice(0, FINDING_CHIPS_MAX);
  return (
    <>
      {shown.map((v, i) => (
        <span key={v.value}>
          {i > 0 && ", "}
          <span className={hasInvisibleDifference(v.value) ? "pl-t-code" : undefined}>{spellingText(v.value)}</span> {groupedCount(v.rows)}
        </span>
      ))}
      {values.length > shown.length && `, and ${values.length - shown.length} more`}
    </>
  );
}

/**
 * The "Value rules" list of a source page (`source-screens`): the rules by column, each with its spellings; an editor or an admin renames or removes one.
 * A Paneloom setting: no call writes to the source. `focus`: the column a Choices row of a widget points at (scrolled to; with `edit`, its first rule's name field is open).
 */
export function ValueRules({ sourceId, csv, focus }: { sourceId: string; csv: boolean; focus?: { table: string; column: string; edit?: true } | undefined }) {
  const { api, me } = useEnv();
  const canEdit = me !== undefined && me.role !== "viewer";
  const [load, , set] = useLoad((s) => api.valueRules(sourceId, s), [sourceId]);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<{ id: string; value: string; taken?: string }>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string>();
  const opened = useRef(false);
  const target = useRef<HTMLElement>(null);
  const rules = load.state === "ok" ? load.data.rules.filter((r) => !gone.has(r.id)) : [];

  const columns = new Map<string, { table: string; column: string; rules: ValueRuleView[] }>();
  for (const r of rules) {
    const k = `${r.table}\0${r.column}`;
    columns.set(k, columns.get(k) ?? { table: r.table, column: r.column, rules: [] });
    columns.get(k)!.rules.push(r);
  }

  // a Choices row's "Show" and "Change": scrolled to the column, and "Change" opens the first rule's name field
  const focusKey = focus ? `${focus.table}\0${focus.column}` : undefined;
  useEffect(() => {
    if (opened.current || load.state !== "ok" || !focusKey) return;
    const first = columns.get(focusKey)?.rules[0];
    if (!first) return;
    opened.current = true;
    target.current?.scrollIntoView?.({ block: "start" });
    if (focus?.edit && canEdit && first.active) setEditing({ id: first.id, value: first.name });
  }, [load.state, focusKey]);

  if (rules.length === 0) return null;

  async function remove(r: ValueRuleView) {
    setGone((s) => new Set(s).add(r.id));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== r.id)));
    try {
      await api.removeValueRule(sourceId, r.id);
    } catch {
      setGone((s) => {
        const n = new Set(s);
        n.delete(r.id);
        return n;
      });
      setErrors((e) => ({ ...e, [r.id]: NOT_SAVED }));
    }
  }

  async function save(r: ValueRuleView, name: string) {
    setBusy(r.id);
    try {
      const next = await api.renameValueRule(sourceId, r.id, name);
      if (load.state === "ok") set({ rules: load.data.rules.map((x) => (x.id === r.id ? { ...x, name: next.name } : x)) });
      setEditing(undefined);
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== r.id)));
    } catch (e) {
      const taken = nameTakenMessage(e);
      // the field stays open with the server's line until the text changes
      if (taken) setEditing((x) => (x?.id === r.id && x.value.trim() === name ? { ...x, taken } : x));
      setErrors((all) => (taken ? Object.fromEntries(Object.entries(all).filter(([k]) => k !== r.id)) : { ...all, [r.id]: NOT_SAVED }));
    }
    setBusy(undefined);
  }

  function row(r: ValueRuleView): ReactNode {
    const open = editing?.id === r.id ? editing : undefined;
    const error = errors[r.id];
    const missing = csv ? "column not in the file" : "column not in the source";
    const shared = r.active && rules.some((x) => x.id !== r.id && x.active && x.table === r.table && x.column === r.column && x.name === r.name);
    return (
      <div key={r.id} className="value-rule" data-inactive={r.active ? undefined : "true"}>
        <SettingsRow
          control="segmented"
          label={r.name}
          {...(error ? { error } : { help: <><Spellings values={r.values} />{!r.active && <> · {missing}</>}{shared && <> · {SAME_NAME}</>}</> })}
        >
          {open ? (
            <div className="value-rule__edit">
              <TextInput
                label="Name shown on charts"
                value={open.value}
                maxLength={100}
                autoFocus
                error={nameError(open.value) ?? open.taken}
                onChange={(e) => setEditing({ id: r.id, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setEditing(undefined);
                  else if (e.key === "Enter" && !nameError(open.value) && busy === undefined) void save(r, open.value.trim());
                }}
              />
              <div className="value-rule__actions">
                <Button variant="ghost" size="s" icon={<CloseIcon />} onClick={() => setEditing(undefined)}>
                  Cancel
                </Button>
                <Button size="s" disabled={!!nameError(open.value) || busy !== undefined} onClick={() => void save(r, open.value.trim())}>
                  Save
                </Button>
              </div>
            </div>
          ) : (
            canEdit && (
              <div className="value-rule__actions">
                {r.active && (
                  <Button variant="ghost" size="s" icon={<PencilIcon />} aria-label={`Edit name: ${r.name}`} onClick={() => setEditing({ id: r.id, value: r.name })}>
                    Edit name
                  </Button>
                )}
                <Button variant="ghost" size="s" icon={<TrashIcon />} aria-label={`Remove: ${r.name}`} onClick={() => void remove(r)}>
                  Remove
                </Button>
              </div>
            )
          )}
        </SettingsRow>
      </div>
    );
  }

  return (
    <section aria-labelledby="value-rules">
      <h2 id="value-rules">Value rules</h2>
      {[...columns.entries()].map(([k, c]) => (
        <div key={k} ref={k === focusKey ? (target as React.RefObject<HTMLDivElement>) : undefined} className="value-rules__column">
          <h3 className="pl-t-body-strong">{csv ? c.column : `${c.table}.${c.column}`}</h3>
          {c.rules.map(row)}
        </div>
      ))}
    </section>
  );
}
