import { useEffect, useId, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { focusByScript, IconButton, PinFilledIcon, PinIcon, SegmentedControl, SortAscIcon, SortDescIcon } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useEnv } from "../env.js";
import {
  NOT_PINNED_TOOLTIP,
  NOT_SORTED,
  PINNED_TOOLTIP,
  PIN_LIMIT,
  DIRECTION_OPTIONS,
  SETTINGS_CONFLICT,
  SETTINGS_HEADING,
  SETTINGS_SAVING,
  SETTINGS_SUBTITLE,
  TITLE_INVALID,
  errorText,
  otherWidgetBroken,
  pinName,
  sortDirectionName,
} from "../messages.js";
import type { Dashboard, VersionChange } from "../types.js";
import { Notice, PlainSelect } from "../ui/index.js";
import {
  directionOf,
  directionText,
  directionWord,
  fieldName,
  fieldsOf,
  isPinned,
  pinnedWith,
  sortDirection,
  sortOptions,
  sortText,
  sortValue,
  titleOf,
  titleRequired,
  withDirection,
  withPinned,
  withPins,
  withSortBy,
  withSortDirection,
  withTitle,
  type Direction,
  type Field,
} from "./settings-model.js";

/** A request to focus one field (from "Change" on the direction line of the Query tab); a new `n` asks again. */
export type FocusRequest = { widgetId: string; field: string; n: number };

type Props = {
  dashboardId: string;
  version: number;
  /** The layout revision of `version` the canvas shows (widget-rows): a save sends it, so it never puts back a layout another editor saved. */
  layoutRevision?: number | undefined;
  dashboard: Dashboard;
  widget: Widget;
  focus?: FocusRequest | undefined;
  onSaved: (version: number, dashboard: Dashboard) => void;
  /** The dashboard changed meanwhile (409): the canvas reloads. */
  onConflict: () => void;
};

/**
 * The fields of a widget that a person sets by hand. Every change is one save of the dashboard (with `baseVersion`)
 * that also pins the field, so a later AI edit keeps it; the pin toggle after each label pins or unpins on its own.
 */
