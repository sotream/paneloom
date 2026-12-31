import { sourceTypeLabel } from "@paneloom/design-system";
import type { SourceView } from "./types.js";

const n = (v: number) => v.toLocaleString("en-US");

/** The engine of a source: "MySQL" or "MariaDB" (the flavor) for a `mysql` source, else the design system's label of the type. */
export const engineLabel = (s: Pick<SourceView, "type" | "flavor">): string => (s.type === "mysql" ? (s.flavor === "mariadb" ? "MariaDB" : "MySQL") : sourceTypeLabel(s.type));

/** The first meta line of a source: "CSV · 3,808 rows · 15 columns · UAH" for a CSV, "PostgreSQL · USD" for a database (the currency segment only when one is set). The label of the type is the design system's one map. */
export function sourceMeta(s: SourceView): string {
  const parts: string[] = [engineLabel(s)];
  if (s.type === "csv" && s.dataset) parts.push(`${n(s.dataset.rowCount)} ${s.dataset.rowCount === 1 ? "row" : "rows"}`, `${n(s.dataset.columns.length)} ${s.dataset.columns.length === 1 ? "column" : "columns"}`);
  if (s.currency) parts.push(s.currency);
  return parts.join(" · ");
}

/** What a source's time says: a CSV was uploaded, or updated by its last Replace file; a database was connected. */
export const sourceTime = (s: SourceView): { word: "Uploaded" | "Updated" | "Connected"; at: string } =>
  s.type !== "csv" ? { word: "Connected", at: s.createdAt } : s.replacedAt ? { word: "Updated", at: s.replacedAt } : { word: "Uploaded", at: s.createdAt };
