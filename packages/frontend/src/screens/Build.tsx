import { useEffect, useRef, useState } from "react";
import { ApiError, isAbort } from "../api.js";
import { DashboardCanvas } from "../canvas/index.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { REQUEST_VISIBLE, errorText, modelFailure, modelFailureDefault, sourceErrors } from "../messages.js";
import type { Clarification, DashboardRecord, GenerateResponse, Outcome } from "../types.js";
import { Button, Notice, Screen, SelectInput, Skeleton, TextArea } from "../ui/index.js";
import { useDashboardHeader } from "./dashboard-header.js";

type Shown = Pick<DashboardRecord, "id" | "version" | "dashboard"> & { title: string; sourceId?: string; updatedAt?: string };

const MAX = 2000;
// The model layer stops asking after two clarifications.
const MAX_CLARIFICATIONS = 2;

/** The request the model sees: the person's text, cut so everything stays within 2000 characters, then the answers. */
export function withClarifications(text: string, lines: string[]): string {
  const tail = lines.join("");
  if (tail.length >= MAX) return tail.slice(tail.length - MAX);
  return text.slice(0, MAX - tail.length) + tail;
}

const plural = (n: number) => `${n} ${n === 1 ? "issue" : "issues"}`;

export function Build({ id }: { id?: string }) {
  const { api, replace, now } = useEnv();
  const editor = useCan("editor");
  const [sources, reloadSources] = useLoad((s) => api.listSources(s), []);
  const [sourceId, setSourceId] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [clarify, setClarify] = useState<Clarification | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [built, setBuilt] = useState<{ partial: Outcome[] } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const ctl = useRef<AbortController | null>(null);
  const last = useRef<{ request: string; prior: number } | null>(null);
  const base = useRef("");

  const list = sources.state === "ok" ? sources.data.sources : [];
  const chosen = list.find((s) => s.id === sourceId) ?? list[0];

  // Open by id (not for a dashboard this screen just built).
  useEffect(() => {
    if (!id) {
      setShown(null);
      return;
    }
    if (shown?.id === id) return;
    const c = new AbortController();
    setNotFound(false);
    setLoadError(false);
    api.getDashboard(id, c.signal).then(
      (r) => {
        setShown({ id: r.id, version: r.version, dashboard: r.dashboard, title: r.title, sourceId: r.sourceId, updatedAt: r.updatedAt });
        setSourceId(r.sourceId);
        setBuilt(null);
      },
      (e: unknown) => {
        if (isAbort(e)) return;
        if (e instanceof ApiError && e.code === "dashboard_not_found") setNotFound(true);
        else setLoadError(true);
      },
    );
    return () => c.abort();
    // `shown` is read to skip a reload; only the route id and a retry should restart it.
  }, [id, api, reloadKey]);

  useEffect(() => () => ctl.current?.abort(), []);

  async function run(request: string, prior: number) {
    if (!chosen) return;
    last.current = { request, prior };
    const c = new AbortController();
    ctl.current = c;
    setBusy(true);
    setError(undefined);
    setBuilt(null);
    setClarify(null);
    try {
      const body = { sourceId: chosen.id, request, ...(prior > 0 ? { priorClarifications: prior } : {}) };
      const res: GenerateResponse = await api.generate(body, c.signal);
      if (res.status === "clarification") {
        setClarify(res.clarification);
      } else if (res.status === "failed") {
        const code = res.error.code;
        if (code !== "provider_cancelled") setError(modelFailure[code] ?? modelFailureDefault);
      } else {
        setShown({ id: res.dashboardId, version: res.version, dashboard: res.dashboard, title: res.dashboard.title, sourceId: chosen.id, updatedAt: new Date(now()).toISOString() });
        setBuilt({ partial: res.status === "partial" ? res.widgets.filter((w) => w.status !== "ok") : [] });
        setLines([]);
        replace(`#/dashboards/${encodeURIComponent(res.dashboardId)}`);
      }
    } catch (e) {
      if (!isAbort(e)) setError(errorText(e, sourceErrors));
    } finally {
      if (ctl.current === c) {
        ctl.current = null;
        setBusy(false);
      }
    }
  }

  const submit = () => {
    const t = text.trim();
    if (!t || busy || !chosen) return;
    base.current = t;
    setLines([]);
    void run(t, 0);
  };

  const answer = (c: Clarification, option: string) => {
    const next = [...lines, `\n\nClarification: ${c.question} - ${option}`];
    setLines(next);
    void run(withClarifications(base.current, next), next.length);
  };

  // a new version (an edit, an undo, a rename) is dated now: the list answers with the server's time when the page is next opened
  const onRecord = (r: Pick<DashboardRecord, "id" | "version" | "dashboard">) =>
    setShown((s) => (s ? { ...s, ...r, title: r.dashboard.title, updatedAt: new Date(now()).toISOString() } : s));
  const header = useDashboardHeader({
    record: id ? shown : null,
    sourceName: list.find((s) => s.id === shown?.sourceId)?.name ?? "",
    updatedAt: shown?.updatedAt,
    onRecord,
  });

  if (notFound) {
    return (
      <Screen title="Dashboard not found">
        <p>
          <a href="#/dashboards">Go to Dashboards</a>
        </p>
      </Screen>
    );
  }

  return (
    <Screen
      title={id ? (shown?.title ?? "Dashboard") : "New dashboard"}
      {...(id && { back: <a href="#/dashboards">‹ Dashboards</a> })}
      {...(id && shown && { meta: header.meta, actions: header.actions, titleEditor: header.titleEditor })}
    >
      {id && header.overlays}
      {sources.state === "loading" && <Skeleton label="Loading sources..." />}
      {sources.state === "error" && (
        <>
          <Notice tone="danger">The sources could not be loaded.</Notice>
          <Button onClick={reloadSources}>Try again</Button>
        </>
      )}
      {!editor && !id && (
        <p>
          Your role can view dashboards but not build them. <a href="#/dashboards">Go to Dashboards</a>
        </p>
      )}
      {editor && sources.state === "ok" && list.length === 0 && (
        <p>
          Connect a data source first. <a href="#/sources">Go to Sources</a>
        </p>
      )}
      {editor && !id && sources.state === "ok" && list.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {list.length > 1 && (
            <SelectInput label="Data source" value={chosen?.id ?? ""} onChange={(e) => setSourceId(e.target.value)}>
              {list.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectInput>
          )}
          <TextArea
            label="Describe your dashboard"
            help={
              <>
                Say what you want to see. Be specific about the period and the measure.
                <br />
                {REQUEST_VISIBLE}
              </>
            }
            maxLength={MAX}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setLines([]);
              setClarify(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <div className="actions">
            <Button type="submit" variant="primary" disabled={busy || text.trim() === ""}>
              Build dashboard
            </Button>
            {busy && (
              <Button onClick={() => ctl.current?.abort()}>Cancel</Button>
            )}
          </div>
        </form>
      )}

      {busy && <Notice>Building your dashboard...</Notice>}
      {error && (
        <>
          <Notice tone="danger">{error}</Notice>
          {last.current && <Button onClick={() => void run(last.current!.request, last.current!.prior)}>Try again</Button>}
        </>
      )}
      {clarify && !busy && (
        <div>
          <p>{clarify.question}</p>
          {lines.length < MAX_CLARIFICATIONS ? (
            <div className="actions">
              {clarify.options.map((o) => (
                <Button key={o} onClick={() => answer(clarify, o)}>
                  {o}
                </Button>
              ))}
            </div>
          ) : (
            <p className="help">Rephrase your request to answer this.</p>
          )}
        </div>
      )}
      {built && !busy && <Notice>Dashboard built.</Notice>}
      {built && built.partial.length > 0 && (
        <Notice heading="Some widgets could not be built">
          <ul>
            {built.partial.map((w) => (
              <li key={w.index}>
                <span>{`${w.component ?? w.id ?? `Widget ${w.index + 1}`} was left out`}</span> <span>{plural(w.issues?.length ?? 0)}</span>
              </li>
            ))}
          </ul>
          <p>Describe the missing part again, or edit another widget.</p>
        </Notice>
      )}

      {loadError && (
        <>
          <Notice tone="danger">The dashboard could not be loaded.</Notice>
          <Button onClick={() => setReloadKey((n) => n + 1)}>Try again</Button>
        </>
      )}
      {shown ? (
        <DashboardCanvas key={shown.id} record={shown} onRecord={onRecord} />
      ) : (
        editor && !loadError && !id && !busy && sources.state === "ok" && list.length > 0 && <p>Your dashboard will appear here.</p>
      )}
    </Screen>
  );
}
