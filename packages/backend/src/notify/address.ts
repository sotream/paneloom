import { isIP } from "node:net";

/**
 * Which resolved addresses an outbound webhook may reach. The deny list is data: the IANA
 * special-purpose registries, the transition prefixes, multicast, and the metadata addresses.
 * IPv4 is kept as 4 bytes, IPv6 as 16; an IPv4-mapped IPv6 address is judged as the IPv4 inside it.
 */
export const DENY_V4 = [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
  "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15",
  "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4",
] as const;
export const DENY_V6 = [
  "::/128", "::1/128", "::/96", "::ffff:0:0:0/96", "64:ff9b::/96", "64:ff9b:1::/48", "100::/64", "2001::/32",
  "2001:2::/48", "2001:10::/28", "2001:db8::/32", "2002::/16", "3fff::/20", "5f00::/16", "fc00::/7", "fe80::/10",
  "fec0::/10", "ff00::/8",
] as const;
export const METADATA = ["169.254.169.254", "fd00:ec2::254", "100.100.100.200"] as const;
/** The only ranges `WEBHOOK_ALLOWED_NETWORKS` may open (an entry must lie wholly inside one). */
export const PRIVATE = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"] as const;
export const LOOPBACK = ["127.0.0.0/8", "::1/128"] as const;

type Bytes = number[];
export type Cidr = { bytes: Bytes; bits: number };

/** 4 or 16 bytes, or undefined when the text is not an address. */
export function parseAddress(text: string): Bytes | undefined {
  const family = isIP(text);
  if (family === 4) return text.split(".").map(Number);
  if (family !== 6) return undefined;
  let s = text.toLowerCase();
  const dot = s.lastIndexOf(".");
  if (dot !== -1) {
    const v4 = s.slice(s.lastIndexOf(":") + 1).split(".").map(Number);
    s = s.slice(0, s.lastIndexOf(":") + 1) + ((v4[0]! << 8) | v4[1]!).toString(16) + ":" + ((v4[2]! << 8) | v4[3]!).toString(16);
  }
  const [head = "", tail, extra] = s.split("::");
  if (extra !== undefined) return undefined;
  const groups = (g: string): number[] => (g === "" ? [] : g.split(":").map((x) => parseInt(x, 16)));
  const a = groups(head);
  const b = tail === undefined ? [] : groups(tail);
  const fill = tail === undefined ? 0 : 8 - a.length - b.length;
  if (fill < 0 || (tail === undefined && a.length !== 8)) return undefined;
  return [...a, ...new Array<number>(fill).fill(0), ...b].flatMap((g) => [g >> 8, g & 255]);
}

/** A CIDR range or a single address (`/32` or `/128`); undefined when it is not one. The one parser of every network list. */
export function parseCidr(text: string): Cidr | undefined {
  const [addr = "", prefix, extra] = text.trim().split("/");
  const bytes = parseAddress(addr);
  const max = bytes?.length === 4 ? 32 : 128;
  const bits = prefix === undefined ? max : /^[0-9]{1,3}$/.test(prefix) ? Number(prefix) : -1;
  if (bytes === undefined || extra !== undefined || bits < 0 || bits > max) return undefined;
  return { bytes, bits };
}

function cidr(text: string): Cidr {
  const c = parseCidr(text);
  if (c === undefined) throw new Error(`bad cidr ${text}`);
  return c;
}

export function within(b: Bytes, c: Cidr): boolean {
  if (b.length !== c.bytes.length) return false;
  for (let i = 0; i * 8 < c.bits; i++) {
    const left = c.bits - i * 8;
    const mask = left >= 8 ? 255 : (255 << (8 - left)) & 255;
    if (((b[i]! ^ c.bytes[i]!) & mask) !== 0) return false;
  }
  return true;
}

const DENY = [...DENY_V4, ...DENY_V6].map(cidr);
const META = METADATA.map((m) => parseAddress(m)!);
const PRIVATE_RANGES = PRIVATE.map(cidr);
const LOOPBACK_RANGES = LOOPBACK.map(cidr);

/** `::ffff:a.b.c.d` (any spelling) to the 4 bytes inside; other addresses unchanged. */
function unmap(b: Bytes): Bytes {
  return b.length === 16 && b.slice(0, 10).every((x) => x === 0) && b[10] === 255 && b[11] === 255 ? b.slice(12) : b;
}

export type AddressClass = "public" | "private" | "loopback" | "blocked";

