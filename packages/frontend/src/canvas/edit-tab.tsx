import type { Widget } from "@paneloom/catalog";
import type { Dashboard } from "../types.js";
import { History } from "./history.js";
import { Settings, type FocusRequest } from "./settings.js";

type Props = {
  dashboardId: string;
  version: number;
  dashboard: Dashboard;
  widget: Widget;
  focus?: FocusRequest | undefined;
  /** A manual save (Settings, a pin, Undo) went through: the canvas takes the new version. */
  onSaved: (version: number, dashboard: Dashboard) => void;
  onGone: () => void;
};

/** The Edit tab, top to bottom: Settings, History (collapsed to its latest rows, so it does not push the settings down). A change in words is made in the Ask AI panel. */
export function EditTab({ dashboardId, version, dashboard, widget, focus, onSaved, onGone }: Props) {
  return (
    <div className="edit-tab">
      <Settings dashboardId={dashboardId} version={version} dashboard={dashboard} widget={widget} focus={focus} onSaved={onSaved} onConflict={onGone} />
      <History dashboardId={dashboardId} version={version} dashboard={dashboard} widget={widget} onSaved={onSaved} onConflict={onGone} />
    </div>
  );
}
