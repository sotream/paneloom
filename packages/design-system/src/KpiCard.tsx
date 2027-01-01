import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Delta } from "./Delta.js";
import type { Polarity } from "./kpi.js";
import { Popover } from "./PopoverPanel.js";
import { Sparkline } from "./Sparkline.js";
import { Tooltip } from "./Tooltip.js";
import { ThresholdMeter, type ThresholdMeterProps } from "./ThresholdMeter.js";

type WithoutCurrent<T> = T extends unknown ? Omit<T, "current"> : never;
export type KpiThreshold = WithoutCurrent<ThresholdMeterProps>;

/**
 * One note of a KPI card. `leftOut`: about rows left out; the leading ones show together, joined with " · ". `lowConfidence`: `text` is the reason,
 * drawn after "Low confidence". The caller gives the notes in the order they are shown.
 */
export type KpiNote = string | { text: string; leftOut?: boolean; lowConfidence?: boolean };

export type KpiCardProps = {
  /** The number as text, already formatted by the caller (format, unit, decimals). Never coloured. */
  value: string;
  /**
   * The exact value as text, for a `value` that was shortened (cents dropped, say). When it differs from `value` it is the
   * tooltip of the value, which then takes the keyboard focus so the tooltip can be reached; otherwise nothing changes.
   */
  valueTitle?: string;
  /**
   * The value shortened by the caller's money rules ("$184.3K"), shown only when the full `value` does not fit the card even at the `kpi-m` size; the full text (`valueTitle`, else
   * `value`) is then the tooltip of the value, which takes the keyboard focus. Without it the value is never cut: it keeps its full text.
   */
  shortValue?: string;
  /**
   * default: big value and a sparkline under it. compact: smaller value, no sparkline. inline: as compact, with the sparkline at the right of the value and the change, shown
   * only when the card is at least 240 px wide (a container query) and there is a `series`.
   */
  variant?: "default" | "compact" | "inline";
  current?: number;
  previous?: number | null;
  polarity?: Polarity;
  /** For example "vs Sep". */
  comparison?: string;
  /** Unit of the absolute change shown when `previous` is 0. */
  unit?: string;
  /** Replaces the change row with a meter; needs `current`. */
  threshold?: KpiThreshold;
  /** The series over the period for the sparkline; `null` is a missing value. */
  series?: readonly (number | null)[];
  /** The last point of `series` (or the last N points) is a partial period: the sparkline ends dashed, in a hollow dot. */
  seriesPartialEnd?: boolean | number;
  /** Every note of the widget, the most important first: that one is under the change, all of them are in the popover of the notes button. */
  notes?: readonly KpiNote[];
  /** The widget is 2 grid rows high: the shell body gives the card its paddings, as it does for `inline`. */
  twoRows?: boolean;
};

const textOf = (n: KpiNote) => (typeof n === "string" ? n : n.text);
const isLeftOut = (n: KpiNote) => typeof n !== "string" && n.leftOut === true;

function NoteText({ note }: { note: KpiNote }) {
  if (typeof note === "string" || !note.lowConfidence) return <>{textOf(note)}</>;
  return (
    <>
      <span className="pl-kpi__low">Low confidence</span>
      {` · ${note.text}`}
    </>
  );
}

/** Whether the note is longer than `limit` lines, whatever the number of lines it is clamped to now. */
function isCut(el: HTMLElement, limit: number) {
  el.style.setProperty("-webkit-line-clamp", String(limit));
  const clamped = el.clientHeight;
  el.classList.add("pl-kpi__note--full");
  const full = el.scrollHeight;
  el.classList.remove("pl-kpi__note--full");
  el.style.removeProperty("-webkit-line-clamp");
  return full > clamped + 1;
}

/** The note under the change and the button at the end of its row: what shows, what the button says and its popover. */
function useKpiNotes(notes: readonly KpiNote[], limit: 1 | 2) {
  // the leading notes about rows left out show together; any other note shows alone
  const first = notes.findIndex((n) => !isLeftOut(n));
  const count = notes.length === 0 ? 0 : isLeftOut(notes[0]!) ? (first === -1 ? notes.length : first) : 1;
  const shown = notes.slice(0, count);
  const hidden = notes.length - count;
  const noteEl = useRef<HTMLParagraphElement>(null);
  const more = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  const [below, setBelow] = useState(false);
  const label = hidden > 0 ? `+${hidden} ${hidden === 1 ? "note" : "notes"}` : cut ? "Full note" : undefined;
  const text = shown.map(textOf).join(" · ");
  useLayoutEffect(() => {
    const n = noteEl.current;
    if (!n) return;
    const check = () => {
      setCut(isCut(n, limit));
      // the button that does not fit beside the change is on a line of its own
      const b = more.current;
      const before = b?.previousElementSibling as HTMLElement | null | undefined;
      setBelow(limit === 2 && !!b && !!before && b.offsetTop > before.offsetTop + before.offsetHeight / 2);
    };
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(n);
    return () => ro.disconnect();
  }, [text, limit, label]);

  const button = label !== undefined ? <NotesButton label={label} notes={notes} anchorRef={more} /> : undefined;
  const note =
    count > 0 ? (
      <p className={`pl-kpi__note pl-t-caption${limit === 1 || below ? " pl-kpi__note--one" : ""}`} ref={noteEl}>
        {shown.map((n, i) => (
          <span key={i}>
            {i > 0 && " · "}
            <NoteText note={n} />
          </span>
        ))}
      </p>
    ) : undefined;
  return { button, note };
}

