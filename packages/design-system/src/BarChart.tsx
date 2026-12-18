import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { animates, useReducedMotion } from "./presence.js";
import { barRatios, barReserve, type BarKind } from "./bars.js";
import { DataNote, type DataNoteProps } from "./DataNote.js";
import { Tooltip } from "./Tooltip.js";
import { MergedMarker, type MergedMarkerProps } from "./MergedMarker.js";

export type BarRowProps = {
  category: string;
  /** The value as text, already formatted by the caller. */
  value: string;
  /** 0 to 1: the length of the bar against the longest. */
  ratio: number;
  kind?: BarKind;
  /** The category has no value: its label is drawn in the subtle text colour; the bar is as any other. */
  empty?: boolean;
  /** The exact value, given when `value` is shortened: shown in a Tooltip on the value and kept in the accessible text. */
  exact?: string;
  /** The category is a name a merge rule made: the (i) marker follows it, outside the cut text, so a long name cuts and the marker stays. */
  merged?: MergedMarkerProps;
};

/** One category: label, axis, bar, value. 28 px high; the bar is decorative. */
export function BarRow({ category, value, ratio, kind = "default", empty = false, exact, merged }: BarRowProps) {
  // the label has its tooltip and a tab stop only while it is cut
  const text = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = text.current;
    if (!el) return;
    const check = () => setCut(el.scrollWidth > el.clientWidth);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [category]);
  const style = { "--pl-bar-ratio": String(Math.min(1, Math.max(0, ratio))) } as CSSProperties;
  return (
    <li className={`pl-bar-row pl-bar-row--${kind}${empty ? " pl-bar-row--empty" : ""}`} style={style} data-kind={kind} aria-label={`${category}, ${exact ?? value}`}>
      <span className="pl-bar-row__label pl-t-label">
        <Tooltip text={cut ? category : ""} anchor>
          <span className="pl-bar-row__text" ref={text} {...(cut && { tabIndex: 0 })}>{category}</span>
        </Tooltip>
        {merged && <MergedMarker {...merged} />}
      </span>
      <span className="pl-bar-row__track">
        <span className="pl-bar-row__bar" aria-hidden="true" />
        {exact !== undefined && exact !== value ? (
          <Tooltip text={exact}>
            <span className="pl-bar-row__value pl-t-data" tabIndex={0}>{value}</span>
          </Tooltip>
        ) : (
          <span className="pl-bar-row__value pl-t-data" aria-hidden="true">{value}</span>
        )}
      </span>
    </li>
  );
}

export type BarChartRow = { category: string; value: string; amount: number; kind?: BarKind; empty?: boolean; exact?: string; merged?: MergedMarkerProps };

export type BarChartProps = {
  /** Already sorted largest first with the `other` row last (see `foldOther`). */
  rows: readonly BarChartRow[];
  /** What the chart did with the data; shown under the rows only when given. */
  note?: DataNoteProps;
  /** Play the first draw: the bars grow from the axis over `--motion-duration-chart`. The caller sets it only the first time the chart has data. */
  draw?: boolean;
};

/** One key per row: the category, numbered when it repeats, so a reorder moves the rows instead of rewriting them. */
export function rowKeys(rows: readonly { category: string }[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const n = seen.get(r.category) ?? 0;
    seen.set(r.category, n + 1);
    return n === 0 ? r.category : `${r.category}\u0000${n}`;
  });
}

const sameRows = (a: readonly { category: string }[], b: readonly { category: string }[]) => a.length === b.length && rowKeys(a).every((k, i) => k === rowKeys(b)[i]);
const sameSet = (a: readonly { category: string }[], b: readonly { category: string }[]) => a.length === b.length && [...rowKeys(a)].sort().join("\u0001") === [...rowKeys(b)].sort().join("\u0001");

/**
 * The body of a WidgetShell: one series, horizontal bars, the length computed from `amount`. When the same categories come in another order
 * (a sort that needs no new query) each bar moves to its new place over `--motion-duration-slow`; under reduced motion nothing moves: the rows
 * fade out, are placed, and fade in.
 */
export function BarChart({ rows, note, draw = false }: BarChartProps) {
  const reduced = useReducedMotion();
  const last = useRef(rows);
  const [phase, setPhase] = useState<"out" | "in" | undefined>();
  const [held, setHeld] = useState(rows);
  if (reduced && !phase && !sameRows(last.current, rows) && sameSet(last.current, rows)) {
    setHeld(last.current);
    setPhase("out");
  }
  const shown = phase === "out" ? held : rows;
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (phase !== "out") last.current = rows;
  });
  // no animation to wait for (no stylesheet): the phases pass at once
  useLayoutEffect(() => {
    if (phase && !animates(list.current)) setPhase(phase === "out" ? "in" : undefined);
  }, [phase]);

  // A sort without a new query: the rows move. First, last, invert, play (`offsetTop` ignores the shift of a move that is still running).
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    const keys = rowKeys(shown);
    Array.from((list.current?.children ?? []) as Iterable<HTMLElement>).forEach((el, i) => {
      const key = keys[i];
      if (key === undefined) return;
      next.set(key, el.offsetTop);
      const before = tops.current.get(key);
      if (reduced || before === undefined || before === el.offsetTop) return;
      el.classList.remove("pl-bar-row--moving");
      el.style.transform = `translateY(${before - el.offsetTop}px)`;
      void el.offsetHeight;
      el.classList.add("pl-bar-row--moving");
      el.style.transform = "";
      el.addEventListener("transitionend", () => el.classList.remove("pl-bar-row--moving"), { once: true });
    });
    tops.current = next;
  });

  const ratios = barRatios(shown.map((r) => r.amount));
  const keys = rowKeys(shown);
  return (
    <div className={draw ? "pl-bar-chart pl-bar-chart--grow" : "pl-bar-chart"}>
      <ul
        className="pl-bar-chart__rows"
        ref={list}
        style={{ "--pl-bar-reserve": `${barReserve(shown.map((r) => r.value))}px` } as CSSProperties}
        {...(phase && { "data-phase": phase })}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && phase) setPhase(phase === "out" ? "in" : undefined);
        }}
      >
        {shown.map((r, i) => (
          <BarRow key={keys[i]} category={r.category} value={r.value} ratio={ratios[i] ?? 0} {...(r.kind !== undefined && { kind: r.kind })} {...(r.empty && { empty: true })} {...(r.exact !== undefined && { exact: r.exact })} {...(r.merged && { merged: r.merged })} />
        ))}
      </ul>
      {note && (
        <div className="pl-bar-chart__note">
          <DataNote {...note} />
        </div>
      )}
    </div>
  );
}
