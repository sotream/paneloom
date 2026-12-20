## Why

Issue #1170 (security audit L6, after the repository goes public). `SECRET_KEY` encrypts every stored credential (`packages/backend/src/crypto.ts`, prefix `v1.`, AES-256-GCM, the row id as additional data). A leaked or old key can only be replaced by deleting the sources and webhook destinations and entering every credential again: today `docs/operations.md` ("Rotating secrets") says "There is no re-encryption tool yet".

## What Changes

- New stored format `v2.<kid>.<iv>.<data>`; `<kid>` is an 8-character id derived from the key (never the key). New writes are `v2`; `v1.` values stay readable for good.
- New optional variable `SECRET_KEY_PREVIOUS` (and `SECRET_KEY_PREVIOUS_FILE`): decrypts only, same strength rules, must differ from `SECRET_KEY`.
- New command `paneloom rekey [--dry-run]`: re-encrypts every stored value under the current key, in batches, idempotent, safe beside running replicas, prints counts and never a value.
- Rotation step by step in `docs/operations.md`, `docs/upgrade.md` and `docs/security.md`; `SECRET_KEY_PREVIOUS` in the Compose, Kubernetes and ECS examples.
- A `settings` audit entry for each rekey run that changed or could not read a value.
- Everything else derived from `SECRET_KEY` (session cookie, CSRF value, sign-in cookie, static-token fingerprint) is **not** carried over by the previous key: those cookies end and people sign in again.
- MODIFIED: `secrets` (three requirements that say `v1.`), `cli` (the command list).

## Impact

`crypto.ts` and every caller (`api/sources.ts`, `api/access.ts`, `api/webhooks.ts`, `notify/sign.ts`, `jobs/deliver.ts`), `config.ts`, `cli.ts`, one new module for rekey, `deploy/` examples, docs, `CHANGELOG.md`. **No migration**: the columns are `text` and already hold the value. No new dependency, no write path toward a user's data source (the rekey writes only the internal store).
