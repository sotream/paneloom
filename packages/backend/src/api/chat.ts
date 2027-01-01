import type { FastifyInstance, FastifyReply } from "fastify";
import { isDeepStrictEqual } from "node:util";
import type pg from "pg";
import { layoutRules, widgetTitle, type Dashboard } from "@paneloom/catalog";
import { isHiddenColumn } from "@paneloom/data";
import { chatTurn, DASHBOARD_FULL, ModelError, promptLimits, suggestPrompts, type ChatResult } from "@paneloom/model";
import { answerCoverage, type Coverage } from "./answer-coverage.js";
import { markUnasked, typedMessages } from "./asked-filters.js";
import { laidOut } from "./model-layout.js";
import { append, COLUMNS, MAX_MESSAGES, view, type Pending, type Row } from "./chat-messages.js";
import { asksToMerge, findingAfterTurn, handMerge, MERGE_NOT_SUPPORTED, parseMergeRequest, pendingAnswer, readFindings, type CodeAnswer } from "./findings.js";
export { MAX_MESSAGES };
import { audit, inTransaction, introspect, wantsRelations } from "./access.js";
import { modelTraceparent, reserveModelTokens, settleTokens } from "./budgets.js";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { addVersion, findDashboard, findSource, getSettings, readDocument, sourceOfAuthorized, UNTITLED_DASHBOARD } from "./store.js";
import { readRowFindings, rowFindingAfterTurn } from "./row-findings.js";
import { withPromptRulesOf } from "./value-rules.js";
import { ApiError, actorOf, bodyObject, invalid, isUuid } from "./util.js";

type Params = { id: string };

const WIDGET_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
// the same characters the prompt refuses in a request; a tab and a line break are allowed (Shift+Enter)
// eslint-disable-next-line no-control-regex -- rejecting control characters is the point
const FORBIDDEN = new RegExp("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B-\\u200D\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]");

type Doc = { widgets: { id: string; component: unknown; props: unknown }[] };

/**
 * The `{ title, type }` of the widget each person's message was for, derived on every read: from the current version, else from
 * the version the message was sent on (its stored base version, or the newest version at or before its time). None when that version is gone.
 */
async function widgetsOf(pool: pg.Pool, dashboardId: string, current: Doc, rows: Row[]): Promise<Map<string, { title: string; type: string }>> {
  const out = new Map<string, { title: string; type: string }>();
  const find = (doc: Doc, r: Row) => {
    const w = doc.widgets.find((x) => x.id === r.widget_id);
    if (w) out.set(r.id, { title: widgetTitle(w as never), type: w.component as string });
    return w !== undefined;
  };
  const gone = rows.filter((r) => r.role === "user" && r.widget_id !== null && !find(current, r));
  if (gone.length === 0) return out;
  // the version numbers and times first (no document), then only the documents that are needed
  const { rows: meta } = await pool.query<{ version: number; created_at: Date }>("SELECT version, created_at FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version", [dashboardId]);
  const kept = new Set(meta.map((x) => x.version));
  const sentOn = (r: Row) => (r.base_version !== null ? (kept.has(r.base_version) ? r.base_version : undefined) : meta.filter((x) => x.created_at <= r.at).at(-1)?.version);
  const need = [...new Set(gone.flatMap((r) => sentOn(r) ?? []))];
  if (need.length === 0) return out;
  const { rows: docs } = await pool.query<{ version: number; document: unknown }>("SELECT version, document FROM dashboard_versions WHERE dashboard_id = $1 AND version = ANY($2::int[])", [dashboardId, need]);
  const read = new Map<number, Doc | undefined>();
  for (const d of docs) {
    try {
      read.set(d.version, readDocument(d.document) as unknown as Doc);
    } catch {
      read.set(d.version, undefined); // a document that cannot be read: no widget line, never a failed GET
    }
  }
  for (const r of gone) {
    const v = sentOn(r);
    const doc = v === undefined ? undefined : read.get(v);
    if (doc) find(doc, r);
  }
  return out;
}