/**
 * `public` may be connected to; `private` and `loopback` only with an opt-in network; `blocked`
 * never (also anything that does not parse). Metadata addresses are `blocked` even inside `fc00::/7`.
 */
export function classify(address: string): AddressClass {
  const raw = parseAddress(address);
  if (raw === undefined) return "blocked";
  const b = unmap(raw);
  if (META.some((m) => m.length === b.length && m.every((x, i) => x === b[i]))) return "blocked";
  if (LOOPBACK_RANGES.some((r) => within(b, r))) return "loopback";
  if (PRIVATE_RANGES.some((r) => within(b, r))) return "private";
  return DENY.some((r) => within(b, r)) ? "blocked" : "public";
}

export type Networks = Cidr[];

/** Parses `WEBHOOK_ALLOWED_NETWORKS`; an entry that is not wholly inside a private or loopback range is an error. */
export function parseNetworks(raw: string): { ok: true; networks: Networks } | { ok: false; message: string } {
  const networks: Networks = [];
  for (const e of raw.split(",").map((x) => x.trim()).filter((x) => x !== "")) {
    const c = parseCidr(e);
    if (c === undefined) return { ok: false, message: `${e} is not a CIDR range or an address` };
    const { bytes, bits } = c;
    // the first and the last address of the network must both lie in one allowed range
    const lastBytes = bytes.map((x, i) => {
      const covered = Math.max(0, Math.min(8, bits - i * 8));
      return covered === 8 ? x : (x & ((255 << (8 - covered)) & 255)) | (255 >> covered);
    });
    const first = bytes.map((x, i) => {
      const covered = Math.max(0, Math.min(8, bits - i * 8));
      return x & ((255 << (8 - covered)) & 255);
    });
    const ranges = [...PRIVATE_RANGES, ...LOOPBACK_RANGES];
    const inside = ranges.some((r) => within(first, r) && within(lastBytes, r));
    const holdsMetadata = META.some((m) => within(m, c));
    if (!inside || holdsMetadata) return { ok: false, message: `${e} must lie inside 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, fc00::/7, 127.0.0.0/8 or ::1/128 and may not hold a metadata address` };
    networks.push(c);
  }
  return { ok: true, networks };
}

/** True when the address may be connected to, given the operator's opt-in networks: the `Networks` list that config parses from `WEBHOOK_ALLOWED_NETWORKS`; a predicate is accepted for tests only. */
export function addressAllowed(address: string, networks: Networks | ((address: string) => boolean) = []): boolean {
  const c = classify(address);
  if (c === "public") return true;
  if (c === "blocked") return false;
  const b = unmap(parseAddress(address)!);
  // a predicate (the configured `BlockList`) judges the address as written and, for an IPv4-mapped one, the IPv4 inside it
  if (typeof networks === "function") return networks(address) || (b.length === 4 && networks(b.join(".")));
  return networks.some((n) => within(b, n));
}

/** What a data source may never point at: metadata, link-local, unspecified, multicast and reserved. Private, loopback, CGNAT and public stay allowed. */
const NEVER_SOURCE = ["169.254.0.0/16", "fe80::/10", "0.0.0.0/8", "::/128", "224.0.0.0/4", "ff00::/8", "240.0.0.0/4"].map(cidr);

/** True when a source may not connect to this address (the metadata list or a never-a-database range); an unparsable text is refused too. */
export function sourceHostRefused(address: string): boolean {
  const raw = parseAddress(address);
  if (raw === undefined) return true;
  const b = unmap(raw);
  return META.some((m) => m.length === b.length && m.every((x, i) => x === b[i])) || NEVER_SOURCE.some((r) => within(b, r));
}

/** Parses `SOURCE_ALLOWED_NETWORKS`: CIDR ranges or addresses; an entry that holds a metadata address is an error. */
export function parseSourceNetworks(raw: string): { ok: true; networks: Networks } | { ok: false } {
  const networks: Networks = [];
  for (const e of raw.split(",").map((x) => x.trim()).filter((x) => x !== "")) {
    const c = parseCidr(e);
    if (c === undefined || META.some((m) => within(m, c))) return { ok: false };
    networks.push(c);
  }
  return { ok: true, networks };
}

/** True when every address lies in one of the networks (an unset list narrows nothing). */
export function sourceHostNarrowed(address: string, networks: Networks | undefined): boolean {
  if (networks === undefined) return true;
  const b = unmap(parseAddress(address) ?? []);
  return networks.some((n) => within(b, n));
}
