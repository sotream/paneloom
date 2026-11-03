## Context

`packages/backend/test/access.integration.test.ts` signs in against `fake-issuer.ts`, an in-process issuer. It proves the code against our reading of the standard, not against a provider that other people run. `docs/security.md` says so. The image job already builds the amd64 image and scans it with Trivy.

## Decisions

1. **Keycloak, pinned by digest.** The image is `quay.io/keycloak/keycloak:26.8.1@sha256:a78d6b79572168cb25886b80a8b5b8d4ed4390743e3eecb810538683e209dd6b`, the same pin used in another repository of the owner. It starts in `start-dev` mode with `--import-realm` from a realm file in the repository. Dev mode and a throwaway admin account are acceptable because the container only lives for one CI job and holds no real data.
2. **The realm file holds only test values.** One realm, one confidential client with the code flow and PKCE required, a `groups` claim mapper, three test users in the groups that the `OIDC_ROLE_MAP` of the test maps to `viewer`, `editor` and `admin`, and one user in no group. Passwords are obvious dummy values, documented as test values. The secrets scan allow list gets the realm file by path, with a comment.
3. **The test drives the flow with HTTP only.** It starts the service in-process as the other integration tests do, requests the sign-in route, follows redirects to the Keycloak login form, posts the form with the test user, and returns to the callback. No browser. A parser for the form action is the only Keycloak-specific code and lives in the test.
4. **One job, skipped when Keycloak is absent.** A separate CI job `oidc-provider` starts Keycloak as a service container, waits for readiness, then runs the test with `OIDC_TEST_ISSUER` set. Without that variable the test is skipped locally with a clear message, so `pnpm test:integration` stays runnable on a laptop without Keycloak.
5. **SBOM with a pinned scanner image.** The `image` job runs a digest-pinned Trivy image in `--format spdx-json` mode against `paneloom:ci` (Trivy is already pinned there) and uploads the file with `actions/upload-artifact` pinned by commit SHA. If the repository's rule is "no third-party action", the upload uses the official GitHub action only; the check is that the file is valid JSON with an `SPDXID`, packages and the image name. Nothing is pushed anywhere.
6. **Support policy states intentions.** No promise of response times or release cadence. It repeats that only the latest commit of `main` is supported until a first release, says what changes after the first release only as a plan to be decided by the owner, and links the security policy.

## Risks

- Keycloak's login form markup changes between versions. The pin makes it stable, and Dependabot proposes digest bumps that the job then tests.
- A real provider may expose a bug that the fake issuer hid. The test is the point of the change; a bug is fixed in its own change.
- The job adds a few minutes of CI time and one more image pull.
