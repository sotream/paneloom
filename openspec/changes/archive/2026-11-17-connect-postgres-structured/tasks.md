The implementation starts only after the owner approves this change. Groups 1 to 3 do not depend on the `dialog-notice` shell. Group 4 uses the `Dialog` of `dialog-notice` (the ghost "Test connection" in the footer's `start` slot, the dialog's `dirty` flag for the scrim) and its `Notice` (`title`, tones `success`, `warning`, `error`); if that change is not implemented yet when group 4 starts, build group 4 on the present `Dialog` and `Notice` (`tone="danger"` for the error) and let `dialog-notice` migrate the call sites.

## 1. Data package

- [x] 1.1 `packages/data/src/postgres/connection.ts`: classify a connection failure (table in `design.md`, decision 4) and put the reason in `DataError` `details.reason` from `mapPgError` (the network codes today fall to the last branch with no state); `permission_denied` while connecting is `auth_failed`; no message, state or detail carries the host, user, password or driver text
- [x] 1.2 `packages/data/src/postgres/adapter.ts`: the missing-schema `invalid_config` carries `details.reason` `schema_missing`; the 10 s connect timeout and the 15 s bound stay
- [x] 1.3 Unit tests with synthetic errors for every row of the table (`ENOTFOUND`, `EAI_AGAIN`, `ECONNREFUSED`, `ETIMEDOUT`, `28P01`, `28000` with and without the encryption wording, `3D000`, `42501`, the SSL error texts and TLS codes, `53300`, an unknown error) and a check that `JSON.stringify(error)` and `message` hold no host, port, user or password canary
- [x] 1.4 Integration tests against the CI PostgreSQL: wrong password (`auth_failed`), unknown database (`database_missing`), closed port `127.0.0.1:1` (`host_unreachable`), unknown name `nonexistent.invalid` (`host_unreachable`), unknown schema and a schema with no `USAGE` (`schema_missing`); the conformance check `connect.invalid` still passes
- [x] 1.5 `docs/data-sources.md` ("Errors"): `details.reason` and its values

## 2. Shared helper

- [x] 2.1 `packages/catalog/src/source-key.ts` and its export: `deriveSourceKey(name, taken)` (decision 7), pure and with no Node API
- [x] 2.2 `packages/catalog/test/source-key.test.ts` from a table of cases shared as JSON (`packages/catalog/fixtures/source-keys.json`) that the frontend test reads too: `Shop orders`, `  Shop   orders  `, `Production replica`, `Café Münster`, `Продажі 2024`, `Їжа й напої`, `Съезд`, `2024 Sales`, `销售`, `!!!`, a 100-character name, a name whose key is exactly 32 characters, collisions `_2` to `_12`, a taken key whose base must be cut to fit `_2`, a base that ends in `_` after the cut; every result matches `^[a-z][a-z0-9_]{0,31}$` and is not in `taken`

## 3. Backend

