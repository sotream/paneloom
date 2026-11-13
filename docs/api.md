# HTTP API

Everything below `/api/v1` needs a credential, except the OpenAPI document: `Authorization: Bearer <AUTH_TOKEN>`, a bearer API token (`pnl_...`), in `oidc` mode a bearer JWT of the issuer, or the session cookie of the app (which also needs the `x-paneloom-csrf` header on `POST`, `PUT`, `PATCH` and `DELETE`). Every route has a minimum role (`viewer`, `editor`, `admin`; see `docs/security.md`); a lower role gets `403` `{"error":"forbidden"}`, a missing CSRF value `403` `{"error":"csrf"}`. Bodies are
JSON (`application/json`, at most 1 MiB); the CSV upload takes the raw file. Errors are
`{ "error": "<code>", "message"?, "issues"? }`. The machine-readable description is served at
`GET /api/v1/openapi.json`.

| Route | What it does |
| --- | --- |
| `GET /api/v1/session` | checks the credential; returns the version, `actor` (`kind`, `role`, `label`) and, for a cookie session, `csrf` |
| `GET /api/v1/tokens` | admin: lists API tokens (never the token itself) |
| `POST /api/v1/tokens` | admin: `{ name, role, expiresInDays? }` creates a token; the answer holds `token`, shown only this once |
| `DELETE /api/v1/tokens/{id}` | admin: revokes a token (`204`) |
| `GET /api/v1/sources` | lists sources |
| `POST /api/v1/sources` | registers a PostgreSQL source (`key`, `name`, `type: "postgres"`, `url`, `schema?`, `currency?`); the URL is stored encrypted and never returned |
| `POST /api/v1/sources/csv?key=&name=&currency=` | uploads a CSV (`Content-Type: text/csv`, raw body, up to 50 MiB) into the sandbox database; needs `SANDBOX_WRITER_URL` and `SANDBOX_READER_URL` |
| `GET /api/v1/sources/{id}` | one source; every source has `currency`, an ISO 4217 code (`USD`, `EUR`, `UAH`) or `null`, which formats the money values of its widgets (a widget's own `unit` wins; none keeps the plain number). A code is valid when `Intl.supportedValuesOf("currency")` knows it. |
| `PATCH /api/v1/sources/{id}` | admin: `{ currency }` (a code or `null`), the one field of a source that can change; answers the updated source and logs the change (source id, code, actor id) |
| `DELETE /api/v1/sources/{id}` | deletes a source that no dashboard uses (drops the dataset of a CSV source) |
| `GET /api/v1/sources/{id}/schema?samples=0..5` | tables and columns; samples only on request, never for redacted columns |
| `GET /api/v1/settings` | `includeSamples`, `redactColumns`, `categoryValues` (default `true`), and where the model call sends data |
| `PUT /api/v1/settings` | changes `includeSamples`, `redactColumns` (a bare column name, or `table.column`) and, when given, `categoryValues` (a boolean; left as it is when absent); remote models are enabled only by `MODEL_ALLOW_REMOTE` |
| `GET /api/v1/dashboards` | lists dashboards |
| `POST /api/v1/dashboards` | stores a validated dashboard (`sourceId`, `dashboard`) as version 1 (the row version; the document is at dashboard version 2) |
| `GET /api/v1/dashboards/{id}` | the dashboard at its current version |
| `PUT /api/v1/dashboards/{id}` | saves a new version (`baseVersion`, `dashboard`); a widget may carry `pinned` (a hand edit sets or removes pins this way, and a revert brings back the pins of that version); `409 version_conflict` when `baseVersion` is not current |
| `DELETE /api/v1/dashboards/{id}` | deletes a dashboard and its versions |
| `GET /api/v1/dashboards/{id}/versions` | version list, newest first, each with `reason`, `createdAt`, `widgetId`, `change` (what a person changed, see `PUT`) and for a generation or an AI edit the cut `request`; `?widgetId=` limits it to the versions that changed one widget and the generation that created it |
| `GET /api/v1/dashboards/{id}/versions/{version}` | one version |
| `POST /api/v1/dashboards/{id}/revert` | `{ toVersion }`: stores the old content as a new version |
| `POST /api/v1/dashboards/{id}/widgets/{widgetId}/run` | runs the widget query read-only; returns rows, the executed `sql` and `params`, and `displaySql`, the same `sql` laid out one clause per line for reading (only whitespace differs; the Query tab shows it); it carries the source's `currency` (a code or `null`) and can also return `dataBounds` (`{ column, min, max }`, for an empty result with a period: the table's own first and last date of that column, no filter), `partialBuckets` (`{ first, last, from?, until? }`, for a week, month, quarter or year line chart: whether its first and last bucket are cut, from the data's bounds in UTC at day granularity, and when one is cut `from` and `until`, the first and last day of the filtered data as ISO days; hour and day buckets are always false and have no dates) and `missing` (`[{ field, missing, total }]` for the fields of `sum` and `avg` measures, only where some of the filtered rows have no value), `repeats` (`[{ column, rows, distinct }]`, for a widget with a `count` measure that has no field: up to three id-like columns of its table, never a hidden or personal one nor a dimension of the widget, whose distinct count is below the row count under the widget's filters) and `nonPositive` (`{ field, count, negativeOnly }`, for the first `avg` field, else the first `sum` field: how many filtered rows are 0 or less, or only below 0 for a sum; only above 0, and always asked for an `avg` field; for a `sum` field only when fewer than two of `missing` and `repeats` are known). These facts are counts and a column name, never values, and are for the screen only: they are not sent to a model and not copied. Each comes from at most two extra single-row aggregate queries run after the main query, in the same source call with the run's row limit and cancel signal and only the time that remains of its timeout (an extra that no longer fits is skipped); they take no extra query budget and write no extra audit row, and a failed extra query leaves its fields out without failing the run. |
| `GET /api/v1/dashboards/{id}/widgets/{widgetId}/choices` | viewer: `{ pinned: [{ path, by }] }`, one entry per path in the widget's `pinned`; `by` is `{ you, label }` (the actor of the oldest version of the unbroken run, ending now, in which the path is pinned; `you` when that actor is the caller; `label` is the name the authentication layer gives that actor, cut before an `@` when the provider put an address in the name, so never an email address) or `null` when no actor is known (a version from before migration `0008`, or a run older than the last 200 versions). No actor id is returned. |
| `POST /api/v1/dashboards/{id}/widgets/{widgetId}/edit` | `{ instruction }`: the model replaces that one widget; a good result is a new version. Fields in the widget's `pinned` are put back before validation; the response lists in `restored` the pinned paths the answer tried to change (paths only, `[]` when none) |
| `POST /api/v1/dashboards/{id}/widgets/{widgetId}/copy` | viewer: `{ forAi, sql }` as text for the widget in the current version. It compiles the stored query and runs nothing on the source (only the schema is read, no row, no sample); `sql` is SQL only, in the display form (one clause per line) with every parameter filled in as a literal, and no comment or header line; `forAi` holds, in order, one fixed opening line ("Help me understand and check this dashboard widget. Its query and schema are below; no data is included.", for every role), the request lines (the generation request, then the instructions of AI edits of this widget; for every role, a viewer included; none when the dashboard has no stored request), the widget title, a "What it shows" block (period, filters, aggregation, grouping, sort, limit, built from the stored query, no model), its choices in up to two groups, "Set by the user (keep):" (the pinned ones) and "AI assumptions (check):" (the rest), each as `- <text>`, a group with no rows left out and no name of anyone, the line "The SQL below is for reading, not for running as is.", the SQL, the source's name and its schema (tables, columns, logical types, without columns that Settings redact). `404 widget_not_found`, `422 query_rejected` |
| `POST /api/v1/generate` | `{ sourceId, request }`: the model builds a dashboard; a good result is stored; the model can answer with a clarification instead |
| `GET /api/v1/runs` | admin: audit log (`limit`, `before`, `dashboardId`, `kind`), newest first |
| `GET /api/v1/openapi.json` | OpenAPI 3.1 document, no token needed |

Every response carries a `traceparent` header (W3C trace context); send one to keep your trace id, which then
appears as `traceId` in the log and in the audit entry. Limits answer `429` with `retry-after` (whole seconds):
`{"error":"rate_limited"}` for a request limit or too many failed sign-ins from one address, and
`{"error":"budget_exceeded","budget":"source_queries"|"model_tokens"}` for a spent budget (see
`docs/operations.md`). `GET /api/v1/runs` entries have `traceId` and `actor` (`null` for entries written before they existed).

Outside `/api/v1`: `GET /auth/config` (open) returns `{ "mode": "token" }` or `{ "mode": "oidc", "providerName" }`; in `oidc` mode `GET /auth/login`, `GET /auth/callback` and `GET` or `POST /auth/logout` run the sign-in (they answer `404` in `token` mode).

A failed or partial model answer is a `200` with `status` `failed`, `partial` or `clarification`, not an HTTP
error. The audit log holds the request text and the executed SQL, never sample values, rows or model output.
