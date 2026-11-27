import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { addressAllowed, type Networks } from "./address.js";
import { checkWebhookUrl, type AllowedHost } from "./url.js";

export const RESPONSE_CAP = 16 * 1024;
export const BODY_CAP = 16 * 1024;

export type WebhookClass = "2xx" | "redirect" | "4xx" | "5xx" | "timeout" | "blocked" | "tls" | "network";
/** A result is a class and a reason code only: never a body, a header, a status text or an address. */
export type WebhookResult = {
  status: "sent" | "failed" | "blocked";
  class: WebhookClass;
  reason?: string;
  /** Permanent: retrying cannot help (a 4xx but 408/429, any 3xx, TLS, blocked). */
  final: boolean;
  /** The receiver's answer code of a 2xx, 4xx or 5xx answer; never a redirect's. */
  httpStatus?: number;
};

export type Resolver = (host: string) => Promise<{ address: string }[]>;
const systemResolver: Resolver = (host) => lookup(host, { all: true, verbatim: true });

export type SendOptions = {
  /** The decrypted destination URL; checked again here against `allowedHosts`. */
  url: string;
  allowedHosts: readonly AllowedHost[];
  /** `WEBHOOK_ALLOWED_NETWORKS` (private and loopback only). */
  networks?: Networks | ((address: string) => boolean);
  headers: Record<string, string>;
  body: Buffer | string;
  timeoutMs?: number;
  /** Injectable for tests; defaults to `dns.lookup` with every record. */
  resolve?: Resolver;
  /** Extra trusted CA for tests; the default is the system roots. */
  ca?: string;
};

const blocked = (reason: string): WebhookResult => ({ status: "blocked", class: "blocked", reason, final: true });
const TLS_CODE = /^(ERR_TLS|ERR_SSL|CERT_|UNABLE_TO_|SELF_SIGNED|DEPTH_ZERO|EPROTO|HOSTNAME_MISMATCH)/;
const CONNECT_CODE = /^(ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|EADDRNOTAVAIL|ETIMEDOUT|ECONNRESET)$/;

/**
 * One POST, no redirect, no proxy, no kept connection. The name is resolved once, every address is
 * vetted, and the socket is opened to a vetted address by IP (the TLS name and `Host` are the
 * allowlisted name), so a second DNS answer can never be used. The whole attempt is bounded.
 */
export async function sendWebhook(o: SendOptions): Promise<WebhookResult> {
  const checked = checkWebhookUrl(o.url, o.allowedHosts);
  if (!checked.ok) return blocked(checked.reason);
  const body = Buffer.from(o.body);
  if (body.length > BODY_CAP) return blocked("body_too_large");

  let timer: NodeJS.Timeout | undefined;
  let abort: () => void = () => {};
  let expired = false;
  const timedOut = new Promise<WebhookResult>((resolve) => {
    timer = setTimeout(() => {
      expired = true;
      abort();
      resolve({ status: "failed", class: "timeout", final: false });
    }, o.timeoutMs ?? 10_000);
  });
  const attempt = async (): Promise<WebhookResult> => {
    let answers: { address: string }[];
    try {
      answers = await (o.resolve ?? systemResolver)(checked.host);
    } catch {
      return { status: "failed", class: "network", reason: "dns", final: false };
    }
    if (expired) return { status: "failed", class: "timeout", final: false };
    const addresses = [...new Set(answers.map((a) => a.address))];
    if (addresses.length === 0 || !addresses.every((a) => addressAllowed(a, o.networks))) return blocked("address_blocked");
    let last: WebhookResult = { status: "failed", class: "network", final: false };
    for (const address of addresses) {
      if (expired) break;
      const r = await post(address, checked.host, checked.port, checked.url.pathname, o, body, (f) => (abort = f));
      if (r !== "next") return r;
      last = { status: "failed", class: "network", reason: "connect", final: false };
    }
    return last;
  };
  try {
    return await Promise.race([attempt(), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

/** "next" means the TCP connection itself failed, so the next vetted address may be tried. */
function post(
  address: string, host: string, port: number, path: string, o: SendOptions, body: Buffer, setAbort: (f: () => void) => void,
): Promise<WebhookResult | "next"> {
  return new Promise((resolve) => {
    let connected = false;
    const req = request({
      host: address, port, path, method: "POST", agent: false, servername: host, ca: o.ca,
      minVersion: "TLSv1.2", rejectUnauthorized: true,
      headers: { ...o.headers, Host: port === 443 ? host : `${host}:${port}`, "Content-Length": String(body.length) },
    });
    setAbort(() => req.destroy());
    req.on("socket", (s) => s.once("connect", () => (connected = true)));
    req.on("error", (e: NodeJS.ErrnoException) => {
      const code = e.code ?? "";
      if (TLS_CODE.test(code)) resolve({ status: "failed", class: "tls", final: true });
      else if (!connected && CONNECT_CODE.test(code)) resolve("next");
      else resolve({ status: "failed", class: "network", final: false });
    });
    req.on("response", (res) => {
      const code = res.statusCode ?? 0;
      const hs = code >= 100 && code <= 599 ? code : undefined; // the store checks 100..599
      const done = (): void => {
        res.destroy();
        req.destroy();
        if (code >= 200 && code < 300) resolve({ status: "sent", class: "2xx", final: false, ...(hs && { httpStatus: hs }) });
        else if (code >= 300 && code < 400) resolve({ status: "failed", class: "redirect", final: true });
        else if (code >= 400 && code < 500) resolve({ status: "failed", class: "4xx", final: code !== 408 && code !== 429, ...(hs && { httpStatus: hs }) });
        else resolve({ status: "failed", class: "5xx", final: false, ...(hs && { httpStatus: hs }) });
      };
      if (code >= 300 && code < 400) return done(); // Location is never read
      let seen = 0;
      res.on("data", (c: Buffer) => {
        seen += c.length;
        if (seen >= RESPONSE_CAP) done();
      });
      res.on("end", done);
      res.on("close", done);
      res.on("error", done);
    });
    req.end(body);
  });
}
