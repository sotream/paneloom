/** A row finding in the chat (`leave-out-chat`): made by code after a turn, decided by a person's pick. No model is called and none sees it. */
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import type { Dashboard } from "@paneloom/catalog";
import { formatRange, humanColumn, inSentence, rowsPhrase, singularNoun, tableNoun } from "@paneloom/catalog";
import { isHiddenColumn, type Schema } from "@paneloom/data";
import { inTransaction, introspect } from "./access.js";
import { append, COLUMNS, view, type Pending, type Row } from "./chat-messages.js";
import type { ApiDeps, SourceRow } from "./context.js";
import { auditRows, countSpec, dashboardsReadingTable, loadRowRules, matching, rowRuleActive, utcToday, withAsk, type RowTest } from "./row-rules.js";
import type { Route } from "./sources.js";
import { addVersion, findDashboard, getSettings, sourceOfAuthorized } from "./store.js";
import { unusualRows } from "./unusual.js";
import { withValueRules } from "./value-rules.js";
import { ApiError, actorOf, bodyObject, invalid, isRecord, isUuid } from "./util.js";

const DEADLINE_MS = 2500;
const SHOWN_ROWS = 20;
const SHOWN_COLUMNS = 8;

export type RowFindingDetail = {
  codeMade: true;
  table: string;
  column: string;
  test: RowTest;
  /** The number of `nines`. */
  value?: number;
  /** The rows the finding covers, and the rows of the table. */
  count: number;
  total: number;
  /** `after_today`: the first and the last of the dates. */
  from?: string;
  to?: string;
  decided?: "keep" | "leave_out";
  /** Added at read time, never stored. */
  open?: boolean;
  others?: number;
  agg?: "avg" | "sum";
};

const same = (a: Pick<RowFindingDetail, "table" | "column" | "test" | "value">, b: Pick<RowFindingDetail, "table" | "column" | "test" | "value">) =>
  a.table === b.table && a.column === b.column && a.test === b.test && (a.value ?? 0) === (b.value ?? 0);
const ruleKey = (r: { table_name: string; column_name: string; test: RowTest; value: number }) => ({ table: r.table_name, column: r.column_name, test: r.test, value: r.value });

export function rowFindingText(d: RowFindingDetail): string {
  const one = d.count === 1;
  const noun = one ? singularNoun(tableNoun(d.table)) : tableNoun(d.table);
  const n = d.count.toLocaleString("en-US");
  const fact = d.test === "after_today"
    ? `${n} ${noun} ${one ? "is" : "are"} dated ${formatRange(d.from!, d.to!).replace(" – ", "–")}.`
    : `${n} ${noun} ${one ? "has" : "have"} ${inSentence(humanColumn(d.column))} of ${d.value!.toLocaleString("en-US")}.`;
  return `${fact} Exclude ${one ? "it" : "them"}?`;
}

/** Whether a rule of this finding would be active: the column is there, not hidden and of a fitting type. */
const usable = (schema: Schema, d: RowFindingDetail) => rowRuleActive(schema, { table_name: d.table, column_name: d.column, test: d.test });

const schemaOf = async (deps: ApiDeps, source: SourceRow): Promise<{ schema: Schema; hidden: string[] }> => {
  const hidden = (await getSettings(deps.pool)).redactColumns;
  return { schema: await introspect(deps, source, { redactColumns: hidden }), hidden };
};

const fromSeqOf = async (db: Pick<pg.PoolClient, "query">, dashboardId: string): Promise<number> =>
  Number((await db.query<{ n: string | null }>("SELECT chat_from_seq AS n FROM dashboards WHERE id = $1", [dashboardId])).rows[0]?.n ?? 0);

