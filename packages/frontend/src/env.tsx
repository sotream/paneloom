import { createContext, useContext } from "react";
import type { Api } from "./api.js";
import { ROLE_ORDER, type Me, type Role } from "./types.js";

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
