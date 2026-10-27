export class TokenError extends Error {}

const SEGMENT = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ALIAS = /^\{([^{}]+)\}$/;

type Leaf = { path: string[]; value: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function collect(node: Record<string, unknown>, path: string[], out: Leaf[]): void {
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$")) continue;
    const here = [...path, key];
    const name = here.join(".");
    if (!SEGMENT.test(key)) throw new TokenError(`${name}: invalid name segment "${key}"`);
    if (!isRecord(child)) throw new TokenError(`${name}: expected an object`);
    if ("$value" in child) {
      const v = child["$value"];
      if (typeof v !== "string" && typeof v !== "number") {
        throw new TokenError(`${name}: $value must be a string or number`);
      }
      out.push({ path: here, value: String(v) });
    } else if (Object.keys(child).some((k) => !k.startsWith("$"))) {
      collect(child, here, out);
    } else {
      throw new TokenError(`${name}: missing $value`);
    }
  }
}

export function tokensToCss(tokens: unknown): string {
  if (!isRecord(tokens)) throw new TokenError("(root): expected an object");
  const leaves: Leaf[] = [];
  collect(tokens, [], leaves);
  const known = new Set(leaves.map((l) => l.path.join(".")));
  const lines = leaves.map((l) => {
    const m = ALIAS.exec(l.value);
    let value = l.value;
    if (m) {
      const target = m[1] as string;
      if (!known.has(target)) {
        throw new TokenError(`${l.path.join(".")}: alias to unknown token ${target}`);
      }
      value = `var(--${target.split(".").join("-")})`;
    }
    return `  --${l.path.join("-")}: ${value};`;
  });
  return `:root {\n${lines.join("\n")}\n}\n`;
}