export function Settings({ dashboardId, version, layoutRevision, dashboard, widget, focus, onSaved, onConflict }: Props) {
  const { api } = useEnv();
  const root = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "warning" | "error"; text: string }>();
  const fields = fieldsOf(widget);
  const headingId = useId();

  useEffect(() => {
    if (!focus || focus.widgetId !== widget.id) return;
    const row = root.current?.querySelector(`[data-setting="${CSS.escape(focus.field)}"]`);
    const target = row?.querySelector<HTMLElement>('[role="radio"][tabindex="0"], input, select, .pl-searchable__trigger');
    if (!target) return;
    // the focus is moved by the code, so a mouse click before it leaves :focus-visible unmatched: mark it to show the ring
    target.setAttribute("data-focus-ring", "");
    target.addEventListener("blur", () => target.removeAttribute("data-focus-ring"), { once: true });
    target.focus();
  }, [focus?.n]);

  // every control is disabled while a save runs, which drops focus to the page: it goes back to the control that started the save
  const held = useRef<HTMLElement | undefined>(undefined);
  // a save started by Tab or Shift+Tab out of a field runs in its blur, where the page has focus: the control it was leaving for is the one to hold
  const leftFor = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = held.current;
    if (busy || !el) return;
    held.current = undefined;
    const a = document.activeElement;
    if (a === el || a === document.body) focusByScript(el);
  }, [busy]);

  async function save(next: Widget, change: VersionChange): Promise<boolean> {
    const active = document.activeElement === document.body ? leftFor.current : (document.activeElement as HTMLElement | null);
    held.current = active && root.current?.contains(active) ? active : undefined;
    setBusy(true);
    setNote(undefined);
    const doc: Dashboard = { ...dashboard, widgets: dashboard.widgets.map((w) => (w.id === widget.id ? next : w)) };
    try {
      const r = await api.saveDashboard(dashboardId, { version, layoutRevision }, doc, change);
      onSaved(r.version, r.dashboard);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setNote({ tone: "warning", text: SETTINGS_CONFLICT });
        onConflict();
      } else {
        // the whole document is checked: another widget's fault refuses this save, so it is named
        const issues = e instanceof ApiError && e.code === "invalid_dashboard" ? (e.body?.["issues"] as { widgetId?: string }[] | undefined) : undefined;
        const other = issues && !issues.some((i) => i.widgetId === widget.id) ? dashboard.widgets.find((w) => issues.some((i) => i.widgetId === w.id)) : undefined;
        setNote({ tone: "error", text: other ? otherWidgetBroken(titleOf(other)) : errorText(e) });
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** A manual edit: the new value, and the field pinned in the same save. */
  async function edit(f: Field, next: Widget, value: string | undefined): Promise<boolean> {
    const pinned = pinnedWith(next, f);
    if (!pinned) {
      setNote({ tone: "error", text: PIN_LIMIT });
      return false;
    }
    return save(pinned, { widgetId: widget.id, action: "edit", field: f.id, ...(value !== undefined && value !== "" && { value: value.slice(0, 80) }) });
  }

  async function toggle(f: Field) {
    const on = !isPinned(widget, f);
    const pins = withPins(widget, f, on);
    if (!pins) {
      setNote({ tone: "error", text: PIN_LIMIT });
      return;
    }
    await save(withPinned(widget, pins), { widgetId: widget.id, action: on ? "pin" : "unpin", field: f.id });
  }

  const pin = (f: Field) => (
    <IconButton
      icon={isPinned(widget, f) ? <PinFilledIcon /> : <PinIcon />}
      aria-label={pinName(fieldName(f))}
      pressed={isPinned(widget, f)}
      tooltip={isPinned(widget, f) ? PINNED_TOOLTIP : NOT_PINNED_TOOLTIP}
      disabled={busy}
      onClick={() => void toggle(f)}
    />
  );

  return (
    <section ref={root} className="settings" aria-labelledby={headingId} onBlurCapture={(e) => (leftFor.current = e.relatedTarget as HTMLElement | null)}>
      <h3 id={headingId}>{SETTINGS_HEADING}</h3>
      <p className="help">{SETTINGS_SUBTITLE}</p>
      {fields.map((f) => (
        <div key={f.id} className="setting" data-setting={f.id}>
          {f.kind === "polarity" ? (
            <SegmentedControl
              label={fieldName(f)}
              options={DIRECTION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              value={directionOf(widget, f)}
              disabled={busy}
              labelEnd={pin(f)}
              onChange={(v) => void edit(f, withDirection(widget, f, v as Direction), directionText(v as Direction))}
            />
          ) : f.kind === "title" ? (
            <TitleField field={f} widget={widget} busy={busy} pin={pin(f)} onCommit={(text) => edit(f, withTitle(widget, text), text)} />
          ) : (
            <SortField
              field={f}
              widget={widget}
              busy={busy}
              pin={pin(f)}
              onPick={(v) => {
                const next = withSortBy(widget, v);
                void edit(f, next, sortText(next));
              }}
              onFlip={() => {
                const next = withSortDirection(widget, sortDirection(widget) === "desc" ? "asc" : "desc");
                void edit(f, next, sortText(next));
              }}
            />
          )}
        </div>
      ))}
      {busy && <span role="status">{SETTINGS_SAVING}</span>}
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
    </section>
  );
}

function TitleField({ field, widget, busy, pin, onCommit }: { field: Field; widget: Widget; busy: boolean; pin: React.ReactNode; onCommit: (text: string) => Promise<boolean> }) {
  const id = useId();
  const current = titleOf(widget);
  const [draft, setDraft] = useState(current);
  const [error, setError] = useState<string>();
  // The draft last sent: a blur after the save is done but before the new title reaches `current` must not send it again.
  // Cleared when `current` changes and when a save fails.
  const sent = useRef<string | undefined>(undefined);
  // another version of the widget (a save, an undo, an AI edit) replaces the draft
  useEffect(() => {
    setDraft(current);
    setError(undefined);
    sent.current = undefined;
  }, [current, widget.id]);

  // A save in flight blocks another commit: the busy field is disabled, which makes it lose focus, and that blur would commit the same
  // draft again while `current` still holds the old title. A ref, so it holds within the same tick.
  const saving = useRef(false);
  async function commit() {
    if (saving.current || draft === current || draft === sent.current) return;
    if (draft.length > 80 || (draft === "" && titleRequired(widget))) {
      setError(TITLE_INVALID);
      return;
    }
    setError(undefined);
    saving.current = true;
    sent.current = draft;
    try {
      if (!(await onCommit(draft))) {
        sent.current = undefined;
        setDraft(current);
      }
    } finally {
      saving.current = false;
    }
  }

  return (
    <div className="field">
      <div className="setting__head">
        <label htmlFor={id}>{field.label}</label>
        {pin}
      </div>
      <input
        id={id}
        type="text"
        className="pl-textfield pl-t-control"
        value={draft}
        disabled={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void commit();
          }
        }}
      />
      {error && (
        <p id={`${id}-error`} className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function SortField({ field, widget, busy, pin, onPick, onFlip }: { field: Field; widget: Widget; busy: boolean; pin: React.ReactNode; onPick: (value: string) => void; onFlip: () => void }) {
  const id = useId();
  const value = sortValue(widget);
  const dir = sortDirection(widget);
  const word = dir && value !== "" ? directionWord(widget, value, dir) : undefined;
  return (
    <div className="field">
      <div className="setting__head">
        <label htmlFor={id}>{field.label}</label>
        {pin}
      </div>
      <div className="setting__sort">
        <PlainSelect label={field.label} id={id} value={value} disabled={busy} onChange={onPick}>
          {value === "" && (
            <option value="" disabled>
              {NOT_SORTED}
            </option>
          )}
          {sortOptions(widget).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </PlainSelect>
        {word !== undefined && (
          <IconButton icon={dir === "desc" ? <SortDescIcon /> : <SortAscIcon />} aria-label={sortDirectionName(word)} tooltip={word} disabled={busy} quietAfterPress onClick={onFlip} />
        )}
      </div>
    </div>
  );
}
