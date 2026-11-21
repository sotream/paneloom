import type { ModelProvider } from "./types.js";

export type EgressDescription = {
  provider: string;
  location: "local" | "remote";
  target: string;
  categories: { schema: true; request: true; samples: boolean; categoryValues: boolean; qualitySignals: boolean };
};

/** What a call sends and where. Does not call the provider. */
export function describeEgress(provider: ModelProvider, options: { includeSamples?: boolean; categoryValues?: boolean; qualitySignals?: boolean } = {}): EgressDescription {
  return {
    provider: provider.id,
    location: provider.egress.location,
    target: provider.egress.target,
    categories: { schema: true, request: true, samples: options.includeSamples === true, categoryValues: options.categoryValues === true, qualitySignals: options.qualitySignals === true },
  };
}
