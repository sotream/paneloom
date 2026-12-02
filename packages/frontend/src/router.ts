export const SETTINGS_TABS = ["general", "data-privacy", "access-tokens", "webhooks", "activity"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export type Route =
  | { name: "root" }
  | { name: "sources" }
  | { name: "source"; id: string }
  | { name: "dashboards" }
  /** What Build was: a new dashboard (the chat change replaces its body). */
  | { name: "new" }
  /** `alerts`: `#/dashboards/<id>/alerts/<widgetId>[/<alertId>]`, the widget selected with its Alerts tab open (and that alert's form). */
  | { name: "dashboard"; id: string; alerts?: { widgetId: string; alertId?: string } }
  /** `#/alerts` and `#/alerts/reports`: the Alerts page on its tab. */
  | { name: "alerts"; tab: "alerts" | "reports" }
  | { name: "settings"; tab: SettingsTab }
  | { name: "notfound" };

const segments = (hash: string) => hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);

/**
 * The address an old hash stands for, or undefined when the hash is not an old one. `#/build`, `#/build/<id>`, `#/access` and `#/settings`
 * of earlier releases keep working: the app replaces the address with this one (no history entry).
 */
export function legacyTarget(hash: string): string | undefined {
  const [a, b, ...more] = segments(hash);
  if (more.length) return undefined;
  if (a === "build") return b === undefined ? "#/dashboards/new" : `#/dashboards/${encodeURIComponent(b)}`;
  if (a === "access" && b === undefined) return "#/settings/access-tokens";
  if (a === "settings" && b === undefined) return "#/settings/general";
  return undefined;
}

export function parseHash(hash: string): Route {
  const [a, b, ...more] = segments(hash);
  if (a === undefined) return { name: "root" };
  if (a === "dashboards" && b !== undefined && b !== "new" && more[0] === "alerts" && more[1] !== undefined && more.length <= 3)
    return { name: "dashboard", id: b, alerts: { widgetId: more[1], ...(more[2] !== undefined && { alertId: more[2] }) } };
  if (more.length) return { name: "notfound" };
  if (a === "alerts") return b === undefined ? { name: "alerts", tab: "alerts" } : b === "reports" ? { name: "alerts", tab: "reports" } : { name: "notfound" };
  if (a === "sources") return b === undefined ? { name: "sources" } : { name: "source", id: b };
  if (a === "dashboards") return b === undefined ? { name: "dashboards" } : b === "new" ? { name: "new" } : { name: "dashboard", id: b };
  if (a === "settings") {
    const tab = SETTINGS_TABS.find((t) => t === b);
    return tab ? { name: "settings", tab } : { name: "notfound" };
  }
  return { name: "notfound" };
}
