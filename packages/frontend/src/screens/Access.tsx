import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { EmptyState, PlusIcon, TokenRow, pageColumnWidths } from "@paneloom/design-system";
import { useEnv } from "../env.js";
import type { Load } from "../hooks.js";
import { useFormPolicy } from "../forms.js";
import { dayText, errorText, quoted, relativeTime, TOKEN_NAME_EMPTY, TOKEN_NAME_HELP } from "../messages.js";
import { tokensCount } from "../job-counts.js";
import type { Role, TokenView } from "../types.js";
import { Button, ConfirmDelete, Count, focusToolbarAction, Dialog, DialogBody, DialogFooter, Name, Notice, RadioOption, SelectInput, Skeleton, Table, TextInput, TokenValue } from "../ui/index.js";

const DAY_MS = 86_400_000;

const day = dayText;

/** The Access tokens tab of Settings (Settings shows it to an admin only): asks for nothing until the role is known. */
export function AccessTokens(p: TokensProps) {
  const { me } = useEnv();
  return me === undefined ? <Skeleton /> : <Tokens {...p} />;
}

/** The list is read by Settings; `creating` is the request of the toolbar row's "Create token" for the dialog. */
export type TokensProps = { load: Load<{ tokens: TokenView[] }>; reload: () => void; creating: boolean; onCreate: () => void; onCreateClose: () => void };

function Tokens({ load, reload, creating, onCreate, onCreateClose }: TokensProps) {
  const { api } = useEnv();
  const [created, setCreated] = useState<{ token: string; role: Role; expiresAt: string | null }>();
  const [revoking, setRevoking] = useState<TokenView>();
  const [error, setError] = useState<string>();
  // the revoked token's button is gone once the list is read again: focus then goes to the toolbar row's action
  const revoked = useRef(false);
  // keyed on the list, not on `load`: the parent builds a new `load` on every render, also before the list is read again
  const list = load.state === "ok" ? load.data : undefined;
  useEffect(() => {
    if (!list || !revoked.current) return;
    revoked.current = false;
    focusToolbarAction();
  }, [list]);

  return (
    <div className="tokens-tab">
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
      {load.state === "ok" && load.data.tokens.length > 0 && <TokensToolbar tokens={load.data.tokens} onCreate={onCreate} />}
      {load.state === "ok" &&
        (load.data.tokens.length === 0 ? (
          <EmptyState heading="No access tokens yet" actions={<Button variant="primary" onClick={onCreate}>Create token</Button>}>
            Access tokens let a script or another service use this server, with a role you choose.
          </EmptyState>
        ) : (
          <TokenTable tokens={load.data.tokens} onRevoke={setRevoking} />
        ))}
      {created && (
        <TokenCreated
          {...created}
          onDone={() => {
            setCreated(undefined);
            focusToolbarAction();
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
            api.revokeToken(id).then(
              () => {
                revoked.current = true;
                reload();
              },
              (e) => setError(errorText(e)),
            );
          }}
          onCancel={() => setRevoking(undefined)}
        />
      )}
    </div>
  );
}

/** The toolbar row of the tab: "Create token", then "5 tokens · 3 active" (active: not revoked and not expired). */
function TokensToolbar({ tokens, onCreate }: { tokens: TokenView[]; onCreate: () => void }) {
  const { now } = useEnv();
  const nowMs = now();
  return (
    <div className="screen-toolbar">
      <Button variant="secondary" icon={<PlusIcon />} onClick={onCreate}>Create token</Button>
      <Count>{tokensCount(tokens.length, tokens.filter((t) => !isEnded(t, nowMs)).length)}</Count>
    </div>
  );
}

/** Live tokens first, then the ended ones (revoked or expired), each group in the order of the API. */
const isEnded = (t: TokenView, nowMs: number) => t.revokedAt !== null || (t.expiresAt !== null && Date.parse(t.expiresAt) <= nowMs);

/** The Expires cell: the date, "Never", or the end state with its date (a revoked token is not "Expired"). */
function expiresText(t: TokenView, nowMs: number): string {
  if (t.revokedAt !== null) return `Revoked ${day(t.revokedAt)}`;
  if (t.expiresAt === null) return "Never";
  return Date.parse(t.expiresAt) <= nowMs ? `Expired ${day(t.expiresAt)}` : day(t.expiresAt);
}

/** The width of the Revoke column: the 16 px cell padding, the small ghost button with its icon (about 84 px) and space-2. */
const REVOKE_COLUMN = 108;

