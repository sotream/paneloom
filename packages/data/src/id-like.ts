import { PERSONAL, SENSITIVE } from "./postgres/introspect.js";
import type { SchemaTable } from "./types.js";

/** An explicit id form only: `id`, `uuid`, a suffix of `_id`, `_uuid`, `_no`, `_num` or `_number`, or `ticket_`, `order_`, `invoice_` + `ref`, `code`, `no`, `id`. The bare names `order`, `ticket` and `invoice` are not signals. */
const ID_LIKE = /^(id|uuid)$|(_id|_uuid|_no|_num|_number)$|^(ticket|order|invoice)_(ref|code|no|id)$/;

/** At most this many id-like columns are looked at for a widget. */
export const MAX_ID_COLUMNS = 3;

/**
 * The id-like columns of a table, in schema order: `text` or `number` columns whose lower-cased name is an explicit id form.
 * Never a column that is hidden (listed as `column`, `table.column` or `*.column`), that the default redaction pattern matches,
 * or that the category-values denylist matches; and never a column in `skip` (a dimension of the widget, where repeats are expected).
 */
export function idLikeColumns(table: SchemaTable, hidden: readonly string[] = [], skip: readonly string[] = []): string[] {
  const isHidden = (name: string) => hidden.includes(name) || hidden.includes(`${table.name}.${name}`) || hidden.includes(`*.${name}`);
  return table.columns
    .filter((c) => (c.type === "text" || c.type === "number") && ID_LIKE.test(c.name.toLowerCase()))
    .filter((c) => !isHidden(c.name) && !SENSITIVE.test(c.name) && !PERSONAL.test(c.name) && !skip.includes(c.name))
    .map((c) => c.name)
    .slice(0, MAX_ID_COLUMNS);
}
