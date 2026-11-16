## Why

Groups 1 to 7 are merged except group 5 (the design system, which waits for the designer). `docs/release-checklist.md` still lists items that are open for a reason other than an owner decision or the designer: OIDC is only tested against an in-process fake issuer, there is no software bill of materials for the image, and the support policy is one sentence. Each of these can be finished from the repository alone, so they are done now and the checklist shows the true remainder.

Nothing here opens the repository, picks a licence, writes a designer credit, changes a GitHub setting or touches the designed look.

## What Changes

- A real-provider test of `AUTH_MODE=oidc`: a CI job starts Keycloak (digest-pinned) with an imported realm, and a test signs in through the authorization code flow with PKCE, checks the role mapping from the `groups` claim, the logout and a refused sign-in. The fake issuer tests stay.
- An SBOM for the image: the CI `image` job generates an SPDX document of the scanned amd64 image and keeps it as a build artifact for the run. Nothing is signed or published.
- `docs/support.md` states the support policy (what is supported before and after a first release, how fixes are made, what is not promised) and `SECURITY.md` and `docs/README.md` link to it; a docs test keeps the links true.
- `docs/release-checklist.md` and `CHANGELOG.md` are updated to match.

## Capabilities

### New Capabilities

- `oidc-real-provider`: the Keycloak realm, the test and the CI job.
- `image-sbom`: the SBOM step and its check.
- `support-policy`: the document and its links.

### Modified Capabilities

None. No runtime code and no API change.

## Impact

- `.github/workflows/ci.yaml` (one new job, one new step), `deploy/` or `packages/backend/test/fixtures/` for the realm file, `packages/backend/test/` (one integration test), `docs/`, `SECURITY.md`, `CHANGELOG.md`.
- If the real provider shows a bug in the OIDC code, the fix is a separate change and the test records it as a known gap meanwhile.

## Out of scope

- Signing and publishing images or SBOMs (needs the owner's registry and a release pipeline), a docs site (D7 tooling is not chosen), the published `<DashboardCanvas>` package and its embedding guide, WCAG checks for the design system, the README screenshot (all wait for the designer or the owner).
- Licence, designer credit, threat model review by the owner, branch protection, secret scanning by the host, repository visibility: owner decisions.
