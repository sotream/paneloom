export class TokenError extends Error {}

const SEGMENT = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ALIAS = /^\{([^{}]+)\}$/;

type Kind = "simple" | "typography" | "shadow" | "cubicBezier";
type Leaf = { path: string[]; value: unknown; type: string | undefined; extensions: unknown };
type Entry = { name: string; value: string };

const CODE_SYNTAX = "com.figma.codeSyntax";

// "dimension" and "motion" are names of Figma collections, not part of the variable name Figma shows
// (`--space-1`, `--motion-duration-fast`); every other root stays in the name (`--color-surface-canvas`).
const COLLECTION_ONLY_ROOTS: readonly string[] = ["dimension", "motion"];

function cssName(path: readonly string[]): string {
  const parts = COLLECTION_ONLY_ROOTS.includes(path[0] as string) && path.length > 1 ? path.slice(1) : path;
  return `--${parts.join("-")}`;
}
const TYPOGRAPHY_KEYS = ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing"] as const;
const SHADOW_KEYS = ["color", "offsetX", "offsetY", "blur", "spread", "inset"] as const;
/** CSS variable suffixes of a typography token, in output order. */
export const TYPOGRAPHY_SUFFIXES = [
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "font-variant-numeric",
] as const;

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
      const type = typeof child["$type"] === "string" ? child["$type"] : undefined;
      const composite = typeof v === "object" && v !== null;
      if (typeof v !== "string" && typeof v !== "number" && !composite) {
        throw new TokenError(`${name}: $value must be a string or number`);
      }
      if (composite && type !== "typography" && type !== "shadow" && type !== "cubicBezier") {
        throw new TokenError(`${name}: unsupported composite value of type ${type ?? "(none)"}`);
      }
      out.push({ path: here, value: v, type, extensions: child["$extensions"] });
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

function kindOf(leaf: Leaf, label: string): Kind {
  const name = `${label}${leaf.path.join(".")}`;
  if (leaf.type === "typography") {
    if (!isRecord(leaf.value)) {
      throw new TokenError(`${name}: a typography token needs an object value (an alias to another text style is not supported)`);
    }
    return "typography";
  }
  if (leaf.type === "shadow") return "shadow";
  if (leaf.type === "cubicBezier") return "cubicBezier";
  return "simple";
}

/** A string in a composite or an extension must not be able to close a declaration or a block. */
function clean(name: string, text: string): string {
  if (/[;{}\n\r]|\/\*/.test(text)) throw new TokenError(`${name}: value contains a character that is not allowed in CSS here`);
  return text;
}

type Ctx = { kinds: Map<string, Kind>; label: string };

/** A field of a composite: a literal, or an alias that must point at a plain token. */
function field(leaf: Leaf, ctx: Ctx, value: unknown, what: string): string {
  const name = `${ctx.label}${leaf.path.join(".")}`;
  if (typeof value !== "string" && typeof value !== "number") throw new TokenError(`${name}: ${what} must be a string or number`);
  const raw = String(value);
  const m = ALIAS.exec(raw);
  if (!m) return clean(name, raw);
  const target = m[1] as string;
  clean(name, target);
  const kind = ctx.kinds.get(target);
  if (kind === undefined) throw new TokenError(`${name}: alias to unknown token ${target}`);
  if (kind !== "simple") throw new TokenError(`${name}: ${what} aliases ${target}, which is not a plain token`);
  return `var(${cssName(target.split("."))})`;
}

function family(leaf: Leaf, ctx: Ctx, value: unknown): string {
  const list = Array.isArray(value) ? value : [value];
  if (list.length === 0) throw new TokenError(`${ctx.label}${leaf.path.join(".")}: fontFamily must not be empty`);
  return list
    .map((f) => {
      if (typeof f !== "string") throw new TokenError(`${ctx.label}${leaf.path.join(".")}: fontFamily must be a string or a list of strings`);
      const text = field(leaf, ctx, f, "fontFamily");
      if (text.startsWith("var(") || /^-?[A-Za-z_][A-Za-z0-9_-]*$/.test(text)) return text;
      return `"${text.replace(/["\\]/g, "\\$&")}"`;
    })
    .join(", ");
}

