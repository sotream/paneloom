/// <reference types="vite/client" />
import type { ReactNode } from "react";
import { groupTokenFiles } from "../../catalog/src/token-files.js";

// The shared reader of the Foundations pages: the token export (the files the token CSS is built from), read at build time.
// The pages draw these leaves; no page holds a token or a value of its own.

export type Leaf = { name: string; path: string; type: string; value: unknown; description: string };

const exported = import.meta.glob("../../catalog/tokens/export/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
const files = Object.entries(exported).map(([file, tree]) => ({ name: file.slice(file.lastIndexOf("/") + 1), tree }));
const { base, dark } = groupTokenFiles(files) as { base: unknown; dark: unknown };

/** Every leaf (a token: an object with `$value`), with its CSS name from the export's `codeSyntax` (the name without `--`). */
function leavesOf(tree: unknown, path: string[] = [], out: Leaf[] = []): Leaf[] {
  if (typeof tree !== "object" || tree === null) return out;
  const node = tree as Record<string, unknown>;
  if ("$value" in node) {
    const ext = node["$extensions"] as Record<string, Record<string, string> | undefined> | undefined;
    const web = ext?.["com.figma.codeSyntax"]?.["WEB"];
    const name = web === undefined ? path.slice(1).join("-") : web.replace(/^var\(--/, "").replace(/\)$/, "");
    out.push({ name, path: path.join("."), type: String(node["$type"] ?? ""), value: node["$value"], description: String(node["$description"] ?? "") });
    return out;
  }
  for (const [key, child] of Object.entries(node)) if (!key.startsWith("$")) leavesOf(child, [...path, key], out);
  return out;
}

const light = leavesOf(base);
const darkByPath = new Map(leavesOf(dark).map((l) => [l.path, l] as const));

/** The value of a token in the dark theme (its light value when the dark file does not set it). */
export function darkValue(leaf: Leaf): unknown {
  return darkByPath.get(leaf.path)?.value ?? leaf.value;
}

const under = (prefix: string) => light.filter((l) => l.path.startsWith(`${prefix}.`));

/** Colour and data colours, in the order of the export (colour first, then data). */
export const colourLeaves = [...under("color"), ...under("data")];
export const typographyLeaves = under("typography");
export const dimensionLeaves = under("dimension");
export const motionLeaves = under("motion");

/** A value as text: a number as it is, an object as its fields, a string as it is. */
export function valueText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  return JSON.stringify(value);
}

/** One token: its name, its value and what it is for, one per line. */
export function TokenLine({ name, value, description, children }: { name: string; value: string; description?: string; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", gap: "var(--space-4)", alignItems: "center", padding: "var(--space-2) 0", borderBottom: "1px solid var(--color-border-default)" }}>
      <div style={{ flex: "none", width: "calc(var(--layout-row-unit) * 2.5)", minWidth: 0 }}>
        <code className="pl-t-code" style={{ overflowWrap: "anywhere" }}>{name}</code>
        <div className="pl-t-caption" style={{ color: "var(--color-text-muted)" }}>{value}</div>
      </div>
      <div style={{ flex: "1 1 0", minWidth: 0 }}>{children}</div>
      {description !== undefined && description !== "" && <p className="pl-t-caption" style={{ flex: "1 1 0", minWidth: 0, margin: 0, color: "var(--color-text-muted)" }}>{description}</p>}
    </div>
  );
}