function TokenTable({ tokens, onRevoke }: { tokens: TokenView[]; onRevoke: (t: TokenView) => void }) {
  const { now } = useEnv();
  const nowMs = now();
  const sorted = [...tokens.filter((t) => !isEnded(t, nowMs)), ...tokens.filter((t) => isEnded(t, nowMs))];
  const cells = sorted.map((t) => ({ t, created: `Created ${day(t.createdAt)}`, expires: expiresText(t, nowMs), lastUsed: t.lastUsedAt === null ? "Not used yet" : relativeTime(Date.parse(t.lastUsedAt), nowMs) }));
  const head = ["Name", "Role", "Expires", "Last used", <span key="a" className="sr-only">Actions</span>];
  const widths = pageColumnWidths([
    // 13 px body text: the mono estimate (7.5 px a character) is the closer one
    { header: "Name", lines: cells.flatMap((c) => [c.t.name, c.created]), mono: true },
    { header: "Role", lines: cells.map((c) => c.t.role) },
    { header: "Expires", lines: cells.map((c) => c.expires) },
    { header: "Last used", lines: cells.map((c) => c.lastUsed) },
    { header: "Revoke", lines: ["Revoke"] },
  ]);
  // the ghost "Revoke" button (icon, label, padding; about 84 px) is wider than its word: the column holds it inside the frame, with the cell's 16 px at the left and space-2 at the right (as the ⋯ column)
  widths[4] = Math.max(widths[4] ?? 0, REVOKE_COLUMN);
  return (
    <Table
      caption="Access tokens"
      head={head}
      widths={widths}
      fill={3}
      body={cells.map(({ t, created, expires, lastUsed }) => (
        <TokenRow
          key={t.id}
          name={t.name}
          created={created}
          role={t.role}
          expires={expires}
          lastUsed={lastUsed}
          ended={isEnded(t, nowMs)}
          revokeLabel={`Revoke ${t.name}`}
          onRevoke={() => onRevoke(t)}
        />
      ))}
    />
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

const ROLES: { value: Role; label: string; description: string }[] = [
  { value: "viewer", label: "Viewer", description: "Reads dashboards and their data." },
  { value: "editor", label: "Editor", description: "Also builds and edits dashboards, alerts and reports." },
  { value: "admin", label: "Admin", description: "Everything, including settings, tokens and webhooks." },
];

const EXPIRIES: { value: string; label: string; days: number | null }[] = [
  { value: "30", label: "30 days", days: 30 },
  { value: "90", label: "90 days", days: 90 },
  { value: "365", label: "1 year", days: 365 },
  { value: "none", label: "No expiration", days: null },
];

/** The choices a token minted with the signed-in credential may have: none dated after the credential's own expiry, and never "No expiration" when it expires. */
const allowed = (days: number | null, nowMs: number, limit: string | null | undefined) => limit === null || limit === undefined || (days !== null && nowMs + days * DAY_MS <= Date.parse(limit));

function NewToken({ onCreated, onClose }: { onCreated: (t: { token: string; role: Role; expiresAt: string | null }) => void; onClose: () => void }) {
  const { api, me, now } = useEnv();
  const nowMs = now();
  const limit = me?.expiresAt;
  const f = useFormPolicy(TOKEN_RULES, { name: "" });
  const [role, setRole] = useState<Role>("viewer");
  // 90 days, or the longest choice that is still allowed; none when the credential expires before the shortest one (then nothing is selected and Create is off)
  const [expiry, setExpiry] = useState(() => (allowed(90, nowMs, limit) ? "90" : ([...EXPIRIES].reverse().find((e) => allowed(e.days, nowMs, limit))?.value ?? "")));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const chosen = EXPIRIES.find((e) => e.value === expiry);
  const tooShort = `Longer than your own token, which expires on ${limit ? day(limit) : ""}.`;
  const options = EXPIRIES.map((e) => ({
    value: e.value,
    label: e.label,
    ...(!allowed(e.days, nowMs, limit) && { disabled: true, description: tooShort }),
  }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !chosen || !f.submit()) return;
    setBusy(true);
    setError(undefined);
    try {
      const r = await api.createToken({ name: f.values.name.trim(), role, ...(chosen.days === null ? { neverExpires: true as const } : { expiresInDays: chosen.days }) });
      onCreated({ token: r.token, role: r.role, expiresAt: r.expiresAt });
    } catch (err) {
      setError(errorText(err, { "400": "The name or the expiry is not valid.", expires_after_parent: "The token you are signed in with expires before that date. Choose a shorter expiry." }));
      f.refocus();
    }
    setBusy(false);
  }

  return (
    <Dialog type="connect" title="Create access token" dirty={f.values.name !== ""} onClose={onClose}>
      <form ref={f.form} noValidate onSubmit={(e) => void submit(e)}>
        <DialogBody>
          {error && <Notice tone="error">{error}</Notice>}
          <TextInput label="Token name" required maxLength={80} help={TOKEN_NAME_HELP} {...f.field("name")} />
          <fieldset className="share-mode">
            <legend className="share-heading pl-t-label">Role</legend>
            {ROLES.map((r) => (
              <RadioOption key={r.value} name="token-role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} label={r.label} description={r.description} />
            ))}
          </fieldset>
          <SelectInput
            searchable
            label="Expires"
            options={options}
            value={expiry}
            onChange={setExpiry}
            search={false}
            placeholder="No choice is allowed"
            searchLabel="Expires"
            noMatch="No match"
            help={!chosen ? tooShort : chosen.days === null ? "Never expires. Revoke it when it's no longer needed." : `Expires on ${day(new Date(nowMs + chosen.days * DAY_MS).toISOString())}.`}
          />
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={busy || !chosen}>
            Create token
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