function numericVariant(leaf: Leaf, ctx: Ctx): string | undefined {
  const name = `${ctx.label}${leaf.path.join(".")}`;
  if (!isRecord(leaf.extensions)) return undefined;
  const found = new Set<string>();
  for (const ns of Object.values(leaf.extensions)) {
    if (!isRecord(ns) || !("fontVariantNumeric" in ns)) continue;
    const v = ns["fontVariantNumeric"];
    if (typeof v !== "string" || !/^[a-z]+(-[a-z]+)*( [a-z]+(-[a-z]+)*)*$/.test(v)) {
      throw new TokenError(`${name}: fontVariantNumeric must be CSS keywords such as tabular-nums`);
    }
    found.add(v);
  }
  if (found.size > 1) throw new TokenError(`${name}: extensions disagree on fontVariantNumeric`);
  return [...found][0];
}

function checkKeys(name: string, value: Record<string, unknown>, allowed: readonly string[], required: readonly string[]): void {
  for (const k of Object.keys(value)) if (!allowed.includes(k)) throw new TokenError(`${name}: unknown property ${k}`);
  for (const k of required) if (!(k in value)) throw new TokenError(`${name}: missing property ${k}`);
}

function codeSyntax(leaf: Leaf, label: string): void {
  if (!isRecord(leaf.extensions)) return;
  const syntax = leaf.extensions[CODE_SYNTAX];
  if (!isRecord(syntax) || !("WEB" in syntax)) return;
  const web = syntax["WEB"];
  const css = cssName(leaf.path);
  if (web !== `var(${css})`) {
    throw new TokenError(`${label}${leaf.path.join(".")}: code syntax says ${String(web)} but the CSS name is ${css}`);
  }
}

function render(leaf: Leaf, ctx: Ctx): Entry[] {
  const path = leaf.path.join(".");
  const name = `${ctx.label}${path}`;
  const css = cssName(leaf.path);
  const kind = ctx.kinds.get(path) as Kind;
  codeSyntax(leaf, ctx.label);

  if (kind === "typography") {
    const v = leaf.value as Record<string, unknown>;
    checkKeys(name, v, TYPOGRAPHY_KEYS, ["fontFamily", "fontSize", "fontWeight", "lineHeight"]);
    const out: Entry[] = [
      { name: `${css}-font-family`, value: family(leaf, ctx, v["fontFamily"]) },
      { name: `${css}-font-size`, value: field(leaf, ctx, v["fontSize"], "fontSize") },
      { name: `${css}-font-weight`, value: field(leaf, ctx, v["fontWeight"], "fontWeight") },
      { name: `${css}-line-height`, value: field(leaf, ctx, v["lineHeight"], "lineHeight") },
    ];
    if ("letterSpacing" in v) out.push({ name: `${css}-letter-spacing`, value: field(leaf, ctx, v["letterSpacing"], "letterSpacing") });
    const variant = numericVariant(leaf, ctx);
    if (variant !== undefined) out.push({ name: `${css}-font-variant-numeric`, value: variant });
    return out;
  }

  if (kind === "cubicBezier") {
    const v = leaf.value;
    if (!Array.isArray(v) || v.length !== 4) throw new TokenError(`${name}: a cubicBezier token needs a list of four numbers`);
    v.forEach((n, i) => {
      if (typeof n !== "number" || !Number.isFinite(n)) throw new TokenError(`${name}: cubicBezier item ${i + 1} must be a finite number`);
      if ((i === 0 || i === 2) && (n < 0 || n > 1)) throw new TokenError(`${name}: the x values of a cubicBezier (items 1 and 3) must be between 0 and 1`);
    });
    return [{ name: css, value: `cubic-bezier(${v.join(", ")})` }];
  }

  if (kind === "shadow") {
    if (typeof leaf.value === "string") {
      const m = ALIAS.exec(leaf.value);
      if (!m) throw new TokenError(`${name}: a shadow token needs an object, a list of objects or an alias to a shadow`);
      const target = m[1] as string;
      if (!ctx.kinds.has(target)) throw new TokenError(`${name}: alias to unknown token ${target}`);
      if (ctx.kinds.get(target) !== "shadow") throw new TokenError(`${name}: aliases ${target}, which is not a shadow token`);
      return [{ name: css, value: `var(${cssName(target.split("."))})` }];
    }
    const layers = Array.isArray(leaf.value) ? leaf.value : [leaf.value];
    if (layers.length === 0) throw new TokenError(`${name}: a shadow needs at least one layer`);
    const text = layers.map((layer) => {
      if (!isRecord(layer)) throw new TokenError(`${name}: each shadow layer must be an object`);
      checkKeys(name, layer, SHADOW_KEYS, ["color", "offsetX", "offsetY", "blur"]);
      if ("inset" in layer && typeof layer["inset"] !== "boolean") throw new TokenError(`${name}: inset must be true or false`);
      const parts = [
        layer["inset"] === true ? "inset" : "",
        field(leaf, ctx, layer["offsetX"], "offsetX"),
        field(leaf, ctx, layer["offsetY"], "offsetY"),
        field(leaf, ctx, layer["blur"], "blur"),
        "spread" in layer ? field(leaf, ctx, layer["spread"], "spread") : "0px",
        field(leaf, ctx, layer["color"], "color"),
      ];
      return parts.filter((p) => p !== "").join(" ");
    });
    return [{ name: css, value: text.join(", ") }];
  }

  const text = String(leaf.value);
  const m = ALIAS.exec(text);
  if (!m) return [{ name: css, value: text }];
  const target = m[1] as string;
  const targetKind = ctx.kinds.get(target);
  if (targetKind === undefined) throw new TokenError(`${name}: alias to unknown token ${target}`);
  if (targetKind !== "simple") throw new TokenError(`${name}: aliases ${target}, which is not a plain token`);
  return [{ name: css, value: `var(${cssName(target.split("."))})` }];
}