/** What the panel draws from an answer, besides its text. */
function detailOf(r: Extract<ChatResult, { status: "ok" }>, titles: Map<string, string>, types: Map<string, string>, coverage?: Coverage): unknown {
  const d = detailBase(r, titles, types, coverage);
  // the answer came from the repair when its last attempt used the chat-repair prompt (never stored as false); not for a partial answer
  const repaired = !(r.outcome === "changes" && r.dropped > 0) && r.trace.attempts.at(-1)?.promptId.startsWith("chat-repair@") === true;
  if (!r.selection && !repaired) return d;
  return { ...(d as object | undefined), ...(repaired && { repaired: true }), ...(r.selection && { selection: r.selection }) };
}

function detailBase(r: Extract<ChatResult, { status: "ok" }>, titles: Map<string, string>, types: Map<string, string>, coverage?: Coverage): unknown {
  switch (r.outcome) {
    case "changes": {
      // how many widgets can still be added, said once an answer that adds some leaves room for 4 or fewer
      const room = layoutRules.maxWidgets - r.dashboard.widgets.length;
      return { changes: r.changes, ...(r.restored.length > 0 && { restored: r.restored }), ...(room <= 4 && r.changes.some((c) => c.action === "added") && { room }) };
    }
    case "clarify":
      return { options: r.clarification.options, ...coverage };
    case "propose_remove":
      return { widgets: r.widgetIds.map((id) => ({ id, title: titles.get(id) ?? id, ...(types.has(id) && { type: types.get(id) }) })) };
    default:
      return undefined;
  }
}

function abortOnClose(reply: FastifyReply): AbortSignal {
  const ac = new AbortController();
  reply.raw.once("close", () => {
    if (!reply.raw.writableFinished) ac.abort();
  });
  return ac.signal;
}

/** The answer to a refusal with a widget selected: fixed text of the designer (#912), whatever the model said. */
export const SCOPED_REFUSAL = "I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit.";

