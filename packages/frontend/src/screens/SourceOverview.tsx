import { useState } from "react";
import { Identifier, pageColumnWidths } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useEnv } from "../env.js";
import { useLoad } from "../hooks.js";
import { errorText } from "../messages.js";
import { sourceMeta } from "../source-meta.js";
import { Badge, Button, Notice, Screen, Skeleton, Switch, Table } from "../ui/index.js";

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
      <Screen title="Source not found" width="page">
        <a href="#/sources">Back to sources</a>
      </Screen>
    );

  // the tables of a source share their column widths, from the longest value across all of them; Samples fills when it is shown
  const columns = schema.state === "ok" ? schema.data.tables.flatMap((t) => t.columns) : [];
  const head = samples ? ["Column", "Type", "Nullable", "Samples"] : ["Column", "Type", "Nullable"];
  const widths = pageColumnWidths(
    head.map((header, i) => ({
      header,
      lines: i === 0 ? columns.map((c) => c.name + (c.redacted ? " hidden  " : "")) : i === 1 ? columns.map((c) => c.type) : i === 2 ? ["yes", "no"] : [],
      ...(i === 3 && { fill: true }),
    })),
  );
  return (
    <Screen
      width="page"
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
              <h2 id={`t-${t.name}`}>
                <Identifier>{t.name}</Identifier>
                {` (${t.kind})`}
              </h2>
              <Table
                head={head}
                widths={widths}
                {...(samples && { fill: 3 })}
                rows={t.columns.map((c) => {
                  const row = [
                    c.redacted ? (
                      <span className="ident"><Identifier>{c.name}</Identifier> <Badge>hidden</Badge></span>
                    ) : (
                      <span className="ident"><Identifier>{c.name}</Identifier></span>
                    ),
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
