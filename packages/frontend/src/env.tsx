import { createContext, useContext } from "react";
import type { Api } from "./api.js";

export interface Env {
  api: Api;
  /** Milliseconds since the epoch from the injected clock. */
  now: () => number;
  /** Go to a hash route (adds a history entry). */
  navigate: (hash: string) => void;
  /** Change the hash without a history entry and without reloading the screen. */
  replace: (hash: string) => void;
}

export const EnvContext = createContext<Env | null>(null);

export function useEnv(): Env {
  const env = useContext(EnvContext);
  if (!env) throw new Error("useEnv outside App");
  return env;
}
