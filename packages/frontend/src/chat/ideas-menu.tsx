import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { IdeasMenu, type IdeaRow, type IdeasSection, type MessageBoxProps } from "@paneloom/design-system";
import { isAbort } from "../api.js";
import { useEnv } from "../env.js";
import { IDEAS_NONE, ideasNoMatch } from "../messages.js";
import type { Suggestion } from "../types.js";

/** The sections of the empty query, in order, by widget type. */
const SECTIONS: readonly { label: string; type: Suggestion["type"] }[] = [
  { label: "Numbers", type: "KpiCard" },
  { label: "Trends", type: "LineChart" },
  { label: "Breakdowns", type: "BarChart" },
  { label: "Tables", type: "DataTable" },
];

/** The token the menu belongs to: a "/" at the start of the text or after whitespace, to the caret. Its query holds no whitespace. */
export function tokenAt(text: string, caret: number): { start: number; end: number; query: string } | undefined {
  let i = Math.min(caret, text.length);
  const end = i;
  while (i > 0 && !/\s/.test(text[i - 1]!)) i--;
  return text[i] === "/" && i < end ? { start: i, end, query: text.slice(i + 1, end) } : undefined;
}

const fold = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A request matches when the query (case and accents ignored) starts a word of it; a word is a run of letters or digits. */
export function matches(text: string, query: string): boolean {
  const q = fold(query);
  return q === "" || (fold(text).match(/[\p{L}\p{N}]+/gu) ?? []).some((w) => w.startsWith(q));
}

/** The rows to show in the order they show: by section with no query, one flat list of matches with one. */
export function ideaRows(ideas: readonly Suggestion[], query: string): { sections: { label?: string; items: Suggestion[] }[]; flat: Suggestion[] } {
  if (query !== "") {
    const items = SECTIONS.flatMap((s) => ideas.filter((i) => i.type === s.type)).filter((i) => matches(i.text, query));
    return { sections: items.length ? [{ items }] : [], flat: items };
  }
  const sections = SECTIONS.map((s) => ({ label: s.label, items: ideas.filter((i) => i.type === s.type) })).filter((s) => s.items.length > 0);
  return { sections, flat: sections.flatMap((s) => s.items) };
}

export type IdeasMenuOptions = {
  /** The source whose ideas the menu lists; the list is read when the menu first opens for it and again after it changes. */
  sourceId: string;
  text: string;
  /** The field's new text, from the menu (a pick, or the Ideas button's "/"); `idea` is true when the field now holds exactly a picked request (an unedited idea). */
  onText(text: string, idea: boolean): void;
  box: RefObject<HTMLTextAreaElement | null>;
  maxLength?: number;
};

/**
 * The ideas menu of a message field (chat-panel "The ideas menu opens on /"): the token at the caret, the list of the source (one read, no model call), the keys, the pick.
 * Returns `props` for `MessageBox` (`ideasOpen`, `activeId`, `listboxId`, `onIdeas`, `ideasMenu`, `fieldRef`, `textareaProps`) and `open` (what the Ideas button and "More ideas" do).
 */
