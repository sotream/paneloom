import type { FormEvent, ReactNode } from "react";
import { Button } from "./Button.js";
import { ChevronLeftIcon, PlayIcon, PlusIcon, SendIcon } from "./icons.js";
import { JobState, type JobStateKind } from "./JobState.js";

export type AlertItemProps = {
  state: JobStateKind;
  name: string;
  /** Line 2, the rule in words: "Above 3% · every 15 min · 1 address, 1 webhook". */
  rule: string;
  /** Line 3: the value read and when ("4.2% now · triggered at 09:12"); for `error` the short text of the class ("Source unreachable", shown as "Couldn't check: <text>"); for `paused` the row text of the pause reason. No line 3 when absent (a `manual` pause). */
  detail?: string;
  /** `error`: the checks failed in a row; " (<n>×)" follows the text when it is above 1. */
  failedChecks?: number;
  /** Opens the alert's form. */
  onOpen?: () => void;
  /** The ⋯ (a `Menu` with Run now, Send test, Pause or Resume, Delete alert); a sibling of the item's button, not inside it. */
  menu?: ReactNode;
};

/** One alert of the selected widget: a button over the item that opens its form, and the ⋯ at its right. */
export function AlertItem({ state, name, rule, detail, failedChecks = 0, onOpen, menu }: AlertItemProps) {
  const line3 = state === "error" ? `Couldn't check: ${detail}${failedChecks > 1 ? ` (${failedChecks}×)` : ""}` : detail;
  return (
    <li className="pl-alert-item" data-state={state}>
      <button type="button" className="pl-alert-item__open" onClick={onOpen}>
        <span className="pl-alert-item__head">
          <JobState state={state} />{" "}
          <span className="pl-alert-item__name pl-t-body-strong">{name}</span>
        </span>{" "}
        <span className="pl-alert-item__rule pl-t-label">{rule}</span>
        {line3 && <>{" "}<span className="pl-alert-item__detail pl-t-label">{line3}</span></>}
      </button>
      {menu && <span className="pl-alert-item__menu">{menu}</span>}
    </li>
  );
}

export type AlertsPanelView = "list" | "empty" | "form-new" | "form-edit";

export type AlertsPanelProps = {
  view: AlertsPanelView;
  /** "New alert" in `list` and `empty`. */
  onNew?: () => void;
  /** `list`: the `AlertItem`s, sorted by the app. The forms: the fields, in order. */
  children?: ReactNode;
  /** `form-edit`: the title is the alert's state and name. */
  state?: JobStateKind;
  name?: string;
  /** The forms: "‹ Alerts" and Cancel. */
  onBack?: () => void;
  /** The forms: Create alert or Save (the form's submit). */
  onSubmit?: () => void;
  /** `form-edit`: Run now and Send test (absent on a new alert: the server runs saved alerts only). */
  onRunNow?: () => void;
  onSendTest?: () => void;
  /** The forms: a `Notice` above the footer (the Run now result, a refusal). */
  notice?: ReactNode;
  /** The forms: the buttons are disabled while a request runs. */
  busy?: boolean;
};

/** The body of the inspector's Alerts tab, in four views. Props and slots only: the app fetches, sorts and routes. */
export function AlertsPanel(p: AlertsPanelProps) {
  const newAlert = (
    <Button size="s" icon={<PlusIcon />} onClick={p.onNew}>
      New alert
    </Button>
  );
  if (p.view === "list" || p.view === "empty") {
    return (
      <div className="pl-alerts-panel" data-view={p.view}>
        <div className="pl-alerts-panel__head">
          <h3 className="pl-alerts-panel__heading pl-t-title">Alerts</h3>
          {p.view === "list" && newAlert}
        </div>
        {p.view === "list" ? (
          <>
            <p className="pl-alerts-panel__line pl-t-label">Checked on the server every few minutes, without dashboard filters.</p>
            <ul className="pl-alerts-panel__list">{p.children}</ul>
          </>
        ) : (
          <>
            <p className="pl-alerts-panel__empty pl-t-body">Get an email or a webhook when this number crosses a threshold. The server checks it every few minutes, without dashboard filters.</p>
            <div>{newAlert}</div>
          </>
        )}
      </div>
    );
  }
  const edit = p.view === "form-edit";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    p.onSubmit?.();
  };
  return (
    <div className="pl-alerts-panel" data-view={p.view}>
      <div className="pl-alerts-panel__title-block">
        <Button variant="ghost" size="s" className="pl-alerts-panel__back" icon={<ChevronLeftIcon />} onClick={p.onBack}>
          Alerts
        </Button>
        <h3 className="pl-alerts-panel__title pl-t-title">
          {edit && p.state && <JobState state={p.state} />}
          {edit && p.state && " "}
          <span>{edit ? p.name : "New alert"}</span>
        </h3>
      </div>
      <form className="pl-alerts-panel__form" noValidate onSubmit={submit}>
        {p.children}
        {p.notice}
        <div className="pl-alerts-panel__footer">
          {edit && (
            <>
              <Button variant="ghost" size="s" icon={<PlayIcon />} disabled={p.busy} onClick={p.onRunNow}>
                Run now
              </Button>
              <Button variant="ghost" size="s" icon={<SendIcon />} disabled={p.busy} onClick={p.onSendTest}>
                Send test
              </Button>
            </>
          )}
          <span className="pl-alerts-panel__spacer" />
          <Button size="s" onClick={p.onBack}>Cancel</Button>
          <Button variant="primary" size="s" type="submit" disabled={p.busy}>
            {edit ? "Save" : "Create alert"}
          </Button>
        </div>
      </form>
    </div>
  );
}
