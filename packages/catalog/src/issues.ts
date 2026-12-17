import type { z } from "zod";
import { componentNames } from "./catalog.js";
import { SAFE_TEXT } from "./props.js";
import { AGGS, OPS } from "./schema.js";

export const issueCodes = [
  "invalid_type",
  "required",
  "unknown_key",
  "invalid_value",
  "too_small",
  "too_big",
  "unknown_component",
  "unsupported_version",
  "duplicate_id",
  "duplicate_alias",
  "duplicate_value",
  "unknown_alias",
  "unknown_source",
  "unknown_table",
  "unknown_column",
  "type_mismatch",
  "data_requirement",
  "invalid_target",
  "layout_out_of_bounds",
  "layout_too_small",
  "layout_too_large",
  "layout_overlap",
  "pairing",
  "missing_assumptions",
  "filter_too_many_values",
  "join_no_relation",
  "join_ambiguous",
  "join_fan_out",
  "join_limit",
  "join_alias",
  "join_disabled",
  "alias_shadows_column",
  "invalid_query",
] as const;
export type IssueCode = (typeof issueCodes)[number];

export type ValidationIssue = {
  code: IssueCode;
  path: string;
  message: string;
  widgetIndex?: number;
  widgetId?: string;
  expected?: unknown;
  received?: unknown;
  allowed?: string[];
};

const MAX_ALLOWED = 50;
const MAX_RECEIVED = 100;
const MAX_MESSAGE = 300;

export function pointer(path: readonly PropertyKey[]): string {
  return path.map((k) => "/" + String(k).replace(/~/g, "~0").replace(/\//g, "~1")).join("");
}

export function jsonType(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

function cut(v: unknown): unknown {
  return typeof v === "string" && v.length > MAX_RECEIVED ? v.slice(0, MAX_RECEIVED) : v;
}

export function allowedList(values: readonly string[]): string[] {
  return values.slice(0, MAX_ALLOWED);
}

export function issue(
  code: IssueCode,
  path: string,
  message: string,
  extra: { expected?: unknown; received?: unknown; allowed?: readonly string[] } = {},
): ValidationIssue {
  // messages echo input (key names, ids): keep them one line and short
  // eslint-disable-next-line no-control-regex
  const line = message.replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, " ").slice(0, MAX_MESSAGE);
  const out: ValidationIssue = { code, path, message: line };
  if (extra.expected !== undefined) out.expected = extra.expected;
  if (extra.received !== undefined) out.received = cut(extra.received);
  if (extra.allowed !== undefined) out.allowed = allowedList(extra.allowed);
  return out;
}

export function getAt(root: unknown, path: readonly PropertyKey[]): unknown {
  let cur = root;
  for (const k of path) {
    if (typeof cur !== "object" || cur === null) return undefined;
    cur = (cur as Record<PropertyKey, unknown>)[k];
  }
  return cur;
}

// values a discriminator accepts, by the name of the discriminating key
const DISCRIMINATOR_VALUES: Record<string, readonly string[]> = {
  component: componentNames,
  agg: AGGS,
  op: OPS,
};

const SAFE = String(SAFE_TEXT);

/** Translates one zod issue into our issues. `root` is the value zod was given; paths are prefixed with `base`. */
export function mapZodIssue(z0: z.core.$ZodIssue, root: unknown, base: readonly PropertyKey[]): ValidationIssue[] {
  const rel = z0.path as PropertyKey[];
  const path = pointer([...base, ...rel]);
  const at = getAt(root, rel);
  switch (z0.code) {
    case "invalid_type": {
      if (at === undefined) return [issue("required", path, "This value is required.")];
      const expected = z0.expected === "int" ? "integer" : String(z0.expected);
      return [issue("invalid_type", path, `Expected ${expected}, got ${jsonType(at)}.`, { expected, received: jsonType(at) })];
    }
    case "too_small":
    case "too_big": {
      const limit = Number(z0.code === "too_small" ? z0.minimum : z0.maximum);
      const received = typeof at === "string" || Array.isArray(at) ? at.length : at;
      const word = z0.code === "too_small" ? "at least" : "at most";
      // a string limit counts characters; say so, or the repair reads the bare number as words
      const unit = z0.origin === "string" ? (limit === 1 ? " character" : " characters") : "";
      return [issue(z0.code, path, `Must be ${word} ${limit}${unit}.`, { expected: limit, received })];
    }
    case "invalid_value": {
      if (at === undefined) return [issue("required", path, "This value is required.")];
      const allowed = (z0.values as unknown[]).map(String);
      // a model writes "bucket": null for "no bucket"; "must be one of" would make it pick a bucket for a column that needs none
      if (at === null && rel[rel.length - 1] === "bucket")
        return [issue("invalid_value", path, `Leave bucket out for a dimension that is not grouped by time; a time bucket is one of: ${allowed.join(", ")}.`, { allowed, received: at })];
      return [issue("invalid_value", path, `Must be one of: ${allowed.join(", ")}.`, { allowed, received: at })];
    }
    case "invalid_format": {
      const safe = String(z0.pattern) === SAFE;
      return [
        issue(
          "invalid_value",
          path,
          safe ? "Contains control or invisible characters." : "Does not match the required format.",
          safe ? {} : { received: at },
        ),
      ];
    }
    case "unrecognized_keys":
      return z0.keys.map((k) =>
        issue(
          "unknown_key",
          pointer([...base, ...rel, k]),
          k === "assumptions" && rel[rel.length - 1] === "props"
            ? `Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".`
            : `Unknown key "${k}".`,
        ),
      );
    case "invalid_union": {
      const key = String(rel[rel.length - 1] ?? "");
      if (z0.discriminator !== undefined) {
        const allowed = DISCRIMINATOR_VALUES[key] ?? [];
        if (at === undefined) return [issue("required", path, "This value is required.")];
        if (typeof at !== "string")
          return [issue("invalid_type", path, `Expected string, got ${jsonType(at)}.`, { expected: "string", received: jsonType(at) })];
        if (key === "component")
          return [issue("unknown_component", path, `Unknown component "${at}".`, { allowed, received: at })];
        return [issue("invalid_value", path, `Must be one of: ${allowed.join(", ")}.`, { allowed, received: at })];
      }
      // plain union (scalar value): show the errors of the branch whose type matched, if any
      const groups = z0.errors as z.core.$ZodIssue[][];
      const matched = groups.find((g) => g.some((i) => i.code !== "invalid_type"));
      if (matched) return matched.flatMap((i) => mapZodIssue({ ...i, path: [...rel, ...i.path] }, root, base));
      return [issue("invalid_type", path, "Expected string, number or boolean.", { expected: "string | number | boolean", received: jsonType(at) })];
    }
    default:
      return [issue("invalid_value", path, "Invalid value.", { received: at })];
  }
}