export function useIdeasMenu({ sourceId, text, onText, box, maxLength }: IdeasMenuOptions) {
  const { api } = useEnv();
  const listboxId = useId();
  const field = useRef<HTMLDivElement>(null);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  // the token closed by Escape, Tab or a paste stays closed while the caret stays in it; a new "/" opens
  const [shut, setShut] = useState<number | undefined>(undefined);
  const [activeAt, setActiveAt] = useState<{ query: string; id: string } | undefined>(undefined);
  const [wantedFor, setWantedFor] = useState<string | undefined>(undefined);
  const pasting = useRef(false);
  const pending = useRef<number | undefined>(undefined);

  // `raw` ignores focus, so a blur does not look like the token going away (which would un-shut a token closed by Escape or Tab)
  const raw = tokenAt(text, caret);
  const token = focused ? raw : undefined;
  const showing = token !== undefined && token.start !== shut;
  // the list is read once per source, when the menu first opens for it; a failed read is an empty list (the menu says so, no error)
  const [loaded, setLoaded] = useState<{ id: string; ideas: Suggestion[]; failed?: true } | undefined>(undefined);
  useEffect(() => {
    if (showing && wantedFor !== sourceId) setWantedFor(sourceId);
  }, [showing, wantedFor, sourceId]);
  useEffect(() => {
    if (wantedFor === undefined) return;
    if (wantedFor === "") return setLoaded({ id: "", ideas: [] });
    const ctl = new AbortController();
    api.allSuggestions(wantedFor, ctl.signal).then(
      (r) => setLoaded({ id: wantedFor, ideas: r.suggestions }),
      (e: unknown) => {
        if (!isAbort(e)) setLoaded({ id: wantedFor, ideas: [], failed: true });
      },
    );
    return () => ctl.abort();
  }, [wantedFor]);
  // a failed read shows the empty message while the menu stays open; closing it forgets the failure, so the next open reads again
  useEffect(() => {
    if (!showing && loaded?.failed) {
      setLoaded(undefined);
      setWantedFor(undefined);
    }
  }, [showing, loaded?.failed]);
  // the next opening starts on the first row again
  useEffect(() => {
    if (!showing) setActiveAt(undefined);
  }, [showing]);
  const loading = loaded?.id !== sourceId;
  const ideas = loaded?.id === sourceId ? loaded.ideas : [];
  const query = token?.query ?? "";
  const { sections, flat } = ideaRows(ideas, query);
  const id = (i: number) => `${listboxId}-o${i}`;
  const rows: IdeaRow[] = flat.map((s, i) => ({ id: id(i), text: s.text, type: s.type }));
  const hasRows = showing && !loading && rows.length > 0;
  const active = hasRows ? (rows.find((r) => r.id === activeAt?.id && activeAt.query === query) ?? rows[0])?.id : undefined;
  const status = loading ? "loading" : rows.length > 0 ? "rows" : query === "" ? IDEAS_NONE : ideasNoMatch(query);
  let n = 0;
  const menuSections: IdeasSection[] = sections.map((s) => ({ ...(s.label !== undefined && { label: s.label }), rows: s.items.map(() => rows[n++]!) }));

  // the caret follows the text (a typed character, a pick) and the selection events
  useLayoutEffect(() => {
    const el = box.current;
    if (pending.current !== undefined && el) {
      el.setSelectionRange(pending.current, pending.current);
      pending.current = undefined;
    }
    const c = el?.selectionStart ?? text.length;
    setCaret(c);
    if (pasting.current) {
      pasting.current = false;
      const t = tokenAt(text, c);
      if (t) setShut(t.start);
    }
  }, [text]);
  // a new "/" (the old token is gone or elsewhere) opens again
  useEffect(() => {
    if (shut !== undefined && raw?.start !== shut) setShut(undefined);
  }, [shut, raw?.start]);

  function pick(row: IdeaRow) {
    if (!token) return;
    const before = text.slice(0, token.start);
    const after = text.slice(token.end);
    const room = maxLength === undefined ? Infinity : Math.max(0, maxLength - before.length - after.length);
    const inserted = row.text.slice(0, room);
    pending.current = before.length + inserted.length;
    onText(before + inserted + after, before === "" && after === "" && inserted === row.text);
    box.current?.focus();
  }

  /** What the Ideas button and "More ideas" do: a "/" at the caret (after a space when a word comes before), the menu open, focus in the field with the caret after the "/". */
  function open() {
    const el = box.current;
    if (!el) return;
    if (showing) {
      el.focus();
      return;
    }
    const at = Math.min(el.selectionStart ?? text.length, text.length);
    const lead = at > 0 && !/\s/.test(text[at - 1]!) ? " " : "";
    if (maxLength !== undefined && text.length + lead.length + 1 > maxLength) {
      el.focus();
      return;
    }
    el.focus();
    setShut(undefined);
    pending.current = at + lead.length + 1;
    setFocused(true);
    onText(`${text.slice(0, at)}${lead}/${text.slice(at)}`, false);
  }

  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // a paste that left the text as it was must not shut the next typed "/"
    pasting.current = false;
    if (!showing || e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setShut(token!.start);
    } else if (e.key === "Tab") {
      setShut(token!.start);
    } else if (hasRows && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const i = rows.findIndex((r) => r.id === active);
      const next = rows[(i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length]!;
      setActiveAt({ query, id: next.id });
    } else if (hasRows && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      pick(rows.find((r) => r.id === active) ?? rows[0]!);
    }
  }
  const sync = (e: { currentTarget: HTMLTextAreaElement }) => setCaret(e.currentTarget.selectionStart);

  const ideasMenu: ReactNode = (
    <IdeasMenu
      anchor={field}
      open={showing}
      activeId={active}
      onActiveChange={(i) => setActiveAt({ query, id: i })}
      onPick={pick}
      sections={menuSections}
      query={query}
      status={status}
      id={listboxId}
    />
  );
  const props: Pick<MessageBoxProps, "ideasOpen" | "activeId" | "listboxId" | "onIdeas" | "ideasMenu" | "fieldRef" | "textareaProps"> = {
    ideasOpen: hasRows,
    activeId: active,
    listboxId,
    onIdeas: open,
    ideasMenu,
    fieldRef: field,
    textareaProps: {
      onKeyDown: keyDown,
      onKeyUp: sync,
      onSelect: sync,
      onClick: sync,
      onPaste: () => {
        pasting.current = true;
      },
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
  };
  return { props, open };
}
