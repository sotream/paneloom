import { useEffect, useId, useRef, useState } from "react";
import { ApiError, isAbort } from "../api.js";
import { dashboardLink } from "../copy.js";
import { useCan, useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import type { AccessMode, DashboardAccess, DashboardLevel, Grant, GrantList, GrantOwner, Person, PrincipalKind } from "../types.js";
import {
  Button,
  Combobox,
  ComboboxMenu,
  ComboboxOption,
  CopyButton,
  Dialog,
  DialogBody,
  DialogFooter,
  GrantRow,
  LevelSelect,
  MenuMessage,
  MenuSection,
  Notice,
  RadioOption,
  Skeleton,
  type Level,
} from "../ui/index.js";
import { PlusIcon, TextField, UserIcon, UsersIcon } from "@paneloom/design-system";
import { captionOf } from "./share-captions.js";

export const OFFLINE = "Nothing was changed. Check your connection and try again.";
export const FORBIDDEN = "Nothing was changed. You can’t make this change.";
const SEARCH_MS = 250;
/** The API refuses a group name longer than 100 characters or with a control, format or line-separator character. */
const GROUP_MAX = 100;
const CONTROL = /[\p{Cc}\p{Cf}\u2028\u2029]/u;

export type ShareTarget = { kind: "dashboard"; id: string; title: string; sourceRestricted: boolean } | { kind: "source"; id: string; name: string };
type Open = { dashboards: { id: string; title: string; jobs: number }[]; jobs: number };

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** The words of the restrict confirmation, from the `409 dashboards_open` body. */
export function restrictText({ dashboards, jobs }: Open): string {
  const n = dashboards.length;
  const titles = dashboards.map((d) => d.title).join(", ");
  const head = n === 1 ? `1 dashboard uses this source and is open to everyone. It will become restricted too: ${titles}.` : `${n} dashboards use this source and are open to everyone. They will become restricted too: ${titles}.`;
  const tail = jobs > 1 ? ` ${jobs} alerts and reports may pause unless their creators get access first.` : jobs === 1 ? " 1 alert or report may pause unless its creator gets access first." : "";
  return head + tail;
}

/** A well-formed `409 dashboards_open` body, or nothing. */
function openBody(e: unknown): Open | undefined {
  const b = e instanceof ApiError && e.code === "dashboards_open" ? e.body : undefined;
  const list = b?.["dashboards"];
  if (!Array.isArray(list) || list.length === 0) return undefined;
  const dashboards = list.flatMap((d: unknown) => {
    const r = d as { id?: unknown; title?: unknown; jobs?: unknown };
    return typeof r.id === "string" && typeof r.title === "string" ? [{ id: r.id, title: r.title, jobs: typeof r.jobs === "number" ? r.jobs : 0 }] : [];
  });
  return dashboards.length === 0 ? undefined : { dashboards, jobs: typeof b?.["jobs"] === "number" ? b["jobs"] : 0 };
}

/** What the owner has on the dashboard changes with the mode only for a `viewer` owner: `view` while it is open, nothing once it is restricted. */
const ownerIn = (o: GrantOwner | null | undefined, mode: AccessMode): GrantOwner | null | undefined => (o && o.limit === "role" ? { ...o, effectiveLevel: mode === "open" ? "view" : null } : o);

/**
 * Share (a dashboard) and source access (a source), the `share` dialog of the design system. Every change is sent when it is made: the mode, adding, a level, Remove.
 * A dashboard's changes reach the page through `onMode`; a source's through `onChanged` (its new mode; none when the source is gone).
 */
export function ShareDialog({ target, onClose, onMode, onChanged, onGone }: { target: ShareTarget; onClose: () => void; /** The dashboard answered `404 dashboard_not_found`: the page shows its not-found screen. */ onGone?: () => void; onMode?: (a: DashboardAccess) => void; onChanged?: (mode?: AccessMode) => void }) {
  const { api } = useEnv();
  const admin = useCan("admin");
  const dash = target.kind === "dashboard";
  const [load, , set] = useLoad((s) => (dash ? api.getDashboardGrants(target.id, s) : api.getSourceGrants(target.id, s)), [target.kind, target.id]);
  const data = load.state === "ok" ? load.data : undefined;
  const latest = useRef<GrantList | undefined>(undefined);
  latest.current = data;
  const update = (f: (d: GrantList) => GrantList) => {
    if (!latest.current) return;
    latest.current = f(latest.current);
    set(latest.current);
  };
  const lost = load.state === "error" && dash && load.error instanceof ApiError && load.error.code === "dashboard_not_found";
  useEffect(() => {
    if (lost) {
      onClose();
      onGone?.();
    }
  }, [lost]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [pending, setPending] = useState<AccessMode>();
  const [sourceRestricted, setSourceRestricted] = useState(dash && target.sourceRestricted);
  const [confirm, setConfirm] = useState<Open & { running: boolean }>();
  const [level, setLevel] = useState<Level>("view");
  // "Copy link" failed: the link is shown selected, to copy by hand (a count, so each failure selects it again)
  const [copyFails, setCopyFails] = useState(0);
  const linkField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // not `select()`: Chrome moves focus to the field with it, and focus stays on "Copy link". (WebKit may show the selection dimmed while the field is not focused; the text is still selected.)
    const el = linkField.current;
    if (el) el.setSelectionRange(0, el.value.length);
  }, [copyFails]);
  const head = useId();
  const addHead = useId();
  const listHead = useId();

  const mode = pending ?? data?.mode ?? "restricted";
  const restricted = mode === "restricted";

  // focus starts on the checked radio once the body is there (the dialog opens before the grants are loaded)
  const focused = useRef(false);
  useEffect(() => {
    if (!data || focused.current) return;
    focused.current = true;
    const box = document.querySelector<HTMLElement>('.pl-dialog[data-type="share"]');
    // a person who has already moved into the body keeps their place
    if (box && !box.querySelector(".pl-dialog__body")?.contains(document.activeElement)) box.querySelector<HTMLElement>('.pl-dialog__body input[type="radio"]:checked')?.focus();
  }, [data]);

  function fail(e: unknown) {
    if (e instanceof ApiError && e.status === 404) {
      if (e.code === "grant_not_found") {
        // the grant is gone already (removed elsewhere): the dialog stays and shows the list as it is now
        void (dash ? api.getDashboardGrants(target.id) : api.getSourceGrants(target.id)).then((d) => update(() => d), () => undefined);
        return;
      }
      onClose();
      // the dashboard is gone or hidden: the page shows its not-found screen; a source that is gone leaves the list
      if (dash) onGone?.();
      else onChanged?.();
      return;
    }
    setError(e instanceof ApiError && e.status === 403 ? FORBIDDEN : OFFLINE);
  }

  async function chooseMode(m: AccessMode) {
    if (m === mode || pending) return;
    setError(undefined);
    setPending(m);
    try {
      if (dash) {
        const r = await api.setDashboardAccess(target.id, m);
        // the owner's level depends on the mode: shown at once from the rule, then replaced by what the server says (it is the one that knows)
        update((d) => ({ ...d, mode: m, owner: ownerIn(d.owner, m) }));
        onMode?.(r.access);
        void api.getDashboardGrants(target.id).then(
          (fresh) => update((d) => ({ ...d, owner: fresh.owner })),
          () => undefined,
        );
      } else {
        await api.setSourceAccess(target.id, m);
        update((d) => ({ ...d, mode: m }));
        onChanged?.(m);
      }
    } catch (e) {
      const open = !dash && m === "restricted" ? openBody(e) : undefined;
      if (dash && e instanceof ApiError && e.code === "source_restricted") setSourceRestricted(true);
      else if (open) setConfirm({ ...open, running: false });
      else fail(e);
    }
    setPending(undefined);
  }

  async function confirmRestrict() {
    if (!confirm || target.kind !== "source") return;
    setConfirm({ ...confirm, running: true });
    try {
      await api.setSourceAccess(target.id, "restricted", true);
      update((d) => ({ ...d, mode: "restricted" }));
      onChanged?.("restricted");
    } catch (e) {
      fail(e);
    }
    setConfirm(undefined);
  }

  const principalOf = (g: Grant) => ({ kind: g.principal.kind, id: g.principal.id });
  async function changeLevel(g: Grant, next: Level) {
    if (!dash) return;
    setError(undefined);
    setBusy(g.id);
    try {
      const r = await api.grantDashboard(target.id, principalOf(g), next as DashboardLevel);
      update((d) => ({ ...d, grants: d.grants.map((x) => (x.id === g.id ? { ...r, ...(x.self && { self: x.self }) } : x)) }));
    } catch (e) {
      fail(e);
    }
    setBusy(undefined);
  }

  async function remove(g: Grant) {
    setError(undefined);
    setBusy(g.id);
    try {
      await (dash ? api.revokeDashboardGrant(target.id, g.id) : api.revokeSourceGrant(target.id, g.id));
      update((d) => ({ ...d, grants: d.grants.filter((x) => x.id !== g.id) }));
    } catch (e) {
      fail(e);
    }
    setBusy(undefined);
  }

  // ---- the picker
  const [q, setQ] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const text = q.trim();
  const [found, setFound] = useState<{ q: string; people?: Person[] }>();
  useEffect(() => {
    setFound(undefined);
    if (text === "") return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      api.listPeople(text, ctl.signal).then(
        (r) => setFound({ q: text, people: r.people }),
        (e: unknown) => {
          if (!isAbort(e)) setFound({ q: text });
        },
      );
    }, SEARCH_MS);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [text, api]);
  const [adding, setAdding] = useState(false);
  async function add(kind: Exclude<PrincipalKind, "token">, id: string) {
    if (adding) return;
    setAdding(true);
    setError(undefined);
    try {
      const g = dash ? await api.grantDashboard(target.id, { kind, id }, level as DashboardLevel) : await api.grantSource(target.id, { kind, id });
      update((d) => ({ ...d, grants: d.grants.some((x) => x.id === g.id) ? d.grants.map((x) => (x.id === g.id ? { ...g, ...(x.self && { self: x.self }) } : x)) : [...d.grants, g] }));
      setQ("");
      setDismissed(false);
    } catch (e) {
      fail(e);
    }
    setAdding(false);
  }

  const menu = () => {
    if (found?.q !== text) return <MenuMessage kind="loading">Searching…</MenuMessage>;
    const groups = [...new Set((data?.grants ?? []).filter((g) => g.principal.kind === "group" && g.principal.id.toLowerCase().includes(text.toLowerCase())).map((g) => g.principal.id))];
    const addGroup = !groups.includes(text) && text.length <= GROUP_MAX && !CONTROL.test(text);
    return (
      <>
        <MenuSection label="People">
          {found.people === undefined ? (
            <MenuMessage kind="empty">People could not be loaded.</MenuMessage>
          ) : found.people.length === 0 ? (
            <MenuMessage kind="empty">{`No people match “${text}”.`}</MenuMessage>
          ) : (
            found.people.map((p) => (
              <ComboboxOption key={p.id} icon={<UserIcon />} onSelect={() => void add("user", p.id)}>
                {p.label || p.id}
              </ComboboxOption>
            ))
          )}
        </MenuSection>
        {(groups.length > 0 || addGroup) && (
          <MenuSection label="Groups">
            {groups.map((g) => (
              <ComboboxOption key={g} icon={<UsersIcon />} onSelect={() => void add("group", g)}>
                {g}
              </ComboboxOption>
            ))}
            {addGroup && (
              <ComboboxOption icon={<PlusIcon />} onSelect={() => void add("group", text)}>
                {`Add group “${text}”`}
              </ComboboxOption>
            )}
          </MenuSection>
        )}
      </>
    );
  };

  const title = dash ? `Share “${target.title}”` : `Access to “${target.name}”`;
  const grants = data?.grants ?? [];
  const owner = restricted && dash ? data?.owner : undefined;
  const showList = dash ? (restricted ? owner !== undefined && owner !== null : false) || grants.length > 0 : grants.length > 0;
  const heading = restricted || !dash ? "People with access" : "People on the list";

  return (
    <>
      <Dialog type="share" title={title} onClose={onClose}>
        <DialogBody>
          {load.state === "loading" && <Skeleton />}
          {load.state === "error" && !lost && <Notice tone="error">Who has access could not be loaded.</Notice>}
          {data && (
            <>
              {error && (
                <Notice tone="error" title="Couldn’t change access">
                  {error}
                </Notice>
              )}
              <fieldset className="share-mode">
                <legend className="share-heading pl-t-label" id={head}>
                  {dash ? "Who can open it" : "Who can use it"}
                </legend>
                <RadioOption
                  name="share-mode"
                  value="open"
                  checked={mode === "open"}
                  onChange={() => void chooseMode("open")}
                  disabled={sourceRestricted}
                  label="Everyone in Paneloom"
                  description={sourceRestricted ? "This dashboard’s source is restricted, so the dashboard stays restricted." : dash ? "Anyone whose role allows it can open this dashboard." : "Anyone whose role allows it can use this source."}
                />
                <RadioOption
                  name="share-mode"
                  value="restricted"
                  checked={restricted}
                  onChange={() => void chooseMode("restricted")}
                  label="Only people on the list"
                  description={dash ? "Admins and the people below can open it. Nobody else sees that it exists." : "Admins and the people below can use it. Others see only the dashboards shared with them."}
                />
              </fieldset>
              {restricted && (
                <div className="share-block">
                  <span id={addHead} className="share-heading pl-t-label">
                    Add people or groups
                  </span>
                  <div className="share-add">
                    <Combobox
                      label="Add people or groups"
                      placeholder="Search by name, or type a group"
                      value={q}
                      onValueChange={(v) => {
                        setQ(v);
                        setDismissed(false);
                      }}
                      open={text !== "" && !dismissed}
                      onOpenChange={(o) => setDismissed(!o)}
                    >
                      <ComboboxMenu>{menu()}</ComboboxMenu>
                    </Combobox>
                    {dash && <LevelSelect label="Level for new people and groups" value={level} onChange={setLevel} />}
                  </div>
                </div>
              )}
              {showList && (
                <div className="share-block">
                  <span id={listHead} className="share-heading pl-t-label">
                    {heading}
                  </span>
                  <div role="list" aria-labelledby={listHead} className="pl-grant-list">
                    {owner && <GrantRow kind={owner.principal.kind === "static" ? "token" : owner.principal.kind} name={owner.principal.label || owner.principal.id} caption={captionOf({ kind: owner.principal.kind, ...(owner.limit && { limit: owner.limit }), effectiveLevel: owner.effectiveLevel, owner: true })} variant="owner" />}
                    {grants.map((g) => {
                      // a token grant of a dashboard is the caller's to change only as an admin: for anyone else it reads as text, with Remove
                      const text = dash && g.principal.kind === "token" && !admin;
                      const own = g.self === true;
                      return (
                        <GrantRow
                          key={g.id}
                          kind={g.principal.kind}
                          name={g.principal.label || g.principal.id}
                          caption={captionOf({ kind: g.principal.kind, ...(g.limit && { limit: g.limit }), effectiveLevel: g.effectiveLevel ?? null })}
                          variant={own || text ? "self" : "grant"}
                          {...(dash && { level: g.level as Level })}
                          onLevel={(next) => void changeLevel(g, next)}
                          {...(!own && { onRevoke: () => void remove(g) })}
                          busy={busy === g.id}
                        />
                      );
                    })}
                  </div>
                  {dash && <p className="share-line pl-t-label">{restricted ? "Only people on this list and admins can open the link." : "Anyone can view an open dashboard. Can view here keeps the grant for when only people on the list can open it."}</p>}
                </div>
              )}
            </>
          )}
        </DialogBody>
        {dash && (
          <div className="pl-share-copy-failed" data-failed={copyFails > 0 || undefined}>
            <span role="status" className="pl-t-label pl-share-copy-failed__text">
              {copyFails > 0 ? "Couldn’t copy. Select the link and copy it by hand." : ""}
            </span>
            {copyFails > 0 && <TextField ref={linkField} readOnly aria-label="Dashboard link" value={dashboardLink(target.id)} />}
          </div>
        )}
        <DialogFooter start={dash && <CopyButton label="Copy link" quietFailure onFailed={() => setCopyFails((n) => n + 1)} onCopied={() => setCopyFails(0)} getText={() => dashboardLink(target.id)} />}>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </Dialog>
      {confirm && target.kind === "source" && <RestrictConfirm name={target.name} body={confirm} onCancel={() => setConfirm(undefined)} onConfirm={() => void confirmRestrict()} />}
    </>
  );
}

function RestrictConfirm({ name, body, onCancel, onConfirm }: { name: string; body: Open & { running: boolean }; onCancel: () => void; onConfirm: () => void }) {
  const text = useId();
  const n = body.dashboards.length;
  return (
    <Dialog type="confirm" title={`Restrict “${name}”?`} describedBy={text} onClose={body.running ? () => undefined : onCancel}>
      <DialogBody>
        <p id={text}>{restrictText(body)}</p>
      </DialogBody>
      <DialogFooter>
        <Button disabled={body.running} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled={body.running} onClick={onConfirm}>
          {`Restrict source and ${n} ${plural(n, "dashboard", "dashboards")}`}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
