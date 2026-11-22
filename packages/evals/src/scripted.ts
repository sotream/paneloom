import { readFileSync } from "node:fs";
import { createScriptedProvider, type ScriptedProvider } from "@paneloom/model";
import type { EvalCase } from "./cases.js";

/** A scripted provider that answers with the stored answer of a case, as a good model would. */
export function scriptedProviderForCase(c: EvalCase): ScriptedProvider {
  const file = JSON.parse(readFileSync(new URL(`../scripted/${c.id}.json`, import.meta.url), "utf8")) as { responses: (string | { selectionTimeout: true })[] };
  // `{"selectionTimeout": true}` is a selection call that never answers: it waits until the call's own time limit aborts it
  const responses = file.responses.map((r) => (typeof r === "string" ? r : () => new Promise<string>(() => undefined)));
  return createScriptedProvider({ responses, onExhausted: "error" });
}