- [x] 3.1 `api/sources.ts`: `POST /api/v1/sources` accepts the URL form or the field form (decisions 1 and 2): exactly one, `400` with issue paths for both, neither and a bad field, no value in any message; `key` optional (derived with `deriveSourceKey` over `SELECT key FROM sources`, retried at most 5 times on a unique violation of a derived key, `409` for an explicit one); the field form builds the URL (decision 3) and goes on as a URL; `422` carries `reason`
- [x] 3.2 `api/access.ts`: `withSource` and `introspect` hand the `DataError` reason to the `onUnreachable` callback; an unknown or missing reason is `other`; `GET /sources/:id/schema` keeps its `502` and adds nothing
- [x] 3.3 `POST /api/v1/sources/test` (decision 6): the connection part only, no `INSERT`, no `encryptSecret`, no `insertAudit`, a 20 s deadline, closes the connection, one `info` log line without host, port, user, database, password or URL; `405` for other methods
- [x] 3.4 `POST /api/v1/sources/csv`: `key` optional, derived in the same way
- [x] 3.5 `auth/roles.ts`: `"POST /api/v1/sources/test": A`; the table-completeness test passes
- [x] 3.6 `RATE_LIMIT_SOURCE_TEST` in `config.ts` (default 20, 0 to 100000, 0 off, a configuration error naming the variable), a `SlidingWindow` in `limits/index.ts`, the `onRequest` hook counts `POST /api/v1/sources/test` and `POST /api/v1/sources`, the label `source_test` in `metrics.ts`
- [x] 3.7 `api/openapi.ts`: `POST /api/v1/sources` body `key?`, `name`, `type`, `url?`, `host?`, `port?`, `database?`, `user?`, `password?`, `schema?`, `sslmode?`, `currency?`, codes `201, 400, 409, 413, 415, 422, 429`; `/api/v1/sources/test` with codes `200, 400, 403, 413, 415, 422, 429`; the CSV `key?`; the route-against-document test passes
- [x] 3.8 Unit tests: the URL builder (round trip through `clientConfig` for passwords and users with `@ : / ? # % + & = space ' " \ ü`, a leading and a trailing space, an emoji, a 1024-character password; IPv6 `::1` and `[::1]`; `require` is written `no-verify`; no `sslmode` other than the three), the default resolution `resolveSslMode(host, sslmode)` (omitted: `localhost`, `LOCALHOST`, `localhost.`, `127.0.0.1`, `::1`, `[::1]` give `disable`; `db.example.com`, `10.0.0.5`, `127.0.0.2`, `::ffff:127.0.0.1`, `0:0:0:0:0:0:0:1`, `host.docker.internal`, `postgres` give `require`; every explicit value wins for every host, including `disable` for a remote host and `require` for `localhost`; the URL form is not touched), every field rule in the table of decision 2 (accepted and refused values, including `127.1`, `0x7f.1`, `db.internal`, `my_service`, `db.example.com.`, `a..b`, `.`, `-a.b`, `db.example.com/x`, `user@host`, `postgres://h`, `fe80::1%eth0`, a 254-character name, port `0`, `65536`, `"5432"`, `5432.5`, database `a/b`, `a?b`, `.`, `..`, password with NUL), and the messages carry no value
- [x] 3.9 Integration tests against the CI PostgreSQL (see "Tests" below)

## 4. Frontend

- [x] 4.1 `src/api.ts`: `createSource` takes the field or the URL body with `key` optional; `testSource(body, signal)`; `uploadCsv` sends no `key` unless given
- [x] 4.2 `src/messages.ts`: the messages of decision 4 and decision 9, one constant per reason, `RATE_LIMITED` for `429`; a test that every reason of the server has a message and that no message contains a code, a status or a driver word
- [x] 4.3 `src/screens/Sources.tsx` `ConnectForm`: Name with the key hint (`deriveSourceKey(name, keys of the loaded sources)`), Host and Port on one row, Database, User with its hint, Password (`PasswordInput`, `autoComplete="off"`), the collapsed "Advanced" `details` (Schema, SSL mode with "Default", "Disable", "Require", "Verify full", Currency), the buttons, the result Notice above the footer, the focus rules and the cleared password of decision 9; the Key field and the Connection URL field and the `CREATE ROLE` snippet are removed
- [x] 4.4 `UploadForm`: no Key field, the hint under Name, `uploadCsv` without `key`
- [x] 4.5 Frontend tests (see "Tests" below)
- [x] 4.6 Layout and accessibility: the Connect dialog with every field, a long failure Notice and the Advanced section open is checked at 480 px and at 320 px, in light and dark, with no horizontal scroll, every control reachable by keyboard in document order, the Notice announced (`role="alert"` for a failure, `role="status"` for a success), the fields labelled (including the two on the Host row), and no axe violation; the storybook `layout` check and the `a11y` job cover it as soon as the dialog has a story

## 5. Docs and closing

- [x] 5.1 `docs/api.md`: the rows of `POST /api/v1/sources` (both forms, `key` optional, `reason`), `POST /api/v1/sources/test` and `POST /api/v1/sources/csv` (`key` optional); `docs/ui.md` (the Connect and Upload CSV forms, the hint, Advanced, the Test result); `docs/configuration.md` and `docs/operations.md` (`RATE_LIMIT_SOURCE_TEST`, the label `source_test`, the 429 runbook line)
- [x] 5.2 `docs/security.md`: "Secrets" says the fields are assembled on the server and stored as the same encrypted URL; "What the model sees" names the source key; the Test route and its limiter; no new egress; the default is encrypted (`require`) for every host except `localhost`, `127.0.0.1` and `::1`, which default to plaintext, and a URL without `sslmode` is plaintext as before. `docs/install.md` and the Compose notes: a database reached by its service name or `host.docker.internal` without TLS needs SSL mode "Disable" under Advanced. `docs/threat-model.md`: the row "Server-side request forgery" and the "Not covered" bullet (decision 6 and the risks)
- [x] 5.3 `CHANGELOG.md`: the API additions (additive: `reason`, optional `key`; behaviour change: Connect no longer asks for a key and the app has no Connection URL field), the new variable
- [ ] 5.4 `pnpm check`, `pnpm test:integration`, the `a11y` job and the layout check pass; no log line, answer or DOM in a test contains the canary password, user or host

