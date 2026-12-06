import { SegmentedControl, TabAction } from "@paneloom/design-system";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useCan, useEnv, useJobs } from "../env.js";
import { useLoad, type Load } from "../hooks.js";
import { ApiError } from "../api.js";
import { CATEGORY_VALUES_HELP, QUALITY_SIGNALS_HELP, errorText, SETTING_NOT_SAVED, SETTINGS_INVALID } from "../messages.js";
import type { SettingsView, TokenView } from "../types.js";
import type { SettingsTab } from "../router.js";
import { modelLabel } from "../model-name.js";
import { useTheme, type ThemeChoice } from "../theme.js";
import { AccessTokens } from "./Access.js";
import { Webhooks } from "./Webhooks.js";
import { Activity } from "./Activity.js";
import { NotFound } from "./NotFound.js";
import { Button, Dialog, DialogBody, DialogFooter, Notice, Screen, Skeleton, Switch, TextArea } from "../ui/index.js";

const LINES = "Use up to 100 lines of 1 to 128 characters.";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "general", label: "General settings" },
  { id: "data-privacy", label: "Data & privacy" },
  { id: "access-tokens", label: "Access tokens" },
  { id: "webhooks", label: "Webhooks" },
  { id: "activity", label: "Activity" },
];

export function Settings({ tab }: { tab: SettingsTab }) {
  const { api, me, replace } = useEnv();
  const [load, reload] = useLoad((s) => api.getSettings(s), []);
  // the Access tokens tab is for an admin; for anyone else the tab is absent and its address is not found
  const admin = me === undefined || me.role === "admin";
  // Webhooks is for an editor and an admin (the role must be known: a viewer makes no call to /webhooks)
  const jobs = useJobs();
  // the tab bar's actions open the dialogs of their tabs ("Add webhook", "Create token"); the token list is read here because the action shows only while it has a token
  const [adding, setAdding] = useState<"webhook" | "token">();
  const wantTokens = tab === "access-tokens" && me?.role === "admin";
  const [read, reloadTokens] = useLoad(async (s) => (wantTokens ? await api.listTokens(s) : undefined), [wantTokens]);
  // nothing is read for another tab or until the role is known: that is "loading", never an empty list
  // while it is read again (after a create or a revoke) the last list stays, so the tab keeps its action and its focus, with no skeleton
  const last = useRef<{ tokens: TokenView[] }>(undefined);
  if (!wantTokens || (read.state === "ok" && read.data)) last.current = read.state === "ok" ? read.data : undefined;
  const tokens: Load<{ tokens: TokenView[] }> = last.current && read.state !== "error" ? { state: "ok", data: last.current } : read.state === "ok" ? { state: "loading" } : read;
  useEffect(() => setAdding(undefined), [tab]);
  if (tab === "access-tokens" && !admin) return <NotFound />;
  if (tab === "webhooks" && me !== undefined && !jobs) return <NotFound />;
  // Activity is for an admin whose role is known: anyone else gets the not-found screen and no request to /runs (activity-log "The Activity tab")
  if (tab === "activity" && me !== undefined && me.role !== "admin") return <NotFound />;
  const items = TABS.filter((t) => (t.id !== "access-tokens" || admin) && (t.id !== "webhooks" || jobs) && (t.id !== "activity" || me?.role === "admin"));
  // the tab's main action, at the right of the tab bar: none on General, Data & privacy and Activity, on Webhooks for an editor or with webhooks off, on Access tokens with no token (the empty state has it)
  const action =
    tab === "webhooks" && me?.role === "admin" && load.state === "ok" && load.data.jobs?.webhooks.available ? (
      <TabAction label="Add webhook" onClick={() => setAdding("webhook")} />
    ) : tab === "access-tokens" && wantTokens && tokens.state === "ok" && tokens.data.tokens.length > 0 ? (
      <TabAction label="Create token" onClick={() => setAdding("token")} />
    ) : undefined;
  return (
    <Screen title="Settings" width="page" list tabs={{ label: "Settings", items, value: tab, onChange: (id) => replace(`#/settings/${id}`), ...(action && { action }) }}>
      {tab === "activity" ? (
        me === undefined ? <Skeleton /> : <Activity />
      ) : tab === "access-tokens" ? (
        <AccessTokens load={tokens} reload={reloadTokens} creating={adding === "token"} onCreate={() => setAdding("token")} onCreateClose={() => setAdding(undefined)} />
      ) : tab === "webhooks" ? (
        me === undefined || load.state === "loading" ? <Skeleton /> : <Webhooks jobs={load.state === "ok" ? load.data.jobs : undefined} adding={adding === "webhook"} onAddClose={() => setAdding(undefined)} />
      ) : (
        <>
          {tab === "general" && <General model={load.state === "ok" ? load.data.model : undefined} />}
          {load.state === "loading" && tab === "data-privacy" && <Skeleton />}
          {load.state === "error" && (
            <>
              <Notice tone="error">The settings could not be loaded.</Notice>
              <Button onClick={reload}>Try again</Button>
            </>
          )}
          {load.state === "ok" && tab === "data-privacy" && <SettingsBody initial={load.data} />}
        </>
      )}
    </Screen>
  );
}

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** General: the theme (a choice kept in this browser) and the model that builds dashboards, read-only. */
function General({ model }: { model: SettingsView["model"] | undefined }) {
  const { choice, set } = useTheme();
  return (
    <>
      <div className="theme-choice">
        <SegmentedControl label="Theme" options={THEMES} value={choice} onChange={(v) => set(v as ThemeChoice)} />
        <p className="help">System follows your device. The choice is kept in this browser only.</p>
      </div>
      {model && (
        <section aria-labelledby="model">
          <h2 id="model">Model</h2>
          <p>{modelLabel(model.provider, model.model)}</p>
          <p className="help">
            What is sent to it is set in <a href="#/settings/data-privacy">Data &amp; privacy</a>.
          </p>
        </section>
      )}
    </>
  );
}

