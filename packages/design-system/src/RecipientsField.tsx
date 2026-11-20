import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { CloseIcon } from "./icons.js";
import { FormField } from "./FormField.js";

export const MAX_RECIPIENTS = 10;
export const RECIPIENT_MESSAGES = {
  plain: "Enter one plain address, like name@example.com.",
  max: "Up to 10 addresses.",
  domains: (domains: readonly string[]) => `This server only sends to: ${domains.join(", ")}.`,
} as const;

const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/** An ASCII address with no name part, the server's rule (`notify/email.ts` `checkAddress`): a local part, "@" and a domain of two labels or more, not an IP. */
export function isPlainAddress(a: string): boolean {
  const at = a.lastIndexOf("@");
  const local = a.slice(0, at);
  const labels = a.slice(at + 1).split(".");
  return a.length <= 254 && at >= 1 && local.length <= 64 && LOCAL.test(local) && labels.length >= 2 && labels.every((l) => LABEL.test(l)) && !/^[0-9]+$/.test(labels[labels.length - 1] ?? "");
}

const domainOf = (a: string) => a.slice(a.lastIndexOf("@") + 1).toLowerCase();

/** Adds the entries of a typed or pasted text (split on spaces, commas and semicolons) to the list: a duplicate (case-insensitive) is merged silently, and the list stops at 10. */
export function addRecipients(list: readonly string[], text: string): { list: string[]; overflow: boolean } {
  const out = [...list];
  let overflow = false;
  for (const entry of text.split(/[\s,;]+/).filter(Boolean)) {
    if (out.some((a) => a.toLowerCase() === entry.toLowerCase())) continue;
    if (out.length >= MAX_RECIPIENTS) overflow = true;
    else out.push(entry);
  }
  return { list: out, overflow };
}

/** Why a chip is `invalid`: not a plain address, or a domain the server does not send to (an empty `allowedDomains` allows any). */
export function recipientProblem(address: string, allowedDomains: readonly string[] = []): "plain" | "domains" | undefined {
  if (!isPlainAddress(address)) return "plain";
  if (allowedDomains.length > 0 && !allowedDomains.some((d) => d.toLowerCase() === domainOf(address))) return "domains";
  return undefined;
}

export type RecipientChipProps = {
  address: string;
  /** A 1 px `status-error` border inside; the reason is the field's message, not text on the chip. */
  invalid?: boolean;
  /** Selected by the first Backspace in the empty input; the second removes it. */
  selected?: boolean;
  onRemove: () => void;
};

/** A 24 px chip: the address and a remove button ("Remove <address>", a 20 px hit box). */
export function RecipientChip({ address, invalid = false, selected = false, onRemove }: RecipientChipProps) {
  return (
    <span className="pl-rchip pl-t-label" data-invalid={invalid || undefined} data-selected={selected || undefined}>
      <span className="pl-rchip__text">{address}</span>
      <button type="button" className="pl-rchip__remove" aria-label={`Remove ${address}`} onClick={onRemove}>
        <CloseIcon size={12} />
      </button>
    </span>
  );
}

export type RecipientsFieldProps = {
  /** Default "Email". */
  label?: string;
  value: readonly string[];
  onChange: (list: string[]) => void;
  /** `jobs.email.allowedDomains`; empty or absent: any domain. */
  allowedDomains?: readonly string[];
  /** The hint while nothing is wrong. Default "Up to 10 addresses." */
  help?: string;
  /** A server error for the field (`/recipients`); it wins over the field's own messages. */
  error?: string;
  /** Chips the server refused (`/recipients/<i>`): drawn `invalid`. */
  invalidIndexes?: readonly number[];
  id?: string;
};

/**
 * Up to 10 addresses as chips, in a frame that looks like a `TextField` and grows. Enter, comma, space, a paste or leaving the field add the typed text as chips;
 * Backspace in the empty input selects the last chip and a second Backspace removes it. The messages are the `FormField` line under it.
 */
export function RecipientsField({ label = "Email", value, onChange, allowedDomains = [], help = RECIPIENT_MESSAGES.max, error, invalidIndexes = [], id }: RecipientsFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [selected, setSelected] = useState(false);
  const [overflow, setOverflow] = useState(false);
  // what the polite live region says: the first Backspace selects the last chip, the second removes it
  const [announce, setAnnounce] = useState("");
  const endSelection = () => {
    setSelected(false);
    setAnnounce("");
  };

  const problems = value.map((a) => recipientProblem(a, allowedDomains));
  const message =
    error ||
    (problems.includes("plain") ? RECIPIENT_MESSAGES.plain : problems.includes("domains") ? RECIPIENT_MESSAGES.domains(allowedDomains) : overflow ? RECIPIENT_MESSAGES.max : "");

  const commit = (text: string) => {
    setDraft("");
    if (text.trim() === "") return;
    const next = addRecipients(value, text);
    setOverflow(next.overflow);
    if (next.list.length !== value.length) onChange(next.list);
  };
  const remove = (i: number) => {
    setSelected(false);
    setOverflow(false);
    onChange(value.filter((_, j) => j !== i));
    input.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && draft === "" && value.length > 0) {
      e.preventDefault();
      const last = value[value.length - 1] as string;
      if (selected) {
        remove(value.length - 1);
        setAnnounce(`${last} removed.`);
      } else {
        setSelected(true);
        setAnnounce(`Press Backspace again to remove ${last}.`);
      }
      return;
    }
    endSelection();
    if (e.key === "Enter" || e.key === "," || e.key === " ") {
      if (e.key !== "Enter" || draft.trim() !== "") e.preventDefault();
      commit(draft);
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    commit(`${draft} ${e.clipboardData.getData("text")}`);
  };

  return (
    <FormField label={label} help={help} error={message} id={id}>
      {(c) => (
        <div className="pl-recipients" data-state={c.state} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
          {value.map((a, i) => (
            <RecipientChip key={a} address={a} invalid={problems[i] !== undefined || invalidIndexes.includes(i)} selected={selected && i === value.length - 1} onRemove={() => remove(i)} />
          ))}
          <input
            ref={input}
            id={c.id}
            aria-describedby={c["aria-describedby"]}
            aria-invalid={c["aria-invalid"]}
            className="pl-recipients__input pl-t-control"
            type="text"
            inputMode="email"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            placeholder="Add email address"
            value={draft}
            onChange={(e) => {
              endSelection();
              setDraft(e.target.value);
            }}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onBlur={() => {
              endSelection();
              commit(draft);
            }}
          />
          <span className="pl-recipients__status" role="status" aria-live="polite">
            {announce}
          </span>
        </div>
      )}
    </FormField>
  );
}
