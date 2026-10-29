import { BlockList, isIP } from "node:net";

const PRIVATE: [string, number, "ipv4" | "ipv6"][] = [
  ["10.0.0.0", 8, "ipv4"], ["172.16.0.0", 12, "ipv4"], ["192.168.0.0", 16, "ipv4"], ["fc00::", 7, "ipv6"],
];
const LOOPBACK: [string, number, "ipv4" | "ipv6"][] = [["127.0.0.0", 8, "ipv4"], ["::1", 128, "ipv6"]];

/** Parses TRUST_PROXY (comma list of `loopback`, `private`, CIDR ranges, single addresses). */
export function parseTrustProxy(raw: string): { ok: true; list: BlockList | undefined } | { ok: false; message: string } {
  const entries = raw.split(",").map((e) => e.trim()).filter((e) => e !== "");
  if (entries.length === 0) return { ok: true, list: undefined };
  const list = new BlockList();
  for (const e of entries) {
    if (e === "loopback" || e === "private") {
      for (const [a, p, t] of e === "loopback" ? LOOPBACK : PRIVATE) list.addSubnet(a, p, t);
      continue;
    }
    const [addr, prefix, extra] = e.split("/") as [string, string | undefined, string | undefined];
    const family = isIP(addr);
    if (family === 0 || extra !== undefined) return { ok: false, message: "must be a comma list of CIDR ranges, addresses, loopback or private" };
    const type = family === 4 ? "ipv4" : "ipv6";
    if (prefix === undefined) list.addAddress(addr, type);
    else {
      const n = /^[0-9]{1,3}$/.test(prefix) ? Number(prefix) : -1;
      if (n < 0 || n > (family === 4 ? 32 : 128)) return { ok: false, message: "a CIDR prefix is out of range" };
      list.addSubnet(addr, n, type);
    }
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
