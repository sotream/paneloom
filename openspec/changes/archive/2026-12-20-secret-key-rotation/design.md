## Context

Read first: `docs/spec.md`, `docs/security.md` ("Secrets"), `docs/operations.md` ("Rotating secrets"), `openspec/specs/secrets`, `runtime-configuration`, `cli`.

Where `SECRET_KEY` is used today (found by search of `packages/backend/src`):

- **Stored credentials** (`crypto.ts`, `v1.<iv>.<data>`, key = the 32 bytes of `SECRET_KEY`, additional data = row binding). Exactly these columns hold a `v1.` value:

| Column | Additional data |
| --- | --- |
| `sources.config_ciphertext` | `<source id>` |
| `sources.ca_ciphertext` | `<source id>:ca` |
| `webhook_destinations.url_ciphertext` | `<id>:webhook-url` |
| `webhook_destinations.secret_ciphertext` | `<id>:webhook-secret` |
| `webhook_destinations.previous_secret_ciphertext` | `<id>:webhook-secret-prev` |

- **Derived by HKDF** (`auth/seal.ts` `deriveKey`): the session cookie key (`session`), the CSRF HMAC (`csrf`), the static-token fingerprint `sf` (`static-fingerprint`), and the OIDC sign-in cookie, all sealed or MACed under keys derived from `SECRET_KEY`.
- **Not derived from it:** webhook signatures (HMAC under the destination's own secret, which is itself one of the sealed values above), the SMTP password (environment only, never stored), `AUTH_TOKEN`, API tokens (hashes).

## Decisions

### 1. Format `v2.<kid>.<iv>.<data>`; `v1.` is read forever

Decision: new values are `v2.<kid>.<iv>.<data>`: the same AES-256-GCM, the same 32-byte key, the same additional data, the same 12-byte IV and `<data>` (ciphertext and tag, base64url). `<kid>` is 8 base64url characters: the first 6 bytes of `HKDF-SHA256(key, salt "", info "paneloom:key-id")`. The reader splits on `.`: `v2` with 4 parts, or `v1` with 3. A `v1.` value has no id: the reader tries the current key, then the previous one (the GCM tag tells). A `v2` value names its key: a `kid` that matches neither configured key fails at once with `secret_decrypt_failed`, with no decryption tried. `v1.` is never removed from the reader; `rekey` rewrites it as `v2` (decision 4).

Why: the id makes "which values still use the old key" a string comparison, so rekey is idempotent and a dry run is exact. Deriving it through HKDF with its own context means the id is not a hash of the key itself; 48 bits are enough to tell two keys apart and reveal nothing usable. The additional data is unchanged, so no row binding is lost and no code that builds it changes.

Rejected: `kid` as a plain hash of the key (it would be a fingerprint of the credential key, even if truncated); a kid in the additional data (the header is not secret and a wrong kid only selects a wrong key, which fails the tag); a counter or a name the operator chooses (a second thing to configure and to get wrong); migrating `v1.` in a SQL migration (a migration cannot hold the key); dropping the `v1.` reader after a release (an old backup restored later would be unreadable).

### 2. Configuration: `SECRET_KEY` and optional `SECRET_KEY_PREVIOUS`

Decision: `SECRET_KEY_PREVIOUS` (also `SECRET_KEY_PREVIOUS_FILE`, one of the two, like `SECRET_KEY`) is read by `serve` and `rekey`. The same format and the same weak-key refusal as `SECRET_KEY`. An empty value counts as unset (so Compose `${VAR:-}` works). It decrypts only; nothing is ever encrypted with it. The start is refused, naming the variable and never the value, when: it is not 64 hex characters or base64 of 32 bytes, it is weak, it equals `SECRET_KEY` (same bytes), or both the variable and its `_FILE` are set. The start is **not** refused when a stored value opens with neither key: that is the operator's data, shown by `rekey --dry-run` (decision 4). The service logs one `info` line at start with the current `kid`, and the previous `kid` when set (an id, never a key).

Why: two keys cover exactly the window of a rotation; a list of any length would keep dead keys alive forever. A start that scans the table would be slow and would turn an old row into an outage.

Rejected: a list `SECRET_KEYS`; a previous key that is silently ignored when equal to the current one (an operator who pastes the same key twice has not rotated); refusing the start when a value is unreadable (a single old row would stop every replica).

### 3. What rotation means for the derived keys

Decision: the session cookie, the CSRF value, the OIDC sign-in cookie and the `sf` fingerprint are derived from the **current** `SECRET_KEY` only. After a rotation every cookie sealed with the old key fails to open, so everyone signs in again once (the `sessions` rows stay until their TTL and are harmless without their cookie). Documented in the rotation steps; no code for it. Webhook signatures keep working: the destination secret is re-sealed, its plaintext does not change, so receivers need no change.

Why: a leaked key can forge a session cookie. Accepting the previous key for cookies would keep that hole open for as long as the previous key is configured, which defeats the reason to rotate. A sign-in is cheap; a forged admin session is not.

Rejected: opening cookies with the previous key too (above); deleting the `sessions` rows in `rekey` (the rows are safe without the cookies, and it would sign out people a second time if `rekey` runs later).

### 4. `paneloom rekey [--dry-run]`

Decision: a command of the `paneloom` executable (exit `0` all values are under the current key, `1` failure or at least one value unreadable, `2` usage). It needs `DATABASE_URL`, `SECRET_KEY` and, to move values off an old key, `SECRET_KEY_PREVIOUS`. It does not start the HTTP server or the scheduler.

- It takes the advisory lock `pg_try_advisory_lock(hashtextextended('paneloom:rekey', 0))`; when another run holds it, exit `1` with "another rekey is running".
- For each registered column (a list in code: the five of the table above, each with its row key and additional data), it reads the ids in pages of 100 and, for each row, in a short transaction: `SELECT ... FOR UPDATE`, decrypt with the current key or the previous one, encrypt under the current key as `v2`, and `UPDATE` that row. A value that is already `v2` with the current `kid` is skipped without being decrypted. A `NULL` is skipped.
- A value that opens with neither key (or has an unknown `kid` or a bad shape) is counted `unreadable` and **left unchanged**; the run goes on and ends with exit `1`. The report names the table, the column and the row id (a uuid, not a secret), never the value.
- Output (stdout, and one `info` log line per run): per column `changed`, `current` (already under the current key), `unreadable`, `empty`; a total. `--dry-run` decrypts and counts, writes nothing, and exits `1` if any value is unreadable or still under another key (so a script can gate on it).
- Safe to rerun: a second run changes nothing and prints `changed 0`. Safe beside running replicas **that already run with the new key**: each row is locked while rewritten, a reader sees the old or the new value (both open), and a replica that writes a new value writes it under its current key. Replicas still on the old key are the one thing to avoid: the procedure restarts every replica first (decision 6). A value written under the old key after the run is found by running `rekey --dry-run` again, which the procedure requires before the previous key is removed.
- Each page is its own transaction, so a crash leaves a mix of old and new values, all readable. Rerun to finish.

Why: row-level locks and per-row `UPDATE` need no stop and no maintenance window, the registered list is the single place a new sealed column must be added (task 1.1 adds a test that fails when a `*_ciphertext` column is missing from it), and counts without values are safe to paste into a support thread.

Rejected: a stop-the-world rekey in one transaction (locks every source for the run, and a failure loses all of it); an HTTP admin route (long, needs both keys in a running web process, a new write path in the API); a flag on `migrate` (a migration runs at every start, a rekey is a deliberate act); failing the run at the first unreadable value (one dead row would block the others); deleting or nulling an unreadable value (the operator may still have the key that opens it).

### 5. Lazy re-encryption on read or write: rejected

Decision: not done. Reads never write; a source or destination is rewritten under the current key only by `rekey` or when the admin saves it again.

Why: a `GET` that writes to the store breaks the "reads are reads" rule of the API and races between replicas (two replicas rewriting one row); it never finishes (a row nobody reads keeps the old key), so the operator cannot know when the previous key may be removed; and a leaked key stays useful for as long as any row is untouched. An explicit command with a count is what makes the rotation verifiable.

Rejected also: rewriting on save only (a source is saved rarely).

### 6. Procedure (documented in `docs/operations.md`, summarized in `docs/upgrade.md`)

1. Generate the new key (`openssl rand -hex 32`) and keep the old one.
2. Set `SECRET_KEY_PREVIOUS` to the old key and `SECRET_KEY` to the new key. Restart every replica (a rolling restart is fine: both keys open every value, so nothing breaks while old and new replicas run together; a `v2` value written by an old replica carries the old `kid` and still opens).
3. Everyone signs in again once (derived keys, decision 3).
4. Run `paneloom rekey --dry-run`, then `paneloom rekey` (a one-off container or `exec` into one replica; Compose, Kubernetes and ECS commands in `docs/operations.md`). Rerun until `changed 0` and `unreadable 0`.
5. Remove `SECRET_KEY_PREVIOUS` and restart. A leaked old key now opens nothing.

Rolling back before step 5 is the same procedure with the keys swapped. A backup restored later under the old key still opens only if the old key is kept with that backup: `docs/operations.md` ("Backup") says the key is stored with the backup it belongs to.

### 7. Audit and metrics

Decision: a run that changed or found unreadable at least one value writes one `settings` entry (the existing kind; no migration, no new kind): `text` "Credentials re-encrypted: <n> changed, <m> unreadable", `status` `ok` (all readable) or `failed` (some unreadable), actor kind `cli`, label `cli`, no actor id (a command has no signed-in person; `actor_id` is nullable, and the entry shows the operator used the command line), no `sql`, no `params`, no value, no `kid`. A run that changes nothing writes nothing (so a dry run and a rerun leave no trace). No metric: the command lives for seconds and the process that scrapes is not it; counts are on stdout and in the one log line.

Why: the `settings` kind is the audit's "someone changed how secrets are kept"; a new kind would need a migration of the `audit_kind_check` constraint and a change of the "unknown kind" message for no gain.

Rejected: a gauge of values per `kid` on the server (a table scan on a scrape, or a cache to keep fresh); a new audit kind.

### 8. Deploy examples

Decision: `SECRET_KEY_PREVIOUS` is passed the way `SECRET_KEY` is, with no default value: Compose `SECRET_KEY_PREVIOUS: ${PANELOOM_SECRET_KEY_PREVIOUS:-}` (empty means unset), Kubernetes a `secretKeyRef` with `optional: true` on the key `secret-key-previous`, ECS a commented entry in `secrets[]` to add during a rotation (an ECS secret that does not exist stops the task, so it is not in the default file). No new manifest for the rekey: `docs/operations.md` shows `docker compose run --rm app rekey`, `kubectl exec deploy/paneloom -- /nodejs/bin/node /app/dist/cli.js rekey` and `aws ecs run-task` with a command override (the image has no shell).

Rejected: a Kubernetes `Job` manifest or an ECS task definition for rekey (two files kept in step with the image for a command run a few times in the life of an installation).

## Risks

- A mistake in the order (removing the previous key before `rekey` finishes) makes the unmigrated values unreadable. Mitigated: `rekey --dry-run` exits `1` while any value is not under the current key, and the docs say to gate step 5 on it.
- The registered column list can miss a future sealed column. Mitigated by the test of task 1.1.

## Owner decision (19–20 Dec)

1. A rotation ends all sessions: cookies, the CSRF value and `sf` use only the current key (decision 3 as written).
2. `rekey --dry-run` exits `1` while any value is not under the current key (decision 4 as written).
3. The rekey audit entry records the fixed actor `cli`: `actor_kind` `cli`, `actor_label` `cli`, `actor_id` empty (decision 7 updated).
4. ECS: the previous key is documented only, not in the default task definition (decision 8 as written).
