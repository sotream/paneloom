## Context

The status already exists in `ModelError.details`; the loss is in `flow.ts`, which builds `{ code, message }`. So the change is small: pass one number through, and change the report key.

## Decisions

- **Field, not message.** `error.status` is a number, not text in the message: tests and the report can group by it, and no response text is needed. The provider code keeps its fixed messages.
- **Only for `provider_http_error`.** Other codes have no status; the field is absent, not `null`. `provider_unreachable` and the rest are unchanged.
- **Report key is `code status`.** One map `errorCodes` stays; no second map. Cost: a consumer that reads keys as codes sees `provider_http_error 429`. Only `report.ts` reads them today, and `compare` does not use `errorCodes`.
- **Safe by construction.** The status is read from the response status line (an integer 100 to 599). The provider never copies a body, header or URL into it; a test with a body and a key in the response checks the serialized error.
- **No new code for 429** (owner decision, 2026-11-24): `modelErrorCodes` stays at 12 and the status answers the question.
- **API (owner decision):** `error.status` is added to the generate and chat answers; additive, number only.
