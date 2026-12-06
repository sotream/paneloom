import { useId, useState, type FormEvent } from "react";
import { EmptyState } from "@paneloom/design-system";
import { useEnv } from "../env.js";
import type { Load } from "../hooks.js";
import { useFormPolicy } from "../forms.js";
import { errorText, quoted, TOKEN_NAME_EMPTY } from "../messages.js";
import type { Role, TokenView } from "../types.js";
import { Button, ConfirmDelete, focusTabAction, Dialog, DialogBody, DialogFooter, Name, Notice, SelectInput, Skeleton, TextInput, TokenValue } from "../ui/index.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "17 Nov 2027": day without a leading zero, English short month (fixed names: ICU spells September "Sept" in some locales), 4-digit year. */
const day = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const when = (iso: string | null, none: string) => (iso === null ? none : day(iso));

/** The Access tokens tab of Settings (Settings shows it to an admin only): asks for nothing until the role is known. */
export function AccessTokens(p: TokensProps) {
  const { me } = useEnv();
  return me === undefined ? <Skeleton /> : <Tokens {...p} />;
}

/** The list is read by Settings (its tab bar shows "Create token" only while the list has a token); `creating` is the request of the tab bar's button for the dialog. */
export type TokensProps = { load: Load<{ tokens: TokenView[] }>; reload: () => void; creating: boolean; onCreate: () => void; onCreateClose: () => void };

function Tokens({ load, reload, creating, onCreate, onCreateClose }: TokensProps) {
  const { api } = useEnv();
  const [created, setCreated] = useState<{ token: string; role: Role; expiresAt: string | null }>();
  const [revoking, setRevoking] = useState<TokenView>();
  const [error, setError] = useState<string>();

  return (
    <>
      <p className="tab-intro">Access tokens let a script or another service use this server. Each has a role and can expire.</p>
      {creating && (
        <NewToken
          onClose={onCreateClose}
          onCreated={(t) => {
            onCreateClose();
            setCreated(t);
            reload();
          }}
        />
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {load.state === "loading" && <Skeleton />}
      {load.state === "error" && (
        <>
          <Notice tone="error">The tokens could not be loaded.</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {load.state === "ok" &&
        (load.data.tokens.length === 0 ? (
          <EmptyState heading="No access tokens yet" actions={<Button variant="primary" onClick={onCreate}>Create token</Button>}>
            Access tokens let a script or another service use this server, with a role you choose.
          </EmptyState>
        ) : (
          <ul className="list">
            {load.data.tokens.map((t) => (
              <li key={t.id} className="list-item">
                <span className="grow">
                  <strong>{t.name}</strong>
                  <span className="help">
                    {t.revokedAt
                      ? `Role: ${t.role}`
                      : t.expiresAt !== null && Date.parse(t.expiresAt) <= Date.now()
                        ? `Role: ${t.role} · Expired ${day(t.expiresAt)}`
                        : `Role: ${t.role}`}
                  </span>
                  {!t.revokedAt && (t.expiresAt === null ? <span className="help">Never expires</span> : Date.parse(t.expiresAt) > Date.now() && <span className="help">{`Expires ${day(t.expiresAt)}`}</span>)}
                  <span className="help">{`Created ${when(t.createdAt, "")}. Last used ${when(t.lastUsedAt, "never")}.`}</span>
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
        <TokenCreated
          {...created}
          onDone={() => {
            setCreated(undefined);
            focusTabAction();
          }}
        />
      )}
      {revoking && (
        <ConfirmDelete
          title={`Revoke ${quoted(revoking.name)}?`}
          text={
            <>
              Apps and scripts using <Name>{revoking.name}</Name> will lose access immediately. This can’t be undone.
            </>
          }
          confirm="Revoke token"
          onConfirm={() => {
            const id = revoking.id;
            setRevoking(undefined);
            setError(undefined);
            api.revokeToken(id).then(reload, (e) => setError(errorText(e)));
          }}
          onCancel={() => setRevoking(undefined)}
        />
      )}
    </>
  );
}

/** The token, shown once: only "Done" closes it (a stray Escape or click on the scrim must not lose the value). `Copy` has the focus. */
function TokenCreated({ token, role, expiresAt, onDone }: { token: string; role: Role; expiresAt: string | null; onDone: () => void }) {
  const body = useId();
  return (
    <Dialog type="token" title="Access token created" describedBy={body}>
      <DialogBody>
        <p id={body}>Copy it now and keep it somewhere safe. You won’t see it again: if you lose it, revoke it and create a new one.</p>
        <TokenValue value={token} copyable meta={`Role: ${role} · ${expiresAt === null ? "never expires" : `expires ${day(expiresAt)}`}`} />
      </DialogBody>
      <DialogFooter>
        <Button variant="primary" onClick={onDone}>
          Done
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

const TOKEN_RULES = { name: { empty: TOKEN_NAME_EMPTY } };

function NewToken({ onCreated, onClose }: { onCreated: (t: { token: string; role: Role; expiresAt: string | null }) => void; onClose: () => void }) {
  const { api } = useEnv();
  const f = useFormPolicy(TOKEN_RULES, { name: "" });
  const [role, setRole] = useState<Role>("viewer");
  const [days, setDays] = useState("90");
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
      setDays("90");
      onCreated({ token: r.token, role: r.role, expiresAt: r.expiresAt });
    } catch (err) {
      setError(errorText(err, { "400": "The name or the expiry is not valid.", expires_after_parent: "The token you are signed in with expires before that date. Choose a shorter expiry." }));
      f.refocus();
    }
    setBusy(false);
  }

  return (
    <Dialog type="connect" title="Create token" dirty={f.values.name !== ""} onClose={onClose}>
      <form ref={f.form} noValidate onSubmit={(e) => void submit(e)}>
        <DialogBody>
          {error && <Notice tone="error">{error}</Notice>}
          <TextInput label="Token name" required maxLength={80} {...f.field("name")} />
          <SelectInput label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="viewer">Viewer: read dashboards</option>
            <option value="editor">Editor: also build and edit dashboards</option>
            <option value="admin">Admin: everything</option>
          </SelectInput>
          <SelectInput label="Expires" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="365">1 year</option>
            <option value="">No expiration</option>
          </SelectInput>
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={busy}>
            Create token
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
