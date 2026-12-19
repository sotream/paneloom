## Context

Read first: `docs/spec.md`, `docs/security.md` ("Stale sessions", "Jobs"), `openspec/specs/oidc-login`, `resource-access` ("Jobs are re-authorized at every claim"), `email-channel`, `deploy-examples`, `compose-quickstart`.

What the code does today:

- **Session.** `OidcRuntime.actorOfSession` (`auth/oidc.ts`) unseals the cookie, checks `exp`, and returns an actor with the role and groups frozen at sign-in. It is synchronous and reads no store. `POST /auth/logout` only sends a clearing cookie. `authenticate` (`auth/index.ts`) is already async, so a store read costs no new shape.
- **Jobs.** `creatorsLost` (`jobs/lease.ts`) runs at claim and at the recheck inside a slot; `refuseLostCreator` (`api/jobs.ts`) does the same for Test. A person's role is `jobs.created_by_role` and groups are `created_by_groups`, both stamped at creation. Open dashboards are not checked. `pauseFor` (`jobs/runner.ts`) already pauses with `access_lost`, writes the audit entry and the UI already has text for it (`alerts-screens`).
- **Email.** `SMTP_HOST` with an empty `SMTP_ALLOWED_DOMAINS` already logs one start warning (`email-channel`, "SMTP configuration"; pinned by `mail-warning.test.ts` and `tester-channel-config.integration.test.ts`). Nothing to build.
- **Compose.** `deploy/compose.yaml` has three `:-...-dev-only` defaults, each used twice (the `app` URL and the `postgres` environment).

## Decisions

### 1. A `sessions` table, checked on every cookie request

`sessions(sid text PRIMARY KEY, person_id text NOT NULL, expires_at timestamptz NOT NULL)` plus an index on `expires_at` and on `person_id`. The row is inserted in `/auth/callback` with the `sid` already in the cookie and `expires_at = now() + SESSION_TTL` computed in SQL, so no replica's clock decides. `actorOfSession` becomes async and runs `SELECT 1 FROM sessions WHERE sid = $1 AND expires_at > now()` after the cookie checks pass. One primary-key read per cookie request, as API tokens already cost.

Logout deletes the row and then clears the cookie. A failed delete is an error (the cookie is kept, the user can retry), not a silent half sign-out.

Cleanup: `DELETE ... WHERE expires_at <= now()` at each sign-in. No timer, no job (YAGNI); the table is bounded by sign-ins per `SESSION_TTL`.

A store error is not `401`: the UI would read it as "signed out". It follows `findTokenActor`, which lets the error through.

Rejected: a revocation list of dead sids (grows, and the default would be "valid"); keeping the cookie stateless and adding a per-person `not_before` (kills all sessions of a person, cannot end one).

### 2. Role freshness: cap the lifetime

The cookie holds the role and groups of the sign-in. The provider is the only authority, and the service keeps no issuer token that could be used to ask again (the ID token is held only for sign-out and only when `rpLogout` is on; there is no access or refresh token and `offline_access` is not requested). So the server cannot re-check a person who is not present.

The simplest rule that closes "lost the admin group, keeps admin for 7 days": `SESSION_TTL` max 86400. The worst case becomes one day, and a person whose provider session is still alive is signed in again by `/auth/login` without typing anything. The `sessions` table adds a faster path for an incident: an operator deletes the rows of one person (`DELETE FROM sessions WHERE person_id = ...`), documented in `docs/security.md` and `docs/operations.md`.

Rejected: a refresh token (new scope, new secret to store, new failure modes); calling `userinfo` per N minutes (needs an access token kept in the store); an admin "sign out everywhere" route (a new route and screen for something SQL does; see open point 2).

### 3. Jobs: read the creator live, and check open dashboards

The existing claim already pauses, audits and shows `access_lost`. The gaps are what it reads:

- A person's role and groups come from the stamp at creation. Fix: read `people.role` and a new `people.groups`. Both are written at every sign-in by `upsertPerson` (and by `touchPerson` for a bearer JWT), so they are as fresh as the person's last sign-in, which decision 2 bounds to one day for a person who works in the app. A creator with no row or a NULL role fails closed.
- Open dashboards are not checked. Fix: drop the `d.access = 'restricted'` filter for the claim, the recheck and Test. On an open dashboard `levelOf` gives `edit` to an `editor` and `view` to a `viewer`, so the same arithmetic works. `jobsAtRisk` (the `409 dashboards_open` body) keeps `asRestricted = true`: it asks what would happen after restricting.
- One function. `creatorsLost` and `refuseLostCreator` duplicate the rule today. The task moves the person lookup into one helper both call.
- `created_by_role` and `created_by_groups` stay (they are still written; an admin takeover stamps them) but a person's checks no longer read them. Not dropped: no need.

