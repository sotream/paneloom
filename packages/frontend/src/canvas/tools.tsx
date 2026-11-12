import { useEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { ApiError, isAbort } from "../api.js";
import { useEnv } from "../env.js";
import { REFINE_PLACEHOLDER, errorText, modelFailure } from "../messages.js";
import type { Clarification, Dashboard } from "../types.js";
import { Button, Notice } from "../ui/index.js";
import { withClarification } from "./clarify.js";

const LIMIT = 1000;
/** The counter shows only when the text is this close to the limit. */
const NEAR = 900;
const FAILED = "The change could not be applied. The widget is unchanged.";

export function EditForm({
  dashboardId,
  widget,
  onApplied,
  onGone,
  initial = "",
}: {
  dashboardId: string;
  widget: Widget;
  onApplied: (version: number, dashboard: Dashboard) => void;
  /** The widget or dashboard no longer exists: the canvas reloads. */
  onGone: () => void;
  /** Text the field starts with, for example a sentence to change. */
  initial?: string;
}) {
  const { api } = useEnv();
  const form = useRef<HTMLFormElement>(null);
  const [text, setText] = useState(initial);
  // a sentence put in by "Change" on an assumption: the field takes focus with the caret at the end, so typing and Esc work at once
  useEffect(() => {
    const t = initial ? form.current?.querySelector("textarea") : null;
    if (!t) return;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  }, [initial]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [ask, setAsk] = useState<Clarification>();
  // The instruction as sent so far (grows by one clarification line each round) and how many rounds there were.
  const sent = useRef({ base: "", rounds: 0 });
  const ctl = useRef<AbortController | undefined>(undefined);
  // No abort on unmount: closing the panel mid-request must not drop an edit the server may already have saved; its answer still reaches `onApplied`.

  async function send(instruction: string, rounds: number) {
    const c = new AbortController();
    ctl.current = c;
    setBusy(true);
    setError(undefined);
    setAsk(undefined);
    sent.current = { base: instruction, rounds };
    try {
      const body = rounds ? { instruction, priorClarifications: rounds } : { instruction };
      const res = await api.editWidget(dashboardId, widget.id, body, c.signal);
      if (res.status === "ok") onApplied(res.version, res.dashboard);
      else if (res.status === "clarification") setAsk(res.clarification);
      else {
        const model = modelFailure[res.error.code];
        setError(model ? `${model} ${FAILED}` : FAILED);
      }
    } catch (e) {
      if (isAbort(e)) return;
      if (e instanceof ApiError && (e.code === "widget_not_found" || e.code === "dashboard_not_found")) {
        setError("That widget no longer exists.");
        onGone();
      } else setError(errorText(e));
    } finally {
      if (ctl.current === c) setBusy(false);
    }
  }

  const over = text.length > LIMIT;
  return (
    <form
      ref={form}
      className="edit-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && !over && !busy) void send(text.trim(), 0);
      }}
    >
      <div className="field">
        <textarea
          aria-label="What should change?"
          placeholder={REFINE_PLACEHOLDER}
          value={text}
          disabled={busy}
          aria-invalid={over ? true : undefined}
          aria-describedby={[over ? "refine-error" : "", text.length >= NEAR ? "refine-help" : ""].filter(Boolean).join(" ") || undefined}
          onChange={(e) => setText(e.target.value)}
        />
        {over && (
          <p id="refine-error" className="field-error">
            Use at most 1000 characters.
          </p>
        )}
        {text.length >= NEAR && <p id="refine-help" className="help">{`${text.length} / ${LIMIT}`}</p>}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {ask && (
        <div className="clarify">
          <p>{ask.question}</p>
          <div className="actions">
            {ask.options.map((o) => (
              <Button key={o} onClick={() => void send(withClarification(sent.current.base, ask.question, o, LIMIT), sent.current.rounds + 1)}>
                {o}
              </Button>
            ))}
          </div>
        </div>
      )}
      {busy ? (
        <div className="actions">
          <span role="status">Applying the change...</span>
          <Button onClick={() => ctl.current?.abort()}>Cancel</Button>
        </div>
      ) : (
        <div className="actions actions--end">
          <Button type="submit" disabled={!text.trim() || over}>
            Refine
          </Button>
        </div>
      )}
    </form>
  );
}
