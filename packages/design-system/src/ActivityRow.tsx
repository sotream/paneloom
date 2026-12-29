import { useId, type ReactNode } from "react";
import { ChevronRightIcon } from "./icons.js";
import { IconButton } from "./IconButton.js";

export type ActivityRowProps =
  | { header: true }
  | {
      header?: false;
      /** "09:12", in tabular figures. */
      time: string;
      /** Line 1: the kind in words. Line 2 (`label` / `text-subtle`, wraps): the entry's text, widget or dashboard. */
      event: { title: string; subtitle?: string };
      by: string;
      /** The "Where" cell: a dashboard's or source's name; `muted` draws it in `text-muted` ("Deleted dashboard"). */
      dashboard: { text: string; muted?: boolean };
      /** The status word; `error` draws it in `status-error`. */
      status: { text: string; error?: boolean };
      /** "340 ms", "6.2 s" or "—". */
      took: string;
      open: boolean;
      onToggle: () => void;
      /** The chevron's accessible name, for example "Details of the 09:12 Query". */
      toggleLabel: string;
      details?: ReactNode;
    };

const COLUMNS = [["Time", "time"], ["Event", "event"], ["By", "by"], ["Where", "dashboard"], ["Status", "status"], ["Took", "took"]] as const;

/** A row of the Activity table (`kind=header` or `kind=row`): Time, Event, By, Where, Status, Took and a chevron whose `aria-expanded` follows the details row below it. */
export function ActivityRow(p: ActivityRowProps) {
  const id = useId();
  if (p.header)
    return (
      <tr className="pl-activity__head">
        {COLUMNS.map(([label, col]) => (
          <th key={col} scope="col" className={`pl-activity__th pl-activity__col--${col} pl-t-label`}>{label}</th>
        ))}
        <td className="pl-activity__th pl-activity__col--toggle" />
      </tr>
    );
  return (
    <>
      <tr className="pl-activity__row pl-t-label" data-open={p.open || undefined} onClick={(e) => {
        // a click anywhere on the row toggles it; the chevron button toggles by itself, and a click that ends a text selection does not toggle
        if ((e.target as HTMLElement).closest("button") || (window.getSelection()?.toString() ?? "") !== "") return;
        p.onToggle();
      }}>
        <td className="pl-activity__cell pl-activity__col--time pl-t-data">{p.time}</td>
        <td className="pl-activity__cell pl-activity__col--event">
          <div className="pl-activity__inner">
            <span className="pl-activity__primary pl-t-body-strong">{p.event.title}</span>
            {p.event.subtitle !== undefined && <span className="pl-activity__secondary">{p.event.subtitle}</span>}
          </div>
        </td>
        <td className="pl-activity__cell pl-activity__col--by"><span className="pl-activity__text" title={p.by}>{p.by}</span></td>
        <td className="pl-activity__cell pl-activity__col--dashboard">
          <span className="pl-activity__text" data-muted={p.dashboard.muted || undefined} title={p.dashboard.text}>{p.dashboard.text}</span>
        </td>
        <td className="pl-activity__cell pl-activity__col--status">
          <span className="pl-activity__text" data-error={p.status.error || undefined} title={p.status.text}>{p.status.text}</span>
        </td>
        <td className="pl-activity__cell pl-activity__col--took pl-t-data">{p.took}</td>
        <td className="pl-activity__cell pl-activity__col--toggle">
          <IconButton className="pl-activity__toggle" aria-label={p.toggleLabel} aria-expanded={p.open} aria-controls={id} tooltip={p.open ? "Hide details" : "Show details"} icon={<ChevronRightIcon />} onClick={p.onToggle} />
        </td>
      </tr>
      <tr id={id} className="pl-activity__details" hidden={!p.open}>
        <td className="pl-activity__details-lead" />
        <td colSpan={6}>{p.open && <div className="pl-activity__panel">{p.details}</div>}</td>
      </tr>
    </>
  );
}

/** The heading row of a day group ("Today", "Yesterday", "25 Nov"). */
export function ActivityDay({ children }: { children: ReactNode }) {
  return (
    <tr className="pl-activity__day">
      <th scope="rowgroup" colSpan={7} className="pl-t-caption">{children}</th>
    </tr>
  );
}

export type ActivityTableProps = {
  /** The table's accessible name ("Activity"). */
  label: string;
  /** `<ActivityRow header />`. */
  header: ReactNode;
  /** The day headings and rows. */
  children: ReactNode;
};

/** The table of the Activity tab. */
export function ActivityTable({ label, header, children }: ActivityTableProps) {
  return (
    <div className="pl-activity-wrap">
      <table className="pl-activity" aria-label={label}>
        <thead>{header}</thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** A code block of the details (`code` on `surface-popover`, a 1 px `border-default` line, radius 4 px) with an optional action at its top right. */
export function ActivityCode({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <div className="pl-activity-code">
      <pre className="pl-activity-code__text pl-t-code"><code>{children}</code></pre>
      {action && <div className="pl-activity-code__action">{action}</div>}
    </div>
  );
}
