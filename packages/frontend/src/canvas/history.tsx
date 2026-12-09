import { useLayoutEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { Button, ChevronDownIcon, Tooltip, UndoIcon } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import {
  HISTORY_FAILED,
  HISTORY_HEADING,
  NOTHING_TO_UNDO,
  NO_HISTORY,
  SETTINGS_CONFLICT,
  UNDO_FAILED,
  fullTime,
  history,
  relativeTime,
  undoName,
  SERVER_TOKEN,
  whoLabel,
} from "../messages.js";
import type { Dashboard, VersionEntry } from "../types.js";
import { Notice } from "../ui/index.js";
import { fieldName, fieldsOf } from "./settings-model.js";

/** The rows shown before "Show all". */
const COLLAPSED = 5;

/** The name of a `change.field` for a history entry; a table's direction row names its column. */
export function fieldLabel(widget: Widget | undefined, id: string | undefined): string {
  const f = widget && fieldsOf(widget).find((x) => x.id === id);
  if (f) return fieldName(f);
  if (id === "title") return "Title";
  if (id === "sort") return "Sort";
  if (id?.startsWith("polarity:")) return `Which change is good, ${id.slice(9)}`;
  return "Which change is good";
}

/** The text and who of one entry (decision 16 of `edit-tab-settings-and-pins`). */
export function entryText(e: VersionEntry, widget: Widget | undefined): { text: string; who: "you" | "ai" } {
  const c = e.change;
  if (e.reason === "generate") return { text: history.created(e.request ?? ""), who: "ai" };
  if (e.reason === "edit") return { text: history.aiEdit(e.request ?? ""), who: "ai" };
  if (!c) return { text: history.widget, who: "you" };
  const label = fieldLabel(widget, c.field);
  if (c.action === "undo") return { text: c.field ? history.undid(label) : history.undidAi, who: "you" };
  if (c.action === "pin") return { text: history.pinned(label), who: "you" };
  if (c.action === "unpin") return { text: history.unpinned(label), who: "you" };
  return { text: c.value ? history.set(c.value) : history.changed(label), who: "you" };
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const toggled = (e: VersionEntry | undefined) => (e?.change?.action === "pin" || e?.change?.action === "unpin" ? e.change.field : undefined);

/**
 * What the list shows, newest first. A run of pin and unpin of one field is one row: the toggles cancel in pairs, so an odd run is its latest toggle and an even run (the field is
 * back where it was) is nothing. An undo that names a field says what it took back ("Undo: unpinned "Title""), by the entry before it.
 */
export function historyRows(entries: readonly VersionEntry[], widget: Widget): { version: number; text: string; who: "you" | "ai"; at: string; server?: true }[] {
  const rows: ReturnType<typeof historyRows> = [];
  for (let i = 0; i < entries.length; ) {
    const e = entries[i]!;
    const field = toggled(e);
    let next = i + 1;
    if (field !== undefined) {
      while (toggled(entries[next]) === field) next++;
      if ((next - i) % 2 === 0) {
        i = next;
        continue;
      }
    }
    const earlier = entries[i + 1];
    const text = e.change?.action === "undo" && e.change.field && earlier ? `Undo: ${lower(entryText(earlier, widget).text)}` : entryText(e, widget).text;
    rows.push({ version: e.version, text, who: entryText(e, widget).who, at: e.createdAt, ...(entryText(e, widget).who === "you" && e.actor && !e.actor.you && e.actor.label === "static token" && { server: true as const }) });
    i = next;
  }
  return rows;
}

/** Undo works on the latest entry when it is a manual change, a pin toggle or an AI edit (not an undo, not the creation). */
const undoable = (e: VersionEntry | undefined): e is VersionEntry =>
  !!e && e.version > 1 && e.reason !== "generate" && e.reason !== "create" && e.change?.action !== "undo";

type Props = {
  dashboardId: string;
  version: number;
  /** The layout revision of `version` the canvas shows (widget-rows): a save sends it, so it never puts back a layout another editor saved. */
  layoutRevision?: number | undefined;
  dashboard: Dashboard;
  widget: Widget;
  onSaved: (version: number, dashboard: Dashboard) => void;
  onConflict: () => void;
};

/** The versions of this widget, with Undo for the latest. Undo is a forward save of this widget only. */
export function History({ dashboardId, version, layoutRevision, dashboard, widget, onSaved, onConflict }: Props) {
  const { api, now } = useEnv();
  const [list] = useLoad((signal) => api.listVersions(dashboardId, widget.id, signal), [dashboardId, widget.id, version]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "warning" | "error"; text: string }>();
  const all = list.state === "ok" ? list.data.versions : [];
  const [showAll, setShowAll] = useState(false);
  const entries = all;
  const rows = historyRows(all, widget);
  const shown = showAll ? rows : rows.slice(0, COLLAPSED);
  const latest = entries[0];
  const can = undoable(latest);
  // nothing to undo and nothing to show: no button next to "No changes yet."
  const empty = list.state === "ok" && entries.length === 0;
  const latestText = latest ? entryText(latest, widget).text : "";

  // The tooltip is keyed by `can` so it starts fresh when Undo turns disabled (the press left it in a "pointer pressed" state that hides the reason on hover and focus);
  // the button is a new element then, so a focused Undo gets its focus back.
  const head = useRef<HTMLDivElement>(null);
  const hadFocus = useRef(false);
  hadFocus.current = !!head.current?.contains(document.activeElement);
  useLayoutEffect(() => {
    if (hadFocus.current) head.current?.querySelector("button")?.focus();
  }, [can]);

  async function undo(entry: VersionEntry) {
    setBusy(true);
    setNote(undefined);
    try {
      const before = await api.getVersion(dashboardId, entry.version - 1);
      const old = before.dashboard.widgets.find((w) => w.id === widget.id);
      if (!old) {
        setNote({ tone: "error", text: UNDO_FAILED });
        return;
      }
      const doc: Dashboard = { ...dashboard, widgets: dashboard.widgets.map((w) => (w.id === widget.id ? old : w)) };
      const field = entry.change?.field;
      const r = await api.saveDashboard(dashboardId, { version, layoutRevision }, doc, { widgetId: widget.id, action: "undo", ...(field !== undefined && { field }) });
      onSaved(r.version, r.dashboard);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setNote({ tone: "warning", text: SETTINGS_CONFLICT });
        onConflict();
      } else setNote({ tone: "error", text: UNDO_FAILED });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="history" aria-labelledby="history-heading">
      <div className="history__head" ref={head}>
        <h3 id="history-heading">{HISTORY_HEADING}</h3>
        {!empty && (
          <Tooltip key={String(can)} text={can ? undoName(latestText) : NOTHING_TO_UNDO}>
          <Button
            variant="ghost"
            size="s"
            icon={<UndoIcon />}
            {...(can && { "aria-label": undoName(latestText) })}
            aria-disabled={!can || busy}
            onClick={() => {
              if (can && !busy) void undo(latest);
            }}
          >
            Undo
          </Button>
          </Tooltip>
        )}
      </div>
      {list.state === "error" ? (
        <p className="help">{HISTORY_FAILED}</p>
      ) : list.state === "ok" && entries.length === 0 ? (
        <p className="help">{NO_HISTORY}</p>
      ) : (
        <ul className="history__list">
          {shown.map(({ version: v, text, who, at, server }) => {
            const when = new Date(at);
            return (
              <li key={v}>
                <span>{text}</span>
                <span className="help" title={fullTime(when)}>{`${server ? SERVER_TOKEN : whoLabel[who]} · ${relativeTime(when.getTime(), now())}`}</span>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > COLLAPSED && (
        <Button variant="ghost" size="s" className="history__more" aria-expanded={showAll} icon={<ChevronDownIcon />} onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `Show all (${rows.length})`}
        </Button>
      )}
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
    </section>
  );
}

