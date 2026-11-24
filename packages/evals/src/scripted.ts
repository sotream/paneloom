import { readFileSync } from "node:fs";
import { createScriptedProvider, type ScriptedProvider } from "@paneloom/model";
import type { EvalCase } from "./cases.js";

/** The responses of a scripted answer: the text of each call, or `{ selectionTimeout: true }` for a selection call that never answers. */
export type ScriptedResponses = (string | { selectionTimeout: true })[];

/** A scripted provider that answers with the given responses, as a good model would. */
export function scriptedProviderFromResponses(responses: ScriptedResponses): ScriptedProvider {
  // `{"selectionTimeout": true}` is a selection call that never answers: it waits until the call's own time limit aborts it
  return createScriptedProvider({ responses: responses.map((r) => (typeof r === "string" ? r : () => new Promise<string>(() => undefined))), onExhausted: "error" });
}

/** A scripted provider that answers with the stored answer of a case, as a good model would. */
export function scriptedProviderForCase(c: EvalCase): ScriptedProvider {
  const file = JSON.parse(readFileSync(new URL(`../scripted/${c.id}.json`, import.meta.url), "utf8")) as { responses: ScriptedResponses };
  return scriptedProviderFromResponses(file.responses);
}