/** "+2 notes" or "Full note": a press opens every note; Escape, a press outside, a second press or focus leaving closes them. */
function NotesButton({ label, notes, anchorRef }: { label: string; notes: readonly KpiNote[]; anchorRef: RefObject<HTMLSpanElement | null> }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!anchorRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, anchorRef]);
  return (
    <span
      className="pl-kpi__more"
      ref={anchorRef}
      // a press in here is the notes' own, not a press on the widget
      onClick={(e) => e.stopPropagation()}
      // a press on the text of the popover must not take the focus from the button (that would close it)
      onMouseDown={(e) => {
        const t = e.target as Element;
        if (!button.current?.contains(t) && !t.classList.contains("pl-popover")) e.preventDefault();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button ref={button} type="button" className="pl-kpi__button pl-t-label" aria-expanded={open} {...(open && { "aria-controls": id })} onClick={() => setOpen(!open)}>
        {label}
      </button>
      <Popover open={open} anchor={button} label="Notes" id={id}>
        {notes.map((n, i) => (
          <p key={i} className="pl-popover__note-line pl-t-label">
            <NoteText note={n} />
          </p>
        ))}
      </Popover>
    </span>
  );
}

/** The body of a WidgetShell: it fills the shell body and does not format or fetch anything. */
export function KpiCard({ value, valueTitle, shortValue, variant = "default", current, previous, polarity, comparison, unit, threshold, series, seriesPartialEnd, notes = [], twoRows = false }: KpiCardProps) {
  if (threshold && current === undefined) throw new Error("KpiCard: threshold needs current");
  // an unseen twin of the full value is measured against the card, so the choice does not depend on which text is shown
  const box = useRef<HTMLDivElement>(null);
  const twin = useRef<HTMLSpanElement>(null);
  const [short, setShort] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    const m = twin.current;
    if (shortValue === undefined || !el || !m) return setShort(false);
    const check = () => setShort(m.offsetWidth > el.clientWidth);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, shortValue, variant]);
  const { button, note } = useKpiNotes(notes, threshold ? 1 : 2);
  const type = variant === "default" ? "pl-t-kpi-xl" : "pl-t-kpi-m";
  const shown = short && shortValue !== undefined ? shortValue : value;
  const tip = short ? (valueTitle ?? value) : valueTitle !== undefined && valueTitle !== value ? valueTitle : undefined;
  const parts = (
    <>
      {tip !== undefined ? (
        <Tooltip text={tip}>
          <p className={`pl-kpi__value ${type}`} tabIndex={0}>
            {shown}
          </p>
        </Tooltip>
      ) : (
        <p className={`pl-kpi__value ${type}`}>{shown}</p>
      )}
      {shortValue !== undefined && <span className={`pl-kpi__twin ${type}`} ref={twin} data-text={value} aria-hidden="true" />}
      {threshold && current !== undefined ? (
        <ThresholdMeter current={current} {...threshold} action={button} />
      ) : (
        <div className="pl-kpi__row">
          <Delta current={current} previous={previous} {...(polarity !== undefined && { polarity })} {...(comparison !== undefined && { comparison })} {...(unit !== undefined && { unit })} />
          {button}
        </div>
      )}
    </>
  );
  return (
    <div className={`pl-kpi pl-kpi--${variant}${twoRows ? " pl-kpi--two-rows" : ""}`} ref={box}>
      {variant === "inline" && series !== undefined && series.length > 0 ? (
        <div className="pl-kpi__inline">
          <div className="pl-kpi__main">{parts}</div>
          <Sparkline values={series} partialEnd={seriesPartialEnd ?? false} />
        </div>
      ) : (
        parts
      )}
      {note}
      {variant === "default" && <Sparkline values={series ?? []} partialEnd={seriesPartialEnd ?? false} />}
    </div>
  );
}
