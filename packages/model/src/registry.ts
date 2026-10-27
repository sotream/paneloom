import { ModelError } from "./errors.js";
import { createOllamaProvider } from "./ollama.js";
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
  return registry;
}
