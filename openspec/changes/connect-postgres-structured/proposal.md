## Why

The designer drew the "Connect PostgreSQL" dialog with separate fields and a "Test connection" button, and no Key. The app asks for a key and one connection URL, and has no way to try a connection without storing it. The owner decided to build the designer's dialog, with the URL assembled on the server, a test route with finer reasons, and a key that is derived from the name. This change is spec only: it fixes the API, the key rule, the reasons and the dialog's content so the implementation can be checked.

### The owner's decision (the source, verbatim)

The owner's decision of 2026-11-17, relayed by the lead:

> 1. Connect PostgreSQL, as in her design, but the URL is assembled on the BACKEND. POST /sources (type postgres) also accepts structured fields: {host, port, database, user, password, schema?, sslmode?}. The server validates them and builds the URL, so the client never assembles a credential string. The URL form stays accepted for scripts. Exactly one of the two forms is allowed; sending both is 400. Encryption at rest, never returning the URL, and no secret in logs all stay as they are. 'Test connection' is in scope. Add an admin-only POST /sources/test with the same body. It introspects without storing, is rate-limited, logs no URL or password, and gives finer reasons (dns or host unreachable, auth failed, database missing, schema missing, ssl required). The UI shows those reasons in a Notice. Connect uses the same reasons on failure. Schema, SSL mode and currency go under a collapsed 'Advanced' section (my call, since her frame doesn't show them). 2. Key is derived from Name. Slugify, truncate to 32, and add _2, _3 on a collision. Show it as hint text under Name ('Key: shop_orders'). There is no separate field. The key stays immutable: a later rename changes the name, never the key. Check that nothing in the model prompt depends on a typed key.

### The lead's review (relayed, 2026-11-17)

After reading the first version of this spec the lead relayed an owner-level review: everything as proposed except one change, quoted here:

> the `sslmode` default must NOT be plaintext to remote hosts. When the field is omitted the default is `require`, except for host `localhost`, `127.0.0.1` or `::1`, which default to `disable`. (Keep allowed values disable|require|verify-full; `require` still maps to `sslmode=no-verify` in the assembled URL per your finding about pg 8.23.) If the server has no SSL, the reason `ssl_required` (or its inverse: add a reason/message for "SSL not supported by the server", e.g. `ssl_unsupported`, or map it under `ssl_failed` with a distinct message — pick the clearest and keep the reason list consistent everywhere) tells the person to pick "disable" under Advanced. [...] the message for the no-SSL case must say what to do: "The server does not support an encrypted connection. Choose SSL mode: Disable under Advanced if you trust the network."

This is built into decision 2 (the default) and decision 4 (the reason `ssl_unsupported`) of `design.md`.

### The designer's frame (facts read from Figma, 2026-11-17)

File `W4Mo7g2KGL29K7iuzp0V5u` (PTD-Components), Dialog frame node `383-4235`, symbol `383:4117` (`type=connect`, 480 wide):

- The "Connect PostgreSQL" dialog has the fields Name (hint "Shown in Sources and in the chat."), Host and Port on one row (Port 96 wide, sample 5432), Database, User (hint "Use a read-only role. Paneloom only reads data.") and Password (a password field with a reveal button).
- It has no Key, no connection URL, no Schema, no Currency and no `CREATE ROLE` snippet.
- The footer has a ghost "Test connection" button on the left, then "Cancel", then the primary "Connect". The result of a test is a Notice above the footer: "Connected" ("<user> can read 12 tables. Nothing was changed in the database.") or "Couldn’t connect" (what happened and what to do, in plain words, no driver codes).
- The Upload CSV symbol (`383:4180`) also has no Key: Name first (hint "Defaults to the file name."), then the file zone.
- The shell of the dialog (the × in the header, Cancel first and the main action last, the widths, the footer's `start` slot, the `Notice` component with its `title` and its tones `info`, `success`, `warning` and `error`) is the separate change `dialog-notice` (its spec is merged). That change leaves the content of the `connect` and `upload` dialogs to this one ("until `connect-postgres-structured` lands they hold the fields that the app has today", and the failure Notice "stays at the top of the form until those changes say otherwise"). This change describes that content and behaviour, including where the result Notice sits (above the footer, as drawn), and uses the shell and the Notice of `dialog-notice`.

## What Changes

- **API, connect** (`sources-api`): `POST /api/v1/sources` takes either `url` (as today, for scripts) or the fields `host`, `port?`, `database`, `user`, `password`, `sslmode?`. Exactly one form: both is `400`, neither is `400`, with issue paths. `schema?` belongs to both. The server validates the fields (a host name or IP address with no scheme, userinfo, path or query; a port 1 to 65535, default 5432; `sslmode` `disable`, `require` or `verify-full`, and when it is omitted `require`, except `disable` for the host `localhost`, `127.0.0.1` or `::1`), builds the URL with the user, password and database percent-encoded, and stores it encrypted exactly as it stores a URL today. Nothing about storage, the view of a source or the log changes.
- **API, test** (`sources-api`): `POST /api/v1/sources/test` (admin) takes the same connection part of the body (no `name`, `key` or `currency`), connects, introspects, closes, stores nothing and writes no audit row. `200 { ok: true, tables, truncated? }` or `422 { error: "source_unreachable", message, reason }`. It is limited per actor by the new `RATE_LIMIT_SOURCE_TEST` (default 20 a minute, per replica), which also counts `POST /api/v1/sources`, because Connect now gives the same reasons.
- **Reasons** (`sources-api`, `postgres-adapter`): a failed connection has a `reason`: `host_unreachable`, `auth_failed`, `database_missing`, `schema_missing`, `ssl_required`, `ssl_unsupported`, `ssl_failed` or `other`. The data package classifies the driver's error and puts the reason in the `DataError` (`details.reason`); the backend adds it to the `422` of Connect and Test beside the unchanged `error` and `message`. No host, user, password, URL or driver text is ever in an answer or a log line.
- **Derived key** (`sources-api`): `key` becomes optional on `POST /api/v1/sources` and on `POST /api/v1/sources/csv`. When it is absent the server derives it from the name (Ukrainian and Russian Cyrillic transliterated, other scripts dropped, `^[a-z][a-z0-9_]{0,31}$`, `_2`, `_3` on a collision) and the answer carries it. A key that is sent is still checked and `409 source_key_taken` still applies to it. The key never changes: `PATCH` keeps accepting only `currency`, and there is no rename today.
- **Shared helper** (`@paneloom/catalog`): `deriveSourceKey(name, taken)`, one pure function that the backend and the app both use, so the hint in the dialog is what the server will produce.
- **Dialog content** (`source-screens`, `form-components`): "Connect PostgreSQL" has Name (with the key as its hint), Host and Port, Database, User, Password, a collapsed "Advanced" section (Schema, SSL mode with the options Default, Disable, Require and Verify full, Currency) and the buttons "Test connection", "Cancel" and "Connect". A Notice shows the result of a test and every failure, in plain words with a fix for each reason. "Upload CSV" loses its Key field and shows the same hint under Name. The Connection URL stays in the API for scripts and is not in the app.
- **Limit and docs** (`rate-limits`, `roles`, `secrets`, `threat-model`): the permission row, the new limit and its metric label `source_test`, the secrets rule for the fields, and the threat-model note that Test connection lets an admin probe the network (as the source URL already did, now with finer answers).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sources-api`: "Register a PostgreSQL source" and "Upload a CSV" (modified); connection fields, failure reasons, "Test a connection" and the derived key (added).
- `source-screens`: "Connect PostgreSQL" and "Upload a CSV" (modified); "Test connection" and the messages of the reasons (added).
- `form-components`: "Validation timing", "The connection and token forms use the form components" and "Upload CSV uses the drop zone and says what to do" (modified: the examples and the field lists that named Key and Connection URL).
- `roles`: "Permission table" (one row).
- `rate-limits`: "Request limits" (the third limit).
- `secrets`: "Encryption at rest" scope for the fields (added requirement).
- `postgres-adapter`: "Connection failures carry a reason" (added).
- `threat-model`: "The probe is documented" (added).

## Impact

- `packages/data` (`postgres/connection.ts`, `postgres/adapter.ts`, `errors.ts` untouched in its codes), `packages/catalog` (`source-key.ts`, `index.ts`), `packages/backend` (`api/sources.ts`, `api/access.ts`, `api/index.ts`, `api/openapi.ts`, `auth/roles.ts`, `config.ts`, `limits/index.ts`, `metrics.ts`), `packages/frontend` (`screens/Sources.tsx`, `messages.ts`, `api.ts`, `forms.ts` if the policy needs a group, tests), `docs/api.md`, `docs/security.md`, `docs/threat-model.md`, `docs/ui.md`, `docs/data-sources.md`, `docs/configuration.md`, `docs/operations.md`, `CHANGELOG.md`.
- No migration, no dependency. The stored value is still the encrypted URL.
- No new egress: the service connects to the host the admin names, as it did with a URL. The key (now derived from the name) goes to the model as the `source` value of the schema block, as the typed key did.

## Out of scope

- A rename of a source (there is none today; this change only fixes that a future one cannot change the key).
- Restricting private, loopback or link-local addresses (the service has no such rule for the URL form and this change adds none; see `design.md`).
- Storing the fields as separate columns, showing a stored connection, editing a connection, "Replace file" and the rest of the `dialog-notice` shell.
- The currency select of Upload CSV (the Figma frame drops it; the owner has not decided where it goes for CSV).
- A warning when the role can write (`describeSession` has it; the Test result does not show it).
