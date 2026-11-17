# Threat model

What Paneloom protects, where the trust boundaries are, and which control and test stands behind each
threat. A test (`packages/backend/test/docs.test.ts`) fails if a path named under "Evidence" does not
exist, so the table cannot point at files that were deleted. A control is only as good as its test:
read the cited file before relying on it. Gaps are listed at the end, honestly.

## Assets

| Asset | Why it matters |
| --- | --- |
| Source credentials (connection URLs) | They open the person's own databases. Stored encrypted, never returned. |
| Source data (rows, sample values) | The reason the product exists; leaves the machine only by the person's choice. |
| The access token (`AUTH_TOKEN`) | The only credential for the API in this version. |
| `SECRET_KEY` | Decrypts the stored source credentials. |
| Stored dashboards and the audit log | Dashboard descriptions are not secret, and neither is the request that made them: it is kept with each version and is part of "Copy for AI" for every role, a viewer included (the Ask AI panel says so under its message box). The audit log holds request text and executed SQL, never sample values, rows or model output. |

## Trust boundaries

1. Browser to service: everything from the browser is untrusted input; the service answers only to a valid bearer token.
2. Service to the model host: the model is untrusted. Its output is data until the validator accepts it. What goes to it is limited to the schema, the request text, the distinct values of category columns (on by default, narrow rules, an admin switch) and, only on opt-in, sample values.
3. Service to a data source: a source is read through a read-only role and compiled queries only.
4. Service to the internal store (PostgreSQL): trusted, holds configuration, encrypted credentials, dashboards and the audit log.
5. The CSV sandbox: a separate database with a writer role used only by the loader and a reader role used for queries.

## Threats

