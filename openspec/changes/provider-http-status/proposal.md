## Why

On 23 November a Groq eval ended with 31 of 32 runs as `provider_http_error`. The report could not say whether that was the daily quota (429), a bad key (401) or a server fault (5xx). The cause was found by hand, and the "before" run of `join-depth-and-names` had to be declared invalid on a guess.

## What the code does today (read from `main` at 03d56324)

- All three providers (`openai-compat.ts`, `ollama.ts`, `anthropic.ts`) already throw `ModelError("provider_http_error", ..., { status })`. The status is in `ModelError.details`. No spec says so, and no test pins it.
- The flow (`flow.ts`, three places: the generate and chat attempt, the selection call) copies only `code` and `message` into the failed result. `FailureError` is `{ code, message, issues? }`, so the status is lost there.
- The eval runner takes `error` from the result and counts `errorCodes` by code. `## Error codes in errored runs` shows `| Code | Count |`.
- `POST /api/v1/generate` and the chat route return the failed result's `error`; the UI shows only the message. Nothing in the UI reads a status.

## What Changes

- **The status is spec'd at the provider** (`model-provider`, ADDED): every `provider_http_error` carries `details.status`, the integer HTTP status. Nothing else of the response (body, headers, URL) is kept.
- **The failed result carries it** (`dashboard-generation`, ADDED): `error.status` is set when and only when the code is `provider_http_error`. `FailureError` gains the optional `status: number`.
- **The eval report groups by code and status** (`eval-harness`, ADDED, extending "A provider failure is an error" and "The report shows errored runs"):
  - an errored run's `error` gains `status`;
  - `errorCodes` keys are `provider_http_error 429` (code, a space, the status) for that code, and the plain code for every other;
  - the table shows the key as is, and an error line in `## Failures` reads ``error provider_http_error 429: <message>``.
- The message text stays as today ("The model server refused the key." for 401 and 403, otherwise "The model server answered with an error status."). The number sits beside it.

## Not in scope

- `Retry-After`: it is a header and needs a new parse and a bound; not trivial. Left out.
- A retry or back-off on 429. Unchanged: a provider error ends the call.
- A UI change. The UI keeps showing the message.

## Open questions for the owner

1. **Should 429 become its own code, `provider_rate_limited`?** Options: (a) keep `provider_http_error` plus status; (b) new code. Recommendation: (a). The new code changes `modelErrorCodes` (12 to 13), the API contract and every consumer, and the status already answers the question. Revisit if the app needs to treat quota differently (message, retry).
2. **Is `error.status` in the generate and chat API answer acceptable?** It is a number only, but it is a new field in a public answer. Recommendation: yes, additive, and the UI can say "quota" later.

## Impact

- Code: `packages/model/src/types.ts` (`FailureError`), `flow.ts`, `packages/evals/src/runner.ts`, `report.ts`. Docs: `docs/model.md`, `CHANGELOG.md`.
- No prompt change, no case change, no billed run. Verification is scripted.
- Old committed reports stay readable: the new fields are optional and old keys are plain codes.
