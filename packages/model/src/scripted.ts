import { ModelError } from "./errors.js";
import type { CallOptions, ChatRequest, ChatResponse, ModelProvider, StreamEvent } from "./types.js";

type Entry =
  | string
  | ChatResponse
  | ModelError
  | ((request: ChatRequest, options: CallOptions) => string | ChatResponse | Promise<string | ChatResponse>);
export type ScriptedOptions = { id?: string; model?: string; responses: Entry[]; onExhausted?: "error" | "repeat-last" };
export type ScriptedProvider = ModelProvider & { readonly calls: ChatRequest[] };

/** A deterministic provider for tests and CI: answers from a script, records the requests. */
export function createScriptedProvider(options: ScriptedOptions): ScriptedProvider {
  if (typeof options !== "object" || options === null || !Array.isArray(options.responses))
    throw new ModelError("invalid_config", "The scripted provider needs a responses array.");
  const model = options.model ?? "scripted-model";
  const calls: ChatRequest[] = [];
  let used = 0;

  const abortError = () => new ModelError("provider_cancelled", "The call was cancelled.");
  const asResponse = (v: string | ChatResponse): ChatResponse => (typeof v === "string" ? { text: v, model, finishReason: "stop" } : v);

  async function next(request: ChatRequest, call: CallOptions): Promise<ChatResponse> {
    if (call.signal?.aborted) throw abortError();
    calls.push(structuredClone(request));
    let entry: Entry | undefined = options.responses[used];
    if (entry === undefined) {
      if (options.onExhausted === "repeat-last" && options.responses.length > 0) entry = options.responses[options.responses.length - 1];
      else throw new ModelError("provider_bad_response", "The script has no more responses.");
    } else used++;
    if (entry instanceof ModelError) throw entry;
    if (typeof entry === "function") {
      const pending = Promise.resolve(entry(request, call));
      if (!call.signal) return asResponse(await pending);
      const signal = call.signal;
      return asResponse(
        await new Promise<string | ChatResponse>((resolve, reject) => {
          const onAbort = () => reject(abortError());
          if (signal.aborted) return onAbort();
          signal.addEventListener("abort", onAbort, { once: true });
          pending.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
        }),
      );
    }
    return asResponse(entry as string | ChatResponse);
  }

  return {
    id: options.id ?? "scripted",
    capabilities: { streaming: true, jsonMode: true },
    egress: { location: "local", target: "scripted" },
    calls,
    chat: (request, call = {}) => next(request, call),
    async *chatStream(request, call = {}): AsyncGenerator<StreamEvent> {
      const response = await next(request, call);
      for (let i = 0; i < response.text.length; i += 16) yield { type: "delta", text: response.text.slice(i, i + 16) };
      const done: StreamEvent = { type: "done", model: response.model, finishReason: response.finishReason };
      if (response.usage) (done as { usage?: unknown }).usage = response.usage;
      yield done;
    },
  };
}
