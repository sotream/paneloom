import { useState } from "react";
import { ApiError } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { errorText } from "../messages.js";
import type { SourceView } from "../types.js";
import { Badge, Button, Notice, Screen, Skeleton, Switch, Table } from "../ui/index.js";

const TYPE_LABEL = { csv: "CSV", postgres: "PostgreSQL" } as const;
const n = (v: number) => v.toLocaleString("en-US");

/** The row under the title: "CSV · 3,808 rows · 15 columns · UAH" for a CSV, "PostgreSQL · USD" for a database (the currency only when one is set). */
export function sourceMeta(s: SourceView): string {
  const parts: string[] = [TYPE_LABEL[s.type]];
  if (s.type === "csv" && s.dataset) parts.push(`${n(s.dataset.rowCount)} ${s.dataset.rowCount === 1 ? "row" : "rows"}`, `${n(s.dataset.columns.length)} ${s.dataset.columns.length === 1 ? "column" : "columns"}`);
  if (s.currency) parts.push(s.currency);
  return parts.join(" · ");
}

const cut = (v: unknown) => {
  const s = String(v);
  return s.length > 40 ? `${s.slice(0, 40)}…` : s;
};

export function SourceOverview({ id }: { id?: string }) {
  const { api, me } = useEnv();
  const sid = id ?? "";
  const [samples, setSamples] = useState(false);
  const [source] = useLoad((s) => api.getSource(sid, s), [sid]);
  const [schema, reload] = useLoad((s) => api.getSchema(sid, samples, s), [sid, samples]);
  const gone = [source, schema].some((l) => l.state === "error" && l.error instanceof ApiError && l.error.status === 404);

  if (gone)
    return (
      <Screen title="Source not found">
        <a href="#/sources">Back to sources</a>
      </Screen>
    );

  return (
    <Screen
      title={source.state === "ok" ? source.data.name : "Source"}
      back={{ label: "Sources", href: "#/sources" }}
      {...(source.state === "ok" && { meta: sourceMeta(source.data) })}
    >
      {/* sample values are raw rows: the server gives them to editors and admins only, and only while "Send sample values" is on */}
      {me?.role !== "viewer" && (
        <Switch
          label="Show sample values"
          help={'Shown to editors and administrators, and only while "Send sample values" is on in Settings; hidden columns never show values.'}
          checked={samples}
          onChange={(e) => setSamples(e.target.checked)}
        />
      )}
      {schema.state === "loading" && <Skeleton />}
      {schema.state === "error" && (
        <>
          <Notice tone="error">{errorText(schema.error, { "502": "The data source could not be reached." })}</Notice>
          <Button onClick={reload}>Try again</Button>
        </>
      )}
      {schema.state === "ok" && (
        <>
          {schema.data.truncated && <Notice role="none">The list is cut: the source has more tables than are shown.</Notice>}
          {schema.data.tables.map((t) => (
            <section key={t.name} aria-labelledby={`t-${t.name}`}>
              <h2 id={`t-${t.name}`}>{`${t.name} (${t.kind})`}</h2>
              <Table
                head={samples ? ["Column", "Type", "Nullable", "Samples"] : ["Column", "Type", "Nullable"]}
                rows={t.columns.map((c) => {
                  const row = [
                    c.redacted ? <>{c.name} <Badge>hidden</Badge></> : c.name,
                    c.type,
                    c.nullable ? "yes" : "no",
                  ];
                  return samples ? [...row, c.redacted ? "hidden" : (c.samples ?? []).map(cut).join(", ")] : row;
                })}
              />
            </section>
          ))}
        </>
      )}
    </Screen>
  );
}
