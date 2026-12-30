import type { ReactNode } from "react";
import { MailIcon, WebhookIcon } from "./icons.js";
import { JobState, type JobStateKind } from "./JobState.js";

/** A cell of one or two lines: the first in `label` / `text-default`, the second in `label` / `text-subtle`. */
export type JobCellLines = {
  primary: ReactNode;
  secondary?: ReactNode;
  /** Draw the second line in `text-muted` instead of `text-subtle` (a reason, or "Not sent: quiet time"). */
  muted?: boolean;
};
/** The number of email addresses and webhook destinations; a channel with none is left out. */
export type SendsTo = { emails: number; webhooks: number };

type Col = "state" | "name" | "condition" | "last-value" | "checks" | "sends" | "schedule" | "last-sent" | "next" | "used-by" | "secret";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Sends to in words: "1 address", "2 webhooks", "2 addresses and 1 webhook" (a channel with none is left out). Also the words of a Send test result. */
export function sendsToWords({ emails, webhooks }: SendsTo): string {
  return [emails > 0 && plural(emails, "address", "addresses"), webhooks > 0 && plural(webhooks, "webhook", "webhooks")].filter(Boolean).join(" and ");
}

function Lines({ lines }: { lines: JobCellLines }) {
  return (
    <>
      <span className="pl-jobs__primary">{lines.primary}</span>
      {lines.secondary !== undefined && <span className={lines.muted ? "pl-jobs__secondary pl-jobs__secondary--muted" : "pl-jobs__secondary"}>{lines.secondary}</span>}
    </>
  );
}

function Td({ col, children }: { col: Col; children: ReactNode }) {
  return (
    <td className={`pl-jobs__cell pl-jobs__col--${col}`}>
      <div className="pl-jobs__inner">{children}</div>
    </td>
  );
}

/** The name cell: it holds the row's link (or button), stretched over the whole row. */
function NameCell({ name, context, href, onOpen }: { name: string; context?: ReactNode; href?: string; onOpen?: () => void }) {
  const link = href !== undefined ? (
    <a className="pl-jobs__link" href={href}>{name}</a>
  ) : onOpen ? (
    <button type="button" className="pl-jobs__link" onClick={onOpen}>{name}</button>
  ) : (
    name
  );
  return <Td col="name"><Lines lines={{ primary: <span className="pl-t-body-strong">{link}</span>, secondary: context }} /></Td>;
}

function SendsToCell({ sendsTo }: { sendsTo: SendsTo }) {
  return (
    <Td col="sends">
      <span className="pl-jobs__sends">
        {sendsTo.emails > 0 && (
          <span className="pl-jobs__channel">
            <MailIcon />
            <span aria-hidden="true">{sendsTo.emails}</span>
          </span>
        )}
        {sendsTo.webhooks > 0 && (
          <span className="pl-jobs__channel">
            <WebhookIcon />
            <span aria-hidden="true">{sendsTo.webhooks}</span>
          </span>
        )}
        <span className="pl-jobs__sr">{sendsToWords(sendsTo)}</span>
      </span>
    </Td>
  );
}

/** The 28 px ⋯ at the right; the header and a row without one keep its space. */
function MenuCell({ menu }: { menu?: ReactNode }) {
  return <td className="pl-jobs__cell pl-jobs__menu">{menu}</td>;
}

function HeaderRow({ cols }: { cols: [string, Col][] }) {
  return (
    <tr className="pl-jobs__head">
      {cols.map(([label, col]) => (
        <th key={label} scope="col" className={`pl-jobs__th pl-jobs__col--${col} pl-t-label`}>{label}</th>
      ))}
      <td className="pl-jobs__th pl-jobs__menu" />
    </tr>
  );
}

function Row({ paused, selected, children }: { paused?: boolean; selected?: boolean | undefined; children: ReactNode }) {
  return <tr className="pl-jobs__row pl-t-body" data-paused={paused || undefined} data-selected={selected || undefined}>{children}</tr>;
}

export type JobTableProps = {
  /** The table's accessible name ("Alerts", "Reports", "Webhooks"). */
  label: string;
  /** The header variant of the row (`<AlertRow header />`). */
  header: ReactNode;
  /** The body rows. */
  children: ReactNode;
};

