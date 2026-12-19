import { SegmentedControl, SettingsRow } from "@paneloom/design-system";
import { useEffect, useRef, useState } from "react";
import { useCan, useEnv, useJobs } from "../env.js";
import { useLoad, type Load } from "../hooks.js";
import { ApiError } from "../api.js";
import { CATEGORY_VALUES_HELP, CITY_NAMES_HELP, QUALITY_SIGNALS_HELP, SETTING_NOT_SAVED, SETTINGS_INVALID } from "../messages.js";
import type { SettingsView, TokenView } from "../types.js";
import type { SettingsTab } from "../router.js";
import { modelName, providerName } from "../model-name.js";
import { useTheme, type ThemeChoice } from "../theme.js";
import { AccessTokens } from "./Access.js";
import { Webhooks } from "./Webhooks.js";
import { Activity } from "./Activity.js";
import { NotFound } from "./NotFound.js";
import { Button, Dialog, DialogBody, DialogFooter, Notice, Screen, Skeleton } from "../ui/index.js";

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
  // one copy of the settings for the privacy switches and the sign-out switch: every PUT sends the current values of all
  const [live, setLive] = useState<SettingsView>();
  useEffect(() => {
    if (load.state === "ok") setLive(load.data);
  }, [load]);
  // the Access tokens tab is for an admin; for anyone else the tab is absent and its address is not found
  const admin = me === undefined || me.role === "admin";
  // Webhooks is for an editor and an admin (the role must be known: a viewer makes no call to /webhooks)
  const jobs = useJobs();
  // the toolbar rows' actions open the dialogs of their tabs ("Add webhook", "Create token"); the token list is read here so the tab keeps its list while it is read again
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
  return (
    <Screen title="Settings" width="page" list tabs={{ label: "Settings", items, value: tab, onChange: (id) => replace(`#/settings/${id}`) }}>
      {tab === "activity" ? (
        me === undefined ? <Skeleton /> : <Activity />
      ) : tab === "access-tokens" ? (
        <AccessTokens load={tokens} reload={reloadTokens} creating={adding === "token"} onCreate={() => setAdding("token")} onCreateClose={() => setAdding(undefined)} />
      ) : tab === "webhooks" ? (
        me === undefined || load.state === "loading" ? <Skeleton /> : <Webhooks jobs={load.state === "ok" ? load.data.jobs : undefined} adding={adding === "webhook"} onAdd={() => setAdding("webhook")} onAddClose={() => setAdding(undefined)} />
      ) : (
        <>
          {tab === "general" && <General settings={live} onSaved={setLive} />}
          {load.state === "loading" && tab === "data-privacy" && <Skeleton />}
          {load.state === "error" && (
            <>
              <Notice tone="error">The settings could not be loaded.</Notice>
              <Button onClick={reload}>Try again</Button>
            </>
          )}
          {load.state === "ok" && live && tab === "data-privacy" && <SettingsBody shown={live} setShown={setLive} />}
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

/** General: the theme, a choice kept in this browser. The model is named in the intro of Data & privacy. */
function General({ settings, onSaved }: { settings: SettingsView | undefined; onSaved: (s: SettingsView) => void }) {
  const { choice, set } = useTheme();
  return (
    <div className="pl-settings-list">
      <SettingsRow control="segmented" label="Theme" help="System follows your device. The choice is kept in this browser only.">
        <SegmentedControl hideLabel label="Theme" options={THEMES} value={choice} onChange={(v) => set(v as ThemeChoice)} />
      </SettingsRow>
      {settings?.rpLogout !== undefined && <RpLogout shown={settings} setShown={onSaved} />}
    </div>
  );
}

/** The sign-out switch: only an admin in `oidc` mode gets the keys, so their presence is the whole rule. Saves at once. */
function RpLogout({ shown, setShown }: { shown: SettingsView; setShown: (s: SettingsView) => void }) {
  const { api } = useEnv();
  const [provider, setProvider] = useState<string>();
  const [error, setError] = useState<string>();
  const saving = useRef(false);
  useEffect(() => {
    void api.authConfig().then((c) => setProvider(c.providerName));
  }, [api]);
  async function change(on: boolean) {
    if (saving.current) return;
    saving.current = true;
    setError(undefined);
    try {
      setShown(await api.putSettings({ includeSamples: shown.includeSamples, categoryValues: shown.categoryValues, qualitySignals: shown.qualitySignals, rpLogout: on }));
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400 ? SETTINGS_INVALID : SETTING_NOT_SAVED);
    }
    saving.current = false;
  }
  return (
    <>
      <SettingsRow
        control="switch"
        label={`Sign out at ${provider ?? "your identity provider"} too`}
        help="Signing out of Paneloom also signs you out at your identity provider."
        checked={shown.rpLogout === true}
        onChange={(on) => void change(on)}
        {...(error && { error })}
      />
      {shown.rpLogoutAvailable === false && <p className="help">Your provider does not support this. Signing out ends the Paneloom session only.</p>}
    </>
  );
}

type SwitchKey = "includeSamples" | "categoryValues" | "qualitySignals";

const SWITCHES: Record<SwitchKey, { label: string; help: string; what: string }> = {
  includeSamples: {
    label: "Sample values",
    help: "Up to 5 example values per column help the model, and they leave this server if the model is remote.",
    what: "Sample values",
  },
  categoryValues: { label: "Category values", help: CATEGORY_VALUES_HELP, what: "Category values" },
  qualitySignals: { label: "Row counts and data checks", help: QUALITY_SIGNALS_HELP, what: "Row counts and data checks" },
};

/** "2 columns", "1 column": the entries of the hidden-columns list (the names are an admin's, the count is everyone's). */
const columnsText = (n: number) => `${n} ${n === 1 ? "column" : "columns"}`;

/** The intro under the heading: a remote model is "by" its maker, a local one runs "through" its provider. */
function intro(m: SettingsView["model"]): string {
  const name = modelName(m.model);
  const provider = providerName(m.provider);
  const at = m.target === undefined ? "" : ` at ${m.target}`;
  return m.location === "remote" ? `${name} by ${provider}, a remote service${at}. Everything marked Sent goes there.` : `${name} through ${provider}, on this server${at}. Everything marked Sent stays on this server.`;
}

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

function SettingsBody({ shown, setShown }: { shown: SettingsView; setShown: (s: SettingsView) => void }) {
  const { api } = useEnv();
  const admin = useCan("admin");
  const [pending, setPending] = useState<{ key: SwitchKey; value: boolean }>();
  const [asking, setAsking] = useState<SwitchKey>();
  // the error line of the row that failed, in place of its help; only that row
  const [failed, setFailed] = useState<{ key: SwitchKey; text: string }>();
  const saving = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const m = shown.model;

  // focus returns to the switch when the question closes
  const asked = useRef<SwitchKey>(undefined);
  useEffect(() => {
    if (asking) asked.current = asking;
    else if (asked.current) list.current?.querySelector<HTMLElement>(`[data-setting="${asked.current}"] input`)?.focus();
  }, [asking]);

  /** A switch applies at once (it sends no `redactColumns`: the server keeps its stored list, so a tab opened before View data hid a column cannot bring the old list back): the new value and the saved other values go in one PUT; the switch shows the new state meanwhile and goes back on failure. Success shows nothing. */
  async function apply(key: SwitchKey, value: boolean) {
    saving.current = true;
    setFailed(undefined);
    setPending({ key, value });
    try {
      setShown(await api.putSettings({ includeSamples: shown.includeSamples, categoryValues: shown.categoryValues, qualitySignals: shown.qualitySignals, [key]: value }));
    } catch (err) {
      setFailed({ key, text: err instanceof ApiError && err.status === 400 ? SETTINGS_INVALID : SETTING_NOT_SAVED });
    }
    setPending(undefined);
    saving.current = false;
  }

  function toggle(key: SwitchKey, value: boolean) {
    if (saving.current || asking) return;
    if (value && m.location === "remote") return setAsking(key);
    void apply(key, value);
  }

  /** The three privacy rows: a switch for an admin, "Sent" or "Not sent" for everyone else. */
  const privacy = (key: SwitchKey, sent: boolean) => (
    <div data-setting={key}>
      {admin ? (
        <SettingsRow
          control="switch"
          label={SWITCHES[key].label}
          help={SWITCHES[key].help}
          checked={pending?.key === key ? pending.value : shown[key]}
          onChange={(on) => toggle(key, on)}
          {...(failed?.key === key && { error: failed.text })}
        />
      ) : (
        <SettingsRow control="status" label={SWITCHES[key].label} help={SWITCHES[key].help} value={sent ? "Sent" : "Not sent"} />
      )}
    </div>
  );

  return (
    <section aria-labelledby="goes">
      <h2 id="goes" className="pl-t-heading">What goes to the model</h2>
      <p>{intro(m)}</p>
      {m.location === "remote" && !m.allowRemote && (
        <Notice tone="error">This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it.</Notice>
      )}
      <div ref={list} className="pl-settings-list">
        <SettingsRow control="status" label="Request text" help="What you type in Ask AI." value="Always sent" />
        <SettingsRow control="status" label="Table and column names" help="With column types, so the model can write queries." value="Always sent" />
        {privacy("includeSamples", m.categories.samples)}
        {privacy("categoryValues", m.categories.categoryValues)}
        {shown.cityNames && <SettingsRow control="status" label="City names" help={CITY_NAMES_HELP} value={shown.cityNames.sent ? "Sent" : "Not sent"} />}
        {privacy("qualitySignals", m.categories.qualitySignals)}
        <SettingsRow control="status" label="Query results" help="The model never sees the rows a query returns." value="Never sent" />
        <SettingsRow
          control="value"
          label="Hidden columns"
          help="Their values are never sent. Hide a column in View data of its source. Columns whose names look like passwords, tokens or card numbers are always hidden too."
          value={columnsText(shown.redactColumnsCount)}
        />
      </div>
      {!admin && <p className="help">Only an admin can change what is sent.</p>}
      {admin && asking && (
        <ConfirmSend
          which={asking}
          target={m.target ?? "the model"}
          onCancel={() => setAsking(undefined)}
          onConfirm={() => {
            setAsking(undefined);
            void apply(asking, true);
          }}
        />
      )}
    </section>
  );
}
