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

export type TokenSource = { name: string; tree: unknown };

/**
 * Merges token trees from several files into one. Groups merge deeply; a token (an object with
 * `$value`) defined by two sources, or a group and a token at the same path, is an error that names
 * the path and both sources. Sources merge in the order given.
 */
export function mergeTokenTrees(sources: readonly TokenSource[]): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  const owner = new Map<string, string>();

  const mergeInto = (target: Record<string, unknown>, source: Record<string, unknown>, path: string[], from: string): void => {
    for (const [key, child] of Object.entries(source)) {
      const here = [...path, key];
      const dotted = here.join(".");
      if (key.startsWith("$")) {
        if (!(key in target)) target[key] = child;
        continue;
      }
      if (!isRecord(child)) throw new TokenError(`${from}: ${dotted}: expected an object`);
      const existing = target[key];
      const childIsToken = "$value" in child;
      if (existing === undefined) {
        if (childIsToken) {
          target[key] = child;
          owner.set(dotted, from);
        } else {
          const group: Record<string, unknown> = {};
          target[key] = group;
          mergeInto(group, child, here, from);
        }
        continue;
      }
      const existingIsToken = isRecord(existing) && "$value" in existing;
      if (childIsToken || existingIsToken) {
        const other = owner.get(dotted);
        throw new TokenError(`${dotted}: defined in both ${other ?? "an earlier file"} and ${from}`);
      }
      mergeInto(existing as Record<string, unknown>, child, here, from);
    }
  };

  for (const { name, tree } of sources) {
    if (!isRecord(tree)) throw new TokenError(`${name}: expected an object`);
    mergeInto(merged, tree, [], name);
  }
  return merged;
}