/** The designer's text (#943) for a rename the server did not apply and that was all the answer would have changed. */
export const RENAME_HINT = "To rename the dashboard, tell me the exact name, like “Rename this to Sales”, or use the pencil.";
const bare = (s: string) => s.toLowerCase().replace(/["'“”‘’„«»]/g, "");

/** Whether an unscoped answer's new title applies: the first widget of an unnamed dashboard, or a rename the person asked for and the answer says. */
export function titleApplies(current: Dashboard, answer: Dashboard, added: boolean, message: string, text: string): boolean {
  if (added && current.widgets.length === 0 && current.title === UNTITLED_DASHBOARD) return true;
  const t = bare(answer.title);
  return bare(message).includes(t) && bare(text).includes(t);
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const REMOVE_VERBS = new Set(["delete", "remove", "hide", "drop", "get_rid_of"]);
const FILLER = new Set(["please", "this", "it", "the", "selected", "widget"]);

/** Whether the message is only a request to remove the selected widget: one remove word, and no other word but the filler and the widget's own title. A closed list of English words. */
export function isRemovalRequest(message: string, title: string): boolean {
  let text = ` ${norm(message).replace("get rid of", "get_rid_of")} `;
  const t = norm(title);
  if (t !== "") text = text.replace(` ${t} `, "  ");
  const words = text.split(" ").filter(Boolean);
  return words.filter((w) => REMOVE_VERBS.has(w)).length === 1 && words.every((w) => REMOVE_VERBS.has(w) || FILLER.has(w));
}

const versionChanged = (currentVersion: number): ApiError => new ApiError(409, "version_changed", "The dashboard changed since this message was written.", { currentVersion });

const spellingsOf = (n: number) => `${n} ${n === 1 ? "spelling" : "spellings"}`;

/**
 * The thread as a reader may see it: a code-made message about a hidden column (the Settings list or the default pattern) loses the spellings, and the rule name, from its detail
 * and its text, for every caller, a viewer included. A finding or a result keeps what names it (kind, table, column); a question keeps the candidates, and the options, of the columns
 * that are not hidden. The pick's own message ("Add to “Kyiv”") before such a result is only "Add".
 */
export function withoutHiddenSpellings<T extends { role: string; text: string; detail: unknown }>(rows: T[], hidden: string[]): T[] {
  const gone = (t: unknown, c: unknown) => typeof t === "string" && typeof c === "string" && isHiddenColumn(t, c, hidden);
  const code = (r: T): Record<string, unknown> | undefined => (typeof r.detail === "object" && r.detail !== null && (r.detail as Record<string, unknown>)["codeMade"] === true ? (r.detail as Record<string, unknown>) : undefined);
  return rows.map((r, i) => {
    const d = code(r);
    if (!d) return r;
    // a row finding or its result about a column hidden since: no value and no date
    if (typeof d["test"] === "string" && gone(d["table"], d["column"])) {
      const column = d["column"] as string;
      const text = d["action"] === undefined ? `Some rows looked unusual in “${column}”.` : `${d["action"] === "keep" ? "Kept" : "Excluded"} rows by “${column}”.`;
      const rest = Object.fromEntries(Object.entries(d).filter(([k]) => !["value", "from", "to"].includes(k)));
      return { ...r, text, detail: rest };
    }
    if (r.role === "user") {
      const next = rows[i + 1] && code(rows[i + 1]!);
      return next && gone(next["table"], next["column"]) && r.text.startsWith("Add to “") ? { ...r, text: "Add" } : r;
    }
    if (gone(d["table"], d["column"])) {
      const column = d["column"] as string;
      const groups = d["groups"];
      const values = Array.isArray(groups) ? (groups as { values?: unknown[] }[]).reduce((n, g) => n + (g.values?.length ?? 0), 0) : 0;
      const text =
        d["kind"] === "add" && Array.isArray(groups) ? `Your rule for “${column}” still applies. ${values} new ${values === 1 ? "spelling" : "spellings"} appeared.`
        : typeof groups === "number" && groups === 1 && (d["action"] === "merge" || d["action"] === "add") ? `Merged ${spellingsOf(typeof d["spellings"] === "number" ? d["spellings"] : 0)} of “${column}”.`
        : r.text;
      return { ...r, text, detail: { codeMade: true, ...(d["kind"] !== undefined && { kind: d["kind"] }), table: d["table"], column, ...(d["action"] !== undefined && { action: d["action"] }), ...(Array.isArray(d["rows"]) && { rows: d["rows"] }), ...(typeof groups === "number" && { groups }) } };
    }
    const hand = d["hand"];
    if (typeof hand === "object" && hand !== null && Array.isArray((hand as { candidates?: unknown }).candidates)) {
      const h = hand as { candidates: { label?: unknown; table?: unknown; column?: unknown }[] };
      const kept = h.candidates.filter((c) => !gone(c.table, c.column));
      const labels = new Set(kept.map((c) => c.label));
      return { ...r, detail: { ...d, hand: { ...h, candidates: kept }, ...(Array.isArray(d["options"]) && { options: (d["options"] as unknown[]).filter((o) => labels.has(o)) }) } };
    }
    return r;
  });
}

export function chatRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;

  route("/api/v1/dashboards/:id/chat", {
    GET: async (req) => {
      const d = await findDashboard(pool, (req.params as Params).id, { actor: req.actor, need: "view" });
      // the stored assistant turns were written after the model saw the schema: the source grant is needed too (design 4)
      const source = await sourceOfAuthorized(pool, d, "use", req.actor);
      const stored = await pool.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE dashboard_id = $1 ORDER BY seq LIMIT ${MAX_MESSAGES}`, [d.id]);
      const rows = await readRowFindings(deps, source, d, await readFindings(pool, source.id, d.id, stored.rows));
      const widgets = await widgetsOf(pool, d.id, d.document, rows);
      // a code-made message lists raw spellings of a column (a finding's groups, a pick's added and moved values, the candidates of a question): for every caller,
      // a viewer included, they go for a column that is hidden (the Settings list or the default pattern), as in `value-rules`; the rest of the detail stays
      const hidden = (await getSettings(pool)).redactColumns;
      return { version: d.current_version, messages: withoutHiddenSpellings(rows, hidden).map((r) => view(r, req.actor?.id, widgets.get(r.id))) };
    },

    POST: async (req, reply) => {
      const body = bodyObject(req.body, ["message", "baseVersion", "widgetId"], ["message", "baseVersion"]);
      const message = typeof body["message"] === "string" ? body["message"].trim() : "";
      const issues = [];
      if (message === "" || message.length > promptLimits.requestChars || FORBIDDEN.test(message))
        issues.push({ path: "/message", message: `Must be 1 to ${promptLimits.requestChars} characters without control characters.` });
      const base = body["baseVersion"];
      if (typeof base !== "number" || !Number.isInteger(base) || base < 1) issues.push({ path: "/baseVersion", message: "Must be a positive integer." });
      const scope = body["widgetId"];
      if (scope !== undefined && (typeof scope !== "string" || !WIDGET_ID.test(scope))) issues.push({ path: "/widgetId", message: "Must be a widget id." });
      if (issues.length > 0) throw invalid(issues);

      const d = await findDashboard(pool, (req.params as Params).id, { actor: req.actor, need: "edit" });
      const source = await sourceOfAuthorized(pool, d, "use", req.actor);
      if (base !== d.current_version) throw versionChanged(d.current_version);
      if (scope !== undefined && !d.document.widgets.some((w) => w.id === scope)) throw new ApiError(404, "widget_not_found", "No such widget.");
      const entry = { sourceId: source.id, dashboardId: d.id, ...(scope !== undefined && { widgetId: scope as string }), text: message, traceId: req.traceId, actor: req.actor };

      // an answer of the code in place of a turn: both messages are marked, so nothing of them is sent to the model later
      const answerByCode = async (code: CodeAnswer, started: number, trace?: ChatResult["trace"]) => {
        const actor = actorOf(req);
        const stored = await inTransaction(pool, (c) => append(c, d.id, [{ role: "user", text: message, baseVersion: base as number, ...(scope !== undefined && { widgetId: scope as string }), detail: { codeMade: true }, ...(actor && { actor }) }, code]));
        await audit(deps, { kind: "chat", status: code.outcome === "clarify" ? "clarification" : "ok", durationMs: performance.now() - started, ...entry, ...(trace && { model: trace.model, promptIds: trace.promptIds }) });
        const [u, a] = await readFindings(pool, source.id, d.id, stored);
        const widgets = await widgetsOf(pool, d.id, d.document, [u!]);
        return {
          status: "ok", outcome: code.outcome, version: d.current_version, user: view(u!, req.actor?.id, widgets.get(u!.id)), assistant: view(a!, req.actor?.id),
          trace: trace ?? { flow: "chat", provider: "", model: "", promptIds: [], attempts: [], totalMs: 0, promptTruncated: false },
        };
      };

      // a request to see a pending finding again ("merge the channel spellings"), with a widget selected too: code, no model call
      const again = parseMergeRequest(message);
      if (again) {
        const started = performance.now();
        const code = await pendingAnswer(deps, source, d, message, again.column);
        if (code) return answerByCode(code, started);
      }

      // a merge by hand (value-merge-chat part 3), or the column picked after its question: answered by code, no model call
      if (scope === undefined) {
        const lastMessage = (await pool.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE dashboard_id = $1 ORDER BY seq DESC LIMIT 1`, [d.id])).rows[0];
        const started = performance.now();
        const hand = await handMerge(deps, source, message, lastMessage);
        if (hand) return answerByCode(hand, started);
      }

      // the last turns after the dashboard's last source change (`chat_from_seq`), oldest first; a question that was answered by a question twice in a row is the last one allowed
      const recent = await pool.query<Row>(`SELECT ${COLUMNS} FROM dashboard_messages WHERE dashboard_id = $1 AND seq > COALESCE((SELECT chat_from_seq FROM dashboards WHERE id = $1), 0) AND COALESCE(detail->>'codeMade', '') <> 'true' ORDER BY seq DESC LIMIT ${promptLimits.historyTurns}`, [d.id]);
      const rows = recent.rows.reverse();
      const history = rows.map((r) => ({ role: r.role, text: r.text }));
      let prior = 0;
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i]!.role === "user") continue;
        if (rows[i]!.outcome !== "clarify") break;
        prior++;
      }

      const scoped = scope === undefined ? undefined : d.document.widgets.find((w) => w.id === scope);
      // a bare removal request with a widget selected is the usual proposal, decided here: no model call, no tokens
      const local = scoped !== undefined && isRemovalRequest(message, widgetTitle(scoped));
      const reservation = local ? undefined : await reserveModelTokens(deps, { kind: "chat", ...entry });
      const started = performance.now();
      let result: Awaited<ReturnType<typeof chatTurn>> | undefined;
      let used: { schema: Awaited<ReturnType<typeof introspect>>; hidden: string[] } | undefined;
      if (local) {
        result = {
          status: "ok", outcome: "propose_remove", text: "Remove this widget?", widgetIds: [scope as string],
          trace: { flow: "chat", provider: "", model: "", promptIds: [], attempts: [], totalMs: 0, promptTruncated: false },
        };
      } else try {
        const settings = await getSettings(pool);
        const signal = abortOnClose(reply);
        const read = await introspect(deps, source, { samples: settings.includeSamples ? 5 : 0, values: settings.categoryValues, signals: settings.qualitySignals, distinct: true, redactColumns: settings.redactColumns, relations: wantsRelations(deps) });
        used = { schema: read, hidden: settings.redactColumns };
        const schema = await withPromptRulesOf(deps, source, read);
        result = await chatTurn({
          message, history, dashboard: d.document, ...(scope !== undefined && { widgetId: scope as string }), schema, source: source.key, provider: deps.provider,
          options: { includeSamples: settings.includeSamples, allowRemote: deps.config.model.allowRemote, priorClarifications: Math.min(prior, 2), signal, traceparent: modelTraceparent(req) },
        }).catch((err: unknown) => {
          if (err instanceof ModelError && err.code === "invalid_input") throw invalid([{ path: "", message: err.message }]);
          throw err;
        });
      } finally {
        if (reservation) await settleTokens(deps, reservation, result?.trace);
      }

      const done = (status: string) =>
        audit(deps, { kind: "chat", status, durationMs: performance.now() - started, ...entry, ...(!local && { model: result!.trace.model, promptIds: result!.trace.promptIds }) });
      if (result.status === "failed") {
        // nothing is stored: the panel shows the error and offers to send the message again
        await done("failed");
        return result;
      }

      // a refusal (the scoped prompt tells the model to say the selection must be cleared) gets the fixed sentence; nothing else is replaced
      if (scope !== undefined && result.outcome === "message" && /\bselect(ed|ion)\b/i.test(result.text)) result.text = SCOPED_REFUSAL;

      // a reply about merging is composed from what was applied: a model turn applies no rule, so a request to merge that changed no widget gets the pending finding,
      // and only when there is none the fixed text (the 11 December case)
      if (result.outcome === "message" && asksToMerge(message)) {
        const code = await pendingAnswer(deps, source, d, message, again?.column);
        if (code) return answerByCode(code, started, result.trace);
        result.text = MERGE_NOT_SUPPORTED;
      }

      // the filters the person did not ask for are marked by code (asked-filters), before the stored and the new widgets are compared
      if (result.outcome === "changes") {
        const changed = new Set(result.changes.map((c) => c.id));
        const typed = typedMessages(rows, message);
        result.dashboard = { ...result.dashboard, widgets: result.dashboard.widgets.map((w) => (changed.has(w.id) ? markUnasked(w, d.document.widgets.find((x) => x.id === w.id), typed) : w)) };
      }

      // AI names a dashboard once; any other title of the answer is dropped (#943)
      if (result.outcome === "changes" && scope === undefined && result.dashboard.title !== d.document.title
        && !titleApplies(d.document, result.dashboard, result.changes.some((c) => c.action === "added"), message, result.text)) {
        if (isDeepStrictEqual(result.dashboard.widgets, d.document.widgets)) result = { status: "ok", outcome: "message", text: result.dropped > 0 && d.document.widgets.length >= layoutRules.maxWidgets ? DASHBOARD_FULL : RENAME_HINT, trace: result.trace };
        else result.dashboard = { ...result.dashboard, title: d.document.title };
      }

      // what each answer of a question covers, counted before the question is stored (`answer-coverage`)
      const coverage = result.outcome === "clarify" && used ? await answerCoverage(deps, source, used.schema, used.hidden, result.clarification.rows) : undefined;

      const actor = actorOf(req);
      const user: Pending = { role: "user", text: message, baseVersion: base as number, ...(scope !== undefined && { widgetId: scope as string }), ...(actor && { actor }) };
      const titles = new Map(d.document.widgets.map((w) => [w.id, widgetTitle(w)]));
      const types = new Map(d.document.widgets.map((w) => [w.id, w.component as string]));
      const answer = (version?: number): Pending => ({
        role: "assistant", text: result.text, outcome: result.outcome, ...(version !== undefined && { version }), detail: detailOf(result, titles, types, coverage),
      });

      let stored: Row[];
      let version = d.current_version;
      if (result.outcome === "changes") {
        result.dashboard = laidOut(result.dashboard, d.document);
        const next = d.current_version + 1;
        // stored only while the layout revision is the one read when the turn began: a layout saved meanwhile answers version_changed
        const ok = await addVersion(pool, d.id, { version: d.current_version, layoutRevision: d.layout_revision }, result.dashboard, "edit", result.dashboard.title, { request: message, ...(scope !== undefined && { widgetId: scope as string }) }, undefined, actor, async (c) => {
          stored = await append(c, d.id, [user, answer(next)]);
        });
        if (!ok) {
          await done("conflict");
          throw versionChanged((await findDashboard(pool, d.id, { actor: req.actor, need: "view" })).current_version);
        }
        version = next;
      } else {
        const c = await pool.connect();
        try {
          await c.query("BEGIN");
          stored = await append(c, d.id, [user, answer()]);
          await c.query("COMMIT");
        } catch (err) {
          await c.query("ROLLBACK").catch(() => undefined);
          throw err;
        } finally {
          c.release();
        }
      }
      await done(result.outcome === "clarify" ? "clarification" : "ok");
      const [u, a] = stored!;
      const widgets = await widgetsOf(pool, d.id, result.outcome === "changes" ? result.dashboard : d.document, [u!]);
      // after a turn that ended as changes or a message, one finding about a column the widgets read (code, no model)
      // unusual rows first: they change totals; spellings are looked for only in a turn that asks nothing about rows (`leave-out-chat`)
      const doc = result.outcome === "changes" ? result.dashboard : d.document;
      const found = result.outcome === "changes" || result.outcome === "message"
        ? (await rowFindingAfterTurn(deps, d, doc, source)) ?? (await findingAfterTurn(deps, d, doc, source, undefined, { traceId: req.traceId, actor: req.actor }))
        : undefined;
      const finding = found && (await readRowFindings(deps, source, { id: d.id, document: doc }, await readFindings(pool, source.id, d.id, [found])))[0]!;
      return {
        ...(finding && { finding: view(finding, req.actor?.id) }),
        status: "ok", outcome: result.outcome, version, user: view(u!, req.actor?.id, widgets.get(u!.id)), assistant: view(a!, req.actor?.id),
        ...(result.outcome === "changes" && { dashboard: result.dashboard, changes: result.changes, restored: result.restored }),
        ...(result.selection && { selection: result.selection }),
        trace: result.trace,
      };
    },
  });

  // What to try on a dashboard with no widget yet: built from the column names of the source, no model call and no value.
  route("/api/v1/sources/:id/suggestions", {
    GET: async (req) => {
      const id = (req.params as Params).id;
      if (!isUuid(id)) throw new ApiError(404, "source_not_found", "No such source.");
      // `all=true`: every idea of every table, for the ideas menu of the message field (the same schema read, no model call); no parameter: at most four, for the start cards
      const raw = (req.query as Record<string, unknown>)["all"];
      if (raw !== undefined && raw !== "true") throw invalid([{ path: "/all", message: "Must be true." }]);
      const all = raw === "true";
      const source = await findSource(pool, id, { actor: req.actor, need: "use" });
      const settings = await getSettings(pool);
      const schema = await introspect(deps, source, { distinct: true, redactColumns: settings.redactColumns, relations: wantsRelations(deps) });
      return { suggestions: suggestPrompts(schema, all ? { all: true } : undefined) };
    },
  });
}
