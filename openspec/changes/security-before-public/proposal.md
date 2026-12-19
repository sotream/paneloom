## Why

A security review before the repository goes public found three gaps worth closing first. Each is small; none is a rewrite.

1. **OIDC sessions cannot be ended on the server.** The session is a sealed cookie. Sign-out only clears it in the browser; a copied cookie works until `exp` (default 8 hours, up to 7 days with `SESSION_TTL`). A person removed from the admin group at the identity provider keeps the role until `exp`.
2. **Scheduled jobs outlive their creator's rights.** A job that creates alerts or reports runs as `job:<id>`. The claim check reads the creator's role as stamped at creation, and only on restricted dashboards. A creator who was demoted or left keeps sending data to the job's recipients.
3. **The Compose quick start has fixed database passwords** (`paneloom-dev-only`, `sandbox-writer-dev-only`, `sandbox-reader-dev-only`). Anyone who can reach the Postgres port of a copied quick start knows them.

A fourth item from the review, "`SMTP_ALLOWED_DOMAINS` empty means any domain", is already covered: `email-channel` requires one start warning and `mail-warning.test.ts` pins it. This change adds nothing there (see design, open point 5).

## What Changes

- **Sessions table.** A `sessions` table (`sid`, `person_id`, `expires_at`) is written at sign-in. A session cookie is accepted only while its row exists and has not expired. Sign-out deletes the row. Expired rows are removed at each sign-in. Token mode and API tokens are unchanged.
- **Bounded role freshness.** `SESSION_TTL` is capped at 86400 seconds (24 hours; was 604800). A role or group removed at the provider is seen at the next sign-in, at most 24 hours later. An operator can end one person's sessions at once by deleting their rows (documented SQL).
- **Live creator check for jobs.** At every claim and in-slot recheck (and in Test), the creator of a job must be live: a person is read from `people` (role and groups written at each sign-in), not from the stamp at creation; a person who is not in `people` or has no role below `editor` pauses the job; the check also applies on open dashboards. A pause uses the existing `access_lost` state, audit entry and UI text. Nothing is sent.
- **Required Compose passwords.** `PANELOOM_DB_PASSWORD`, `PANELOOM_SANDBOX_WRITER_PASSWORD` and `PANELOOM_SANDBOX_READER_PASSWORD` become required (`${VAR:?message}`), generated once by the quick start line. Docs, the smoke script, CI and the tests that read the file follow.
- **Migration `0030_sessions.sql`.** Creates `sessions`, adds `people.groups`, and backfills `people.role` and `people.groups` from the stamps of existing jobs so an upgrade does not pause jobs of people who have not signed in since.

## Impact

- Specs: `oidc-login`, `resource-access`, `deploy-examples`, `compose-quickstart` (the last two through one delta file each, see `specs/`).
- Code: `packages/backend/src/auth/{oidc,index,people}.ts`, `config.ts`, `jobs/lease.ts`, `api/jobs.ts`; `deploy/compose.yaml`; scripts and docs listed in `tasks.md`.
- Everyone signed in at the upgrade is signed out once (their cookies have no row).
- A Compose install that still uses the old defaults must put the old values in `deploy/.env` (the volume keeps them) or rotate them; the upgrade note says how.
- No new setting, no new dependency, no new route.
