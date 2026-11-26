## Why

Roadmap "Later" (`docs/spec.md` section 9, "later BigQuery and Snowflake, per-dashboard access and share links"). Today roles are global: `docs/security.md` ("Sign-in and roles") and `docs/threat-model.md` ("Not covered") state that everyone who can sign in sees every dashboard and every source, and the code agrees: `findDashboard` and `findSource` take an id and nothing else (`packages/backend/src/api/store.ts:25`, `:59`), `GET /api/v1/dashboards` has no per-actor filter (`api/dashboards.ts:46-54`), and `GET /api/v1/sources` says so in a comment ("every dashboard is visible to every actor", `api/sources.ts:128`). A company that connects HR data and sales data to one Paneloom cannot keep the first away from the people who may read the second.

The shape of the answer is fixed by what already exists: roles stay the ceiling of what a person may do (`auth/roles.ts`, `PERMISSIONS`); a grant only decides which dashboards and sources a role applies to. Nothing here adds a way to write to a data source (`docs/spec.md` section 6).

## What Changes

- **Grants** (`resource-access`): a dashboard or a source is `open` (today's behaviour: every account with a role sees it) or `restricted` (only an admin, the owner and the principals with a grant see it). A grant names a principal (a person, an identity-provider group or an API token) and a level: `view`, `edit` or `manage` on a dashboard, `use` on a source. Dashboard grants and source grants are separate; the rule that combines them is in design 2 and 4.
- **Role is the ceiling.** The permission table does not change meaning. A grant can only narrow: an `editor` with a `view` grant reads and runs and does not edit; a `viewer` with an `edit` grant is still a viewer.
- **404, not 403, for what a caller cannot see.** A missing grant answers exactly the existing "not found" body of the same route (`dashboard_not_found`, `source_not_found`, ...), the lists leave the resource out, and counts count only what the caller can see. A caller who can see a resource but lacks the level for the verb gets the existing `403 forbidden`.
- **Dashboards on a source the person has no grant for**: the dashboard grant is enough to read, run, export and copy its saved widgets; everything that reads the source's schema (generate, edit, chat, save, revert, schema route, suggestions, creating a dashboard on it) needs the source grant as well.
- **A restricted source cannot be exposed through a dashboard**: a dashboard on a restricted source is created restricted and cannot be set open; restricting a source that has open dashboards is refused (with the list) unless the admin asks to restrict them too.
- **Jobs**: a job keeps running as the service actor, but each claim recomputes the creator's live level on a restricted dashboard (owner, a grant of `edit` or more to the creator or its stored groups, or admin) and pauses the job when there is none.
- **Migration**: one migration adds `access text NOT NULL DEFAULT 'open'` to `dashboards` and `sources`, two grant tables, an `owner_id` on dashboards and a `people` table. Every existing row is `open`, so nothing changes until someone restricts a resource.
- **`token` mode**: no new variable is needed and no screen appears; the static token stays `admin` and sees everything.
- **API**: grants routes under `/dashboards/{id}` and `/sources/{id}`, `GET /people`, an `access` object on the dashboard and source views.
- **Audit**: one new kind `access` for grants, revokes and mode changes.
- **Docs (with the implementation, not in this change):** `docs/api.md`, `docs/security.md`, `docs/threat-model.md`, `docs/configuration.md`, `docs/operations.md`, `docs/upgrade.md`, `docs/ui.md`, `CHANGELOG.md`.

## Capabilities

### New Capabilities

- `resource-access`: the model (open, restricted, grants, levels), who may grant, the visibility rule (404), the route-to-need table, listings, dashboards over a source without a grant, the effect on the model, run, export, jobs, the audit kind and the migration.

### Modified Capabilities

Deltas are `ADDED` requirements, as `mysql-adapter` and `fk-joins` did, except where a living requirement would contradict the change (`roles` Permission table, `copy-for-ai`, `jobs-api` "The routes"), which are `MODIFIED` with the whole requirement.

- `roles` (a `MODIFIED` Permission table and an `ADDED` requirement): grants cannot raise a role; the new routes have rows in the permission table.
- `copy-for-ai` (`MODIFIED`): the schema in the copy is cut to the widget's tables without `use`.
- `dashboards-api`, `sources-api`: lists, ids, views and the grants routes.
- `widget-export`: the export follows the run's access rule.
- `jobs-api` (`MODIFIED` "The routes" and `ADDED`): creation, listing, the order of checks and the claim-time check.
- `audit-log`: the `access` kind.
- `oidc-login`: groups of the ID token travel with the session and the bearer JWT.
- `auth-modes`: `token` mode is unchanged.
- `threat-model`: the new rows. The sentence "everyone who can sign in sees every dashboard" lives in `docs/threat-model.md` and `docs/security.md`, not in the living `threat-model` spec, so it is replaced by the docs task and the `ADDED` requirement states it.
