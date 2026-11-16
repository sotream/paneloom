## Why

With a hosted model (`gemini-3.5-flash-lite`) the same request gave a failed dashboard, a dashboard with one valid widget out of five, and a plausible one, on three runs in a row. The prompt already states the catalog rules (for example "dimensions 1 to 1"), and the model still breaks them sometimes. Two things are missing: a way to measure how often generation works on a given model, and a bounded retry for the unlucky runs.

Changing the prompt on the strength of one demo dataset would be tuning to that dataset. This change therefore measures first, with the existing eval cases (two unrelated domains), and sets the rule for any later prompt change instead of making one now.

## What Changes

- **Measure**: the eval command takes `--provider openai-compatible` (the configuration of `MODEL_PROVIDER` and `OPENAI_COMPAT_*`) and `--repeat <n>`; the report shows, per case, how many runs passed and which issue codes failed them, and the totals. A run against a real model is never part of CI (it needs a key and costs tokens).
- **Retry**: generation tries again, up to a limit, when the result still has a widget that does not validate, and returns the attempt with the most valid widgets. Provider failures (timeout, refused key, unreachable) are not retried, and neither is a clarification.
- **Prompt**: no change to the text of `generate@1` here. The change records the rule for a later one: it must come from a measured baseline, contain no wording or example from the dataset it was found with, and not lower the pass rate of any case.

## Capabilities

### New Capabilities

- `eval-measurement`
- `generation-retries`

## Impact

- `packages/evals` (CLI, runner, report), `packages/model` (generate flow, configuration), `packages/backend` (configuration pass-through), `docs/model.md`, `docs/configuration.md`, `deploy/compose.yaml`, tests, `CHANGELOG.md`.
- Each retry costs another model call: a request can take `GENERATE_ATTEMPTS` times as long and use that many times the tokens. The token budget counts every call and the provider's spacing applies to every call; the request rate limit counts the request.

## Out of scope

- Editing the prompt text (a follow-up, gated by the measurement rule above).
- Retrying a widget edit.
- Choosing another model.
