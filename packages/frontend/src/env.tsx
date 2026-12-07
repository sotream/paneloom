import { createContext, useContext } from "react";
import type { Api } from "./api.js";
import type { ReplaceResult } from "./screens/replace-result.js";
import { ROLE_ORDER, atLeast, type DashboardAccess, type Me, type Role } from "./types.js";

export interface Env {
  api: Api;
  /** Milliseconds since the epoch from the injected clock. */
  now: () => number;
  /** Go to a hash route (adds a history entry). */
  navigate: (hash: string) => void;
  /** Change the hash without a history entry and without reloading the screen. */
  replace: (hash: string) => void;
  /** Who is signed in; unknown until the session answers. */
  me?: Me;
}

export const EnvContext = createContext<Env | null>(null);

export function useEnv(): Env {
  const env = useContext(EnvContext);
  if (!env) throw new Error("useEnv outside App");
  return env;
}

/**
 * Whether the signed-in role is at least `min`. Until the session has answered the role is unknown and
 * this is true: the server enforces the role, the app only hides what would be refused.
 */
export function useCan(min: Role): boolean {
  const { me } = useEnv();
  return me === undefined || ROLE_ORDER.indexOf(me.role) >= ROLE_ORDER.indexOf(min);
}

/** The caller's access to the dashboard that the page shows; unset where no dashboard is shown or the server did not say. */
export const AccessContext = createContext<DashboardAccess | undefined>(undefined);

/** Whether the person may change the dashboard on screen: the role is `editor` or above and the level on it is at least `edit`. Layered on `useCan`: the role stays the ceiling. */
export function useCanEdit(): boolean {
  const editor = useCan("editor");
  return editor && atLeast(useContext(AccessContext), "edit");
}

/**
 * Whether the job screens (alerts, reports, webhooks) are for the signed-in person: the role is known and is `editor` or `admin`. Unlike `useCan`, an unknown role
 * is false: a viewer makes no call to `/alerts`, `/reports` or `/webhooks` (alerts-screens "Who sees alerts and reports").
 */
export function useJobs(): boolean {
  const { me } = useEnv();
  return me !== undefined && ROLE_ORDER.indexOf(me.role) >= ROLE_ORDER.indexOf("editor");
}

/** The warning left by a replacement that broke widgets: it lives above the Sources screen (in memory), so it survives a visit to a dashboard and goes with a reload. */
export const ReplaceWarningContext = createContext<{ warning: ReplaceResult | undefined; setWarning: (w: ReplaceResult | undefined) => void }>({ warning: undefined, setWarning: () => undefined });
