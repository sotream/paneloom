export const SETTINGS_TABS = ["general", "data-privacy", "access-tokens", "webhooks"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export type Route =
  | { name: "root" }
  | { name: "sources" }
  /** `#/sources/<id>?table=&column=[&edit=1]`: the Value rules list scrolled to a column (with its first rule's name field open). */
  | { name: "source"; id: string; rules?: { table: string; column: string; edit?: true } }
  /** `#/dashboards?q=&source=&sort=name`: the search text, the source id (or `~other`) and the sort; each only when it is not its default. */
  | { name: "dashboards"; q?: string; source?: string; sort?: "name" }
  /** What Build was: a new dashboard (the chat change replaces its body). */
  | { name: "new" }
  /** `alerts`: `#/dashboards/<id>/alerts/<widgetId>[/<alertId>]`, the widget selected with its Alerts tab open (and that alert's form). */
  | { name: "dashboard"; id: string; alerts?: { widgetId: string; alertId?: string }; widget?: string }
  /** `#/alerts`, `#/alerts/reports` and `#/alerts/activity[?source=<id>]`: the Monitoring page on its tab. */
  | { name: "alerts"; tab: "alerts" | "reports" | "activity"; source?: string }
  | { name: "settings"; tab: SettingsTab }
  | { name: "notfound" };

const pathOf = (hash: string) => hash.split("?")[0] ?? "";
const segments = (hash: string) => pathOf(hash).replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);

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
  if (a === "settings" && b === "activity") return "#/alerts/activity";
  return undefined;
}

/** The address of the Dashboards page for a search, a source and a sort; defaults are left out. */
export function dashboardsHash({ q, source, sort }: { q?: string; source?: string; sort?: string }): string {
  const p = [q ? `q=${encodeURIComponent(q)}` : "", source ? `source=${encodeURIComponent(source)}` : "", sort === "name" ? "sort=name" : ""].filter(Boolean);
  return `#/dashboards${p.length ? `?${p.join("&")}` : ""}`;
}

/** The Dashboards address the person last had (with its search, source and sort), for the "Dashboards" link of a dashboard page. Kept in memory only. */
let lastDashboards = "#/dashboards";
export const rememberDashboards = (hash: string) => void (lastDashboards = hash);
export const lastDashboardsHash = () => lastDashboards;

export function parseHash(hash: string): Route {
  const [a, b, ...more] = segments(hash);
  if (a === undefined) return { name: "root" };
  if (a === "dashboards" && b !== undefined && b !== "new" && more[0] === "alerts" && more[1] !== undefined && more.length <= 3)
    return { name: "dashboard", id: b, alerts: { widgetId: more[1], ...(more[2] !== undefined && { alertId: more[2] }) } };
  if (more.length) return { name: "notfound" };
  if (a === "alerts" && b === "activity") {
    const source = new URLSearchParams(hash.split("?")[1] ?? "").get("source");
    return { name: "alerts", tab: "activity", ...(source && { source }) };
  }
  if (a === "alerts") return b === undefined ? { name: "alerts", tab: "alerts" } : b === "reports" ? { name: "alerts", tab: "reports" } : { name: "notfound" };
  if (a === "sources" && b !== undefined) {
    const p = new URLSearchParams(hash.split("?")[1] ?? "");
    const table = p.get("table"), column = p.get("column");
    return { name: "source", id: b, ...(table && column && { rules: { table, column, ...(p.get("edit") === "1" && { edit: true as const }) } }) };
  }
  if (a === "sources") return { name: "sources" };
  if (a === "dashboards" && b === undefined) {
    const p = new URLSearchParams(hash.split("?")[1] ?? "");
    const q = p.get("q"), source = p.get("source");
    return { name: "dashboards", ...(q && { q }), ...(source && { source }), ...(p.get("sort") === "name" && { sort: "name" as const }) };
  }
  if (a === "dashboards") {
    if (b === undefined) return { name: "dashboards" };
    if (b === "new") return { name: "new" };
    const widget = new URLSearchParams(hash.split("?")[1] ?? "").get("widget");
    return { name: "dashboard", id: b, ...(widget && { widget }) };
  }
  if (a === "settings") {
    const tab = SETTINGS_TABS.find((t) => t === b);
    return tab ? { name: "settings", tab } : { name: "notfound" };
  }
  return { name: "notfound" };
}
