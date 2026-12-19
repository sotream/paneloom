import { BlockList, isIP } from "node:net";
import { classify, LOOPBACK, parseCidr, PRIVATE, type Cidr } from "../notify/address.js";

/** Parses TRUST_PROXY (comma list of `loopback`, `private`, CIDR ranges, single addresses). */
export function parseTrustProxy(raw: string): { ok: true; list: BlockList | undefined } | { ok: false; message: string } {
  const entries = raw.split(",").map((e) => e.trim()).filter((e) => e !== "");
  if (entries.length === 0) return { ok: true, list: undefined };
  const list = new BlockList();
  const add = (e: string, c: Cidr): void => list.addSubnet(e.split("/")[0]!.trim(), c.bits, c.bytes.length === 4 ? "ipv4" : "ipv6");
  for (const e of entries) {
    if (e === "loopback" || e === "private") {
      for (const r of e === "loopback" ? LOOPBACK : PRIVATE) add(r, parseCidr(r)!);
      continue;
    }
    const c = parseCidr(e);
    if (c === undefined) return { ok: false, message: "must be a comma list of CIDR ranges, addresses, loopback or private" };
    add(e, c);
  }
  return { ok: true, list };
}

const unmap = (a: string): string => (a.toLowerCase().startsWith("::ffff:") && isIP(a.slice(7)) === 4 ? a.slice(7) : a);
const inList = (list: BlockList, a: string): boolean => {
  const family = isIP(a);
  return family !== 0 && list.check(a, family === 4 ? "ipv4" : "ipv6");
};

/**
 * The client address: the socket peer, unless it is a trusted proxy, in which case the rightmost
 * `x-forwarded-for` entry that is not itself trusted. An unusable header falls back to the peer.
 */
export function clientAddress(peer: string, forwardedFor: string | undefined, trusted: BlockList | undefined): string {
  const p = unmap(peer);
  if (!trusted || forwardedFor === undefined || !inList(trusted, p)) return p;
  const chain = forwardedFor.split(",").map((e) => unmap(e.trim()));
  for (let i = chain.length - 1; i >= 0; i--) {
    const a = chain[i]!;
    if (isIP(a) === 0) return p;
    if (!inList(trusted, a) || i === 0) return a;
  }
  return p;
}

/**
 * The key a client is counted under: an IPv4 address as it is, an IPv6 address by its /64 (one subscriber or host owns
 * a whole /64, so counting each full address would let one client rotate through it).
 */
export function addressKey(address: string): string {
  if (isIP(address) !== 6) return address;
  const [head = "", tail] = address.split("%")[0]!.toLowerCase().split("::") as [string, string | undefined];
  const groups = (s: string): string[] => (s === "" ? [] : s.split(":"));
  const h = groups(head);
  const t = groups(tail ?? "");
  const tailWidth = t.reduce((n, g) => n + (g.includes(".") ? 2 : 1), 0);
  const full = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - tailWidth)).fill("0"), ...t];
  return `${full.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(":")}::/64`;
}

/**
 * A function that logs, once per process, that requests arrive through a proxy while `TRUST_PROXY` is empty: the first request from a private or loopback
 * socket address that carries `x-forwarded-for`. Off when the failed-login limit is off or `trust` is set. The line holds no address and no header value.
 */
export function proxyWarning(log: { warn(msg: string): void }, limits: { trust: BlockList | undefined; authFailures: unknown }): (peer: string, forwardedFor: string | undefined) => void {
  let warned = false;
  return (peer, forwardedFor) => {
    if (warned || limits.trust !== undefined || !limits.authFailures || forwardedFor === undefined) return;
    const c = classify(unmap(peer));
    if (c !== "private" && c !== "loopback") return;
    warned = true;
    log.warn("TRUST_PROXY is empty but requests arrive through a proxy: failed sign-ins are counted for the proxy address, so one client can lock out everyone. Set TRUST_PROXY to your proxy networks.");
  };
}
