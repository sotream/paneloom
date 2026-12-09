import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button, Combobox, ComboboxMenu, ComboboxOption, CopyButton, Dialog, DialogBody, DialogFooter, GrantRow, LevelSelect, MenuSection, Notice, PlusIcon, RadioOption, TextField, UserIcon, UsersIcon } from "@paneloom/design-system";
import { Stage } from "./stage.js";

const meta = { title: "Product/Share", id: "dialog", component: Dialog } satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj;

/** Share after "Copy link" failed: the sentence and a read-only field with the link, between the body and the footer. */
function ShareCopyFailedDialog({ close }: { close: () => void }) {
  return (
    <Dialog type="confirm" role="dialog" title="Share “Q3 sales”" onClose={close}>
      <DialogBody>
        <p>Only people on the list can open it.</p>
      </DialogBody>
      <div className="pl-share-copy-failed" data-failed>
        <span role="status" className="pl-t-label pl-share-copy-failed__text">Couldn’t copy. Select the link and copy it by hand.</span>
        <TextField readOnly aria-label="Dashboard link" defaultValue="paneloom.example/#/dashboards/d1" />
      </div>
      <DialogFooter start={<CopyButton label="Copy link" quietFailure getText={() => "x"} />}>
        <Button variant="primary" onClick={close}>Done</Button>
      </DialogFooter>
    </Dialog>
  );
}

/** Share after "Copy link" failed: the sentence in `label` / `status-error` and the link in a read-only field, between the body and the footer; no text next to the button. */
export const ShareCopyFailed: Story = { render: () => <Stage make={(close) => <ShareCopyFailedDialog close={close} />} /> };
/** Share and source access (`type="share"`, 480 px): every change is sent when it is made, no Cancel; "Done" closes. Focus starts on the checked radio. */
type Row = { kind: "user" | "group" | "token"; name: string; caption?: string; variant: "owner" | "grant" | "self"; level?: "view" | "edit" | "manage" };
const FULL: Row[] = [
  { kind: "user", name: "Nina", variant: "owner" },
  { kind: "user", name: "Finn Larsen", variant: "grant", level: "edit" },
  { kind: "group", name: "finance", caption: "Group", variant: "grant", level: "view" },
  { kind: "user", name: "9f2c1d7e-2f0a-4c0e-8f6e-6a1f0a9b3c11", caption: "Not signed in yet", variant: "grant", level: "view" },
  { kind: "token", name: "CI exports", caption: "API token", variant: "grant", level: "view" },
];

function ShareDialog({
  close,
  title = "Share “Revenue overview”",
  source = false,
  mode = "restricted",
  rows = FULL,
  sourceRestricted = false,
  failed = false,
  picking = false,
  menu = false,
}: {
  close: () => void;
  title?: string;
  source?: boolean;
  mode?: "open" | "restricted";
  rows?: Row[];
  sourceRestricted?: boolean;
  failed?: boolean;
  picking?: boolean;
  menu?: boolean;
}) {
  const [m, setM] = useState(mode);
  const restricted = m === "restricted";
  const list = restricted ? rows : rows.filter((r) => r.variant !== "owner");
  const heading = restricted ? "People with access" : source ? "People with access" : "People on the list";
  const noop2 = () => undefined;
  return (
    <Dialog type="share" title={title} onClose={close}>
      <DialogBody>
        {failed && (
          <Notice tone="error" title="Couldn’t change access">
            Nothing was changed. Check your connection and try again.
          </Notice>
        )}
        <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <legend className="pl-t-label" style={{ color: "var(--color-text-muted)", padding: 0, marginBottom: "var(--space-3)" }}>{source ? "Who can use it" : "Who can open it"}</legend>
          <RadioOption name="mode" value="open" checked={m === "open"} onChange={() => setM("open")} disabled={sourceRestricted} label="Everyone in Paneloom" description={sourceRestricted ? "This dashboard’s source is restricted, so the dashboard stays restricted." : source ? "Anyone whose role allows it can use this source." : "Anyone whose role allows it can open this dashboard."} />
          <RadioOption name="mode" value="restricted" checked={restricted} onChange={() => setM("restricted")} label="Only people on the list" description={source ? "Admins and the people below can use it. Others see only the dashboards shared with them." : "Admins and the people below can open it. Nobody else sees that it exists."} />
        </fieldset>
        {restricted && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <span className="pl-t-label" style={{ color: "var(--color-text-muted)" }}>Add people or groups</span>
            <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
              <Combobox label="Add people or groups" placeholder="Search by name, or type a group" value={picking ? "fin" : ""} onValueChange={noop2} open={picking} onOpenChange={noop2}>
                <ComboboxMenu>
                  <MenuSection label="People">
                    <ComboboxOption icon={<UserIcon />} onSelect={noop2}>Finn Larsen</ComboboxOption>
                    <ComboboxOption icon={<UserIcon />} onSelect={noop2}>Fiona Chen</ComboboxOption>
                  </MenuSection>
                  <MenuSection label="Groups">
                    <ComboboxOption icon={<UsersIcon />} onSelect={noop2}>finance</ComboboxOption>
                    <ComboboxOption icon={<PlusIcon />} onSelect={noop2}>Add group “fin”</ComboboxOption>
                  </MenuSection>
                </ComboboxMenu>
              </Combobox>
              {!source && <LevelSelect label="Level for new people and groups" value="view" onChange={noop2} />}
            </div>
          </div>
        )}
        {list.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <span id="share-list" className="pl-t-label" style={{ color: "var(--color-text-muted)" }}>{heading}</span>
            <div role="list" aria-labelledby="share-list" className="pl-grant-list">
              {list.map((r) => (
                <GrantRow key={r.name} kind={r.kind} name={r.name} caption={r.caption} variant={r.variant} level={source ? undefined : r.level} onLevel={noop2} onRevoke={r.variant === "grant" ? noop2 : undefined} />
              ))}
            </div>
            {!source && (
              <span className="pl-t-label" style={{ color: "var(--color-text-muted)" }}>
                {restricted ? "Only people on this list and admins can open the link." : "Anyone can view an open dashboard. Can view here keeps the grant for when only people on the list can open it."}
              </span>
            )}
          </div>
        )}
        {menu && <LevelSelect label="Level for Finn Larsen" value="edit" onChange={noop2} defaultOpen />}
      </DialogBody>
      <DialogFooter start={!source && <CopyButton label="Copy link" getText={() => "#/dashboards/d1"} />}>
        <Button variant="primary" onClick={close}>Done</Button>
      </DialogFooter>
    </Dialog>
  );
}

