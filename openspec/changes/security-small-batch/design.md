## Context

Each finding has its own place in the code; this change does not add a subsystem. The decisions below are the ones the owner left open.

## Decisions

### L4: refuse what can change data, warn about what can create

1. **The rule (revised 2026-11-17, lead's decision).** The first version refused every role for which `roleWritable` is true, which includes `CREATE` on the schema or the database. On PostgreSQL 14 and older `PUBLIC` has `CREATE` on schema `public` by default, so that rule would have refused nearly every role there, and `CREATE` alone does not let a role change data that exists. The rule is now split in the adapter (`describeSession`, one statement, `roleWritable` itself unchanged because its spec and tests are older):
   - `roleCanChangeData`: a superuser, `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` on a table of the schema, or a member of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program`. It is **refused**. The audit named the server-file roles because they let a non-superuser read or write files of the database host (`COPY ... TO`, `pg_read_file`), which the read-only transaction does not stop. Membership is tested with `pg_has_role(current_user, <role>, 'MEMBER')`: `USAGE` would miss a `NOINHERIT` member, who can still `SET ROLE` to it; `MEMBER` covers direct, indirect and `NOINHERIT` membership, and a superuser. Over-refusing here is the safe side and is rare.
   - `roleCanCreate`: `CREATE` on the schema or the database. It is a **warning**: the connection works.
2. **Code and place of the refusal.** `422` `source_role_writable` with the message "This database user can change data. Use a read-only role.". It is a distinct `error`, not a `reason` of `source_unreachable`: the connection worked, and the frontend table of reason sentences ("Couldn't connect ...") must not show a connectivity sentence for it. The check runs after the introspection that proves the connection, on a second short-lived connection, before anything is stored; the connection is closed in every case. A failure of the check itself is the same `422 source_unreachable` as any connection failure.
3. **The warning is returned once, not stored.** The `201` source view carries `warnings: [{ code: "role_can_create", schema }]` (additive; absent otherwise) and the frontend shows a warning `Notice` on the new row. Storing it needs a migration and, because the upgrade tests list every migration, a new upgrade fixture generation, and another change may take the next migration number; computing it when the list or the detail is read means one connection to every source per list request, which is slow when a source is down and gives a viewer's read an outbound connection. A later change can add a stored flag or a "Check role" action; until then the warning is visible when the source is connected and in the docs.
4. **Existing sources are not re-checked.** Refusing at run time would turn a working dashboard into a failure after an upgrade.

#### Absorbing it into connect-postgres-structured

That change (merged, not built) defines `POST /api/v1/sources/test` and a closed set of `reason` values on `422` `source_unreachable`. It can absorb this one without rework:

- `POST /sources` already refuses and warns as above when it is built; its field form calls the same helper after the introspection.
- `POST /sources/test` calls the same helper after its introspection, answers the same `422` `source_role_writable` (not a new `reason`), and may return the same `warnings` in its `200` body; a success of the test therefore means "can be connected", as Connect does.
- `source-screens` ("Messages for a failed connection") gets one more row keyed by `error`, not by `reason`: `source_role_writable` shows "This database user can change data. Use a read-only role.", focus on User. The sentence is fixed text of the frontend, the server's `message` is not shown.
- The reasons table of `sources-api` and the `postgres-adapter` reasons list stay as they are. The list of codes of `api-contract` gains `source_role_writable` (that list is already missing `budget_exceeded` and `rate_limited`; a cleanup is not part of this change).

### L5: give up on the client side, in layers

The finding's cause is that timeout and abort only ask the server to cancel. A server that stopped answering never replies, so the client has to destroy the socket.

1. **A query** (`executeOn`): `statement_timeout` stays `QUERY_TIMEOUT` (the server cancels it), the 3 s backstop still sends a cancel from a second connection, and the call is cut at `QUERY_TIMEOUT` + 5 s: the socket is destroyed, the session is dropped from the pool, the call rejects with `timeout`. An abort starts a 2 s grace for the cancel to land, then the socket is destroyed and the call ends `cancelled`.
2. **Everything else that waits for the server**: the connect check (10 s), a session read such as introspection (60 s, a ceiling above its own statement timeouts), the final `ROLLBACK` and the cancel request (5 s each). A destroyed checked-out client emits `error`; a listener is attached so that it is not an uncaught exception.
3. **TCP keepalive** (10 s initial delay) so that a broken network path ends the socket. It cannot help against a server that is alive but frozen; that is what 1 and 2 are for.
4. **The widget run** (`POST .../widgets/:id/run`) has a hard maximum, `QUERY_TIMEOUT` + 20 s, around the whole source part (introspection, connect, the main query, extras). 20 s is: connect 10 s, introspection's own 10 s statement timeout, and some room. At the deadline the run is aborted and answered `504` `query_timeout`, audited `timeout`. The extras keep their own, shorter deadline (the same `QUERY_TIMEOUT` counted from the start of the request). No new variable: a deadline that is a function of `QUERY_TIMEOUT` is one number fewer for an operator to get wrong. If a run was abandoned during introspection, its session is destroyed by the 60 s limit of point 2; the request is already answered.

### L8: the same rule as the OpenAI-compatible provider

`isPlainHttpToRemote` (http, and `classify` says remote) now lives in `ollama.ts` with `classify`, and `openai-compat.ts` re-exports it. `loadModelConfig` reports `OLLAMA_HOST` when `OLLAMA_API_KEY` (or its file) is set and the host is plain http to a remote host ("must use https when an API key is set, unless the host is local"); `createOllamaProvider` throws `invalid_config` for the same pair, so a caller that does not use the loader gets the same protection. Plain http to a remote host without a key stays allowed: `MODEL_ALLOW_REMOTE` is the consent for that, and nothing secret is sent besides the prompt. Local means what `classify` says (`localhost`, `127.0.0.0/8`, `::1`, a single-label name), unchanged.

### L11: reserve, then settle; closed on failure

1. **Reserve.** Before the model is called, `Budgets.reserve` adds `min(8000, budget)` tokens to the actor's current bucket under the same advisory lock as `consume`, unless the 24 h window already holds the budget or more (the refusal rule is the old one). 8 000 is a rough size of one generation (a schema, an answer and one repair); it only has to make concurrent calls see each other.
2. **Settle.** When the flow ends, `settle` adds `reported - reserved` to the current bucket (negative is allowed: the table has no check, only the sum matters). A call that fails before it ends, or a provider that reports no usage, settles with 0 reported, i.e. gives the reservation back; this keeps the existing rule that a provider without usage adds 0.
3. **Bound.** The sum can pass the budget only by calls that were admitted while it was below it; each of them holds its reservation, so the overshoot is at most the excess of one call's real use over its reservation, and with a budget smaller than 8 000 calls of one actor run one at a time.
4. **Fail closed.** If the reservation cannot be written (store down, lock lost), the answer is `503` `budget_unavailable` with `retry-after: 5`, before the model is called and without an audit entry for a model call (an `error` log line says the count is unavailable). Only a budget that is on (`MODEL_TOKEN_BUDGET` above 0) is asked; off means the store is not touched. A failure to settle is logged and ignored: the reservation then stays counted, which errs on the side of refusing. A process that dies between reserve and settle leaves its reservation counted for up to 24 h; this is documented.
5. **The source query budget is not changed.** It counts with `consume`, which is atomic already, and stays fail open: when the store is down the run fails anyway on the next store read, and a refusal there would hide the real error. The documents now say which budget fails which way.

### L15: the token is a header of two commands

The workflow has no checkout action (everything runs from digest-pinned images, `ci-pipeline` forbids unpinned actions), so `persist-credentials: false` has no direct equivalent. The equivalent is: `git -c "http.https://github.com/.extraheader=<basic auth>" clone|fetch`, where the value is built in the step from `GITHUB_TOKEN` (passed as `env:` of the step) and is never written to `.git/config` or a remote URL. The two later fetches of a base commit (the scope step and the eval gate) pass it the same way. No step pushes. A test covers every workflow file: no token in a URL, every git command that talks to the remote carries the scoped header, no `git push`, no `git config` of a credential or header, and any `actions/checkout` has `persist-credentials: false`.

### L17: one day, and a week

`minimumReleaseAge: 1440` (minutes) is pnpm's own default in recent majors; writing it makes a change of default, or a `0`, visible in review and in the test. Dependabot's `cooldown.default-days: 7` delays a proposed version by a week (security updates are not delayed by GitHub); a week is longer than the install-time age on purpose: the age stops the install of a fresh version, the cooldown stops the proposal.

## Risks

- A deployment whose source role can change data fails to connect after the upgrade; a role that can only create tables connects with a warning. Mitigation: the message says what to do, the docs say how, and stored sources keep working.
- The 60 s ceiling of a session read may cut a very slow introspection with `samples`, `values` and `distinct` on a huge schema; the call then fails with `timeout` instead of waiting.
- A reservation counts until it is settled; a crash leaves up to 8 000 tokens counted for a day.
- The CI header approach cannot be run here; it is checked by the parsing test, and the first run of the workflow on the pull request is the proof for the job.
