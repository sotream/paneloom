import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button, TextField, TrashIcon, groupedCount, hasInvisibleDifference, spellingText } from "@paneloom/design-system";
import { nameError } from "../chat/findings.js";
import { nameTakenMessage } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import type { ValueRuleView } from "../types.js";
import { Menu, MenuDivider, MenuItem, Table } from "../ui/index.js";
import { MergeValuesDialog } from "./merge-values-dialog.js";
import { NOT_SAVED, RemoveRulesDialog } from "../remove-rules-dialog.js";

const SAME_NAME = "Same name as another rule. Their rows are counted together.";

/** Every spelling of a rule with its rows, " · " between them; an invisible difference in quotes and the monospace style. */
export function Spellings({ values }: { values: ValueRuleView["values"] }) {
  return (
    <>
      {values.map((v, i) => (
        <span key={v.value}>
          {i > 0 && <span className="value-rule__count pl-t-label"> · </span>}
          <span className={hasInvisibleDifference(v.value) ? "pl-t-code" : undefined}>{spellingText(v.value)}</span> <span className="value-rule__count pl-t-label">{groupedCount(v.rows)}</span>
        </span>
      ))}
    </>
  );
}

/** The line of a refused name, across the whole row under its cells; the row keeps room for it however it wraps. */
function Refusal({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const p = ref.current!;
    const row = p.closest("tr")!;
    // 6 under the field, the line, 8 to the border
    const pad = (value: string) => Array.from(row.cells, (td) => (td.style.paddingBottom = value));
    const set = () => pad(`calc(${p.offsetHeight}px + var(--space-2) + 6px)`);
    set();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(set);
    observer?.observe(p);
    return () => {
      observer?.disconnect();
      pad("");
    };
  });
  return (
    <p ref={ref} id={id} className="value-rule__message pl-t-label" role="alert">
      {children}
    </p>
  );
}

