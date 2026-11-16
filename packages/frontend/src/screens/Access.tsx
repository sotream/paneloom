import { useState, type FormEvent } from "react";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { useFormPolicy } from "../forms.js";
import { errorText, TOKEN_NAME_EMPTY } from "../messages.js";
import type { Role, TokenView } from "../types.js";
import { Button, Dialog, Notice, SelectInput, Skeleton, TextInput } from "../ui/index.js";

const when = (iso: string | null, none: string) => (iso === null ? none : new Date(iso).toLocaleString("en-US"));

/** The Access tokens tab of Settings (Settings shows it to an admin only): asks for nothing until the role is known. */
export function AccessTokens() {
  const { me } = useEnv();
  return me === undefined ? <Skeleton /> : <Tokens />;
}

function Tokens() {
  const { api } = useEnv();
  const [load, reload] = useLoad((s) => api.listTokens(s), []);
  const [created, setCreated] = useState<{ name: string; token: string }>();
  const [revoking, setRevoking] = useState<TokenView>();
  const [error, setError] = useState<string>();

  return (
    <>
      <p>API tokens let a script or another service use this server. Each has a role and can expire.</p>
      <NewToken
        onCreated={(t) => {
          setCreated(t);
          reload();
        }}
      />
      {error && <Notice tone="danger">{error}</Notice>}
      {load.state === "loading" && <Skeleton />}
      {load.state === "error" && (
        <>
          <Notice tone="danger">The tokens could not be loaded.</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {load.state === "ok" &&
        (load.data.tokens.length === 0 ? (
          <p>No API tokens yet.</p>
        ) : (
          <ul className="list">
            {load.data.tokens.map((t) => (
              <li key={t.id} className="list-item">
                <span className="grow">
                  <strong>{t.name}</strong>
                  <span className="help">{`Role: ${t.role}`}</span>
                  <span className="help">{`Created ${when(t.createdAt, "")}. Last used ${when(t.lastUsedAt, "never")}. Expires ${when(t.expiresAt, "never")}.`}</span>
                  {t.revokedAt && <span className="help">{`Revoked ${when(t.revokedAt, "")}`}</span>}
                </span>
                {!t.revokedAt && (
                  <Button aria-label={`Revoke ${t.name}`} onClick={() => setRevoking(t)}>
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ))}
      {created && (
        <Dialog title="Token created" onClose={() => setCreated(undefined)}>
          <p>{`Copy the token for ${created.name} now. It is shown only once.`}</p>
          <p>
            <code>{created.token}</code>
          </p>
          <div className="actions">
            <Button variant="primary" onClick={() => setCreated(undefined)} data-autofocus>
              Done
            </Button>
          </div>
        </Dialog>
      )}
      {revoking && (
        <Dialog title={`Revoke ${revoking.name}?`} role="alertdialog" onClose={() => setRevoking(undefined)}>
          <p>Anything using this token stops working at once.</p>
          <div className="actions">
            <Button
              variant="danger"
              onClick={() => {
                const id = revoking.id;
                setRevoking(undefined);
                setError(undefined);
                api.revokeToken(id).then(reload, (e) => setError(errorText(e)));
              }}
            >
              Revoke
            </Button>
            <Button onClick={() => setRevoking(undefined)} data-autofocus>
              Cancel
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

const TOKEN_RULES = { name: { empty: TOKEN_NAME_EMPTY } };

function NewToken({ onCreated }: { onCreated: (t: { name: string; token: string }) => void }) {
  const { api } = useEnv();
  const f = useFormPolicy(TOKEN_RULES, { name: "" });
  const [role, setRole] = useState<Role>("viewer");
  const [days, setDays] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !f.submit()) return;
    setBusy(true);
    setError(undefined);
    try {
      const r = await api.createToken({ name: f.values.name.trim(), role, ...(days === "" ? {} : { expiresInDays: Number(days) }) });
      f.clear("name");
      setDays("");
      onCreated({ name: r.name, token: r.token });
    } catch (err) {
      setError(errorText(err, { "400": "The name or the expiry is not valid." }));
      f.refocus();
    }
    setBusy(false);
  }

  return (
    <form ref={f.form} noValidate onSubmit={(e) => void submit(e)}>
      {error && <Notice tone="danger">{error}</Notice>}
      <TextInput label="Token name" required maxLength={80} {...f.field("name")} />
      <SelectInput label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
        <option value="viewer">Viewer: read dashboards</option>
        <option value="editor">Editor: also build and edit dashboards</option>
        <option value="admin">Admin: everything</option>
      </SelectInput>
      <SelectInput label="Expires" value={days} onChange={(e) => setDays(e.target.value)}>
        <option value="">Never</option>
        <option value="30">In 30 days</option>
        <option value="90">In 90 days</option>
        <option value="365">In a year</option>
      </SelectInput>
      <Button type="submit" disabled={busy}>
        Create token
      </Button>
    </form>
  );
}