const latestFinding = async (db: Pick<pg.PoolClient, "query">, dashboardId: string): Promise<Row | undefined> =>
  (await db.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE dashboard_id = $1 AND outcome = 'propose_rows' ORDER BY seq DESC LIMIT 1`, [dashboardId])).rows[0];

/** The first unusual-row finding, over the whole table, on a column the widgets read that has no rule; the rows of earlier exclusions are not counted. */
async function detect(deps: ApiDeps, source: SourceRow, doc: Dashboard): Promise<RowFindingDetail | undefined> {
  const { schema: read, hidden } = await schemaOf(deps, source);
  const schema = await withValueRules(deps, source, read);
  const rules = (await loadRowRules(deps.pool, source.id)).map(ruleKey);
  const today = utcToday();
  return withAsk(deps, source, schema, DEADLINE_MS, async (ask) => {
    for (const w of doc.widgets) {
      if (w.component === "Filter") continue;
      for (const u of await unusualRows(ask, schema, w, hidden, today, { whole: true })) {
        const found = {
          table: w.query.table, column: u.column, count: u.count,
          ...(u.kind === "nines" ? { test: "nines" as const, value: u.value } : { test: "after_today" as const, from: u.from, to: u.to }),
        };
        if (rules.some((r) => same(r, found))) continue;
        const [row] = await ask(countSpec(source.key, found.table));
        return { codeMade: true as const, ...found, total: Number(row?.["n"]) };
      }
    }
    return undefined;
  });
}

/** After a turn, before any spelling finding: stores at most one `propose_rows` message; a failed or slow read makes none. */
export async function rowFindingAfterTurn(deps: ApiDeps, d: { id: string }, doc: Dashboard, source: SourceRow): Promise<Row | undefined> {
  try {
    const reading = detect(deps, source, doc);
    reading.catch(() => undefined);
    let timer: NodeJS.Timeout | undefined;
    const found = await Promise.race([reading, new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), DEADLINE_MS); })]).finally(() => clearTimeout(timer));
    if (!found) return undefined;
    const last = await latestFinding(deps.pool, d.id);
    const before = last?.detail as RowFindingDetail | undefined;
    if (before && !before.decided && same(before, found) && Number(last!.seq) > (await fromSeqOf(deps.pool, d.id))) return undefined;
    return await inTransaction(deps.pool, async (c) => (await append(c, d.id, [{ role: "assistant", text: rowFindingText(found), outcome: "propose_rows", detail: found }]))[0]!);
  } catch (err) {
    deps.log.warn({ err: { name: (err as Error).name } }, "row finding not made");
    return undefined;
  }
}

/** The messages as a reader gets them: the latest undecided row finding carries `open` and what its card says, read now. */
export async function readRowFindings(deps: ApiDeps, source: SourceRow, d: { id: string; document: Dashboard }, rows: Row[]): Promise<Row[]> {
  if (!rows.some((r) => r.outcome === "propose_rows")) return rows;
  const latest = (await latestFinding(deps.pool, d.id))?.id;
  const fromSeq = await fromSeqOf(deps.pool, d.id);
  const rules = (await loadRowRules(deps.pool, source.id)).map(ruleKey);
  return Promise.all(rows.map(async (r) => {
    if (r.outcome !== "propose_rows" || !isRecord(r.detail)) return r;
    const detail = r.detail as unknown as RowFindingDetail;
    const open = r.id === latest && !detail.decided && Number(r.seq) > fromSeq && !rules.some((x) => same(x, detail));
    // the first widget that sums or averages the column, the one whose note says it; a decided card says it too
    const first = d.document.widgets.filter((w) => w.query.table === detail.table).flatMap((w) => w.query.measures).find((m) => m.field === detail.column && (m.agg === "sum" || m.agg === "avg"))?.agg;
    const agg = detail.test === "nines" ? { agg: first === "avg" ? "avg" as const : "sum" as const } : {};
    const closed = { ...r, detail: { ...detail, ...agg, open: false } };
    if (!open) return closed;
    let { count, total } = detail;
    try {
      const { schema } = await schemaOf(deps, source);
      // a pick would be refused (`column_hidden`, `column_gone`): no buttons
      if (!usable(schema, detail)) return closed;
      const s = await withValueRules(deps, source, schema);
      await withAsk(deps, source, s, DEADLINE_MS, async (ask) => {
        count = Number((await ask(countSpec(source.key, detail.table, matching(detail, utcToday()))))[0]?.["n"]);
        total = Number((await ask(countSpec(source.key, detail.table)))[0]?.["n"]);
      });
    } catch {
      // the numbers of the time it was found stay
    }
    return {
      ...r,
      detail: {
        ...detail, count, total, open: count > 0,
        others: await dashboardsReadingTable(deps.pool, source.id, detail.table, d.id),
        ...agg,
      },
    };
  }));
}

const decided = (): ApiError => new ApiError(409, "finding_decided", "This finding is already decided.");

export function rowFindingRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;

  const findingOf = async (dashboardId: string, messageId: unknown): Promise<Row> => {
    const msg = isUuid(messageId) ? (await pool.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE id = $1 AND dashboard_id = $2 AND outcome = 'propose_rows'`, [messageId, dashboardId])).rows[0] : undefined;
    if (!msg || !isRecord(msg.detail)) throw invalid([{ path: "/messageId", message: "Must be a finding of this dashboard." }]);
    return msg;
  };
  const columnHidden = () => new ApiError(422, "column_hidden", "The column is hidden.");
  const columnGone = () => new ApiError(422, "column_gone", "The column is not in the source.");

  route("/api/v1/dashboards/:id/chat/rows/:messageId", {
    GET: async (req) => {
      const p = req.params as { id: string; messageId: string };
      const d = await findDashboard(pool, p.id, { actor: req.actor, need: "edit" });
      const source = await sourceOfAuthorized(pool, d, "use", req.actor);
      const detail = (await findingOf(d.id, p.messageId)).detail as RowFindingDetail;
      const { schema, hidden } = await schemaOf(deps, source);
      if (isHiddenColumn(detail.table, detail.column, hidden)) throw columnHidden();
      const all = schema.tables.find((t) => t.name === detail.table)?.columns.filter((c) => c.redacted !== true && c.type !== "other") ?? [];
      if (!usable(schema, detail)) throw columnGone();
      const columns = [detail.column, ...all.map((c) => c.name).filter((n) => n !== detail.column)].slice(0, SHOWN_COLUMNS);
      // the schema as introspected: no value rule and no exclusion, so the values are as stored
      const filter = matching(detail, utcToday());
      const spec = { source: source.key, table: detail.table, measures: [], dimensions: columns.map((field, i) => ({ field, alias: `c${i}` })), filters: [filter], orderBy: [], limit: SHOWN_ROWS };
      return withAsk(deps, source, schema, 10_000, async (ask) => {
        const total = Number((await ask(countSpec(source.key, detail.table, filter)))[0]?.["n"]);
        const rows = (await ask(spec)).map((r) => columns.map((_, i) => r[`c${i}`] ?? null));
        return { total, columns, rows };
      }).catch(() => {
        throw new ApiError(422, "source_unreachable", "The data source could not be reached.");
      });
    },
  });

  route("/api/v1/dashboards/:id/chat/rows", {
    POST: async (req) => {
      const body = bodyObject(req.body, ["messageId", "action"], ["messageId", "action"]);
      const action = body["action"];
      if (action !== "keep" && action !== "leave_out") throw invalid([{ path: "/action", message: "Must be keep or leave_out." }]);
      const id = (req.params as { id: string }).id;
      const actor = actorOf(req);
      for (let attempt = 0; attempt < 3; attempt++) {
        const d = await findDashboard(pool, id, { actor: req.actor, need: "edit" });
        const source = await sourceOfAuthorized(pool, d, "use", req.actor);
        const msg = await findingOf(d.id, body["messageId"]);
        const detail = msg.detail as RowFindingDetail;
        const isDecided = async (db: Pick<pg.PoolClient, "query">, found: RowFindingDetail) =>
          found.decided !== undefined || Number(msg.seq) <= (await fromSeqOf(db, d.id)) || (await loadRowRules(db, source.id)).some((r) => same(ruleKey(r), found));
        if (await isDecided(pool, detail)) throw decided();
        const read = await schemaOf(deps, source).catch(() => undefined);
        if (read && isHiddenColumn(detail.table, detail.column, read.hidden)) throw columnHidden();
        if (read && !usable(read.schema, detail)) throw columnGone();
        // the answer says how many rows the pick is about now; an unreadable source does not block a pick
        const count = read ? await withAsk(deps, source, read.schema, DEADLINE_MS, async (ask) => Number((await ask(countSpec(source.key, detail.table, matching(detail, utcToday()))))[0]?.["n"])).catch(() => detail.count) : detail.count;
        const what = rowsPhrase(detail.table, detail.column, detail.test, detail.value, count);
        const user: Pending = { role: "user", text: action === "keep" ? "Keep" : "Exclude", detail: { codeMade: true }, ...(actor && { actor }) };
        const answer = (version: number | null): Pending => ({
          role: "assistant", text: `${action === "keep" ? "Kept" : "Excluded"} ${what}.`, outcome: "rows_decided", ...(version !== null && { version }),
          detail: { codeMade: true, finding: msg.id, action, rows: count, table: detail.table, column: detail.column, test: detail.test, ...(detail.value !== undefined && { value: detail.value }) },
        });

        const work = async (c: pg.PoolClient, version: number | null) => {
          await c.query("SELECT 1 FROM sources WHERE id = $1 FOR UPDATE", [source.id]);
          const locked = (await c.query<{ detail: RowFindingDetail }>("SELECT detail FROM dashboard_messages WHERE id = $1 FOR UPDATE", [msg.id])).rows[0];
          if (!locked || (await isDecided(c, locked.detail))) throw decided();
          await c.query(
            "INSERT INTO row_rules (source_id, table_name, column_name, test, value, kind, actor_id, actor_kind, actor_label, dashboard_id, version) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)",
            [source.id, detail.table, detail.column, detail.test, detail.value ?? 0, action, actor?.id ?? null, actor?.kind ?? null, actor?.label ?? null, d.id, version],
          );
          await auditRows(c, source, req.actor, req.traceId, d.id, action === "keep" ? "kept" : "excluded", detail.column);
          await c.query("UPDATE dashboard_messages SET detail = $2 WHERE id = $1", [msg.id, JSON.stringify({ ...locked.detail, decided: action })]);
          const [u, a] = await append(c, d.id, [user, answer(version)]);
          const finding = (await c.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE id = $1`, [msg.id])).rows[0]!;
          return { user: u!, assistant: a!, finding };
        };

        let out: Awaited<ReturnType<typeof work>> | undefined;
        if (action === "keep") out = await inTransaction(pool, (c) => work(c, null));
        else {
          // the version of reason `merge`: the document as it is, so Version N and Undo as for any change
          const ok = await addVersion(pool, d.id, d.current_version, d.document, "merge", d.document.title, undefined, undefined, actor, async (c) => { out = await work(c, d.current_version + 1); });
          if (!ok) continue;
        }
        const [finding] = await readRowFindings(deps, source, d, [out!.finding]);
        return {
          status: "ok", version: action === "keep" ? d.current_version : d.current_version + 1,
          user: view(out!.user, req.actor?.id), assistant: view(out!.assistant, req.actor?.id), finding: view(finding!, req.actor?.id),
        };
      }
      throw new ApiError(409, "version_changed", "The dashboard changed since this message was written.");
    },
  });
}
