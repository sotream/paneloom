# Keycloak test realm

`paneloom-test-realm.json` is imported by a throwaway Keycloak for `test/oidc-provider.integration.test.ts`. Every
value in it (users, passwords, the client) exists for the test only and protects nothing; the Keycloak that uses
it holds no real data and lives for one CI job.

It defines one realm `paneloom-test`, one public client `paneloom-test` (authorization code flow with PKCE, no
secret), a `groups` claim, and four users: `viewer-test` (group `eng`), `editor-test` (`analytics`), `admin-test`
(`platform`) and `nogroup-test` (no group). The test maps the groups with
`OIDC_ROLE_MAP=viewer=eng,editor=analytics,admin=platform`. The redirect URI `http://127.0.0.1:*` lets the test
start the service on any free port.

## Run it by hand

```bash
docker run -d --rm --name paneloom-keycloak -p 127.0.0.1:18081:8080 \
  -e KC_BOOTSTRAP_ADMIN_USERNAME=kc-test-admin -e KC_BOOTSTRAP_ADMIN_PASSWORD=kc-test-only \
  -v "$PWD/packages/backend/test/fixtures/keycloak/paneloom-test-realm.json:/opt/keycloak/data/import/realm.json:ro" \
  quay.io/keycloak/keycloak:26.8.1@sha256:a78d6b79572168cb25886b80a8b5b8d4ed4390743e3eecb810538683e209dd6b \
  start-dev --import-realm
# wait until http://127.0.0.1:18081/realms/paneloom-test/.well-known/openid-configuration answers, then:
OIDC_TEST_ISSUER=http://127.0.0.1:18081/realms/paneloom-test TEST_DATABASE_URL=... pnpm test:integration
docker rm -f paneloom-keycloak
```

Without `OIDC_TEST_ISSUER` the test is skipped.
