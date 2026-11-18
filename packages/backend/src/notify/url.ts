import { isIP } from "node:net";

export type AllowedHost = { host: string; port: number };
export type UrlReason = "too_long" | "invalid" | "scheme" | "userinfo" | "query" | "host_is_ip" | "host_not_allowed" | "port_not_allowed";

const normHost = (h: string): string => {
  const x = h.toLowerCase();
  return x.endsWith(".") ? x.slice(0, -1) : x;
};
/** An IP literal in any form: the URL parser turns every IPv4 spelling into dotted decimal and brackets IPv6. */
const isIpLiteral = (host: string): boolean => isIP(normHost(host).replace(/^\[|\]$/g, "")) !== 0;

/** Parses `WEBHOOK_ALLOWED_HOSTS`: a comma list of `host` or `host:port` (default port 443). */
export function parseAllowedHosts(raw: string): { ok: true; hosts: AllowedHost[] } | { ok: false; message: string } {
  const hosts: AllowedHost[] = [];
  for (const e of raw.split(",").map((x) => x.trim()).filter((x) => x !== "")) {
    if (/[*/@?#\s[\]]/.test(e) || e.includes("://")) return { ok: false, message: `${e} must be a host or host:port without a scheme, path or wildcard` };
    const m = /^([^:]+)(?::([0-9]{1,5}))?$/.exec(e);
    const port = m?.[2] === undefined ? 443 : Number(m[2]);
    if (m === null || port < 1 || port > 65535) return { ok: false, message: `${e} is not a host or host:port` };
    // lower case and at most one trailing dot removed: a second dot, or nothing left, is not a host name
    const host = normHost(m[1]!);
    if (host === "" || host.endsWith(".") || host.includes("..")) return { ok: false, message: `${e} is not a valid host` };
    let parsed: string;
    try {
      parsed = new URL(`https://${host}/`).hostname;
    } catch {
      return { ok: false, message: `${e} is not a valid host` };
    }
    if (isIpLiteral(parsed) || isIpLiteral(host)) return { ok: false, message: `${e} is an IP address; list a host name` };
    hosts.push({ host: normHost(parsed), port });
  }
  return { ok: true, hosts };
}

export type CheckedUrl = { ok: true; url: URL; host: string; port: number } | { ok: false; reason: UrlReason };

/** The URL rules of `specs/webhook-channel`, at save and at every send. */
export function checkWebhookUrl(raw: string, allowed: readonly AllowedHost[]): CheckedUrl {
  if (raw.length > 2048) return { ok: false, reason: "too_long" };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (url.protocol !== "https:") return { ok: false, reason: "scheme" };
  if (url.username !== "" || url.password !== "") return { ok: false, reason: "userinfo" };
  if (raw.includes("?") || raw.includes("#")) return { ok: false, reason: "query" };
  const host = normHost(url.hostname);
  if (isIpLiteral(host)) return { ok: false, reason: "host_is_ip" };
  const same = allowed.filter((a) => a.host === host);
  if (same.length === 0) return { ok: false, reason: "host_not_allowed" };
  const port = url.port === "" ? 443 : Number(url.port);
  if (!same.some((a) => a.port === port)) return { ok: false, reason: "port_not_allowed" };
  return { ok: true, url, host, port };
}
