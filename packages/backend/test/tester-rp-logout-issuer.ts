import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { newRsa, signJwt } from "./fake-issuer.js";

/** A fake issuer for rp-logout-setting: like fake-issuer.ts, plus an optional end_session_endpoint and a record of the ID tokens it issued. */
export interface RpIssuer {
  url: string;
  clientId: string;
  user: Record<string, unknown>;
  /** Extra characters put in an ID token claim, to make the sealed cookie large. */
  pad: number;
  /** The `end_session_endpoint` the discovery document advertises (undefined: none). */
  endSessionEndpoint: string | undefined;
  issued: string[];
  token(extra?: Record<string, unknown>): string;
  close(): Promise<void>;
}

export async function startRpIssuer(withEndpoint: boolean, clientId = "paneloom-test"): Promise<RpIssuer> {
  const key = newRsa();
  const codes = new Map<string, { nonce: string; challenge: string; redirect: string }>();
  const self = { user: { sub: "u1", name: "Ada", groups: ["platform"] }, pad: 0, issued: [] as string[] } as unknown as RpIssuer;
  let url = "";
  const body = (req: IncomingMessage): Promise<string> => new Promise((r) => { let s = ""; req.on("data", (c) => (s += c)); req.on("end", () => r(s)); });
  const json = (res: ServerResponse, status: number, v: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(v));
  const server = createServer(async (req, res) => {
    const u = new URL(req.url ?? "/", url);
    if (u.pathname === "/.well-known/openid-configuration")
      return json(res, 200, { issuer: url, authorization_endpoint: `${url}/authorize`, token_endpoint: `${url}/token`, jwks_uri: `${url}/jwks`, ...(self.endSessionEndpoint ? { end_session_endpoint: self.endSessionEndpoint } : {}) });
    if (u.pathname === "/jwks") return json(res, 200, { keys: [{ ...(key.publicKey.export({ format: "jwk" }) as object), kid: key.kid, use: "sig", alg: key.alg }] });
    if (u.pathname === "/authorize") {
      const q = u.searchParams;
      const code = randomBytes(8).toString("hex");
      codes.set(code, { nonce: q.get("nonce") ?? "", challenge: q.get("code_challenge") ?? "", redirect: q.get("redirect_uri") ?? "" });
      const back = new URL(q.get("redirect_uri") ?? "");
      back.searchParams.set("code", code);
      back.searchParams.set("state", q.get("state") ?? "");
      return void res.writeHead(302, { location: back.toString() }).end();
    }
    if (u.pathname === "/token" && req.method === "POST") {
      const form = new URLSearchParams(await body(req));
      const c = codes.get(form.get("code") ?? "");
      if (!c || createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url") !== c.challenge) return json(res, 400, { error: "invalid_grant" });
      codes.delete(form.get("code") ?? "");
      const jwt = self.token({ nonce: c.nonce });
      self.issued.push(jwt);
      return json(res, 200, { access_token: "x", id_token: jwt });
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(self, {
    url, clientId, endSessionEndpoint: withEndpoint ? `${url}/logout` : undefined,
    token: (extra: Record<string, unknown> = {}) => {
      const now = Math.floor(Date.now() / 1000);
      return signJwt({ ...self.user, ...(self.pad ? { pad: randomBytes(self.pad).toString("base64url") } : {}), iss: url, aud: clientId, iat: now, exp: now + 600, ...extra }, { key });
    },
    close: () => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }),
  });
  return self;
}
