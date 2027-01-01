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
  /** The names of the column's active value rules (the prompt lists them only where the column carries `values`), or `true` for the bare fact. Never a spelling. */
  merged?: string[] | true;
  /** More names exist than `merged` lists. */
  mergedMore?: true;
};
export type SchemaTableInput = { name: string; kind?: string; /** Row count; `rowsMore` means "more than `rows`". */ rows?: number; rowsMore?: true; columns: SchemaColumnInput[] };
/** `relations`: the foreign keys a join may use, for the validator and for the join prompts (which list `from` and `to`, and the name only where a pair needs a `via`); a relation names no column. */
export type SchemaInput = { namespace?: string; tables: SchemaTableInput[]; truncated?: boolean; relations?: { name: string; from: string; to: string }[] };

export type Clarification = { question: string; options: string[]; /** A chat question only: what each option would filter, as the model wrote it (not checked against the schema). */ rows?: ClarificationRows };
/** One list of query conditions per option, in the order of the options, on columns of `table`; an empty list keeps every row. */
export type ClarificationRows = { table: string; filters: { field: string; op: string; value?: unknown }[][] };
export type Capabilities = { aggregations: string[]; operators: string[]; buckets: string[] };

export type PromptId = "generate@1" | "repair@1" | "edit@1" | "edit-repair@1" | "chat@1" | "chat-repair@1" | "chat@2" | "chat-repair@2" | "chat@3" | "chat-repair@3" | "chat@4" | "chat-repair@4"
  | "generate@7" | "repair@7" | "edit@7" | "edit-repair@7" | "chat@5" | "chat-repair@5"
  | "generate@8" | "repair@8" | "edit@8" | "edit-repair@8" | "chat@6" | "chat-repair@6"
  | "generate@9" | "repair@9" | "edit@9" | "edit-repair@9" | "chat@7" | "chat-repair@7"
  | "generate@10" | "repair@10" | "edit@10" | "edit-repair@10" | "chat@8" | "chat-repair@8"
  | "generate@15" | "repair@15" | "edit@15" | "edit-repair@15" | "chat@13" | "chat-repair@13"
  | "generate@16" | "repair@16" | "edit@16" | "edit-repair@16" | "chat@14" | "chat-repair@14"
  | "generate@17" | "repair@17" | "edit@17" | "edit-repair@17" | "chat@15" | "chat-repair@15"
  | "generate@18" | "repair@18" | "edit@18" | "edit-repair@18" | "chat@16" | "chat-repair@16"
  | "generate@19" | "repair@19" | "edit@19" | "edit-repair@19" | "chat@17" | "chat-repair@17"
  | "generate@20" | "repair@20" | "edit@20" | "edit-repair@20" | "chat@18" | "chat-repair@18"
  | "generate@21" | "repair@21" | "edit@21" | "edit-repair@21" | "chat@19" | "chat-repair@19"
  | "generate@22" | "repair@22" | "edit@22" | "edit-repair@22" | "chat@20" | "chat-repair@20"
  | "generate@23" | "repair@23" | "edit@23" | "edit-repair@23" | "chat@21" | "chat-repair@21"
  | "generate@24" | "repair@24" | "edit@24" | "edit-repair@24" | "chat@22" | "chat-repair@22"
  | "generate@25" | "repair@25" | "edit@25" | "edit-repair@25" | "chat@23" | "chat-repair@23"
  | "generate@26" | "repair@26" | "edit@26" | "edit-repair@26" | "chat@24" | "chat-repair@24"
  | "generate@27" | "repair@27" | "edit@27" | "edit-repair@27" | "chat@25" | "chat-repair@25"
  | "generate@28" | "repair@28" | "edit@28" | "edit-repair@28" | "chat@26" | "chat-repair@26"
  | "generate@29" | "repair@29" | "edit@29" | "edit-repair@29" | "chat@27" | "chat-repair@27"
  | "generate@30" | "repair@30" | "edit@30" | "edit-repair@30" | "chat@28" | "chat-repair@28"
  | "generate@31" | "repair@31" | "edit@31" | "edit-repair@31" | "chat@29" | "chat-repair@29"
  | "generate@32" | "repair@32" | "edit@32" | "edit-repair@32" | "chat@30" | "chat-repair@30"
  | "generate@33" | "repair@33" | "edit@33" | "edit-repair@33" | "chat@31" | "chat-repair@31"
  | "generate@34" | "repair@34" | "edit@34" | "edit-repair@34" | "chat@32" | "chat-repair@32"
  | "generate@35" | "repair@35" | "edit@35" | "edit-repair@35" | "chat@33" | "chat-repair@33"
  | "generate@36" | "repair@36" | "edit@36" | "edit-repair@36" | "chat@34" | "chat-repair@34"
  | "generate@37" | "repair@37" | "edit@37" | "edit-repair@37" | "chat@35" | "chat-repair@35"
  | "generate@38" | "repair@38" | "edit@38" | "edit-repair@38" | "chat@36" | "chat-repair@36"
  | "generate@39" | "repair@39" | "edit@39" | "edit-repair@39" | "chat@37" | "chat-repair@37"
  | "generate@40" | "repair@40" | "edit@40" | "edit-repair@40" | "chat@38" | "chat-repair@38"
  | "generate@41" | "repair@41" | "edit@41" | "edit-repair@41" | "chat@39" | "chat-repair@39"
  | "generate@42" | "repair@42" | "edit@42" | "edit-repair@42" | "chat@40" | "chat-repair@40"
  | "generate@43" | "repair@43" | "edit@43" | "edit-repair@43" | "chat@41" | "chat-repair@41"
  | "generate@44" | "repair@44" | "edit@44" | "edit-repair@44" | "chat@42" | "chat-repair@42"
  | "generate@45" | "repair@45" | "edit@45" | "edit-repair@45" | "chat@43" | "chat-repair@43"
  | "generate@46" | "repair@46" | "edit@46" | "edit-repair@46" | "chat@44" | "chat-repair@44"
  | "generate@47" | "repair@47" | "edit@47" | "edit-repair@47" | "chat@45" | "chat-repair@45"
  | "generate@48" | "repair@48" | "edit@48" | "edit-repair@48" | "chat@46" | "chat-repair@46"
  | "generate@49" | "repair@49" | "edit@49" | "edit-repair@49" | "chat@47" | "chat-repair@47"
  | "generate@50" | "repair@50" | "edit@50" | "edit-repair@50" | "chat@48" | "chat-repair@48"
  | "generate@51" | "repair@51" | "edit@51" | "edit-repair@51" | "chat@49" | "chat-repair@49"
  | "generate@52" | "repair@52" | "edit@52" | "edit-repair@52" | "chat@50" | "chat-repair@50"
  | "generate@53" | "repair@53" | "edit@53" | "edit-repair@53" | "chat@51" | "chat-repair@51"
  | "generate@54" | "repair@54" | "edit@54" | "edit-repair@54" | "chat@52" | "chat-repair@52"
  | "generate@55" | "repair@55" | "edit@55" | "edit-repair@55" | "chat@53" | "chat-repair@53"
  | "generate@56" | "repair@56" | "edit@56" | "edit-repair@56" | "chat@54" | "chat-repair@54"
  | "generate@57" | "repair@57" | "edit@57" | "edit-repair@57" | "chat@55" | "chat-repair@55"
  | "generate@58" | "repair@58" | "edit@58" | "edit-repair@58" | "chat@56" | "chat-repair@56"
  | "generate@59" | "repair@59" | "edit@59" | "edit-repair@59" | "chat@57" | "chat-repair@57"
  | "generate@60" | "repair@60" | "edit@60" | "edit-repair@60" | "chat@58" | "chat-repair@58"
  | "generate@61" | "repair@61" | "edit@61" | "edit-repair@61" | "chat@59" | "chat-repair@59"
  | "generate@62" | "repair@62" | "edit@62" | "edit-repair@62" | "chat@60" | "chat-repair@60"
  | "generate@63" | "repair@63" | "edit@63" | "edit-repair@63" | "chat@61" | "chat-repair@61"
  | "generate@64" | "repair@64" | "edit@64" | "edit-repair@64" | "chat@62" | "chat-repair@62"
  | "generate@65" | "repair@65" | "edit@65" | "edit-repair@65" | "chat@63" | "chat-repair@63"
  | "generate@66" | "repair@66" | "edit@66" | "edit-repair@66" | "chat@64" | "chat-repair@64"
  | "generate@67" | "repair@67" | "edit@67" | "edit-repair@67" | "chat@65" | "chat-repair@65"
  | "generate@68" | "repair@68" | "edit@68" | "edit-repair@68" | "chat@66" | "chat-repair@66"
  | "generate@69" | "repair@69" | "edit@69" | "edit-repair@69" | "chat@67" | "chat-repair@67"
  | "generate@70" | "repair@70" | "edit@70" | "edit-repair@70" | "chat@68" | "chat-repair@68"
  | "generate@71" | "repair@71" | "edit@71" | "edit-repair@71" | "chat@69" | "chat-repair@69"
  | "generate@72" | "repair@72" | "edit@72" | "edit-repair@72" | "chat@70" | "chat-repair@70"
  | "generate@73" | "repair@73" | "edit@73" | "edit-repair@73" | "chat@71" | "chat-repair@71"
  | "generate@74" | "repair@74" | "edit@74" | "edit-repair@74" | "chat@72" | "chat-repair@72"
  | "generate@75" | "repair@75" | "edit@75" | "edit-repair@75" | "chat@73" | "chat-repair@73"
  | "generate@76" | "repair@76" | "edit@76" | "edit-repair@76" | "chat@74" | "chat-repair@74"
  | "generate@77" | "repair@77" | "edit@77" | "edit-repair@77" | "chat@75" | "chat-repair@75"
  | "generate@78" | "repair@78" | "edit@78" | "edit-repair@78" | "chat@76" | "chat-repair@76"
  | "generate@79" | "repair@79" | "edit@79" | "edit-repair@79" | "chat@77" | "chat-repair@77"
  | "generate@80" | "repair@80" | "edit@80" | "edit-repair@80" | "chat@78" | "chat-repair@78"
  | "generate@81" | "repair@81" | "edit@81" | "edit-repair@81" | "chat@79" | "chat-repair@79"
  | "generate@82" | "repair@82" | "edit@82" | "edit-repair@82" | "chat@80" | "chat-repair@80"
  | "generate@83" | "repair@83" | "edit@83" | "edit-repair@83" | "chat@81" | "chat-repair@81"
  | "generate@84" | "repair@84" | "edit@84" | "edit-repair@84" | "chat@82" | "chat-repair@82"
  | "generate@85" | "repair@85" | "edit@85" | "edit-repair@85" | "chat@83" | "chat-repair@83"
  | "generate@86" | "repair@86" | "edit@86" | "edit-repair@86" | "chat@84" | "chat-repair@84"
  | "generate@87" | "repair@87" | "edit@87" | "edit-repair@87" | "chat@85" | "chat-repair@85"
  | "generate@88" | "repair@88" | "edit@88" | "edit-repair@88" | "chat@86" | "chat-repair@86"
  | "generate@89" | "repair@89" | "edit@89" | "edit-repair@89" | "chat@87" | "chat-repair@87"
  | "generate@90" | "repair@90" | "edit@90" | "edit-repair@90" | "chat@88" | "chat-repair@88"
  | "generate@91" | "repair@91" | "edit@91" | "edit-repair@91" | "chat@89" | "chat-repair@89"
  | "generate@92" | "repair@92" | "edit@92" | "edit-repair@92" | "chat@90" | "chat-repair@90"
  | "generate@93" | "repair@93" | "edit@93" | "edit-repair@93" | "chat@91" | "chat-repair@91"
  | "generate@94" | "repair@94" | "edit@94" | "edit-repair@94" | "chat@92" | "chat-repair@92"
  | "generate@95" | "repair@95" | "edit@95" | "edit-repair@95" | "chat@93" | "chat-repair@93"
  | "generate@96" | "repair@96" | "edit@96" | "edit-repair@96" | "chat@94" | "chat-repair@94"
  | "generate@97" | "repair@97" | "edit@97" | "edit-repair@97" | "chat@95" | "chat-repair@95"
  | "generate@98" | "repair@98" | "edit@98" | "edit-repair@98" | "chat@96" | "chat-repair@96"
  | "generate@99" | "repair@99" | "edit@99" | "edit-repair@99" | "chat@97" | "chat-repair@97"
  | "generate@100" | "repair@100" | "edit@100" | "edit-repair@100" | "chat@98" | "chat-repair@98"
  | "generate@101" | "repair@101" | "edit@101" | "edit-repair@101" | "chat@99" | "chat-repair@99"
  | "generate@102" | "repair@102" | "edit@102" | "edit-repair@102" | "chat@100" | "chat-repair@100"
  | "generate@103" | "repair@103" | "edit@103" | "edit-repair@103" | "chat@101" | "chat-repair@101"
  | "generate@104" | "repair@104" | "edit@104" | "edit-repair@104" | "chat@102" | "chat-repair@102"
  | "generate@105" | "repair@105" | "edit@105" | "edit-repair@105" | "chat@103" | "chat-repair@103"
  | "generate@106" | "repair@106" | "edit@106" | "edit-repair@106" | "chat@104" | "chat-repair@104"
  | "generate@107" | "repair@107" | "edit@107" | "edit-repair@107" | "chat@105" | "chat-repair@105"
  | "generate@108" | "repair@108" | "edit@108" | "edit-repair@108" | "chat@106" | "chat-repair@106"
  | "generate@109" | "repair@109" | "edit@109" | "edit-repair@109" | "chat@107" | "chat-repair@107"
  | "generate@110" | "repair@110" | "edit@110" | "edit-repair@110" | "chat@108" | "chat-repair@108"
  | "generate@111" | "repair@111" | "edit@111" | "edit-repair@111" | "chat@109" | "chat-repair@109"
  | "generate@112" | "repair@112" | "edit@112" | "edit-repair@112" | "chat@110" | "chat-repair@110"
  | "generate@113" | "repair@113" | "edit@113" | "edit-repair@113" | "chat@111" | "chat-repair@111"
  | "generate@114" | "repair@114" | "edit@114" | "edit-repair@114" | "chat@112" | "chat-repair@112"
  | "generate@115" | "repair@115" | "edit@115" | "edit-repair@115" | "chat@113" | "chat-repair@113"
  | "generate@116" | "repair@116" | "edit@116" | "edit-repair@116" | "chat@114" | "chat-repair@114"
  | "generate@117" | "repair@117" | "edit@117" | "edit-repair@117" | "chat@115" | "chat-repair@115"
  | "generate@118" | "repair@118" | "edit@118" | "edit-repair@118" | "chat@116" | "chat-repair@116"
  | "generate@119" | "repair@119" | "edit@119" | "edit-repair@119"
  | "generate@120" | "repair@120" | "edit@120" | "edit-repair@120"
  | "generate@121" | "repair@121" | "edit@121" | "edit-repair@121"
  | "generate@122" | "repair@122" | "edit@122" | "edit-repair@122"
  | "generate@123" | "repair@123" | "edit@123" | "edit-repair@123" | "chat@117" | "chat-repair@117"
  | "generate@124" | "repair@124" | "edit@124" | "edit-repair@124" | "chat@118" | "chat-repair@118"
  | "generate@125" | "repair@125" | "edit@125" | "edit-repair@125" | "chat@119" | "chat-repair@119"
  | "generate@126" | "repair@126" | "edit@126" | "edit-repair@126" | "chat@120" | "chat-repair@120"
  | "generate@127" | "repair@127" | "edit@127" | "edit-repair@127" | "chat@121" | "chat-repair@121"
  | "generate@128" | "repair@128" | "edit@128" | "edit-repair@128" | "chat@122" | "chat-repair@122"
  | "generate@129" | "repair@129" | "edit@129" | "edit-repair@129" | "chat@123" | "chat-repair@123"
  | "generate@130" | "repair@130" | "edit@130" | "edit-repair@130" | "chat@124" | "chat-repair@124"
  | "chat@125" | "chat-repair@125"
  | "chat@126" | "chat-repair@126"
  | "chat@127" | "chat-repair@127"
  | "chat@128" | "chat-repair@128"
  | "chat@129" | "chat-repair@129"
  | "chat@130" | "chat-repair@130"
  | "chat@131" | "chat-repair@131"
  | "chat@132" | "chat-repair@132"
  | "generate@131" | "repair@131" | "edit@131" | "edit-repair@131"
  | "generate@132" | "repair@132" | "edit@132" | "edit-repair@132"
  | "generate@133" | "repair@133" | "edit@133" | "edit-repair@133"
  | "generate@134" | "repair@134" | "edit@134" | "edit-repair@134"
  | "generate@135" | "repair@135" | "edit@135" | "edit-repair@135"
  | "generate@136" | "repair@136" | "edit@136" | "edit-repair@136"
  | "generate@137" | "repair@137" | "edit@137" | "edit-repair@137"
  | "generate@138" | "repair@138" | "edit@138" | "edit-repair@138"
  | "chat@133" | "chat-repair@133"
  | "chat@134" | "chat-repair@134"
  | "chat@135" | "chat-repair@135"
  | "chat@136" | "chat-repair@136"
  | "chat@137" | "chat-repair@137"
  | "chat@138" | "chat-repair@138"
  | "chat@139" | "chat-repair@139"
  | "chat@140" | "chat-repair@140"
  | "generate@139" | "repair@139" | "edit@139" | "edit-repair@139"
  | "generate@140" | "repair@140" | "edit@140" | "edit-repair@140"
  | "generate@141" | "repair@141" | "edit@141" | "edit-repair@141"
  | "generate@142" | "repair@142" | "edit@142" | "edit-repair@142"
  | "generate@143" | "repair@143" | "edit@143" | "edit-repair@143"
  | "generate@144" | "repair@144" | "edit@144" | "edit-repair@144"
  | "generate@145" | "repair@145" | "edit@145" | "edit-repair@145"
  | "generate@146" | "repair@146" | "edit@146" | "edit-repair@146"
  | "chat@141" | "chat-repair@141"
  | "chat@142" | "chat-repair@142"
  | "chat@143" | "chat-repair@143"
  | "chat@144" | "chat-repair@144"
  | "chat@145" | "chat-repair@145"
  | "chat@146" | "chat-repair@146"
  | "chat@147" | "chat-repair@147"
  | "chat@148" | "chat-repair@148"
  | "generate@147" | "repair@147" | "edit@147" | "edit-repair@147"
  | "generate@148" | "repair@148" | "edit@148" | "edit-repair@148"
  | "generate@149" | "repair@149" | "edit@149" | "edit-repair@149"
  | "generate@150" | "repair@150" | "edit@150" | "edit-repair@150"
  | "generate@151" | "repair@151" | "edit@151" | "edit-repair@151"
  | "generate@152" | "repair@152" | "edit@152" | "edit-repair@152"
  | "generate@153" | "repair@153" | "edit@153" | "edit-repair@153"
  | "generate@154" | "repair@154" | "edit@154" | "edit-repair@154"
  | "chat@149" | "chat-repair@149"
  | "chat@150" | "chat-repair@150"
  | "chat@151" | "chat-repair@151"
  | "chat@152" | "chat-repair@152"
  | "chat@153" | "chat-repair@153"
  | "chat@154" | "chat-repair@154"
  | "chat@155" | "chat-repair@155"
  | "chat@156" | "chat-repair@156"
  | "generate@155" | "repair@155" | "edit@155" | "edit-repair@155"
  | "generate@156" | "repair@156" | "edit@156" | "edit-repair@156"
  | "generate@157" | "repair@157" | "edit@157" | "edit-repair@157"
  | "generate@158" | "repair@158" | "edit@158" | "edit-repair@158"
  | "generate@159" | "repair@159" | "edit@159" | "edit-repair@159"
  | "generate@160" | "repair@160" | "edit@160" | "edit-repair@160"
  | "generate@161" | "repair@161" | "edit@161" | "edit-repair@161"
  | "generate@162" | "repair@162" | "edit@162" | "edit-repair@162"
  | "chat@157" | "chat-repair@157"
  | "chat@158" | "chat-repair@158"
  | "chat@159" | "chat-repair@159"
  | "chat@160" | "chat-repair@160"
  | "chat@161" | "chat-repair@161"
  | "chat@162" | "chat-repair@162"
  | "chat@163" | "chat-repair@163"
  | "chat@164" | "chat-repair@164"
  | "generate@163" | "repair@163" | "edit@163" | "edit-repair@163"
  | "generate@164" | "repair@164" | "edit@164" | "edit-repair@164"
  | "generate@165" | "repair@165" | "edit@165" | "edit-repair@165"
  | "generate@166" | "repair@166" | "edit@166" | "edit-repair@166"
  | "generate@167" | "repair@167" | "edit@167" | "edit-repair@167"
  | "generate@168" | "repair@168" | "edit@168" | "edit-repair@168"
  | "generate@169" | "repair@169" | "edit@169" | "edit-repair@169"
  | "generate@170" | "repair@170" | "edit@170" | "edit-repair@170"
  | "chat@165" | "chat-repair@165"
  | "chat@166" | "chat-repair@166"
  | "chat@167" | "chat-repair@167"
  | "chat@168" | "chat-repair@168"
  | "chat@169" | "chat-repair@169"
  | "chat@170" | "chat-repair@170"
  | "chat@171" | "chat-repair@171"
  | "chat@172" | "chat-repair@172"
  | "generate@171" | "repair@171" | "edit@171" | "edit-repair@171"
  | "generate@172" | "repair@172" | "edit@172" | "edit-repair@172"
  | "generate@173" | "repair@173" | "edit@173" | "edit-repair@173"
  | "generate@174" | "repair@174" | "edit@174" | "edit-repair@174"
  | "generate@175" | "repair@175" | "edit@175" | "edit-repair@175"
  | "generate@176" | "repair@176" | "edit@176" | "edit-repair@176"
  | "generate@177" | "repair@177" | "edit@177" | "edit-repair@177"
  | "generate@178" | "repair@178" | "edit@178" | "edit-repair@178"
  | "chat@173" | "chat-repair@173"
  | "chat@174" | "chat-repair@174"
  | "chat@175" | "chat-repair@175"
  | "chat@176" | "chat-repair@176"
  | "chat@177" | "chat-repair@177"
  | "chat@178" | "chat-repair@178"
  | "chat@179" | "chat-repair@179"
  | "chat@180" | "chat-repair@180"
  | "generate@179" | "repair@179" | "edit@179" | "edit-repair@179"
  | "generate@180" | "repair@180" | "edit@180" | "edit-repair@180"
  | "generate@181" | "repair@181" | "edit@181" | "edit-repair@181"
  | "generate@182" | "repair@182" | "edit@182" | "edit-repair@182"
  | "generate@183" | "repair@183" | "edit@183" | "edit-repair@183"
  | "generate@184" | "repair@184" | "edit@184" | "edit-repair@184"
  | "generate@185" | "repair@185" | "edit@185" | "edit-repair@185"
  | "generate@186" | "repair@186" | "edit@186" | "edit-repair@186"
  | "chat@181" | "chat-repair@181"
  | "chat@182" | "chat-repair@182"
  | "chat@183" | "chat-repair@183"
  | "chat@184" | "chat-repair@184"
  | "chat@185" | "chat-repair@185"
  | "chat@186" | "chat-repair@186"
  | "chat@187" | "chat-repair@187"
  | "chat@188" | "chat-repair@188"
  | "generate@187" | "repair@187" | "edit@187" | "edit-repair@187"
  | "generate@188" | "repair@188" | "edit@188" | "edit-repair@188"
  | "generate@189" | "repair@189" | "edit@189" | "edit-repair@189"
  | "generate@190" | "repair@190" | "edit@190" | "edit-repair@190"
  | "generate@191" | "repair@191" | "edit@191" | "edit-repair@191"
  | "generate@192" | "repair@192" | "edit@192" | "edit-repair@192"
  | "generate@193" | "repair@193" | "edit@193" | "edit-repair@193"
  | "generate@194" | "repair@194" | "edit@194" | "edit-repair@194"
  | "chat@189" | "chat-repair@189"
  | "chat@190" | "chat-repair@190"
  | "chat@191" | "chat-repair@191"
  | "chat@192" | "chat-repair@192"
  | "chat@193" | "chat-repair@193"
  | "chat@194" | "chat-repair@194"
  | "chat@195" | "chat-repair@195"
  | "chat@196" | "chat-repair@196"
  | "generate@195" | "repair@195" | "edit@195" | "edit-repair@195"
  | "generate@196" | "repair@196" | "edit@196" | "edit-repair@196"
  | "generate@197" | "repair@197" | "edit@197" | "edit-repair@197"
  | "generate@198" | "repair@198" | "edit@198" | "edit-repair@198"
  | "generate@199" | "repair@199" | "edit@199" | "edit-repair@199"
  | "generate@200" | "repair@200" | "edit@200" | "edit-repair@200"
  | "generate@201" | "repair@201" | "edit@201" | "edit-repair@201"
  | "generate@202" | "repair@202" | "edit@202" | "edit-repair@202"
  | "chat@197" | "chat-repair@197"
  | "chat@198" | "chat-repair@198"
  | "chat@199" | "chat-repair@199"
  | "chat@200" | "chat-repair@200"
  | "chat@201" | "chat-repair@201"
  | "chat@202" | "chat-repair@202"
  | "chat@203" | "chat-repair@203"
  | "chat@204" | "chat-repair@204"
  | "select@1" | "select@2" | "select@3"
  | "generate@203" | "repair@203" | "edit@203" | "edit-repair@203"
  | "generate@204" | "repair@204" | "edit@204" | "edit-repair@204"
  | "generate@205" | "repair@205" | "edit@205" | "edit-repair@205" | "chat@205" | "chat-repair@205"
  | "generate@206" | "repair@206" | "edit@206" | "edit-repair@206" | "chat@206" | "chat-repair@206"
  | "generate@207" | "repair@207" | "edit@207" | "edit-repair@207" | "chat@207" | "chat-repair@207"
  | "generate@208" | "repair@208" | "edit@208" | "edit-repair@208" | "chat@208" | "chat-repair@208"
  | "generate@209" | "repair@209" | "edit@209" | "edit-repair@209" | "chat@209" | "chat-repair@209"
  | "generate@210" | "repair@210" | "edit@210" | "edit-repair@210" | "chat@210" | "chat-repair@210"
  | "chat@211" | "chat-repair@211"
  | "chat@212" | "chat-repair@212"
  | "synonyms@1"
  | "generate@211" | "repair@211" | "edit@211" | "edit-repair@211" | "chat@213" | "chat-repair@213"
  | "generate@212" | "repair@212" | "edit@212" | "edit-repair@212" | "chat@214" | "chat-repair@214"
  | "generate@213" | "repair@213" | "edit@213" | "edit-repair@213" | "chat@215" | "chat-repair@215"
  | "generate@214" | "repair@214" | "edit@214" | "edit-repair@214" | "chat@216" | "chat-repair@216"
  | "generate@215" | "repair@215" | "edit@215" | "edit-repair@215" | "chat@217" | "chat-repair@217"
  | "generate@216" | "repair@216" | "edit@216" | "edit-repair@216" | "chat@218" | "chat-repair@218"
  | "generate@217" | "repair@217" | "edit@217" | "edit-repair@217" | "chat@219" | "chat-repair@219"
  | "generate@218" | "repair@218" | "edit@218" | "edit-repair@218" | "chat@220" | "chat-repair@220"
  | "chat@221" | "chat-repair@221"
  | "chat@222" | "chat-repair@222"
  | "chat@223" | "chat-repair@223"
  | "chat@224" | "chat-repair@224";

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
  promptId: "select@1" | "select@2" | "select@3";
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

/** `status`: the HTTP status (an integer) of a `provider_http_error`; absent for every other code. */
export type FailureError = { code: string; message: string; issues?: ValidationIssue[]; status?: number; providerCode?: string };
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
