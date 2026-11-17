import { expect, it } from "vitest";
import { modelLabel } from "../src/model-name.js";

it.each([
  ["anthropic", "claude-sonnet-5-5", "Claude Sonnet 5.5 · Anthropic"],
  ["anthropic", "claude-opus-4-1", "Claude Opus 4.1 · Anthropic"],
  ["ollama", "llama3.1:8b", "llama3.1:8b · Ollama"],
  ["acme", "m-1", "m-1 · Acme"],
])("%s %s -> %s", (provider, model, label) => {
  expect(modelLabel(provider, model)).toBe(label);
});
