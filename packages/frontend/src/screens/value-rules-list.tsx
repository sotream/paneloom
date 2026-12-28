import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, CloseIcon, PencilIcon, TrashIcon, UndoIcon, groupedCount, hasInvisibleDifference, pageColumnWidths, spellingText } from "@paneloom/design-system";
import { nameError } from "../chat/findings.js";
import { nameTakenMessage } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import type { ValueRuleView } from "../types.js";
import { Menu, MenuDivider, MenuItem, Table, TextInput } from "../ui/index.js";
import { MergeValuesDialog } from "./merge-values-dialog.js";
import { NOT_SAVED, RemoveRulesDialog } from "../remove-rules-dialog.js";

const SAME_NAME = "Same name as another rule. Their rows are counted together.";

/** Every spelling of a rule with its rows, " · " between them; an invisible difference in quotes and the monospace style. */
export function Spellings({ values }: { values: ValueRuleView["values"] }) {
  return (
    <>
      {values.map((v, i) => (
        <span key={v.value}>
          {i > 0 && " · "}
          <span className={hasInvisibleDifference(v.value) ? "pl-t-code" : undefined}>{spellingText(v.value)}</span> {groupedCount(v.rows)}
        </span>
      ))}
    </>
  );
}

/** "Edit name" and the ⋯ button side by side, or "Save" and "Cancel", with the cell's padding; wider with "Undo merge". */
const ACTIONS_COLUMN = 200;
const UNDO_ACTIONS_COLUMN = 320;

/**
 * The "Value rules" list of a source page (`source-screens`): the rules by column, each with its spellings; an editor or an admin renames or removes one.
 * A Paneloom setting: no call writes to the source. `focus`: the column a Choices row of a widget points at (scrolled to; with `edit`, its first rule's name field is open).
 */
