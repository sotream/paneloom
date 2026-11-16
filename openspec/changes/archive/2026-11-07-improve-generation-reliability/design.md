## Decisions

- **Retry unit.** A whole generation call (the `generate@1` prompt plus its one repair), not a single repair. The attempt with the most valid widgets wins; a tie goes to the earlier attempt. Stop at the first attempt whose widgets all validate.
- **Limit.** `GENERATE_ATTEMPTS`, 1 to 5, default 2 (one try and one retry). The wall time of one request is then up to `GENERATE_ATTEMPTS` times the model timeout times two calls; the request deadline of the backend stays the upper bound.
- **No retry for** provider errors, a cancelled call, a clarification, and a result whose widgets all validate. A result with no widget and a parse error is retried.
- **Accounting.** Every attempt is a model call: it counts against the token budget, is subject to the spacing of the provider, and appears in the trace (the request rate limit counts requests, not attempts) with its own `attempts` entries (the existing trace already lists attempts).
- **Measurement.** `--repeat` runs each case n times in sequence (default 1). A case passes a run by the existing checks. The report keeps today's fields and adds, per case, `runs`, `passedRuns` and `issueCodes` (a count by code), and in the summary the pass rate over all runs. The spacing setting of the provider applies, so a free tier is not exceeded.
- **Prompt rule.** A later prompt change is accepted only if, on the same suite and the same `--repeat` (at least 5), the pass rate does not fall for any case and rises overall, the diff contains no table or column name, number or wording taken from the dataset that showed the problem, and the version becomes `generate@2`. An example in the prompt must come from a domain that no eval case uses.

## Open questions

- Whether a partial result (some widgets valid) should stop the retries after the first try to save tokens. The decision here is to keep trying up to the limit; a measurement can show whether that pays.
