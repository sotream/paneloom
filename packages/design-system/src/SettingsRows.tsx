import { useId, useRef, type ReactNode } from "react";
import { Button } from "./Button.js";
import { Identifier } from "./Identifier.js";
import { BanIcon, CircleAlertIcon } from "./icons.js";
import { Tooltip } from "./Tooltip.js";

const present = (n: ReactNode) => n !== undefined && n !== null && n !== false && n !== "";

/** The error line of a row: the `circle-alert` icon and the text in `status-error`. A live region: a failed save appears after the person has acted and focus stays on the control. */
function ErrorLine({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="pl-settings-row__line pl-settings-row__line--error pl-t-label">
      <CircleAlertIcon />
      <span>{children}</span>
    </p>
  );
}

export type SettingsRowProps = {
  label: string;
  /** The line under the label. Replaced by `error` while there is one. */
  help?: ReactNode;
  /** The error line (what is wrong, ends in a full stop). An empty string is no error. */
  error?: string;
} & (
  | { control: "switch"; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }
  /** `value`: the text in the 88 px column ("Always sent", "Not sent", "2 columns"). Nothing in the row is clickable. */
  | { control: "status" | "value"; value: string }
  /** `children`: the control, under the help; there is no 88 px column, the label is first. */
  | { control: "segmented"; children: ReactNode }
);

/**
 * A row of a settings list (Figma 773:7924): a switch, status or value in a fixed 88 px column, centred on the first line of the label, and the label and help 16 px to its right; a `segmented` row has no column. Label `body-strong`, help and error `label`, a 1 px `border-default` line under each row.
 * A `switch` row has a hover and toggles when it is clicked anywhere (a link in the help excepted); its accessible name is the label and its description the help or the error.
 */
export function SettingsRow(p: SettingsRowProps) {
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);
  const hasError = p.error !== undefined && p.error !== "";
  const lineId = `${uid}-line`;
  const isSwitch = p.control === "switch";
  const line = hasError ? (
    <ErrorLine id={lineId}>{p.error}</ErrorLine>
  ) : present(p.help) ? (
    <p id={lineId} className="pl-settings-row__line pl-t-label">{p.help}</p>
  ) : null;
  return (
    <div
      className="pl-settings-row"
      data-control={p.control}
      onClick={(e) => {
        // a click on the control, its label or a link in the help is theirs; anything else on the row presses the switch
        if (isSwitch && !(e.target as HTMLElement).closest("a, input, label, button")) input.current?.click();
      }}
    >
      {p.control !== "segmented" && (
      <div className="pl-settings-row__control">
        {p.control === "switch" && (
          <input
            ref={input}
            id={`${uid}-input`}
            type="checkbox"
            role="switch"
            className="pl-switch"
            checked={p.checked}
            disabled={p.disabled}
            aria-describedby={line ? lineId : undefined}
            onChange={(e) => p.onChange(e.target.checked)}
          />
        )}
        {(p.control === "status" || p.control === "value") && <span className="pl-settings-row__value pl-t-body">{p.value}</span>}
      </div>
      )}
      <div className="pl-settings-row__text">
        {isSwitch ? (
          <label htmlFor={`${uid}-input`} className="pl-settings-row__label pl-t-body-strong">{p.label}</label>
        ) : (
          <span className="pl-settings-row__label pl-t-body-strong">{p.label}</span>
        )}
        {line}
        {p.control === "segmented" && <div className="pl-settings-row__segmented">{p.children}</div>}
      </div>
    </div>
  );
}

export type ColumnRowProps = {
  name: string;
  /** The logical type, shown in mono and `text-muted`. */
  type: string;
  /** An admin gets the switch; anyone else gets "Hidden" or "Always hidden" on a hidden row. */
  admin?: boolean;
  /** The column is hidden from the model. */
  hidden?: boolean;
  /** `setting`: hidden by the list in Settings (the admin may unhide it). `pattern`: hidden by a name pattern, always. */
  hiddenBy?: "setting" | "pattern";
  /** The table has the samples column. */
  showSamples?: boolean;
  /** The content of the samples cell while the column is not hidden. */
  samples?: ReactNode;
  /** The whole text of the samples cell, its tooltip: the cell is one line, cut with an ellipsis. */
  samplesTitle?: string;
  /** The reason of a pattern-hidden column: in the samples cell, or in a tooltip when there is none. */
  hiddenReason?: string;
  /** The error line of a failed save, in a second row under this one. */
  error?: string;
  /** The admin pressed the switch: `true` to hide the column. */
  onToggle?: (hide: boolean) => void;
  /** The switch cannot be used now (the settings are not loaded). */
  disabled?: boolean;
};