export function ValueRules({ sourceId, csv, focus }: { sourceId: string; csv: boolean; focus?: { table: string; column: string; edit?: true } | undefined }) {
  const { api, me } = useEnv();
  const canEdit = me !== undefined && me.role !== "viewer";
  const [load, , set] = useLoad((s) => api.valueRules(sourceId, s), [sourceId]);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [removing, setRemoving] = useState<ValueRuleView>();
  const [merging, setMerging] = useState<{ rule: ValueRuleView; taken?: string }>();
  const [editing, setEditing] = useState<{ id: string; value: string; taken?: string }>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string>();
  const opened = useRef(false);
  const target = useRef<HTMLDivElement>(null);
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

  // the list is read again in place: a reload would show nothing for a moment
  async function refresh() {
    set(await api.valueRules(sourceId));
  }

  async function undo(r: ValueRuleView) {
    setBusy(r.id);
    try {
      await api.unmergeValueRule(sourceId, r.id);
      await refresh();
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== r.id)));
    } catch {
      setErrors((e) => ({ ...e, [r.id]: NOT_SAVED }));
    }
    setBusy(undefined);
  }

  const lines = (r: ValueRuleView) => (r.canUndo && r.merged ? r.merged.map((m) => m.values) : [r.values]);

  const widths = pageColumnWidths([
    // the label of the name field, so the column does not widen when it opens
    { header: "Name", lines: ["Name shown on charts", ...rules.map((r) => r.name)] },
    { header: "Spellings", lines: rules.flatMap((r) => lines(r).map((values, i) => (i > 0 ? "Merged with " : "") + values.map((v) => `${spellingText(v.value)} ${groupedCount(v.rows)}`).join(" · "))) },
    { header: "Actions", lines: [] },
  ]);
  widths[2] = rules.some((r) => r.canUndo) ? UNDO_ACTIONS_COLUMN : ACTIONS_COLUMN;

  function row(r: ValueRuleView): ReactNode {
    const open = editing?.id === r.id ? editing : undefined;
    const error = errors[r.id];
    const missing = csv ? "column not in the file" : "column not in the source";
    const shared = r.active && rules.some((x) => x.id !== r.id && x.active && x.table === r.table && x.column === r.column && x.name === r.name);
    return (
      <tr key={r.id} className="value-rule" data-inactive={r.active ? undefined : "true"}>
        <td>
          {open ? (
            <TextInput
              label="Name shown on charts"
              value={open.value}
              maxLength={100}
              autoFocus
              error={nameError(open.value) ?? ""}
              onChange={(e) => setEditing({ id: r.id, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditing(undefined);
                else if (e.key === "Enter" && !nameError(open.value) && busy === undefined) void save(r, open.value.trim());
              }}
            />
          ) : (
            <span className="value-rule__name">{r.name}</span>
          )}
          {open?.taken && !nameError(open.value) && (
            <p className="value-rule__error" role="alert">
              “{open.value.trim()}” is already a value here. Choose another name, or{" "}
              <button type="button" className="value-rule__link" onClick={() => setMerging({ rule: r, taken: open.value.trim() })}>
                merge them
              </button>
              .
            </p>
          )}
          {shared && <p className="help">{SAME_NAME}</p>}
          {error && <p className="value-rule__error" role="alert">{error}</p>}
        </td>
        <td>
          {lines(r).map((values, i) =>
            i === 0 ? (
              <Spellings key={i} values={values} />
            ) : (
              <div key={i}>
                Merged with <Spellings values={values} />
              </div>
            ),
          )}
          {!r.active && <> · {missing}</>}
        </td>
        <td>
          {canEdit && (
            <div className="value-rule__actions">
              {open ? (
                <>
                  <Button variant="ghost" size="s" icon={<CloseIcon />} onClick={() => setEditing(undefined)}>
                    Cancel
                  </Button>
                  <Button size="s" disabled={!!nameError(open.value) || busy !== undefined} onClick={() => void save(r, open.value.trim())}>
                    Save
                  </Button>
                </>
              ) : (
                <>
                  {r.canUndo && (
                    <Button variant="ghost" size="s" icon={<UndoIcon />} disabled={busy !== undefined} aria-label={`Undo merge: ${r.name}`} onClick={() => void undo(r)}>
                      Undo merge
                    </Button>
                  )}
                  {r.active && (
                    <Button variant="ghost" size="s" icon={<PencilIcon />} aria-label={`Edit name: ${r.name}`} onClick={() => setEditing({ id: r.id, value: r.name })}>
                      Edit name
                    </Button>
                  )}
                  <Menu label={`Actions for ${r.name}`}>
                    {r.active && <MenuItem onSelect={() => setMerging({ rule: r })}>Merge with…</MenuItem>}
                    {r.active && <MenuDivider />}
                    <MenuItem tone="danger" leadingIcon={<TrashIcon />} onSelect={() => setRemoving(r)}>
                      Remove rule
                    </MenuItem>
                  </Menu>
                </>
              )}
            </div>
          )}
        </td>
      </tr>
    );
  }

  return (
    <section aria-labelledby="value-rules" className="value-rules">
      <h2 id="value-rules">Value rules</h2>
      {[...columns.entries()].map(([k, c]) => {
        const title = csv ? c.column : `${c.table}.${c.column}`;
        return (
          <div key={k} ref={k === focusKey ? target : undefined} className="value-rules__column">
            <h3 className="pl-t-body-strong">{title}</h3>
            <Table caption={`Value rules of ${title}`} head={["Name", "Spellings", <span key="a" className="sr-only">Actions</span>]} widths={widths} body={c.rules.map(row)} />
          </div>
        );
      })}
      {merging && (
        <MergeValuesDialog
          sourceId={sourceId}
          csv={csv}
          rule={merging.rule}
          taken={merging.taken}
          onClose={() => setMerging(undefined)}
          onMerged={() => {
            setMerging(undefined);
            setEditing(undefined);
            void refresh().catch(() => setErrors((e) => ({ ...e, [merging.rule.id]: NOT_SAVED })));
          }}
        />
      )}
      {removing && (
        <RemoveRulesDialog
          sourceId={sourceId}
          csv={csv}
          rules={[removing]}
          onFailed={() => setErrors((e) => ({ ...e, [removing.id]: NOT_SAVED }))}
          onClose={(changed) => {
            if (changed) {
              setGone((s) => new Set(s).add(removing.id));
              setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== removing.id)));
            }
            setRemoving(undefined);
          }}
        />
      )}
    </section>
  );
}
