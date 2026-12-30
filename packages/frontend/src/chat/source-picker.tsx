import { useEffect, useRef, useState } from "react";
import { DatabaseIcon, FileTextIcon, SearchableSelect, SOURCE_TYPES, type SelectOption } from "@paneloom/design-system";
import { AddSourceDialog, type AddChoice } from "../screens/Sources.js";
import { SOURCE_ACTION_CONNECT, SOURCE_CHANGE, SOURCE_ACTION_UPLOAD, SOURCE_SEARCH, sourceNoMatch } from "../messages.js";
import type { SourceView } from "../types.js";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
/** Sources by name in natural order ("Sales v2" before "Sales v10"), case-insensitively, ties by id. */
export const byNameNatural = (a: { name: string; id: string }, b: { name: string; id: string }): number => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The engine of a source in the words of the Sources list. */
export const engineOf = (s: SourceView): string => (s.type === "csv" ? "CSV" : s.type === "postgres" ? "PostgreSQL" : s.flavor === "mariadb" ? "MariaDB" : "MySQL");

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** "CSV · 30,534 rows", "PostgreSQL · 12 tables"; the engine alone when the source view has no count (a database not introspected since `tableCount` was added). */
export function sourceMeta(s: SourceView): string {
  const engine = engineOf(s);
  if (s.type === "csv") return s.dataset ? `${engine} · ${plural(s.dataset.rowCount, "row", "rows")}` : engine;
  return typeof s.tableCount === "number" ? `${engine} · ${plural(s.tableCount, "table", "tables")}` : engine;
}

/** The rows of the picker, in the order given. The type and the engine are the terms the search finds; the id is not searched. */
export const sourceOptions = (sources: readonly SourceView[]): SelectOption[] =>
  sources.map((s) => ({ value: s.id, label: s.name, title: s.name, description: sourceMeta(s), terms: [s.type, engineOf(s)] }));

const matches = (o: SelectOption, q: string) => {
  const n = q.toLowerCase();
  return [o.label, ...(o.terms ?? [])].some((t) => t.toLowerCase().includes(n));
};

export const SOURCE_TRIGGER_ID = "start-source";
export const CHAT_SOURCE_TRIGGER_ID = "chat-source";

/** The icon of a source type (`file-text` for CSV, `database` for the databases): the one `SOURCE_TYPES` of the design system holds. */
export const SourceIcon = ({ type }: { type: SourceView["type"] }) => {
  const Icon = SOURCE_TYPES[type]?.icon ?? DatabaseIcon;
  return <Icon />;
};

/**
 * The source trigger inside the field of the start screen (the ghost trigger of the searchable select): the source type's icon, the name cut in the middle, a chevron.
 * Its menu holds the rows of "The source picker in Ask AI" and, for an admin (`onAdded`), the actions that open the dialogs of the Sources page. A source stored there is
 * handed to `onAdded`; Cancel puts focus back on the trigger.
 */
export function SourceTrigger({ sources, sourceId, onSource, onAdded, button }: { sources: readonly SourceView[]; sourceId: string; onSource: (id: string) => void; onAdded?: (s: SourceView) => void; /** The "Change source" button of the chat ("A source change in the chat"): the same menu, a text trigger. `disabled` while the change is on its way. */ button?: { disabled: boolean } }) {
  const [adding, setAdding] = useState<AddChoice | null>(null);
  const actions = onAdded && [
    { key: "csv", label: SOURCE_ACTION_UPLOAD, icon: <FileTextIcon />, onSelect: () => setAdding("csv") },
    { key: "postgres", label: SOURCE_ACTION_CONNECT, icon: <DatabaseIcon />, onSelect: () => setAdding("postgres") },
  ];
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const refocus = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => document.getElementById(button ? CHAT_SOURCE_TRIGGER_ID : SOURCE_TRIGGER_ID)?.focus(), 0);
  };
  const chosen = sources.find((s) => s.id === sourceId);
  return (
    <>
      <SearchableSelect
        id={button ? CHAT_SOURCE_TRIGGER_ID : SOURCE_TRIGGER_ID}
        label="Data source"
        className="pl-source-picker"
        searchLabel={SOURCE_SEARCH}
        {...(button
          ? { trigger: "button" as const, triggerName: SOURCE_CHANGE, valueText: () => SOURCE_CHANGE, disabled: button.disabled }
          : { trigger: "ghost" as const, leadingIcon: chosen && <SourceIcon type={chosen.type} />, truncate: "middle" as const })}
        options={sourceOptions(sources)}
        value={sourceId}
        match={matches}
        noMatch={sourceNoMatch}
        onChange={onSource}
        {...(actions && { actions })}
      />
      {adding && (
        <AddSourceDialog
          choice={adding}
          keys={sources.map((s) => s.key)}
          onDone={(s) => {
            setAdding(null);
            onAdded?.(s);
            refocus();
          }}
          onCancel={() => {
            setAdding(null);
            refocus();
          }}
        />
      )}
    </>
  );
}

/** The source of a dashboard whose source can no longer change: the same icon and name as the trigger, as text. */
export function SourceText({ source }: { source: SourceView }) {
  return (
    <span className="start-source-text pl-t-control" title={source.name}>
      <SourceIcon type={source.type} />
      <span className="pl-sr">Data source </span>
      <span className="start-source-text__name">{source.name}</span>
    </span>
  );
}