| Threat | Control | Evidence |
| --- | --- | --- |
| Hostile or invalid model output | The answer is parsed as JSON only (prose around it is rejected), validated against the catalog schema and layout rules, never evaluated or rendered as markup; invalid widgets are dropped one by one (`partial`), at most one repair call. | `packages/catalog/test/validation.test.ts`, `packages/model/test/parse.test.ts`, `packages/model/test/generate.test.ts` |
| Prompt injection through data, schema or the request | Everything from the database, the user or an earlier answer goes into fenced data blocks as JSON with `<`, `>` and `&` escaped; the system message does not depend on data and says the blocks are data. The model cannot call tools or run anything; the worst case is a wrong dashboard that the validator still has to accept. | `packages/model/test/prompt.test.ts`, `openspec/changes/archive/2026-10-27-add-model-layer/specs/prompt-builder/spec.md` |
| A write through a data source | A source is reached with a read-only role (the person supplies it); the adapter accepts only a compiled `QuerySpec`, never SQL text; the conformance suite tries forged compiled queries and write forms and requires `read_only_violation`. There is no write path in the code. | `packages/data/test/readonly.integration.test.ts`, `packages/data/test/inline-mutant.integration.test.ts`, `packages/data/test/conformance.test.ts` |
| SQL injection through widget queries | Identifiers are checked against the introspected schema, values are parameters only (`$1`, `$2`, ...), an injection corpus runs in the conformance suite. | `packages/data/test/compile.test.ts`, `packages/data/test/conformance.integration.test.ts` |
| Exposure of source credentials (storage, logs, DOM, errors) | AES-256-GCM with the row id as associated data, key from `SECRET_KEY`; the URL is never returned by any route; logs carry the path without its query and no credential; the UI shows fixed sentences, never raw server text, and clears the URL field after a submit. | `packages/backend/test/crypto.test.ts`, `packages/backend/test/api.integration.test.ts`, `packages/frontend/test/sources.test.tsx` |
| Cross-site scripting through widget text | Widget text and data are rendered as text by React, never as HTML; the page is served with a strict CSP (`default-src 'none'`, `script-src 'self'`, no inline script or style) and `nosniff`. | `packages/frontend/test/canvas.test.tsx`, `packages/backend/test/static.test.ts`, `openspec/changes/archive/2026-10-28-add-app-frontend/specs/static-serving/spec.md` |
| Server-side request forgery through the model host | Only an Ollama host that is loopback, `localhost` or a single-label name counts as local; anything else is remote and refused unless `MODEL_ALLOW_REMOTE=true`; redirects are not followed; the host cannot carry credentials, a query or a fragment. A source URL is a separate case: see "Not covered". | `packages/model/test/ollama.test.ts`, `packages/model/test/config.test.ts` |
| A hostile CSV | The file goes into a sandbox database, never the internal store (the loader refuses it); formulas are not run; upload size, rows, columns, cells (rows times columns) and cell size are capped, checked while the file is read, and the file is parsed without holding its rows (memory about the file size, the event loop keeps turning), one upload at a time per replica; only `text/csv` is accepted; queries use the reader role. | `packages/data/test/csv.test.ts`, `packages/data/test/csv-bounds.test.ts`, `packages/data/test/csv.integration.test.ts`, `packages/backend/test/csv-bounds.integration.test.ts`, `packages/backend/test/api.integration.test.ts` |
| Guessing or timing attacks on the access token | The token has 16 to 256 characters and is compared in constant time; a missing or wrong token is a `401` before any route logic; after 10 failures a minute from one address (an IPv6 address counted by its /64) a wrong credential from it gets `429` until the window moves (`RATE_LIMIT_AUTH_FAILURES`, `TRUST_PROXY` behind a proxy); a valid credential always passes, so the limit cannot lock out a real user. With a token of 16 or more characters guessing is not a realistic attack either way. | `packages/backend/test/crypto.test.ts`, `packages/backend/test/limits.test.ts`, `packages/backend/test/api.integration.test.ts` |
| A person or script doing more than its role allows, or forging a session | Every route and method has a minimum role in one table that a test keeps complete, and a pair with no entry needs admin; the check runs before the body is read. An account with no role (`none`, the default for a person in no mapped group) is refused everywhere. Sample values need editor or admin and the "send samples" setting. Sessions are sealed with AES-256-GCM, cookie requests that change state need a CSRF value and the right `Origin`, ID tokens and bearer JWTs are checked for signature (RS256, ES256, PS256 only), issuer, audience, expiry and nonce; API tokens are stored only as a hash. | `packages/backend/test/roles.test.ts`, `packages/backend/test/auth.test.ts`, `packages/backend/test/access.integration.test.ts` |
| Use of a remote model without consent | The default is a local model; a remote provider is refused by the model layer and the settings screen shows where data goes, with an alert when a remote model is configured without permission. | `packages/model/test/generate.test.ts`, `packages/frontend/test/settings.test.tsx` |
| Denial through large results or slow queries | Per-query timeout (`QUERY_TIMEOUT`), row cap (`QUERY_MAX_ROWS`), JSON bodies at most 1 MiB, an abortable run, the UI runs at most 4 widgets at a time and the server caps widget runs per actor (4) and per source (8) over one bounded pool of sessions per source, a request limit per actor and a stricter one for model calls, and optional budgets for source queries and model tokens shared by all replicas. | `packages/data/test/runner.test.ts`, `packages/backend/test/limits.test.ts`, `packages/backend/test/budgets.integration.test.ts`, `packages/backend/test/api.integration.test.ts`, `packages/frontend/test/canvas.test.tsx` |
| DNS rebinding against a local or published instance, and default or placeholder credentials | The `Host` header must be the host of `PUBLIC_URL` or a loopback name, otherwise `421` (before authentication; the probes are exempt); no default token or key anywhere: the service refuses placeholder and weak `AUTH_TOKEN` and `SECRET_KEY` at startup and the Compose quick start requires both (`${VAR:?}`). | `packages/backend/test/app.test.ts`, `packages/backend/test/config.test.ts`, `packages/backend/test/repo.test.ts`, `scripts/smoke-compose.sh` |
| Supply chain | Exact dependency versions, a release-age policy for new versions, `pnpm audit` in CI, an image pinned by digest and scanned by Trivy, no third-party CI actions, Dependabot. | `packages/backend/test/repo.test.ts`, `.github/workflows/ci.yaml`, `.github/dependabot.yml` |

## Not covered

These are known gaps, not decisions to ignore them. They are tracked in `docs/release-checklist.md`.

- `token` mode has no roles: whoever has the shared token can connect sources, change settings and see every dashboard. Use `oidc` mode for people and API tokens for machines. Even then roles are global and everyone who can sign in sees every dashboard; a session cannot be ended on the server before it expires.
- There are no per-user limits beyond the actor: the request rate limit is counted per replica (budgets are shared by replicas), and in `token` mode every request is the one shared token. A proxy limit is the exact tool for a network you do not control.
- A source URL is not restricted: the service connects to any PostgreSQL host it can reach with the details the signed-in person gives, so a person with the token can use it to probe the network the service runs in. Run the service in a network that limits what it can reach.
- The token lives in the browser tab's `sessionStorage`, so a script that runs in the page could read it. The CSP and text-only rendering are what prevent such a script.
- Sample values and request text go to the model when a remote model is allowed; the person decides, the service does not redact them further than the hidden-columns setting. A hidden column (the setting and the default pattern) is not in the prompt at all, is an unknown column for the validator and is refused by the compiler (`column_hidden`), so a planted instruction cannot make the model add a widget over it (audit M2; tests: `packages/model/test/hidden-columns.test.ts`, `packages/backend/test/hidden-columns.integration.test.ts`).
- The audit log records request text and SQL; anyone who can read the internal store can read it.
