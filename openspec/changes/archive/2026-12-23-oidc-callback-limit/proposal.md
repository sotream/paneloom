## Why

`GET /auth/callback` sends the returned code to the provider's token endpoint and has no limit (#1241). Anyone who can start a sign-in can repeat it with made-up codes, and each try is one request from the service to the provider. No access is gained, but the provider may start to refuse the service, and then nobody can sign in.

## What Changes

- Failed OIDC sign-ins are limited per client address by the existing `RATE_LIMIT_AUTH_FAILURES` (10 a minute, `0` off).
- Over the limit the provider is not called and the person returns to the sign-in page with the present notice.
- The count is apart from the one of `/api/v1`, so failed sign-ins never refuse the requests of people who are signed in behind the same address.

## Capabilities

### Modified Capabilities

- `rate-limits`: a new requirement for the OIDC callback.

## Impact

`packages/backend/src/auth/oidc.ts`, `auth/routes.ts`, `limits/`, tests, and `docs/configuration.md`, `docs/operations.md`, `docs/threat-model.md`. No new setting, metric label, notice or migration.
