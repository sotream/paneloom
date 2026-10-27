import type { ModelProvider } from "./types.js";

const ID = /^[a-z][a-z0-9_-]{0,31}$/;

export function isValidProvider(p: unknown): p is ModelProvider {
  if (typeof p !== "object" || p === null) return false;
  const o = p as Record<string, unknown>;
  if (typeof o["id"] !== "string" || !ID.test(o["id"])) return false;
  const c = o["capabilities"] as Record<string, unknown> | null | undefined;
  if (typeof c !== "object" || c === null || typeof c["streaming"] !== "boolean" || typeof c["jsonMode"] !== "boolean") return false;
  const e = o["egress"] as Record<string, unknown> | null | undefined;
  if (typeof e !== "object" || e === null || (e["location"] !== "local" && e["location"] !== "remote") || typeof e["target"] !== "string") return false;
  if (typeof o["chat"] !== "function") return false;
  return (typeof o["chatStream"] === "function") === c["streaming"];
}
