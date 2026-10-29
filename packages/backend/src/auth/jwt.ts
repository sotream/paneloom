import { constants, createPublicKey, verify, type KeyObject } from "node:crypto";

/** RS256, ES256 and PS256 only: `none` and every HMAC algorithm are refused. */
const ALGS = ["RS256", "ES256", "PS256"] as const;
type Alg = (typeof ALGS)[number];

const TOLERANCE_S = 60;

export type Claims = Record<string, unknown>;

export interface Keys {
  /** The key for `kid` (any single key when the token names none), or undefined. */
  find(kid: string | undefined): Promise<KeyObject | undefined>;
}

const decode = (part: string): unknown => {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return undefined;
  }
};
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function keyFits(alg: Alg, key: KeyObject): boolean {
  if (alg === "ES256") return key.asymmetricKeyType === "ec" && key.asymmetricKeyDetails?.namedCurve === "prime256v1";
  return key.asymmetricKeyType === "rsa" || key.asymmetricKeyType === "rsa-pss";
}

export interface Expect {
  issuer: string;
  audience: string;
  /** Seconds since the epoch. */
  now: number;
}

/** The claims of a token that is signed by the issuer's keys and meant for this client, or undefined. */
export async function verifyJwt(token: string, keys: Keys, expect: Expect): Promise<Claims | undefined> {
  const parts = token.split(".");
  if (parts.length !== 3) return undefined;
  const [h, p, s] = parts as [string, string, string];
  const header = decode(h);
  const claims = decode(p);
  if (!isObject(header) || !isObject(claims)) return undefined;
  const alg = header["alg"];
  if (typeof alg !== "string" || !(ALGS as readonly string[]).includes(alg)) return undefined;
  const kid = header["kid"];
  if (kid !== undefined && typeof kid !== "string") return undefined;
  const key = await keys.find(kid);
  if (!key || !keyFits(alg as Alg, key)) return undefined;
  const signature = Buffer.from(s, "base64url");
  const data = Buffer.from(`${h}.${p}`);
  let ok: boolean;
  try {
    if (alg === "RS256") ok = verify("sha256", data, key, signature);
    else if (alg === "PS256") ok = verify("sha256", data, { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST }, signature);
    else ok = verify("sha256", data, { key, dsaEncoding: "ieee-p1363" }, signature);
  } catch {
    return undefined;
  }
  if (!ok) return undefined;

  if (claims["iss"] !== expect.issuer) return undefined;
  const aud = claims["aud"];
  if (!(aud === expect.audience || (Array.isArray(aud) && aud.includes(expect.audience)))) return undefined;
  const exp = claims["exp"];
  if (typeof exp !== "number" || !(exp > expect.now - TOLERANCE_S)) return undefined;
  const nbf = claims["nbf"];
  if (nbf !== undefined && (typeof nbf !== "number" || nbf > expect.now + TOLERANCE_S)) return undefined;
  if (typeof claims["sub"] !== "string" || claims["sub"] === "") return undefined;
  return claims;
}

type Jwk = Record<string, unknown>;

/** The issuer's keys: fetched once, refreshed on an unknown `kid` at most once a minute. */
export class JwksKeys implements Keys {
  private keys = new Map<string, KeyObject>();
  private lastFetch = 0;

  constructor(
    private readonly fetchJwks: () => Promise<{ keys?: unknown }>,
    private readonly now: () => number = Date.now,
  ) {}

  private async refresh(): Promise<void> {
    this.lastFetch = this.now();
    let doc: { keys?: unknown };
    try {
      doc = await this.fetchJwks();
    } catch {
      return;
    }
    if (!Array.isArray(doc.keys)) return;
    const next = new Map<string, KeyObject>();
    for (const jwk of doc.keys as Jwk[]) {
      if (!isObject(jwk) || (jwk["use"] !== undefined && jwk["use"] !== "sig")) continue;
      try {
        next.set(typeof jwk["kid"] === "string" ? jwk["kid"] : "", createPublicKey({ key: jwk as never, format: "jwk" }));
      } catch {
        /* a key this runtime cannot read is skipped */
      }
    }
    this.keys = next;
  }

  async find(kid: string | undefined): Promise<KeyObject | undefined> {
    const pick = (): KeyObject | undefined => {
      if (kid !== undefined) return this.keys.get(kid);
      return this.keys.size === 1 ? [...this.keys.values()][0] : undefined;
    };
    const hit = pick();
    if (hit) return hit;
    // the first call loads the keys; after that an unknown kid costs one fetch a minute at most
    if (this.lastFetch !== 0 && this.now() - this.lastFetch < 60_000) return undefined;
    await this.refresh();
    return pick();
  }
}
