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

function leavesOf(tokens: unknown, label: string): Leaf[] {
  if (!isRecord(tokens)) throw new TokenError(`${label}(root): expected an object`);
  const leaves: Leaf[] = [];
  try {
    collect(tokens, [], leaves);
  } catch (err) {
    if (err instanceof TokenError && label) throw new TokenError(`${label}${err.message}`);
    throw err;
  }
  return leaves;
}

function render(leaf: Leaf, known: Set<string>, label: string): string {
  const m = ALIAS.exec(leaf.value);
  if (!m) return leaf.value;
  const target = m[1] as string;
  if (!known.has(target)) {
    throw new TokenError(`${label}${leaf.path.join(".")}: alias to unknown token ${target}`);
  }
  return `var(--${target.split(".").join("-")})`;
}

function block(selector: string, lines: string[], indent = ""): string {
  const body = lines.map((l) => `${indent}  ${l}`).join("\n");
  return `${indent}${selector} {\n${body}\n${indent}}\n`;
}

/**
 * Converts a token tree to CSS custom properties. The first tree is the base and the light theme.
 * An optional second tree is the dark theme: only tokens whose value differs from the base are
 * written, under `:root[data-theme="dark"]` and under `prefers-color-scheme: dark` for visitors who
 * have not chosen a theme. A dark token that the base does not have is an error.
 */
export function tokensToCss(tokens: unknown, dark?: unknown): string {
  const leaves = leavesOf(tokens, "");
  const known = new Set(leaves.map((l) => l.path.join(".")));
  const baseValue = new Map<string, string>();
  const lines = leaves.map((l) => {
    const value = render(l, known, "");
    baseValue.set(l.path.join("."), value);
    return `--${l.path.join("-")}: ${value};`;
  });
  let css = block(":root", lines);
  if (dark === undefined) return css;

  const darkLines: string[] = [];
  for (const l of leavesOf(dark, "dark: ")) {
    const key = l.path.join(".");
    if (!known.has(key)) throw new TokenError(`dark: ${key}: not in the base theme`);
    const value = render(l, known, "dark: ");
    if (value !== baseValue.get(key)) darkLines.push(`--${l.path.join("-")}: ${value};`);
  }
  if (darkLines.length === 0) return css;
  css += block(':root[data-theme="dark"]', darkLines);
  css += `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-theme="light"])', darkLines, "  ")}}\n`;
  return css;
}
