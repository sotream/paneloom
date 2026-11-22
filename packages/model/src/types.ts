import type { Dashboard, ValidationIssue } from "@paneloom/catalog";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type ChatRequest = {
  messages: ChatMessage[];
  format: "json" | "text";
  temperature?: number;
  maxOutputTokens?: number;
  seed?: number;
};
export type FinishReason = "stop" | "length" | "other";
export type Usage = { inputTokens?: number; outputTokens?: number; cacheReadTokens?: number; cacheCreationTokens?: number };
export type ChatResponse = { text: string; model: string; finishReason: FinishReason; usage?: Usage };
export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "done"; model: string; finishReason: FinishReason; usage?: Usage };
export type CallOptions = { signal?: AbortSignal; timeoutMs?: number; traceparent?: string };
export type ProviderCapabilities = { streaming: boolean; jsonMode: boolean };
export type Egress = { location: "local" | "remote"; target: string };

export interface ModelProvider {
  readonly id: string;
  readonly capabilities: ProviderCapabilities;
  readonly egress: Egress;
  chat(request: ChatRequest, options?: CallOptions): Promise<ChatResponse>;
  chatStream?(request: ChatRequest, options?: CallOptions): AsyncIterable<StreamEvent>;
}

export type SchemaColumnInput = {
  name: string;
  type: "number" | "text" | "boolean" | "date" | "timestamp" | "other";
  nativeType?: string;
  nullable?: boolean;
  /** About how many distinct non-null values the column has, when known (from statistics or an exact bounded count). */
  distinct?: number;
  samples?: (string | number | boolean)[];
  /** All the distinct values of a category column; sent whether or not samples are on. */
  values?: string[];
  redacted?: boolean;
  /** Data checks (counts and yes or no only, never a value); only well-formed values are sent. */
  unique?: true;
  duplicates?: number;
  hasNegative?: true;
  hasZero?: true;
};
export type SchemaTableInput = { name: string; kind?: string; /** Row count; `rowsMore` means "more than `rows`". */ rows?: number; rowsMore?: true; columns: SchemaColumnInput[] };
/** `relations`: the foreign keys a join may use, for the validator and for the join prompts (which list `from` and `to`, and the name only where a pair needs a `via`); a relation names no column. */
export type SchemaInput = { namespace?: string; tables: SchemaTableInput[]; truncated?: boolean; relations?: { name: string; from: string; to: string }[] };

export type Clarification = { question: string; options: string[] };
export type Capabilities = { aggregations: string[]; operators: string[]; buckets: string[] };

export type PromptId = "generate@1" | "repair@1" | "edit@1" | "edit-repair@1" | "chat@1" | "chat-repair@1" | "chat@2" | "chat-repair@2" | "chat@3" | "chat-repair@3" | "chat@4" | "chat-repair@4"
  | "generate@7" | "repair@7" | "edit@7" | "edit-repair@7" | "chat@5" | "chat-repair@5"
  | "generate@8" | "repair@8" | "edit@8" | "edit-repair@8" | "chat@6" | "chat-repair@6"
  | "generate@9" | "repair@9" | "edit@9" | "edit-repair@9" | "chat@7" | "chat-repair@7"
  | "generate@10" | "repair@10" | "edit@10" | "edit-repair@10" | "chat@8" | "chat-repair@8"
  | "select@1" | "select@2";

export type WidgetOutcome = {
  index: number;
  id?: string;
  component?: string;
  status: "ok" | "error";
  issues?: ValidationIssue[];
};
export type TraceAttempt = {
  n: number;
  promptId: PromptId;
  durationMs: number;
  promptChars: number;
  outcome: "valid" | "invalid" | "parse_error" | "clarification" | "provider_error";
  errorCode?: string;
  issueCount?: number;
  finishReason?: FinishReason;
  usage?: Usage;
};
/** How the tables of step 2 were chosen: `model` (the selection call), `filter` (the fallback) or `order` (nothing scored; the schema in its own order). */
export type Selection = { via: "model" | "filter" | "order"; tables: string[]; total: number };
/** Counts, codes, durations and usage only; never a name. */
export type TraceSelection = {
  promptId: "select@1" | "select@2";
  via: Selection["via"];
  outcome: "tables" | "clarification" | "invalid" | "empty" | "timeout" | "provider_error";
  durationMs: number;
  promptChars: number;
  catalogTables: number;
  catalogOmitted: number;
  chosen: number;
  sent: number;
  total: number;
  errorCode?: string;
  finishReason?: FinishReason;
  usage?: Usage;
};
export type Trace = {
  flow: "generate" | "edit" | "chat";
  provider: string;
  model: string;
  promptIds: PromptId[];
  attempts: TraceAttempt[];
  totalMs: number;
  promptTruncated: boolean;
  selection?: TraceSelection;
};
export type GenerationEvent =
  | { type: "attempt_started"; n: number; promptId: PromptId }
  | { type: "attempt_finished"; n: number; outcome: TraceAttempt["outcome"] }
  | { type: "clarification"; clarification: Clarification }
  | { type: "widget"; index: number; status: "ok" | "error" }
  | { type: "done"; status: string };

export type FailureError = { code: string; message: string; issues?: ValidationIssue[] };
/** `selection` is present only when table selection ran (the schema did not fit the prompt). */
export type GenerationResult =
  | { status: "ok"; dashboard: Dashboard; widgets: WidgetOutcome[]; trace: Trace; selection?: Selection }
  | { status: "partial"; dashboard: Dashboard; widgets: WidgetOutcome[]; trace: Trace; selection?: Selection }
  | { status: "clarification"; clarification: Clarification; trace: Trace; selection?: Selection }
  | { status: "failed"; error: FailureError; trace: Trace; selection?: Selection };
export type EditResult =
  | { status: "ok"; widget: Dashboard["widgets"][number]; dashboard: Dashboard; restored: string[]; trace: Trace; selection?: Selection }
  | { status: "clarification"; clarification: Clarification; trace: Trace; selection?: Selection }
  | { status: "failed"; error: FailureError; trace: Trace; selection?: Selection };
