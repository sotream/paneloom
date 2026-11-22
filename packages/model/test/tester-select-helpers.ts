import { createScriptedProvider, ModelError, type ChatResponse, type ModelProvider, type SchemaInput } from "../src/index.js";
import { EXAMPLE_DASHBOARD, SCHEMA as CRM, json } from "./helpers.js";

export const deepFreeze = <T>(v: T): T => {
  if (typeof v === "object" && v !== null) for (const x of Object.values(v)) deepFreeze(x);
  return Object.freeze(v);
};
export const D = EXAMPLE_DASHBOARD;
type Tbl = SchemaInput["tables"][number];
export const tbl = (name: string, cols: string[], kind = "table"): Tbl => ({ name, kind, columns: cols.map((c) => ({ name: c, type: "text" as const })) }) as Tbl;
/** `n` filler tables t_000.. of `cols` columns; the CRM table `leads` (which EXAMPLE_DASHBOARD queries) is at position `at`; `extra` tables are appended at the end. */
export const bigSchema = (n: number, opts: { cols?: number; at?: number; extra?: Tbl[]; relations?: SchemaInput["relations"] } = {}): SchemaInput => {
  const tables: Tbl[] = Array.from({ length: n }, (_, i) => tbl(`t_${String(i).padStart(3, "0")}`, Array.from({ length: opts.cols ?? 15 }, (_, c) => `col_${c}`)));
  tables.splice(opts.at ?? 97, 0, ...CRM.tables.map((x) => x as Tbl));
  return { namespace: "crm", tables: [...tables, ...(opts.extra ?? [])], ...(opts.relations && { relations: opts.relations }) } as SchemaInput;
};
export const scripted = (...responses: unknown[]) => createScriptedProvider({ responses: responses as never });
export const pick = (...tables: string[]) => json({ tables });
export const ask = json({ clarification: { question: "Which data?", options: ["Orders", "Tickets"] } });
export const blockOf = (text: string, tag: string) => text.slice(text.indexOf(`<${tag}>\n`) + tag.length + 3, text.indexOf(`\n</${tag}>`));
/** The schema document of a request's messages. */
export const schemaDoc = (messages: { content: string }[]) => {
  const m = messages.find((x) => x.content.includes("<schema>\n"))!;
  return JSON.parse(blockOf(m.content, "schema")) as { tables: { name: string; kind?: string; columns: { name: string }[] }[]; relations?: { from: string; to: string }[]; omittedTables?: number };
};
export const tablesOf = (messages: { content: string }[]) => schemaDoc(messages).tables.map((x) => x.name);
export const isSelection = (c: { maxOutputTokens?: number }) => c.maxOutputTokens === 256;
/** A provider that answers the listed entries in order; an entry "hang" never resolves (it ignores the abort signal). */
export const withHang = (...entries: unknown[]): ModelProvider & { calls: { messages: { content: string }[]; maxOutputTokens?: number }[] } => {
  const queue = [...entries];
  const calls: { messages: { content: string }[]; maxOutputTokens?: number }[] = [];
  return {
    id: "hand",
    capabilities: { streaming: false, jsonMode: true },
    egress: { location: "local", target: "hand" },
    calls,
    chat: async (req: never) => {
      calls.push(req);
      const e = queue.shift();
      if (e === "hang") return new Promise<ChatResponse>(() => undefined);
      if (e instanceof ModelError) throw e;
      const text = typeof e === "string" ? e : json(e);
      return { text, model: "scripted-model", finishReason: "stop" } as ChatResponse;
    },
  } as never;
};

export interface Loose {
  status: string;
  outcome?: string;
  selection?: { via: string; tables: string[]; total: number };
  trace: { flow: string; promptIds: string[]; promptTruncated: boolean; attempts: { n: number; usage?: unknown; promptChars: number }[]; selection?: Record<string, unknown> & { usage?: unknown; chosen?: number; finishReason?: string; outcome?: string } };
  [k: string]: unknown;
}
export const loose = (p: Promise<unknown>) => p as Promise<Loose>;
