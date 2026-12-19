import { randomBytes } from "node:crypto";
import { TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;

export const base = (s: Service) => `http://127.0.0.1:${s.port}`;
/** A throw-away value that is not a credential of any real system. */
export const fresh = (p = "tt") => `${p}-${randomBytes(12).toString("hex")}`;

export interface Login {
  res: Response;
  status: number;
  body: Any;
  /** `name=value` of the session cookie, undefined when none was set. The name is read from Set-Cookie, never assumed. */
  cookie?: string;
  name?: string;
  setCookie: string[];
}

/** POST /auth/token-login with a JSON body; `raw`/`headers` override the body and add headers. */
export async function login(s: Service, token: string, opts: { headers?: Record<string, string>; raw?: string } = {}): Promise<Login> {
  const res = await fetch(`${base(s)}/auth/token-login`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/json", ...(opts.headers ?? {}) },
    body: opts.raw ?? JSON.stringify({ token }),
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text === "" ? null : JSON.parse(text);
  } catch {
    /* keep text */
  }
  const setCookie = res.headers.getSetCookie();
  const pair = setCookie.map((c) => c.split(";")[0]!).find((p) => p.split("=")[1] !== "");
  return { res, status: res.status, body, cookie: pair, name: pair?.split("=")[0], setCookie };
}

export const withCookie = (cookie: string | undefined, h: Record<string, string> = {}) => ({ ...(cookie ? { cookie } : {}), ...h });

export async function sessionOf(s: Service, cookie: string | undefined, headers: Record<string, string> = {}) {
  const res = await fetch(`${base(s)}/api/v1/session`, { headers: withCookie(cookie, headers) });
  return { status: res.status, body: (await res.json().catch(() => null)) as Any };
}

/** A cookie request with the CSRF header. */
export const asCookie = async (s: Service, cookie: string, csrf: string | undefined, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(`${base(s)}${path}`, {
    method,
    headers: { cookie, ...(csrf ? { "x-paneloom-csrf": csrf } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text === "" ? null : JSON.parse(text);
  } catch {
    /* keep */
  }
  return { status: res.status, body: parsed as Any, headers: res.headers };
};

export interface ApiToken {
  token: string;
  id: string;
}
/** An API token made through the API by the static admin token. */
export async function mint(s: Service, role: "viewer" | "editor" | "admin", extra: Record<string, unknown> = {}): Promise<ApiToken> {
  const r = await s.api("POST", "/api/v1/tokens", { name: fresh("tok"), role, ...extra });
  if (r.status !== 201 && r.status !== 200) throw new Error(`setup: token not created (${r.status})`);
  return { token: r.body.token as string, id: r.body.id as string };
}
export const expireIn = (id: string, seconds: number) =>
  withClient((c) => c.query("UPDATE api_tokens SET expires_at = now() + make_interval(secs => $2) WHERE id = $1", [id, seconds]));
export const sessionRows = (personId: string) =>
  withClient(async (c) => (await c.query("SELECT * FROM sessions WHERE person_id = $1", [personId])).rows as Any[]);

export { TOKEN };
