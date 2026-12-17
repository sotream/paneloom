import { createHash, createHmac, generateKeyPairSync, randomBytes, sign as cryptoSign, constants, type KeyObject } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type Alg = "RS256" | "ES256" | "PS256" | "HS256" | "none";
export interface KeyPair {
  kid: string;
  alg: "RS256" | "ES256";
  privateKey: KeyObject;
  publicKey: KeyObject;
}

export const newRsa = (kid = "k1"): KeyPair => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return { kid, alg: "RS256", privateKey, publicKey };
};
export const newEc = (kid = "e1"): KeyPair => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  return { kid, alg: "ES256", privateKey, publicKey };
};

const b64 = (v: unknown): string => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");

/** Signs a JWT. `alg` may be a forged one: `none`, or HS256 with the key's public PEM as the secret. */
export function signJwt(claims: Record<string, unknown>, opts: { key: KeyPair; alg?: Alg; kid?: string | null } ): string {
  const alg = opts.alg ?? opts.key.alg;
  const header: Record<string, unknown> = { alg, typ: "JWT" };
  if (opts.kid !== null) header["kid"] = opts.kid ?? opts.key.kid;
  const input = `${b64(header)}.${b64(claims)}`;
  if (alg === "none") return `${input}.`;
  if (alg === "HS256") {
    const secret = opts.key.publicKey.export({ type: "spki", format: "pem" });
    return `${input}.${createHmac("sha256", secret as string).update(input).digest("base64url")}`;
  }
  if (alg === "RS256") return `${input}.${cryptoSign("sha256", Buffer.from(input), opts.key.privateKey).toString("base64url")}`;
  if (alg === "PS256") return `${input}.${cryptoSign("sha256", Buffer.from(input), { key: opts.key.privateKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST }).toString("base64url")}`;
  return `${input}.${cryptoSign("sha256", Buffer.from(input), { key: opts.key.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}

export const jwkOf = (k: KeyPair) => ({ ...(k.publicKey.export({ format: "jwk" }) as object), kid: k.kid, use: "sig", alg: k.alg });

export interface FakeIssuer {
  url: string;
  clientId: string;
  keys: KeyPair[];
  /** The claims the next sign-in puts in the ID token (besides iss, aud, nonce, exp, iat). */
  user: Record<string, unknown>;
  /** Changes the claims of every ID token the token endpoint issues, for tests that forge an answer. */
  tamper?: (claims: Record<string, unknown>) => Record<string, unknown>;
  /** Makes the token endpoint refuse every code. */
  refuse: boolean;
  /** Signs the ID token with this algorithm instead of the key's own (a forged one, for tests). */
  idAlg?: Alg;
  /** Changes the compact ID token after signing (a bad signature, for tests). */
  mangle?: (jwt: string) => string;
  jwksRequests: number;
  /** Whether discovery names an `end_session_endpoint` (read at the service's start). */
  endSession: boolean;
  claims(extra?: Record<string, unknown>): Record<string, unknown>;
  token(extra?: Record<string, unknown>, opts?: { alg?: Alg; kid?: string | null; key?: KeyPair }): string;
  close(): Promise<void>;
}

export async function startFakeIssuer(clientId = "paneloom-test"): Promise<FakeIssuer> {
  const codes = new Map<string, { nonce: string; challenge: string; redirect: string }>();
  const self = { keys: [newRsa()], user: { sub: "user-1", name: "Ada Lovelace", email: "ada@example.com", groups: ["eng"] }, refuse: false, jwksRequests: 0, endSession: true } as unknown as FakeIssuer;
  let url = "";
  const body = (req: IncomingMessage): Promise<string> => new Promise((r) => { let s = ""; req.on("data", (c) => (s += c)); req.on("end", () => r(s)); });
  const json = (res: ServerResponse, status: number, v: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(v));

  const server = createServer(async (req, res) => {
    const u = new URL(req.url ?? "/", url);
    if (u.pathname === "/.well-known/openid-configuration") return json(res, 200, { issuer: url, authorization_endpoint: `${url}/authorize`, token_endpoint: `${url}/token`, jwks_uri: `${url}/jwks`, ...(self.endSession ? { end_session_endpoint: `${url}/logout` } : {}) });
    if (u.pathname === "/jwks") {
      self.jwksRequests++;
      return json(res, 200, { keys: self.keys.map(jwkOf) });
    }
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
      if (self.refuse || !c || createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url") !== c.challenge || form.get("redirect_uri") !== c.redirect) return json(res, 400, { error: "invalid_grant" });
      codes.delete(form.get("code") ?? "");
      const claims = self.claims({ nonce: c.nonce });
      const jwt = signJwt(self.tamper ? self.tamper(claims) : claims, { key: self.keys[0]!, ...(self.idAlg ? { alg: self.idAlg } : {}) });
      return json(res, 200, { access_token: "x", id_token: self.mangle ? self.mangle(jwt) : jwt });
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(self, {
    url, clientId,
    claims: (extra: Record<string, unknown> = {}) => ({ ...self.user, iss: url, aud: clientId, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600, ...extra }),
    token: (extra: Record<string, unknown> = {}, opts: { alg?: Alg; kid?: string | null; key?: KeyPair } = {}) => signJwt(self.claims(extra), { key: opts.key ?? self.keys[0]!, ...(opts.alg ? { alg: opts.alg } : {}), ...(opts.kid !== undefined ? { kid: opts.kid } : {}) }),
    close: () => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }),
  });
  return self;
}
