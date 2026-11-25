import { ModelError } from "./errors.js";
import { createAnthropicProvider } from "./anthropic.js";
import { createOllamaProvider } from "./ollama.js";
import { createOpenAiCompatProvider } from "./openai-compat.js";
import type { ModelConfig } from "./config.js";
import { isValidProvider } from "./provider-check.js";
import type { ModelProvider } from "./types.js";

type Factory = (config: unknown) => ModelProvider;
export type ProviderRegistry = {
  register(id: string, factory: Factory): void;
  create(id: string, config: unknown): ModelProvider;
  ids(): string[];
};

export function createProviderRegistry(): ProviderRegistry {
  const factories = new Map<string, Factory>();
  const registry: ProviderRegistry = {
    register(id, factory) {
      if (typeof id !== "string" || !/^[a-z][a-z0-9_-]{0,31}$/.test(id)) throw new ModelError("invalid_config", "The provider id is not valid.");
      if (typeof factory !== "function") throw new ModelError("invalid_config", "The provider factory must be a function.");
      if (factories.has(id)) throw new ModelError("invalid_config", `The provider ${id} is already registered.`);
      factories.set(id, factory);
    },
    create(id, config) {
      const factory = factories.get(id);
      if (!factory) throw new ModelError("invalid_config", `No provider is registered as ${id}.`);
      const provider = factory(config);
      if (!isValidProvider(provider)) throw new ModelError("invalid_config", `The factory of ${id} did not return a valid provider.`);
      return provider;
    },
    ids: () => [...factories.keys()],
  };
  registry.register("ollama", (config) => createOllamaProvider(config as never));
  registry.register("openai-compatible", (config) => createOpenAiCompatProvider(config as never));
  registry.register("anthropic", (config) => createAnthropicProvider(config as never));
  return registry;
}

/** The provider chosen by a loaded configuration. */
export function createProviderFromConfig(config: ModelConfig): ModelProvider {
  if (config.provider === "anthropic") {
    const c = config.anthropic;
    if (c === undefined) throw new ModelError("invalid_config", "The anthropic settings are missing.");
    return createAnthropicProvider({ model: c.model, apiKey: c.apiKey, effort: c.effort, maxTokens: c.maxTokens, timeoutMs: c.timeoutMs, minIntervalMs: c.minIntervalMs });
  }
  if (config.provider === "openai-compatible") {
    const c = config.openaiCompat;
    if (c === undefined) throw new ModelError("invalid_config", "The openai-compatible settings are missing.");
    return createOpenAiCompatProvider({ baseUrl: c.baseUrl, model: c.model, timeoutMs: c.timeoutMs, minIntervalMs: c.minIntervalMs, ...(c.apiKey ? { apiKey: c.apiKey } : {}), ...(c.maxTokens !== undefined ? { maxTokens: c.maxTokens } : {}) });
  }
  const o = config.ollama;
  return createOllamaProvider({ host: o.host, model: o.model, timeoutMs: o.timeoutMs, numCtx: o.numCtx, ...(o.apiKey ? { apiKey: o.apiKey } : {}) });
}
