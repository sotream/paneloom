import { CATEGORY_CHARS, CATEGORY_MAX, PERSONAL } from "./introspect-shared.js";
import type { Schema, SchemaValueRule } from "./types.js";

/**
 * The schema of a prompt with the active value rules on it (`value-rules-in-prompt`): `merged` lists the names of a column's rules only where the same prompt carries
 * the column's `values` (not hidden, not personal-looking), else it is `true` and no name leaves; `valueRules` (the spellings) is dropped, so nothing of it can reach a message.
 */
export function withPromptRules(schema: Schema, rules: readonly SchemaValueRule[]): Schema {
  const { valueRules: _spellings, ...rest } = schema;
  void _spellings;
  if (rules.length === 0) return rest;
  return {
    ...rest,
    tables: schema.tables.map((t) => ({
      ...t,
      columns: t.columns.map((c) => {
        const mine = t.kind === "view" || c.type !== "text" || c.redacted === true ? [] : rules.filter((r) => r.table === t.name && r.column === c.name);
        if (mine.length === 0) return c;
        if (!(Array.isArray(c.values) && c.values.length > 0) || PERSONAL.test(c.name)) return { ...c, merged: true as const };
        const all = [...new Set(mine.map((r) => r.name))];
        const names = all.filter((n) => n.length <= CATEGORY_CHARS).slice(0, CATEGORY_MAX);
        if (names.length === 0) return { ...c, merged: true as const };
        return { ...c, merged: names, ...(names.length < all.length && { mergedMore: true as const }) };
      }),
    })),
  };
}
