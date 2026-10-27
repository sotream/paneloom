import { ModelError } from "./errors.js";

/** Normalises an Ollama host URL, or returns undefined if it is not valid. */
export function normalizeHost(host: unknown): string | undefined {
  if (typeof host !== "string") return undefined;
  let u: URL;
  try {
    u = new URL(host);
  } catch {
    return undefined;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return undefined;
  if (u.username !== "" || u.password !== "" || u.search !== "" || u.hash !== "" || host.includes("?") || host.includes("#")) return undefined;
  if (u.hostname === "") return undefined;
  return (u.origin + u.pathname).replace(/\/$/, "");
}

// eslint-disable-next-line no-control-regex
export const MODEL_NAME = new RegExp("^[^\\s\\u0000-\\u001F\\u007F]{1,200}$");
export const API_KEY = /^\S{1,4096}$/;

export function intInRange(v: unknown, lo: number, hi: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
}

export function invalidConfig(message: string): ModelError {
  return new ModelError("invalid_config", message);
}
