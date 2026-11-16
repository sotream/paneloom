## 1. Real provider

- [x] 1.1 Realm file with test values (the secrets scan needs no allow list entry) and a README note next to it (spec `oidc-real-provider`)
- [x] 1.2 Integration test: sign-in, role mapping, logout, refused sign-in against Keycloak; skipped without `OIDC_TEST_ISSUER`
- [x] 1.3 CI job `oidc-provider` with the pinned Keycloak service

## 2. SBOM

- [x] 2.1 SPDX step in the `image` job, artifact upload, and a check of the file (spec `image-sbom`)

## 3. Support policy

- [x] 3.1 `docs/support.md`, links from `SECURITY.md` and `docs/README.md`, docs test updated (spec `support-policy`)

## 4. Closing

- [x] 4.1 `docs/release-checklist.md`, `docs/security.md` and `CHANGELOG.md` match; `pnpm check` and the integration run pass; CI is green
