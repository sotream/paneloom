import { Switch, Tabs } from "@paneloom/design-system";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { ApiError } from "../api.js";
import { CATEGORY_VALUES_HELP, errorText, SETTING_NOT_SAVED, SETTINGS_INVALID } from "../messages.js";
import type { SettingsView } from "../types.js";
import type { SettingsTab } from "../router.js";
import { useTheme, type ThemeChoice } from "../theme.js";
import { AccessTokens } from "./Access.js";
import { NotFound } from "./NotFound.js";
import { Button, Dialog, Notice, Screen, Skeleton, TextArea } from "../ui/index.js";
import "./forms.css";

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

type SwitchKey = "includeSamples" | "categoryValues";

const SWITCHES: Record<SwitchKey, { label: string; help: string; what: string }> = {
  includeSamples: {
    label: "Send sample values to the model",
    help: "Up to 5 example values per column help the model, and they leave this machine if the model is remote.",
    what: "Sample values",
  },
  categoryValues: { label: "Send category values", help: CATEGORY_VALUES_HELP, what: "Category values" },
};

/** A click on the scrim (the backdrop of the dialog) closes it; a drag that starts inside the box and ends on the scrim does not. */
function ScrimClose({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const down = useRef<EventTarget | null>(null);
  const onBackdrop = (t: EventTarget | null) => t instanceof Element && t.classList.contains("backdrop");
  return (
    <div
      onMouseDown={(e) => {
        down.current = e.target;
      }}
      onClick={(e) => {
        if (onBackdrop(e.target) && down.current === e.target) onClose();
      }}
    >
      {children}
    </div>
  );
}

/** The question before a privacy switch is turned on with a remote model. Focus starts on Cancel; Escape, the scrim and Cancel close it. */
function ConfirmSend({ which, target, onConfirm, onCancel }: { which: SwitchKey; target: string; onConfirm: () => void; onCancel: () => void }) {
  const text = `${SWITCHES[which].what} will be sent to ${target}.`;
  return (
    <ScrimClose onClose={onCancel}>
      <Dialog title={`Send ${SWITCHES[which].what.toLowerCase()} to ${target}?`} role="alertdialog" describedBy="send-confirm-text" onClose={onCancel}>
        <p id="send-confirm-text">{text}</p>
        <div className="actions">
          <Button variant="primary" onClick={onConfirm}>
            Turn on
          </Button>
          <Button onClick={onCancel} data-autofocus>
            Cancel
          </Button>
        </div>
      </Dialog>
    </ScrimClose>
  );
}

function SettingsBody({ initial }: { initial: SettingsView }) {
  const { api } = useEnv();
  const admin = useCan("admin");
  const [shown, setShown] = useState(initial);
  const [pending, setPending] = useState<{ key: SwitchKey; value: boolean }>();
  const [asking, setAsking] = useState<SwitchKey>();
  const [hide, setHide] = useState(initial.redactColumns.join("\n"));
  const [problem, setProblem] = useState<string>();
  const [switchStatus, setSwitchStatus] = useState<"saved" | string>();
  const [hideStatus, setHideStatus] = useState<"saved" | string>();
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const hideForm = useRef<HTMLFormElement>(null);
  const refs: Record<SwitchKey, RefObject<HTMLInputElement | null>> = { includeSamples: useRef<HTMLInputElement>(null), categoryValues: useRef<HTMLInputElement>(null) };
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
      setShown(await api.putSettings({ includeSamples: shown.includeSamples, redactColumns: shown.redactColumns, categoryValues: shown.categoryValues, [key]: value }));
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
      setShown(await api.putSettings({ includeSamples: shown.includeSamples, redactColumns: lines, categoryValues: shown.categoryValues }));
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
        <>
          <div className="form-stack">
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
          {switchStatus && switchStatus !== "saved" && <Notice tone="danger">{switchStatus}</Notice>}
          <form
            ref={hideForm}
            className="form-stack"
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
            {hideStatus && hideStatus !== "saved" && <Notice tone="danger">{hideStatus}</Notice>}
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
