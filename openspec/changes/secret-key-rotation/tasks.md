## 1. Implementer tasks

Order: 1.1, then 1.2 and 1.3 (either order), then 1.4 and 1.5. One commit per group. Do not edit `tester-*` files. Run `pnpm -r typecheck` (vitest does not typecheck). Report a failing `tester-*` file to the owner instead of editing it.

### 1.1 Format and keys

- [ ] 1.1.1 `packages/backend/src/crypto.ts`: `keyId(key)` (design decision 1), `encryptSecret` writes `v2.<kid>.<iv>.<data>`, `decryptSecret` reads `v1` (current key, then previous) and `v2` (the key named by `kid`; unknown `kid` fails at once). Take a keyring `{ current, previous? }` in place of a bare `Buffer` and update every caller: `api/sources.ts`, `api/access.ts`, `api/webhooks.ts`, `notify/sign.ts`, `jobs/deliver.ts`, `api/context.ts`. Errors stay `secret_decrypt_failed`; no key, kid or value in a message.
- [ ] 1.1.2 `packages/backend/src/config.ts`: `SECRET_KEY_PREVIOUS` and `SECRET_KEY_PREVIOUS_FILE` (add both to the known variable list, valid for `serve` and `rekey`), through the same `secret()`, `parseKey` and `weakKey` as `SECRET_KEY`; empty means unset; refuse a key equal to `SECRET_KEY` and both forms set. Log the `kid` values at start (`lifecycle.ts`). The session, CSRF and `sf` keys keep deriving from the current key only (no code change there; add a code comment).
- [ ] 1.1.3 Update the tests that pin `v1.` (search `v1\.` and `startsWith("v1")` in `packages/backend/test`, including `tester-*` files: report those, do not edit) and the `secret_unreadable` and wrong-key tests.

### 1.2 The `rekey` command

- [ ] 1.2.1 `packages/backend/src/rekey.ts`: the registered list of the five columns (table, id column, column, additional data from the same builders the callers use: `webhookAad` and the source id forms; do not copy the strings), the advisory lock, pages of 100, one transaction per row with `FOR UPDATE`, skip a `NULL` and a value already `v2` under the current `kid`, count `changed`, `current`, `unreadable`, `empty`; `--dry-run` writes nothing.
- [ ] 1.2.2 `packages/backend/src/cli.ts` and `config.ts` (`Command` gains `rekey`): usage text, `--dry-run` as the only argument, exit codes of design decision 4, report on stdout (counts, and the table, column and id of each unreadable value), nothing of any value.
- [ ] 1.2.3 One `settings` audit entry per run that changed or found unreadable values (design decision 7), in the transaction of the last page or after the run; no entry for a dry run or a no-op run.
- [ ] 1.2.4 A test that lists every `text` column named `*_ciphertext` in the migrated schema and fails when one is missing from the registered list.

### 1.3 Deploy examples

- [ ] 1.3.1 `deploy/compose.yaml`: `SECRET_KEY_PREVIOUS: ${PANELOOM_SECRET_KEY_PREVIOUS:-}`. `deploy/k8s/deployment.yaml`: `SECRET_KEY_PREVIOUS` from `secretKeyRef` key `secret-key-previous` with `optional: true`. `deploy/ecs/task-definition.json`: no entry; add the commented step to `docs/deploy-guide.md`. Run `docker compose -f deploy/compose.yaml config -q` and the manifest checks (`scripts`, kubeconform in CI).

### 1.4 Docs and release note

- [ ] 1.4.1 `docs/operations.md` ("Rotating secrets"): replace the `SECRET_KEY` bullet by the procedure of design decision 6 with the Compose, Kubernetes and ECS rekey commands, the `--dry-run` gate before removing the previous key, what everyone sees (sign in again once), and that webhook receivers need no change. Fix "Replicas" (a sign-in session needs the same current key on every replica) and "Backup" (the key goes with the backup it belongs to; after a rotation keep the old key with the older backups). Fix the sentence in "Jobs: alerts and reports" about a changed `SECRET_KEY`.
- [ ] 1.4.2 `docs/security.md` ("Secrets"): the `v2` format, the key id, the two keys, what is and is not covered by rotation, and that the internal store is the only thing `rekey` writes. `docs/upgrade.md`: a short "Rotating the key" pointer and a note that `v1.` values stay readable and become `v2` at the first `rekey` or when the source is saved again. `docs/configuration.md`: `SECRET_KEY_PREVIOUS` and `_FILE`, and `PANELOOM_SECRET_KEY_PREVIOUS` in the Compose table. `docs/architecture.md` line about "Encrypted with `SECRET_KEY`". `docs/install.md` and `docs/deploy-guide.md`: one line each.
- [ ] 1.4.3 `CHANGELOG.md`, under Unreleased: Added `SECRET_KEY_PREVIOUS`, `paneloom rekey`, the `v2` format; Changed: new values are `v2.` (existing `v1.` values open as before; no migration).

### 1.5 Upgrade fixture

- [ ] 1.5.1 There is no schema change, so no migration. Extend the upgrade test (`openspec/specs/upgrade-test`; find its fixture and runner) so the database made by the previous version holds a `v1.` source and a webhook destination, and after the upgrade they still open; then `rekey` turns both into `v2.` and they still open. Update the tests that pin the CLI usage text (search `migrate  ` and `serve, healthcheck`).
- [ ] 1.5.2 At archive, check that the MODIFIED `secrets` and `cli` requirements replaced the old sentences and that `docs/spec.md` has no `v1.` or "no re-encryption tool" sentence left.

## 2. Black-box tester tasks

A separate tester writes these from the delta specs only, without reading the implementation. New files `tester-*` in `packages/backend/test/`; no edit to an existing `tester-*` file.

- [ ] 2.1 `tester-secret-key-rotation-format.integration.test.ts`: `v2.` prefix and `kid` shape on a new source, CA certificate and webhook destination; same value twice differs; a `v1.` value written by the fixture still opens; the stored values hold no key and no plaintext; the `kid` is the same for two values of one key and differs for another key.
- [ ] 2.2 `tester-secret-key-rotation-config.test.ts`: `SECRET_KEY_PREVIOUS` and `_FILE` accepted; invalid, weak, equal to `SECRET_KEY`, both forms set: each refuses the start naming the variable and no value; empty counts as unset; an unreadable stored value does not stop the start; `rekey` and `serve` accept it.
- [ ] 2.3 `tester-rekey.integration.test.ts`: a run after a rotation turns every `v1.` and old-`kid` value in the five columns into `v2` under the current `kid`, in the sources and webhook scenarios; second run `changed 0`; `--dry-run` writes nothing and exits `1` while anything is not current; an unreadable value is left unchanged, reported by table, column and id, exit `1`, the rest is migrated; the output and logs hold no value, key or URL; a concurrent second run exits `1` "another rekey is running"; the service keeps answering during a run; after removing the previous key every source and delivery works.
- [ ] 2.4 `tester-rekey-audit-and-cli.integration.test.ts`: the `settings` audit entry (text, status, actor kind and label `cli`, no actor id, no value) and no entry for a dry run or a no-op run; usage text and exit `2` for an unknown argument; `--help` names `rekey`.
- [ ] 2.5 `tester-key-rotation-sessions.integration.test.ts`: after the key changes, a session cookie from the old key is refused (`401`) and a new sign-in works; the previous key does not open cookies.
- [ ] 2.6 Deploy: `docker compose -f deploy/compose.yaml config -q` with and without `PANELOOM_SECRET_KEY_PREVIOUS` exits `0`; the Kubernetes and ECS files contain the optional reference and no value.
