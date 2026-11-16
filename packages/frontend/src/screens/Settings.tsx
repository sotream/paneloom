import { Tabs } from "@paneloom/design-system";
import { useState } from "react";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { CATEGORY_VALUES_HELP, errorText } from "../messages.js";
import type { SettingsView } from "../types.js";
import type { SettingsTab } from "../router.js";
import { useTheme, type ThemeChoice } from "../theme.js";
import { AccessTokens } from "./Access.js";
import { NotFound } from "./NotFound.js";
import { Button, Checkbox, Notice, Screen, Skeleton, TextArea } from "../ui/index.js";

const LINES = "Use up to 100 lines of 1 to 128 characters.";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "general", label: "General" },
  { id: "data-privacy", label: "Data & privacy" },
  { id: "access-tokens", label: "Access tokens" },
];

export function Settings({ tab }: { tab: SettingsTab }) {
  const { api, me, replace } = useEnv();
  const [load, reload] = useLoad((s) => api.getSettings(s), []);
  // the Access tokens tab is for an admin; for anyone else the tab is absent and its address is not found
  const admin = me === undefined || me.role === "admin";
  if (tab === "access-tokens" && !admin) return <NotFound />;
  const items = TABS.filter((t) => t.id !== "access-tokens" || admin);
  return (
    <Screen title="Settings">
      <Tabs label="Settings" items={items} value={tab} onChange={(id) => replace(`#/settings/${id}`)}>
        {tab === "access-tokens" ? (
          <AccessTokens />
        ) : (
          <>
            {tab === "general" && <General model={load.state === "ok" ? load.data.model : undefined} />}
            {load.state === "loading" && tab === "data-privacy" && <Skeleton />}
            {load.state === "error" && (
              <>
                <Notice tone="danger">The settings could not be loaded.</Notice>
                <Button onClick={reload}>Try again</Button>
              </>
            )}
            {load.state === "ok" && tab === "data-privacy" && <SettingsBody initial={load.data} />}
          </>
        )}
      </Tabs>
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
      <fieldset className="radio-group">
        <legend>Theme</legend>
        {THEMES.map((t) => (
          <label key={t.value} className="radio">
            <input type="radio" name="theme" value={t.value} checked={choice === t.value} onChange={() => set(t.value)} />
            {t.label}
          </label>
        ))}
        <p className="help">System follows your device. The choice is kept in this browser only.</p>
      </fieldset>
      {model && (
        <section aria-labelledby="model">
          <h2 id="model">Model</h2>
          <p>{`Model: ${model.provider} ${model.model}`}</p>
        </section>
      )}
    </>
  );
}

function SettingsBody({ initial }: { initial: SettingsView }) {
  const { api } = useEnv();
  const admin = useCan("admin");
  const [shown, setShown] = useState(initial);
  const [samples, setSamples] = useState(initial.includeSamples);
  const [categoryValues, setCategoryValues] = useState(initial.categoryValues);
  const [hide, setHide] = useState(initial.redactColumns.join("\n"));
  const [problem, setProblem] = useState<string>();
  const [status, setStatus] = useState<"saved" | string>();
  const [busy, setBusy] = useState(false);
  const m = shown.model;

  async function save() {
    const lines = hide.split("\n").map((l) => l.trim()).filter(Boolean);
    setStatus(undefined);
    if (lines.length > 100 || lines.some((l) => l.length > 128)) return setProblem(LINES);
    setProblem(undefined);
    setBusy(true);
    try {
      setShown(await api.putSettings({ includeSamples: samples, redactColumns: lines, categoryValues }));
      setStatus("saved");
    } catch (err) {
      setStatus(errorText(err, { "400": "Some settings are not valid." }));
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
        </ul>
        <p>{CATEGORY_VALUES_HELP}</p>
        <p>Query results are never sent to the model.</p>
        {m.location === "remote" &&
          (m.allowRemote ? (
            <Notice tone="warn">{`Your request and schema are sent to ${m.target}.`}</Notice>
          ) : (
            <Notice tone="danger">
              This server is set to use a remote model, which is not allowed. Set MODEL_ALLOW_REMOTE on the server to allow it.
            </Notice>
          ))}
      </section>
      {!admin && (
        <section aria-labelledby="yours">
          <h2 id="yours">Your settings</h2>
          <p>Only an admin can change these.</p>
          <ul>
            <li>{`Sample values to the model: ${shown.includeSamples ? "on" : "off"}`}</li>
            <li>{`Category values to the model: ${shown.categoryValues ? "on" : "off"}`}</li>
            <li>{`Hidden columns: ${shown.redactColumns.length === 0 ? "none" : shown.redactColumns.join(", ")}`}</li>
          </ul>
        </section>
      )}
      {admin && (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Checkbox
          label="Send sample values to the model"
          help="Up to 5 example values per column help the model, and they leave this machine if the model is remote."
          checked={samples}
          onChange={(e) => setSamples(e.target.checked)}
        />
        <Checkbox
          label="Send category values"
          help={CATEGORY_VALUES_HELP}
          checked={categoryValues}
          onChange={(e) => setCategoryValues(e.target.checked)}
        />
        <TextArea
          label="Columns to hide"
          help="A column name hides it everywhere. Use table.column for one table. Hidden columns never send sample values."
          error={problem}
          value={hide}
          onChange={(e) => setHide(e.target.value)}
        />
        <Button type="submit" variant="primary" disabled={busy}>
          Save settings
        </Button>
        {status === "saved" && <Notice tone="success">Settings saved.</Notice>}
        {status && status !== "saved" && <Notice tone="danger">{status}</Notice>}
      </form>
      )}
    </>
  );
}