/** Restricted: the add row, the owner row and the grants, with captions. */
export const ShareRestricted: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} />} /> };
/** Open: no add row and no owner row; every grant is listed so none is hidden. */
export const ShareOpen: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} mode="open" rows={[{ kind: "user", name: "Finn Larsen", variant: "grant", level: "manage" }]} />} /> };
/** The source of the dashboard is restricted: "Everyone in Paneloom" is disabled. */
export const ShareSourceRestricted: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} sourceRestricted />} /> };
/** Picking a person: the menu with sections under the field. */
export const SharePicking: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} picking />} /> };
/** A change failed: the error Notice is the first block of the body. */
export const ShareChangeFailed: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} failed />} /> };
/** Role limits: the captions say what a level gives. */
export const ShareRoleLimits: Story = {
  render: () => (
    <Stage
      make={(close) => (
        <ShareDialog
          close={close}
          rows={[
            { kind: "user", name: "Nina", caption: "No access with their role", variant: "owner" },
            { kind: "user", name: "Finn Larsen", caption: "Limited to view by their role", variant: "grant", level: "edit" },
            { kind: "user", name: "Ola Berg", caption: "Role unknown until they sign in again", variant: "grant", level: "view" },
            { kind: "token", name: "CI exports", caption: "Revoked or expired token", variant: "grant", level: "view" },
            { kind: "group", name: "finance", caption: "Group", variant: "self", level: "manage" },
          ]}
        />
      )}
    />
  ),
};
/** The level list open on a row's select. */
export const ShareLevelMenu: Story = { render: () => <Stage make={(close) => <ShareDialog close={close} menu />} /> };
/** Source access: one level, no owner, no link; the footer holds only "Done". */
export const ShareSourceAccess: Story = {
  render: () => (
    <Stage
      make={(close) => (
        <ShareDialog
          close={close}
          source
          title="Access to “Sales CRM”"
          rows={[
            { kind: "user", name: "Finn Larsen", variant: "grant" },
            { kind: "group", name: "finance", caption: "Group", variant: "grant" },
            { kind: "user", name: "Not signed in", caption: "Not signed in yet", variant: "grant" },
            { kind: "token", name: "CI exports", caption: "API token", variant: "grant" },
          ]}
        />
      )}
    />
  ),
};
/** The restrict confirmation over the source dialog (a `confirm` dialog). */
export const ShareRestrictConfirm: Story = {
  render: () => (
    <Stage
      make={(close) => (
        <Dialog type="confirm" title="Restrict “Sales CRM”?" describedBy="restrict-text" onClose={close}>
          <p id="restrict-text">2 dashboards use this source and are open to everyone. They will become restricted too: Shop sales, Delivery time by city. 3 alerts and reports may pause unless their creators get access first.</p>
          <DialogFooter>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" onClick={close}>Restrict source and 2 dashboards</Button>
          </DialogFooter>
        </Dialog>
      )}
    />
  ),
};

/** The scrim of the real thing (no stage), so the layout check can open Share at 375 px: the add row and every row keep their parts on one line. */
function ShareViewportPage() {
  const [open, setOpen] = useState(true);
  return (
    <>
      {!open && <Button onClick={() => setOpen(true)}>Open the dialog</Button>}
      {open && <ShareDialog close={() => setOpen(false)} />}
    </>
  );
}
export const ShareViewport: Story = { render: () => <ShareViewportPage /> };
