import { useEffect, useId, useRef, type ReactNode } from "react";
import { ChevronDownIcon, CloseIcon, MailIcon, WebhookIcon } from "./icons.js";
import { IconButton } from "./IconButton.js";
import { JobState, type JobStateKind } from "./JobState.js";

/** A chip with the shape of `JobState` and no mark: "Run now", "Skipped", "No data" or "Partial" (the app passes the word). */
export function RunTag({ children }: { children: ReactNode }) {
  return <span className="pl-job-state pl-run-tag pl-t-label">{children}</span>;
}

export type RunChannel = { kind: "mail" | "webhook"; failed?: boolean };

export type RunRowProps = {
  /** "09:12", in tabular figures. */
  time: string;
  /** The state, or a tag word ("Run now", "Skipped", "No data", "Partial"). */
  status: { state: JobStateKind } | { tag: string };
  /** "OK → Triggered". */
  change?: string;
  /** "4.2% · above 3%". */
  value: string;
  /** What happened to the notice; a failure is said here in words too. */
  note?: string;
  channels?: RunChannel[];
  open: boolean;
  onToggle: () => void;
  /** The chevron's accessible name, for example "Details of the 09:12 run". */
  toggleLabel: string;
  details?: ReactNode;
};

/** One run: time, status, value line, note line, channel icons (16 px, `aria-hidden`; `status-error` when failed) and a 28 px chevron whose `aria-expanded` follows the details. */
export function RunRow({ time, status, change, value, note, channels = [], open, onToggle, toggleLabel, details }: RunRowProps) {
  const id = useId();
  return (
    <div className="pl-run" data-open={open || undefined}>
      <div className="pl-run__row">
        <span className="pl-run__time pl-t-data">{time}</span>
        <div className="pl-run__main">
          <span className="pl-run__status">
            {"state" in status ? <JobState state={status.state} /> : <RunTag>{status.tag}</RunTag>}
            {change && <span className="pl-run__change pl-t-label">{change}</span>}
          </span>
          <span className="pl-run__value pl-t-label">{value}</span>
          {note && <span className="pl-run__note pl-t-label">{note}</span>}
        </div>
        <span className="pl-run__channels" aria-hidden="true">
          {channels.map((c) => (
            <span key={c.kind} className="pl-run__channel" data-failed={c.failed || undefined}>
              {c.kind === "mail" ? <MailIcon /> : <WebhookIcon />}
            </span>
          ))}
        </span>
        <IconButton className="pl-run__toggle" aria-label={toggleLabel} aria-expanded={open} aria-controls={id} icon={<ChevronDownIcon />} onClick={onToggle} />
      </div>
      <div id={id} className="pl-run__details" hidden={!open}>{open && details}</div>
    </div>
  );
}

/** The label and value pairs under an open run, on `surface-sunken`. */
export function RunDetails({ children }: { children: ReactNode }) {
  return <dl className="pl-run-details pl-t-label">{children}</dl>;
}
export function RunDetail({ label, error, children }: { label: string; error?: boolean; children: ReactNode }) {
  return (
    <div className="pl-run-detail" data-error={error || undefined}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export type RunGroupProps = {
  time: string;
  /** "12 checks until 08:45 · OK, nothing sent". */
  line: string;
  open: boolean;
  onToggle: () => void;
  /** The rows, shown when open. */
  children: ReactNode;
};

/** Quiet checks folded into one line; a disclosure button with `aria-expanded`. */
export function RunGroup({ time, line, open, onToggle, children }: RunGroupProps) {
  const id = useId();
  return (
    <div className="pl-run-group" data-open={open || undefined}>
      <button type="button" className="pl-run-group__button" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className="pl-run__time pl-t-data">{time}</span>
        <span className="pl-run-group__line pl-t-label">{line}</span>
        <ChevronDownIcon />
      </button>
      <div id={id} hidden={!open}>{open && children}</div>
    </div>
  );
}

export type RunHistoryPanelProps = {
  /** The job's name: the dialog's name. */
  title: string;
  /** "Run history · Shop sales · Refund rate". */
  subtitle: string;
  /** The state, the rule in words. */
  summary: ReactNode;
  /** The groups and rows, or the text of an empty or failed state. */
  children: ReactNode;
  /** "Load older runs" and the caption. */
  footer?: ReactNode;
  onClose: () => void;
};

/** The 440 px side panel (a non-modal dialog; the list behind it stays usable): focus moves in when it opens, × and Escape call `onClose`. */
export function RunHistoryPanel({ title, subtitle, summary, children, footer, onClose }: RunHistoryPanelProps) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  // a new job in the same panel takes focus again
  useEffect(() => ref.current?.focus(), [title]);
  return (
    <section
      ref={ref}
      className="pl-run-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="pl-run-panel__header">
        <div className="pl-run-panel__heading">
          <h2 id={titleId} className="pl-run-panel__title pl-t-title">{title}</h2>
          <p className="pl-run-panel__subtitle pl-t-label">{subtitle}</p>
        </div>
        <IconButton aria-label="Close" icon={<CloseIcon />} onClick={onClose} />
      </header>
      <div className="pl-run-panel__summary">{summary}</div>
      <div className="pl-run-panel__body">
        {children}
        {footer}
      </div>
    </section>
  );
}
