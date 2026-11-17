import { isIP } from "node:net";

/** CR, LF, NUL, other C0, DEL and C1, line and paragraph separators, bidirectional controls. */
// eslint-disable-next-line no-control-regex -- the point is to match control characters
const CONTROL = /[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;
export const hasControlChars = (s: string): boolean => CONTROL.test(s);

const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/** A lower-case ASCII domain of at least two labels; the last label is not all digits (so not an IP). */
export function validDomain(d: string): boolean {
  const labels = d.split(".");
  return d.length <= 253 && labels.length >= 2 && labels.every((l) => LABEL.test(l)) && !/^[0-9]+$/.test(labels[labels.length - 1]!) && isIP(d) === 0;
}

/** An ASCII `addr-spec`: no name part, no quotes, no comment, no space, no control character. Returns it in lower case. */
export function checkAddress(a: string): string | undefined {
  if (a.length > 254) return undefined;
  const at = a.lastIndexOf("@");
  const local = a.slice(0, at);
  const domain = a.slice(at + 1);
  if (at < 1 || local.length > 64 || !LOCAL.test(local) || !validDomain(domain)) return undefined;
  return a.toLowerCase();
}

/** Parses `SMTP_ALLOWED_DOMAINS` (exact domains; an `xn--` form for an international one). */
export function parseAllowedDomains(raw: string): { ok: true; domains: string[] } | { ok: false; message: string } {
  const domains = raw.split(",").map((d) => d.trim().toLowerCase()).filter((d) => d !== "");
  const bad = domains.find((d) => !validDomain(d));
  return bad === undefined ? { ok: true, domains } : { ok: false, message: `${bad} is not a domain` };
}

export type RecipientProblem = { path: string; reason: "too_many" | "invalid" | "duplicate" | "recipient_not_allowed" };

/** At most 10 distinct valid addresses; the first problem names its JSON pointer. An empty `allowed` allows every domain. */
export function checkRecipients(list: readonly string[], allowed: readonly string[] = []): { ok: true; addresses: string[] } | { ok: false; problem: RecipientProblem } {
  if (list.length > 10) return { ok: false, problem: { path: "/recipients", reason: "too_many" } };
  const seen = new Set<string>();
  for (const [i, raw] of list.entries()) {
    const a = typeof raw === "string" ? checkAddress(raw) : undefined;
    const path = `/recipients/${i}`;
    if (a === undefined) return { ok: false, problem: { path, reason: "invalid" } };
    if (seen.has(a)) return { ok: false, problem: { path, reason: "duplicate" } };
    if (allowed.length > 0 && !allowed.includes(a.slice(a.lastIndexOf("@") + 1))) return { ok: false, problem: { path, reason: "recipient_not_allowed" } };
    seen.add(a);
  }
  return { ok: true, addresses: [...seen] };
}

export type MailFields = {
  from: string;
  to: string;
  subject: string;
  text: string;
  messageId: string;
  headers: { "Auto-Submitted": "auto-generated" };
  envelope: { from: string; to: [string] };
};

/**
 * Fields for the mail library, one recipient per message, no `Cc`/`Bcc`, `text/plain` only. Headers are
 * set from fields (the library encodes them), never joined; the subject is checked for control characters.
 */
export function mailFields(o: { from: string; to: string; subject: string; text: string; deliveryId: string }): MailFields | { class: "unsafe_text" } {
  const from = checkAddress(o.from);
  const to = checkAddress(o.to);
  if (from === undefined || to === undefined || hasControlChars(o.subject) || hasControlChars(o.deliveryId)) return { class: "unsafe_text" };
  return {
    from: o.from,
    to,
    subject: o.subject,
    text: o.text,
    messageId: `<${o.deliveryId}@${from.slice(from.lastIndexOf("@") + 1)}>`,
    headers: { "Auto-Submitted": "auto-generated" },
    envelope: { from: o.from, to: [to] },
  };
}