## Tests (the list the groups above refer to)

Backend integration (real PostgreSQL, the harness of `api.integration.test.ts`):

- Create with the field form and with the URL form: both `201`; `GET /sources` lists the two; the stored `config_ciphertext` starts with `v1.`; no response or log line has the password, user or host.
- Create with both forms, with neither, with only `host`, with `sslmode` and `url`: `400` with the paths of decision 1 and no row.
- Create with a password and user that need encoding (`p@ss:w/rd%20#?&=+ ü`) and read the schema back: it works, so the stored URL decodes to the same credentials.
- Create without `key`: the key is the slug of the name; a second source with the same name is `<key>_2`, a third `_3`; two creates at once with the same name both succeed with different keys; a sent key is used as sent, and `409` when taken; `key: "CRM"` is `400`.
- `PATCH` with `{ key: "x" }` and with `{ name: "x" }` is `400`; the key is unchanged.
- Reasons on `POST /sources` and `POST /sources/test`: wrong password `auth_failed`; unknown database `database_missing`; closed port `host_unreachable`; `nonexistent.invalid` `host_unreachable`; unknown schema `schema_missing`; a TLS-only server (a PostgreSQL container with a self-signed certificate and `hostssl` rules, if the harness can start one) gives `ssl_required` for `disable`, success for `require`, `ssl_failed` for `verify-full`; a server with no TLS reached by an address that is not `localhost` (the container address) gives `ssl_unsupported` for `require`, for `verify-full` and for an omitted `sslmode`, and a source with `sslmode` `disable` to that address is registered; the same server reached as `127.0.0.1` with `sslmode` omitted connects. If the TLS container cannot be added to the harness, the TLS cases are unit-tested on the classifier and listed as not covered.
- Test route: `200 { ok: true, tables }` with the right number for the fixture; `sources` and `audit` have the same row counts before and after; an `editor` gets `403` before the body is read; the 21st call in a minute is `429` with `retry-after` (test clock), and `RATE_LIMIT_SOURCE_TEST=0` turns it off; the URL form works; a body with `name` is `400`; the log output of a failed test with a canary host, user and password contains none of them.
- The probe deadline: a server that accepts the connection and never answers (a TCP listener) gives `422` reason `other` within 21 s and no connection stays open.
- CSV: upload without `key` derives it from `name`.

Frontend (`test/sources.test.tsx`, `test/forms.test.tsx`):

- The Connect form has Name, Host, Port (`5432`), Database, User, Password; no "Key", no "Connection URL"; "Advanced" is closed and holds Schema, SSL mode and Currency; the Password input is `type="password"` with `autocomplete="off"`.
- The hint under Name shows `Key: shop_orders` as the name is typed, `_2` when a loaded source has that key, and nothing about the key while Name is empty.
- Connect sends exactly `{ name, type, host, port, database, user, password }` plus `schema`, `sslmode` and `currency` only when set (SSL mode "Default" sends no `sslmode`; "Disable", "Require" and "Verify full" send `disable`, `require` and `verify-full`), and no `key` or `url`; Test sends the same without `name` and `currency`.
- Test success shows "Connected" and "<user> can read 3 tables. ..."; zero tables shows the warning; each reason shows its sentence (a table-driven test over every reason); `429` shows the fixed sentence; no message holds a code.
- After a failed Test or Connect the Password is empty and focus is on the field of the reason, and Advanced opens for `schema_missing`, `ssl_required`, `ssl_unsupported` and `ssl_failed` (the `ssl_unsupported` sentence names "Disable" under Advanced); after a success of Test the Password keeps its value; editing a field clears the Notice.
- `document.body.innerHTML` never contains the canary password or user outside the input value, after a success and after each failure.
- Empty form: Connect and Test send nothing and focus goes to the first invalid field in document order (Name for Connect, Host for Test); the button was not disabled; a host with `postgres://` shows the host message on blur.
- A server `400` with `/host`, `/port`, `/database`, `/user`, `/password`, `/schema` shows that field's sentence.
- Upload CSV has no Key field, shows the hint, and sends no `key` in the query.
- A viewer and an editor see no "Connect PostgreSQL" button (unchanged).
