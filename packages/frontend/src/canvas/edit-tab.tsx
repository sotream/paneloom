import type { Widget } from "@paneloom/catalog";
import { REFINE_HEADING } from "../messages.js";
import type { Dashboard } from "../types.js";
import { History } from "./history.js";
import { Settings, type FocusRequest } from "./settings.js";
import { EditForm } from "./tools.js";

type Props = {
  dashboardId: string;
  version: number;
  dashboard: Dashboard;
  widget: Widget;
  /** Text the AI field starts with ("Change" on an assumption), and the key that makes a new form for a new one. */
  initial: string;
  formKey: string;
  focus?: FocusRequest | undefined;
  onApplied: (version: number, dashboard: Dashboard) => void;
  /** A manual save (Settings, a pin, Undo) went through: the canvas takes the new version, no "Widget updated" note. */
  onSaved: (version: number, dashboard: Dashboard) => void;
  onGone: () => void;
  onClose: () => void;
};

/** The Edit tab, top to bottom: Refine this widget (the AI field), History, Settings. */
export function EditTab({ dashboardId, version, dashboard, widget, initial, formKey, focus, onApplied, onSaved, onGone, onClose }: Props) {
  return (
    <div className="edit-tab">
      <section className="refine" aria-labelledby="refine-heading">
        <h3 id="refine-heading">{REFINE_HEADING}</h3>
        <EditForm key={formKey} dashboardId={dashboardId} widget={widget} initial={initial} onApplied={onApplied} onGone={onGone} onClose={onClose} />
      </section>
      <History dashboardId={dashboardId} version={version} dashboard={dashboard} widget={widget} onSaved={onSaved} onConflict={onGone} />
      <Settings dashboardId={dashboardId} version={version} dashboard={dashboard} widget={widget} focus={focus} onSaved={onSaved} onConflict={onGone} />
    </div>
  );
}