/** The table of a list page: the header row, then the body rows. It is as wide as its columns and scrolls sideways when the page is narrower. */
export function JobTable({ label, header, children }: JobTableProps) {
  return (
    <div className="pl-jobs-wrap">
      <table className="pl-jobs" aria-label={label}>
        <thead>{header}</thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export type AlertRowProps =
  | { header: true }
  | {
      header?: false;
      state: JobStateKind;
      name: string;
      /** "<dashboardTitle> · <widget title>". */
      context: string;
      /** `#/dashboards/<id>/alerts/<widgetId>/<alertId>`. */
      href: string;
      /** "Revenue (previous point) < 5,000". */
      condition: string;
      /** "1,240" over "checked 4 min ago"; "Couldn't check" over "Source unreachable (3×)"; "—" over the pause reason. */
      lastValue: JobCellLines;
      /** "Every 15 min". */
      checks: string;
      sendsTo: SendsTo;
      menu?: ReactNode;
      /** The run history panel of this job is open: the row stays highlighted. */
      selected?: boolean;
    };

/** A row of the Alerts page: State, Alert, Condition, Last value, Checks, Sends to and ⋯. */
export function AlertRow(p: AlertRowProps) {
  if (p.header) return <HeaderRow cols={[["State", "state"], ["Alert", "name"], ["Condition", "condition"], ["Last value", "last-value"], ["Checks", "checks"], ["Sends to", "sends"]]} />;
  return (
    <Row paused={p.state === "paused"} selected={p.selected}>
      <Td col="state"><JobState state={p.state} /></Td>
      <NameCell name={p.name} context={p.context} href={p.href} />
      <Td col="condition"><Lines lines={{ primary: p.condition }} /></Td>
      <Td col="last-value"><Lines lines={p.lastValue} /></Td>
      <Td col="checks"><Lines lines={{ primary: p.checks }} /></Td>
      <SendsToCell sendsTo={p.sendsTo} />
      <MenuCell menu={p.menu} />
    </Row>
  );
}

export type ReportRowProps =
  | { header: true }
  | {
      header?: false;
      /** A report is `ok`, `error` or `paused`. */
      state: Exclude<JobStateKind, "triggered">;
      name: string;
      /** "<dashboardTitle> · <cards> cards". */
      context: string;
      /** Opens the report dialog. */
      onOpen?: () => void;
      /** "Mondays at 08:30" over the time zone. */
      schedule: JobCellLines;
      /** "17 Nov, 08:30" over "3 of 3 cards"; "Failed today, 07:00" over "No card could be read"; "—". */
      lastSent: JobCellLines;
      /** `nextRunAt` in the report's time zone; when paused "—" with the reason below, as the Last value of an alert row. */
      next: string | JobCellLines;
      sendsTo: SendsTo;
      menu?: ReactNode;
      /** The run history panel of this job is open: the row stays highlighted. */
      selected?: boolean;
    };

/** A row of the Reports page: State, Report, Schedule, Last sent, Next, Sends to and ⋯. */
export function ReportRow(p: ReportRowProps) {
  if (p.header) return <HeaderRow cols={[["State", "state"], ["Report", "name"], ["Schedule", "schedule"], ["Last sent", "last-sent"], ["Next", "next"], ["Sends to", "sends"]]} />;
  return (
    <Row paused={p.state === "paused"} selected={p.selected}>
      <Td col="state"><JobState state={p.state} /></Td>
      <NameCell name={p.name} context={p.context} {...(p.onOpen && { onOpen: p.onOpen })} />
      <Td col="schedule"><Lines lines={p.schedule} /></Td>
      <Td col="last-sent"><Lines lines={p.lastSent} /></Td>
      <Td col="next"><Lines lines={typeof p.next === "string" ? { primary: p.next } : p.next} /></Td>
      <SendsToCell sendsTo={p.sendsTo} />
      <MenuCell menu={p.menu} />
    </Row>
  );
}

export type WebhookRowProps =
  | { header: true }
  | {
      header?: false;
      name: string;
      /** The host, with the port when it is not 443; never the path or the URL. */
      host: string;
      /** "2 alerts, 1 report" or "Not used". */
      usedBy: string;
      /** "Created 3 Nov", "Rotated 12 Nov", "Rotated today · old secret valid until 14:20". */
      secret: string;
      /** The admin's ⋯. The `editor` variant passes none: the space stays. */
      menu?: ReactNode;
    };

/** A row of Settings · Webhooks: Destination, Used by, Secret and ⋯. */
export function WebhookRow(p: WebhookRowProps) {
  if (p.header) return <HeaderRow cols={[["Destination", "name"], ["Used by", "used-by"], ["Secret", "secret"]]} />;
  return (
    <Row>
      <NameCell name={p.name} context={p.host} />
      <Td col="used-by"><Lines lines={{ primary: p.usedBy }} /></Td>
      <Td col="secret"><Lines lines={{ primary: p.secret }} /></Td>
      <MenuCell menu={p.menu} />
    </Row>
  );
}