function block(selector: string, lines: string[], indent = ""): string {
  const body = lines.map((l) => `${indent}  ${l}`).join("\n");
  return `${indent}${selector} {\n${body}\n${indent}}\n`;
}

/**
 * Converts a token tree to CSS custom properties. The first tree is the base and the light theme.
 * An optional second tree is the dark theme: only variables whose value differs from the base are
 * written, under `:root[data-theme="dark"]` and under `prefers-color-scheme: dark` for visitors who
 * have not chosen a theme. A dark token that the base does not have is an error.
 */
export function tokensToCss(tokens: unknown, dark?: unknown): string {
  const leaves = leavesOf(tokens, "");
  const kinds = new Map<string, Kind>();
  for (const l of leaves) kinds.set(l.path.join("."), kindOf(l, ""));
  const ctx: Ctx = { kinds, label: "" };

  const owner = new Map<string, string>();
  const baseValue = new Map<string, string>();
  const lines: string[] = [];
  for (const l of leaves) {
    for (const e of render(l, ctx)) {
      const path = l.path.join(".");
      const other = owner.get(e.name);
      if (other !== undefined) throw new TokenError(`${other} and ${path} both produce ${e.name}`);
      owner.set(e.name, path);
      baseValue.set(e.name, e.value);
      lines.push(`${e.name}: ${e.value};`);
    }
  }
  let css = block(":root", lines);
  if (dark === undefined) return css;

  const darkCtx: Ctx = { kinds, label: "dark: " };
  const darkLines: string[] = [];
  for (const l of leavesOf(dark, "dark: ")) {
    const key = l.path.join(".");
    if (!kinds.has(key)) throw new TokenError(`dark: ${key}: not in the base theme`);
    if (kindOf(l, "dark: ") !== kinds.get(key)) throw new TokenError(`dark: ${key}: its kind differs from the base token`);
    for (const e of render(l, darkCtx)) {
      if (!baseValue.has(e.name)) throw new TokenError(`dark: ${key}: ${e.name} is not in the base theme`);
      if (e.value !== baseValue.get(e.name)) darkLines.push(`${e.name}: ${e.value};`);
    }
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
