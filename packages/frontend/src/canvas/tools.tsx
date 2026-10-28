import { useEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { ApiError, isAbort } from "../api.js";
import { useEnv } from "../env.js";
import { errorText, modelFailure } from "../messages.js";
import type { Clarification, Dashboard, RunResult } from "../types.js";
import { Button, Notice, TextArea } from "../ui/index.js";
import { withClarification } from "./clarify.js";

export function QueryView({ title, result }: { title: string; result: RunResult }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="region" aria-label={`Query of ${title}`} className="query-view">
      <pre>{result.sql}</pre>
      {result.params.length ? (
        <ul>
          {result.params.map((p, i) => (
            <li key={i}>{`$${i + 1}: ${typeof p === "object" ? JSON.stringify(p) : String(p)}`}</li>
          ))}
        </ul>
      ) : (
        <p>No parameters.</p>
      )}
      <Button
        onClick={() => {
          void navigator.clipboard?.writeText(result.sql).then(() => setCopied(true), () => {});
        }}
      >
        Copy SQL
      </Button>
      {copied && <span role="status">Copied.</span>}
      <p className="help">This query is read-only: it runs on a read-only connection.</p>
    </div>
  );
}

const LIMIT = 1000;
const FAILED = "The change could not be applied. The widget is unchanged.";

export function EditForm({
  dashboardId,
  widget,
  onApplied,
  onGone,
  onClose,
}: {
  dashboardId: string;
  widget: Widget;
  onApplied: (version: number, dashboard: Dashboard) => void;
  /** The widget or dashboard no longer exists: the canvas reloads. */
  onGone: () => void;
  onClose: () => void;
}) {
  const { api } = useEnv();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [ask, setAsk] = useState<Clarification>();
  // The instruction as sent so far (grows by one clarification line each round) and how many rounds there were.
  const sent = useRef({ base: "", rounds: 0 });
  const ctl = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => ctl.current?.abort(), []);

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
      className="edit-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && !over && !busy) void send(text.trim(), 0);
      }}
    >
      <TextArea
        label="What should change?"
        value={text}
        onChange={(e) => setText(e.target.value)}
        error={over ? "Use at most 1000 characters." : undefined}
        help={`${text.length} / ${LIMIT}`}
        disabled={busy}
      />
      <p className="help">Only this widget changes.</p>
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
        <div className="actions">
          <Button type="submit" variant="primary" disabled={!text.trim() || over}>
            Apply
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      )}
    </form>
  );
}
