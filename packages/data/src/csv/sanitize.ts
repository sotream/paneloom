const RESERVED = new Set(["tableoid", "cmax", "xmax", "cmin", "xmin", "ctid"]);
const MAX = 63;

/** Names the sanitiser never returns as they are (system columns). */
export const isReservedIdentifier = (name: string): boolean => RESERVED.has(name);

/** A PostgreSQL-safe identifier from free text: ASCII `[a-z0-9_]`, at most 63 characters, unique within `used`. */
export function sanitizeIdentifier(label: string, used?: Set<string>): string {
  let name = String(label)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (name === "") name = "column";
  if (/^[0-9]/.test(name)) name = `c_${name}`;
  if (RESERVED.has(name)) name += "_";
  name = name.slice(0, MAX);
  if (used) {
    let candidate = name;
    for (let n = 2; used.has(candidate); n++) {
      const suffix = `_${n}`;
      candidate = name.slice(0, MAX - suffix.length) + suffix;
    }
    name = candidate;
    used.add(name);
  }
  return name;
}
