const PROVIDERS: Record<string, string> = { anthropic: "Anthropic", openai: "OpenAI", ollama: "Ollama" };

/** "Claude Sonnet 5.5 · Anthropic" from what the server reports (`anthropic`, `claude-sonnet-5-5`). An id that is not a Claude version stays as the server gives it. */
export function modelLabel(provider: string, model: string): string {
  const claude = /^claude-([a-z]+)-(\d+)-(\d+)$/.exec(model);
  const name = claude ? `Claude ${claude[1]!.charAt(0).toUpperCase()}${claude[1]!.slice(1)} ${claude[2]}.${claude[3]}` : model;
  return `${name} · ${PROVIDERS[provider] ?? provider.charAt(0).toUpperCase() + provider.slice(1)}`;
}
