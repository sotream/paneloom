import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ApiError } from "./api.js";

/** What a text value must satisfy: `empty` is the message of a missing value, `format` the message of a value that is there and wrong. */
export type Rule = { empty?: string; format?: (value: string) => string | undefined };

/**
 * The message a field shows. `armed` is true once the field was left with a value, or the form was submitted: before that nothing is
 * reported (the person is still typing the value for the first time, or never filled the field in); after it the message follows the value.
 */
export function validate(rule: Rule | undefined, value: string, armed: boolean): string | undefined {
  if (!rule || !armed) return undefined;
  return value.trim() === "" ? rule.empty : rule.format?.(value);
}

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/**
 * The validation policy of every form (form-components, "Validation timing"): a format error shows when the field is left, then follows the
 * value; an empty required field shows on submit; on submit every field is checked, nothing is sent while one is invalid, and focus goes to the
 * first invalid control in document order; an error of the server that belongs to a field is shown on it, takes focus, and goes away when the
 * field is edited. The submit button is never disabled by input.
 *
 * The hook owns the text values of the fields named in `initial`. Spread `field(key)` on a `TextInput` (and the like), put `form` on the `<form noValidate>`,
 * call `submit()` first in the submit handler (send only when it returns true), `fail(key, message)` for a server error on a field and `clear(key)` to empty
 * a field after a failure without reporting it (the password).
 */
export function useFormPolicy<K extends string>(rules: Partial<Record<K, Rule>>, initial: Record<K, string>) {
  const [values, setValues] = useState(initial);
  const [armed, setArmed] = useState<Partial<Record<K, boolean>>>({});
  const [server, setServer] = useState<Partial<Record<K, string>>>({});
  const [ask, setAsk] = useState(0);
  const form = useRef<HTMLFormElement>(null);

  // After the render that shows the errors: the first control marked invalid is the first in the document. With none invalid (a failure shown as a notice) and
  // focus lost (the button that was pressed was disabled while the request ran, which drops focus to the page), the first control of the form takes it:
  // focus must stay inside the dialog, or Escape and Tab no longer reach it.
  useEffect(() => {
    const el = form.current;
    if (ask === 0 || !el) return;
    const invalid = el.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (invalid) invalid.focus();
    else if (!el.contains(document.activeElement)) el.querySelector<HTMLElement>("input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])")?.focus();
  }, [ask]);

  const set = (k: K, value: string) => {
    setValues((p) => ({ ...p, [k]: value }));
    setServer((p) => ({ ...p, [k]: undefined }));
  };
  const error = (k: K) => server[k] ?? validate(rules[k], values[k], armed[k] === true);

  return {
    form,
    values,
    set,
    /** `value`, `error`, `onChange` and `onBlur` of one field. */
    field: (k: K) => ({
      value: values[k],
      error: error(k),
      onChange: (e: ChangeEvent<Control>) => set(k, e.target.value),
      onBlur: () => {
        if (values[k].trim() !== "") setArmed((p) => ({ ...p, [k]: true }));
      },
    }),
    /** Checks every field (or only `only`), shows every error, asks for focus on the first invalid one. True when the form may be sent. */
    submit: (only?: readonly K[]): boolean => {
      const keys = only ?? (Object.keys(rules) as K[]);
      setArmed((p) => ({ ...p, ...(Object.fromEntries(keys.map((k) => [k, true])) as Record<K, boolean>) }));
      setServer({});
      const bad = keys.some((k) => validate(rules[k], values[k], true) !== undefined);
      if (bad) setAsk((n) => n + 1);
      return !bad;
    },
    /** The server refused this field: show `message` on it and focus it. */
    fail: (k: K, message: string) => {
      setServer((p) => ({ ...p, [k]: message }));
      setAsk((n) => n + 1);
    },
    /** A failure that belongs to no field (a notice, the zone of a file): put focus on the first invalid control, else keep it inside the form. */
    refocus: () => setAsk((n) => n + 1),
    /** Empty a field and report nothing for it until the next submit. */
    clear: (k: K) => {
      set(k, "");
      setArmed((p) => ({ ...p, [k]: false }));
    },
  };
}

/** The message of the issue of a `400` at `path`, when the server sent one (its sentences are fixed and hold no value). */
export function issueMessage(e: unknown, path: string): string | undefined {
  const issues = e instanceof ApiError ? e.body?.["issues"] : undefined;
  const hit = Array.isArray(issues) ? issues.find((i: unknown) => (i as { path?: unknown })?.path === path) : undefined;
  const m = (hit as { message?: unknown } | undefined)?.message;
  return typeof m === "string" && m !== "" ? m : undefined;
}

/** The paths of the issues of a `400` (`/key`, `/name`). Never their messages: those are the server's text. */
export function issuePaths(e: unknown): string[] {
  const issues = e instanceof ApiError ? e.body?.["issues"] : undefined;
  return Array.isArray(issues) ? issues.flatMap((i: unknown) => (typeof (i as { path?: unknown })?.path === "string" ? [(i as { path: string }).path] : [])) : [];
}