/** A row of the View data table (Figma 773:8905): the name, "Hide from model", the type and, with `showSamples`, the samples; and with `error` a second row under it. No hover, and a click on the row toggles nothing. */
export function ColumnRow({ name, type, admin = false, hidden = false, hiddenBy = "setting", showSamples = false, samples, samplesTitle, hiddenReason, error, onToggle, disabled = false }: ColumnRowProps) {
  const reasonId = useId();
  const pattern = hidden && hiddenBy === "pattern";
  const reason = !showSamples && pattern && hiddenReason ? hiddenReason : "";
  let hide: ReactNode = null;
  if (admin) {
    const sw = (
      <input type="checkbox" role="switch" className="pl-switch" aria-label={`Hide ${name} from model`} aria-describedby={reason ? reasonId : undefined} checked={hidden} disabled={pattern || disabled} onChange={(e) => onToggle?.(e.target.checked)} />
    );
    hide = reason ? (
      <Tooltip text={reason}><span tabIndex={0} className="pl-colrow__tip">{sw}</span></Tooltip>
    ) : sw;
  } else if (hidden) {
    const word = <span>{pattern ? "Always hidden" : "Hidden"}</span>;
    hide = reason ? <Tooltip text={reason}><span tabIndex={0} className="pl-colrow__tip">{word}</span></Tooltip> : word;
  }
  return (
    <>
      <tr className="pl-colrow pl-t-label" data-hidden={hidden || undefined} data-error={(error !== undefined && error !== "") || undefined}>
        <td className="pl-jobs__cell pl-colrow__name pl-t-body-strong"><Identifier>{name}</Identifier></td>
        <td className="pl-jobs__cell">{hide}{admin && reason && <span id={reasonId} className="pl-colrow__reason">{reason}</span>}</td>
        <td className="pl-jobs__cell pl-colrow__type pl-t-code">{type}</td>
        {showSamples && <td className="pl-jobs__cell pl-colrow__samples" title={hidden ? (pattern ? hiddenReason : undefined) : samplesTitle}>{hidden ? (pattern ? hiddenReason : "Hidden") : samples}</td>}
      </tr>
      {error !== undefined && error !== "" && (
        <tr className="pl-colrow pl-colrow--error">
          <td colSpan={showSamples ? 4 : 3} className="pl-jobs__cell"><ErrorLine>{error}</ErrorLine></td>
        </tr>
      )}
    </>
  );
}

export type TokenRowProps = {
  name: string;
  /** Under the name: "Created 4 Mar 2026". */
  created: string;
  role: string;
  expires: string;
  lastUsed: string;
  /** Revoked or expired: every cell is `text-subtle` and there is no button. */
  ended?: boolean;
  onRevoke?: () => void;
  /** The button's accessible name, for example "Revoke Nightly export". */
  revokeLabel?: string;
};

/** A row of the access tokens table (Figma 773:8505): Name over "Created …", Role, Expires, Last used and the ghost "Revoke" button with the `ban` icon. */
export function TokenRow({ name, created, role, expires, lastUsed, ended = false, onRevoke, revokeLabel }: TokenRowProps) {
  return (
    <tr className="pl-tokenrow pl-t-body" data-ended={ended || undefined}>
      <td className="pl-jobs__cell">
        <div className="pl-tokenrow__name">
          <span className="pl-tokenrow__primary pl-t-body-strong">{name}</span>
          <span className="pl-tokenrow__secondary">{created}</span>
        </div>
      </td>
      <td className="pl-jobs__cell">{role}</td>
      <td className="pl-jobs__cell">{expires}</td>
      <td className="pl-jobs__cell">{lastUsed}</td>
      <td className="pl-jobs__cell pl-tokenrow__action">
        {!ended && (
          <Button variant="ghost" size="s" icon={<BanIcon />} aria-label={revokeLabel} onClick={onRevoke}>
            Revoke
          </Button>
        )}
      </td>
    </tr>
  );
}