type SwitchKey = "includeSamples" | "categoryValues" | "qualitySignals";

const SWITCHES: Record<SwitchKey, { label: string; help: string; what: string }> = {
  includeSamples: {
    label: "Send sample values to the model",
    help: "Up to 5 example values per column help the model, and they leave this machine if the model is remote.",
    what: "Sample values",
  },
  categoryValues: { label: "Send category values", help: CATEGORY_VALUES_HELP, what: "Category values" },
  qualitySignals: { label: "Send row counts and data checks", help: QUALITY_SIGNALS_HELP, what: "Row counts and data checks" },
};

/** The question before a privacy switch is turned on with a remote model. Focus starts on Cancel; Escape, the scrim and Cancel close it. */
function ConfirmSend({ which, target, onConfirm, onCancel }: { which: SwitchKey; target: string; onConfirm: () => void; onCancel: () => void }) {
  const text = `${SWITCHES[which].what} will be sent to ${target}.`;
  return (
    <Dialog type="confirm" title={`Send ${SWITCHES[which].what.toLowerCase()} to ${target}?`} describedBy="send-confirm-text" onClose={onCancel}>
      <DialogBody>
        <p id="send-confirm-text">{text}</p>
      </DialogBody>
      <DialogFooter>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" onClick={onConfirm}>
          Turn on
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

function SettingsBody({ initial }: { initial: SettingsView }) {
  const { api } = useEnv();
  const admin = useCan("admin");
  const [shown, setShown] = useState(initial);
  const [pending, setPending] = useState<{ key: SwitchKey; value: boolean }>();
  const [asking, setAsking] = useState<SwitchKey>();
  const [hide, setHide] = useState((initial.redactColumns ?? []).join("\n"));
  const [problem, setProblem] = useState<string>();
  const [switchStatus, setSwitchStatus] = useState<"saved" | string>();
  const [hideStatus, setHideStatus] = useState<"saved" | string>();
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const hideForm = useRef<HTMLFormElement>(null);
  const refs: Record<SwitchKey, RefObject<HTMLInputElement | null>> = { includeSamples: useRef<HTMLInputElement>(null), categoryValues: useRef<HTMLInputElement>(null), qualitySignals: useRef<HTMLInputElement>(null) };
  const m = shown.model;

  // focus returns to the switch when the question closes
  const asked = useRef<SwitchKey>(undefined);
  useEffect(() => {
    if (asking) asked.current = asking;
    else if (asked.current) refs[asked.current].current?.focus();
  }, [asking]);

  /** A switch applies at once: the new value and the saved other values go in one PUT; the switch shows the new state meanwhile and goes back on failure. */
  async function apply(key: SwitchKey, value: boolean) {
    saving.current = true;
    setSwitchStatus(undefined);
    setHideStatus(undefined);
    setPending({ key, value });
    try {
      setShown(await api.putSettings({ includeSamples: shown.includeSamples, redactColumns: shown.redactColumns ?? [], categoryValues: shown.categoryValues, qualitySignals: shown.qualitySignals, [key]: value }));
      setSwitchStatus("saved");
    } catch (err) {
      setSwitchStatus(err instanceof ApiError && err.status === 400 ? SETTINGS_INVALID : SETTING_NOT_SAVED);
    }
    setPending(undefined);
    saving.current = false;
  }

  function toggle(key: SwitchKey, value: boolean) {
    if (saving.current || asking) return;
    if (value && m.location === "remote") return setAsking(key);
    void apply(key, value);
  }

  async function saveHidden() {
    const lines = hide.split("\n").map((l) => l.trim()).filter(Boolean);
    setHideStatus(undefined);
    setSwitchStatus(undefined);
    if (lines.length > 100 || lines.some((l) => l.length > 128)) {
      setProblem(LINES);
      hideForm.current?.querySelector("textarea")?.focus();
      return;
    }
    setProblem(undefined);
    setBusy(true);
    try {
      setShown(await api.putSettings({ includeSamples: shown.includeSamples, redactColumns: lines, categoryValues: shown.categoryValues, qualitySignals: shown.qualitySignals }));
      setHideStatus("saved");
    } catch (err) {
      setHideStatus(errorText(err, { "400": SETTINGS_INVALID }));
    }
    setBusy(false);
  }

  return (
    <>
      <section aria-labelledby="goes">
        <h2 id="goes">Where your data goes</h2>
        <ul>
          <li>{`Location: ${m.location === "local" ? "This machine" : "A remote service"} (${m.target})`}</li>
          <li>{`Your request text: ${m.categories.request ? "sent" : "not sent"}`}</li>
          <li>{`Table and column names: ${m.categories.schema ? "sent" : "not sent"}`}</li>
          <li>{`Sample values: ${m.categories.samples ? "sent" : "not sent"}`}</li>
          <li>{`Category values: ${m.categories.categoryValues ? "sent" : "not sent"}`}</li>
          <li>{`Row counts and data checks: ${m.categories.qualitySignals ? "sent" : "not sent"}`}</li>
        </ul>
        <p>{CATEGORY_VALUES_HELP}</p>
        <p>{QUALITY_SIGNALS_HELP}</p>
        <p>Query results are never sent to the model.</p>
        {m.location === "remote" &&
          (m.allowRemote ? (
            <Notice tone="warning" role="none">{`Your request and schema are sent to ${m.target}.`}</Notice>
          ) : (
            <Notice tone="error">
              This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it.
            </Notice>
          ))}
      </section>
      {admin && (
        <>
          <div>
            {(Object.keys(SWITCHES) as SwitchKey[]).map((key) => (
              <Switch
                key={key}
                ref={refs[key]}
                label={SWITCHES[key].label}
                help={SWITCHES[key].help}
                checked={pending?.key === key ? pending.value : shown[key]}
                onChange={(e) => toggle(key, e.target.checked)}
              />
            ))}
          </div>
          {switchStatus === "saved" && <Notice tone="success">Settings saved.</Notice>}
          {switchStatus && switchStatus !== "saved" && <Notice tone="error">{switchStatus}</Notice>}
          <form
            ref={hideForm}
            onSubmit={(e) => {
              e.preventDefault();
              void saveHidden();
            }}
          >
            <TextArea
              label="Columns to hide"
              help="A column name hides it everywhere. Use table.column for one table. Hidden columns never send sample values."
              error={problem}
              value={hide}
              onChange={(e) => setHide(e.target.value)}
            />
            <div>
              <Button type="submit" variant="primary" disabled={busy}>
                Save hidden columns
              </Button>
            </div>
            {hideStatus === "saved" && <Notice tone="success">Settings saved.</Notice>}
            {hideStatus && hideStatus !== "saved" && <Notice tone="error">{hideStatus}</Notice>}
          </form>
          {asking && (
            <ConfirmSend
              which={asking}
              target={m.target}
              onCancel={() => setAsking(undefined)}
              onConfirm={() => {
                setAsking(undefined);
                void apply(asking, true);
              }}
            />
          )}
        </>
      )}
    </>
  );
}