/** The designer's column widths (px): Name, Spellings, actions; the actions are wider with "Undo merge" and Spellings takes what is left. */
const TABLE_WIDTH = 700;
const NAME_COLUMN = 160;
const ACTIONS_COLUMN = 160;
const UNDO_ACTIONS_COLUMN = 224;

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
  const [refocus, setRefocus] = useState<string>();
  const [said, setSaid] = useState("");
  const section = useRef<HTMLElement>(null);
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

  // after an action whose button goes away, focus returns to the rule's row ("Edit name", else its first button)
  useEffect(() => {
    if (!refocus) return;
    const row = section.current?.querySelector(`tr[data-rule="${refocus}"]`);
    (row?.querySelector<HTMLElement>("[data-edit]") ?? row?.querySelector<HTMLElement>("button"))?.focus();
    setRefocus(undefined);
  }, [refocus]);

  if (rules.length === 0) return null;

  const cancel = (id: string) => {
    setEditing(undefined);
    setRefocus(id);
  };

  async function save(r: ValueRuleView, name: string) {
    setBusy(r.id);
    try {
      const next = await api.renameValueRule(sourceId, r.id, name);
      if (load.state === "ok") set({ rules: load.data.rules.map((x) => (x.id === r.id ? { ...x, name: next.name } : x)) });
      setEditing(undefined);
      setRefocus(r.id);
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== r.id)));
    } catch (e) {
      const taken = nameTakenMessage(e);
      // the disabled Save dropped focus: it goes to the field, which stays open
      section.current?.querySelector<HTMLInputElement>(`tr[data-rule="${r.id}"] input`)?.focus();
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
    setSaid("");
    try {
      await api.unmergeValueRule(sourceId, r.id);
      await refresh();
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== r.id)));
      setSaid("Merge undone.");
      setRefocus(r.id);
    } catch {
      setErrors((e) => ({ ...e, [r.id]: NOT_SAVED }));
    }
    setBusy(undefined);
  }

  const lines = (r: ValueRuleView) => (r.canUndo && r.merged ? r.merged.map((m) => m.values) : [r.values]);

  const actionsWidth = rules.some((r) => r.canUndo) ? UNDO_ACTIONS_COLUMN : ACTIONS_COLUMN;
  const widths = [NAME_COLUMN, TABLE_WIDTH - NAME_COLUMN - actionsWidth, actionsWidth];

  function row(r: ValueRuleView): ReactNode {
    const open = editing?.id === r.id ? editing : undefined;
    const error = errors[r.id];
    const missing = csv ? "column not in the file" : "column not in the source";
    const shared = r.active && rules.some((x) => x.id !== r.id && x.active && x.table === r.table && x.column === r.column && x.name === r.name);
    const invalid = open ? nameError(open.value) : undefined;
    const taken = open && !invalid ? open.taken : undefined;
    const messageId = `value-rule-${r.id}-error`;
    const message = invalid || taken;
    return (
      <tr key={r.id} className="value-rule" data-rule={r.id} data-inactive={r.active ? undefined : "true"} data-message={message ? "true" : undefined}>
        <td>
          {open ? (
            <TextField
              aria-label="Name shown on charts"
              aria-invalid={message ? true : undefined}
              aria-describedby={message ? messageId : undefined}
              value={open.value}
              maxLength={100}
              autoFocus
              onChange={(e) => setEditing({ id: r.id, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Escape") cancel(r.id);
                else if (e.key === "Enter" && !nameError(open.value) && busy === undefined) void save(r, open.value.trim());
              }}
            />
          ) : (
            <span className="value-rule__name pl-t-body-strong">{r.name}</span>
          )}
          {message && (
            <Refusal id={messageId}>
              {invalid ? (
                invalid
              ) : (
                <>
                  “{open!.value.trim()}” is already a value here. Choose another name, or{" "}
                  <button type="button" className="value-rule__link" onClick={() => setMerging({ rule: r, taken: open!.value.trim() })}>
                    merge them
                  </button>
                  .
                </>
              )}
            </Refusal>
          )}
          {shared && <p className="help">{SAME_NAME}</p>}
          {error && <p className="value-rule__error pl-t-label" role="alert">{error}</p>}
        </td>
        <td>
          {lines(r).map((values, i) =>
            i === 0 ? (
              <Spellings key={i} values={values} />
            ) : (
              <div key={i} className="value-rule__merged pl-t-label">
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
                  <Button variant="ghost" size="s" onClick={() => cancel(r.id)}>
                    Cancel
                  </Button>
                  <Button size="s" disabled={!!nameError(open.value) || busy !== undefined} onClick={() => void save(r, open.value.trim())}>
                    Save
                  </Button>
                </>
              ) : (
                <>
                  {r.canUndo && (
                    <Button variant="ghost" size="s" disabled={busy !== undefined} aria-label={`Undo merge: ${r.name}`} onClick={() => void undo(r)}>
                      Undo merge
                    </Button>
                  )}
                  {r.active && (
                    <Button variant="ghost" size="s" data-edit aria-label={`Edit name: ${r.name}`} onClick={() => setEditing({ id: r.id, value: r.name })}>
                      Edit name
                    </Button>
                  )}
                  <Menu label={`Actions for ${r.name}`} className="value-rule__menu">
                    {r.active && <MenuItem onSelect={() => setMerging({ rule: r })}>Merge with…</MenuItem>}
                    {r.active && <MenuDivider />}
                    <MenuItem tone="danger" icon={<TrashIcon />} onSelect={() => setRemoving(r)}>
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
    <section ref={section} aria-labelledby="value-rules" className="value-rules">
      <h2 id="value-rules" className="pl-t-heading">Value rules</h2>
      <p className="section-description pl-t-body">Spellings that count as one value in every dashboard on this source. The {csv ? "file" : "source"} doesn’t change.</p>
      <p className="sr-only" role="status">{said}</p>
      {[...columns.entries()].map(([k, c]) => {
        const title = csv ? c.column : `${c.table}.${c.column}`;
        return (
          <div key={k} ref={k === focusKey ? target : undefined} className="value-rules__column">
            <h3 className="pl-t-title">{title}</h3>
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
            void refresh().then(() => setRefocus(merging.rule.id)).catch(() => setErrors((e) => ({ ...e, [merging.rule.id]: NOT_SAVED })));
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
              // the row goes, so focus goes to the next rule (else the one before; with no rule left, to the page header)
              const all = [...columns.values()].flatMap((c) => c.rules);
              const i = all.findIndex((r) => r.id === removing.id);
              const near = all[i + 1] ?? all[i - 1];
              if (near) setRefocus(near.id);
              else setTimeout(() => document.querySelector<HTMLElement>("main .pl-page-header :is(a, button)")?.focus());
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
