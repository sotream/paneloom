import { useId, useState } from "react";
import { createPortal } from "react-dom";
import type { Widget } from "@paneloom/catalog";
import { Button, Dialog, DialogBody, DialogFooter, TrashIcon } from "@paneloom/design-system";
import { ApiError, type AlertView } from "../api.js";
import { withoutWidgets } from "../chat/model.js";
import { useEnv } from "../env.js";
import type { Dashboard } from "../types.js";
import { Notice } from "../ui/index.js";
import { History } from "./history.js";
import { Settings, type FocusRequest } from "./settings.js";

type Props = {
  dashboardId: string;
  version: number;
  /** The layout revision of `version` the canvas shows (widget-rows): a save sends it, so it never puts back a layout another editor saved. */
  layoutRevision?: number | undefined;
  dashboard: Dashboard;
  widget: Widget;
  focus?: FocusRequest | undefined;
  /** A manual save (Settings, a pin, Undo) went through: the canvas takes the new version. */
  onSaved: (version: number, dashboard: Dashboard) => void;
  onGone: () => void;
  /** The alerts of the dashboard, when they could be read: the dialog counts the widget's. */
  alerts?: AlertView[] | undefined;
  title: string;
};

const BRING_BACK = "You can bring it back from Version history.";
const REMOVE_FAILED = "The widget was not removed. Try again.";
const CHANGED = "The dashboard changed since you opened it. It was reloaded; try again.";

/** "Remove widget" and its confirm dialog. The save is the chat's removal: `withoutWidgets`, one `PUT` with the base version, no `change`. */
function RemoveWidget({ dashboardId, version, layoutRevision, dashboard, widget, title, alerts, onSaved, onGone }: Props) {
  const { api } = useEnv();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const textId = useId();
  const n = alerts?.filter((a) => a.widgetId === widget.id).length ?? 0;
  const lead = n === 0 ? "" : `${n === 1 ? "1 alert" : `${n} alerts`} on this widget will stop working. `;
  async function remove() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await api.saveDashboard(dashboardId, { version, layoutRevision }, withoutWidgets(dashboard, [widget.id]));
      // close the dialog first, so it is not still open when the inspector goes (no ghost of it fading out)
      setOpen(false);
      setBusy(false);
      onSaved(r.version, r.dashboard); // the widget leaves: the inspector and the selection go with it
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) onGone(); // reload; the dialog says so and a second press uses the new version
      setError(e instanceof ApiError && e.status === 409 ? CHANGED : REMOVE_FAILED);
      setBusy(false);
    }
  }
  return (
    <div className="edit-tab__remove">
      <Button variant="ghost" size="m" icon={<TrashIcon />} onClick={() => { setError(undefined); setOpen(true); }}>
        Remove widget
      </Button>
      {open && createPortal(
        <Dialog type="confirm" title={`Remove \u201C${title}\u201D?`} describedBy={textId} onClose={() => !busy && setOpen(false)}>
          <DialogBody>
            <p id={textId}>{lead + BRING_BACK}</p>
            {error && <Notice tone="error">{error}</Notice>}
          </DialogBody>
          <DialogFooter>
            <Button onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void remove()} disabled={busy}>Remove widget</Button>
          </DialogFooter>
        </Dialog>,
        document.body,
      )}
    </div>
  );
}

/** The Edit tab, top to bottom: Settings, History (collapsed to its latest rows, so it does not push the settings down). A change in words is made in the Ask AI panel. */
export function EditTab(p: Props) {
  const { dashboardId, version, layoutRevision, dashboard, widget, focus, onSaved, onGone } = p;
  return (
    <div className="edit-tab">
      <Settings dashboardId={dashboardId} version={version} layoutRevision={layoutRevision} dashboard={dashboard} widget={widget} focus={focus} onSaved={onSaved} onConflict={onGone} />
      <History dashboardId={dashboardId} version={version} layoutRevision={layoutRevision} dashboard={dashboard} widget={widget} onSaved={onSaved} onConflict={onGone} />
      <RemoveWidget {...p} />
    </div>
  );
}