The migration backfills `people.role` and `people.groups` from the newest job stamp of each creator whose `people.role` is NULL, so an upgrade does not pause the jobs of someone who has not signed in since `0017`.

What this does not do: a person who left the company never signs in again, so `people.role` stays as at their last sign-in and their jobs keep running. The service cannot ask the provider. Open point 3.

"Still has the access the job needs" is `edit` on the dashboard, as `resource-access` says ("it SHALL NOT need `use` on the source"). A dashboard on a restricted source is restricted, and a job runs as `job:<id>` through the dashboard grant. So no source check is added. Open point 4.

### 4. Email: no change

The start warning exists. A refusal when the list is empty would stop every install that works today. The per-job rules above also limit who can create the jobs that send.

### 5. Compose passwords

Required with `${VAR:?...}` in all six places. Hex passwords (`openssl rand -hex 16`) keep the URL valid without encoding. The quick start line writes all five values once. The smoke script generates them for its run (like the token), never prints them, and the CI `config -q` step passes dummy values. `scripts/upgrade-store.sh` keeps refusing `*-dev-only` (it is for installs made earlier) and `--allow-dev-passwords` stays.

An install made before this change keeps `paneloom-dev-only` etc. inside the volume; Postgres reads `POSTGRES_PASSWORD` only on an empty volume. If the upgrader sets new values the app cannot connect. The docs say: set the old values in `deploy/.env` to continue, or run `ALTER ROLE` first.

## Migration

`packages/backend/migrations/0030_sessions.sql` (the last is `0029_rp_logout.sql`):

```sql
CREATE TABLE sessions (sid text PRIMARY KEY, person_id text NOT NULL, expires_at timestamptz NOT NULL);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);
CREATE INDEX sessions_person_idx ON sessions (person_id);
ALTER TABLE people ADD COLUMN groups text[] NOT NULL DEFAULT '{}';
-- backfill from the newest job stamp of each person creator
UPDATE people p SET role = COALESCE(p.role, j.role), groups = CASE WHEN p.groups = '{}' THEN j.groups ELSE p.groups END
  FROM (SELECT DISTINCT ON (created_by_id) created_by_id, created_by_role AS role, created_by_groups AS groups
          FROM jobs WHERE created_by_kind = 'user' ORDER BY created_by_id, created_at DESC) j
 WHERE p.id = j.created_by_id;
```

(The implementer checks the column name for the job's creation time.)

## Risks

- Every person is signed out once at the upgrade. Said in the CHANGELOG and docs.
- A per-request read on cookie requests. One indexed read; the pool is shared with the API tokens.
- Jobs of a creator who is now a `viewer` on an open dashboard start pausing. That is the point; the audit and the UI show why.
- `SESSION_TTL` above 86400 stops the service at start (named variable). Clamping silently would hide it.

## Open points for the owner

1. **Role freshness: cap the lifetime (recommended) or something stronger?** Recommended: `SESSION_TTL` max 86400, default unchanged. Closes "7 days" to "one day"; no new moving parts. Stronger needs a refresh token or an access token stored, with a new scope and secret. If one day is too long for admins, the owner can lower `SESSION_TTL` per install.
2. **An admin route to end a person's sessions?** Recommended: no, document the SQL (`DELETE FROM sessions WHERE person_id = ...`). A route and a screen can follow once someone asks; the table already supports it.
3. **A creator who left and never signs in again.** Their jobs keep running with the last known role, because the service cannot ask the provider. Options: accept and document, with admins pausing or taking over jobs (recommended); or pause a job when its creator has not been seen for N days (a fixed value such as 90). The second pauses reports of a person who only receives mail and never opens the app, so it is not recommended without a setting for it.
4. **No `use` check on the source.** The issue asked for "use of the source per grant rules", but `resource-access` says creating a job needs `edit` on the dashboard and not `use` on the source, and a dashboard on a restricted source is restricted. Recommended: keep the rule and add nothing. If the owner wants it, it is one more lookup in the same function.
5. **`SMTP_ALLOWED_DOMAINS` empty.** The start warning exists. Recommended: no change. A refusal at start (or only in `oidc` mode) would break installs that work; if wanted, say so and it is one config rule.
6. **`SESSION_TTL` between 86401 and 604800 in an existing install.** Recommended: refuse at start naming the variable, so the operator chooses. A silent clamp is the alternative.
7. **Compose: old installs.** Recommended: the docs say to keep the old values in `deploy/.env` or `ALTER ROLE`. A migration script that rotates them is not proposed.

## Owner decision (19 Dec)

The owner approved the change as written, with the open points resolved as recommended above.
