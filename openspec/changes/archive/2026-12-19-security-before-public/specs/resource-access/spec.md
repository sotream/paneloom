## ADDED Requirements

### Requirement: A job's creator is checked live

The claim, the recheck inside a slot and Test SHALL use one function for the creator's level. It replaces, in "Jobs are re-authorized at every claim" and "Groups travel with the actor", the words "restricted dashboards only", the open-dashboard sentence, and the person's stored role and groups. The pause, `access_lost`, the audit entry and the view are unchanged.

#### Scenario: Marker

- **WHEN** the three callers are read
- **THEN** they call the same function

### Requirement: The creator's role and groups are read from the store

For a creator of kind `user` the role ceiling and the groups SHALL be read at the check from `people` (`role` and a new `groups text[] NOT NULL DEFAULT '{}'`, written with the label at each sign-in and each recorded bearer JWT). A creator with no `people` row, or a NULL role, SHALL fail closed. `created_by_role` and `created_by_groups` stay in the row, are still written at creation and by an admin takeover, and are no longer read for a person. Tokens and `static` are as before.

#### Scenario: Demoted at the provider

- **GIVEN** a report made by a person who was an `editor`, then signs in as `viewer`
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`, nothing is sent, and one `job` audit entry exists

#### Scenario: Group removed

- **GIVEN** a job whose creator holds `edit` only through a grant to the group `finance`, and signs in without that group
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: No person row

- **GIVEN** a job whose creator's `people` row was deleted with SQL
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

### Requirement: A failed write of the person refuses the sign-in

The sign-in SHALL write the person's role and groups to `people` before the session is made; if that write fails, the sign-in SHALL be refused (`oidc_failed`, no session row, no cookie), because the job check reads them.

#### Scenario: The write fails

- **WHEN** the write of the person fails at the callback
- **THEN** the person is sent to `/?notice=oidc_failed` and no `sessions` row exists

### Requirement: Open dashboards are checked too

At each claim the creator of a job SHALL hold `edit` or more on its dashboard whether the dashboard is `open` or `restricted`: on an `open` dashboard that is the role `editor` or `admin`. A job whose creator fails this SHALL be paused as above.

#### Scenario: Demoted on an open dashboard

- **GIVEN** a report on an `open` dashboard, whose creator's `people.role` is set to `viewer`
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: Still an editor

- **GIVEN** the same report and a creator who is an `editor`
- **WHEN** the next fire is claimed
- **THEN** the report runs

### Requirement: Existing jobs keep running through the upgrade

The migration SHALL, for each person with a NULL `people.role` or no groups, copy `role` and `groups` from the newest job of that creator (`created_by_kind = 'user'`), so a job whose creator has not signed in since the upgrade is not paused by it.

#### Scenario: Backfill

- **GIVEN** a job stamped `editor` and `{finance}` by a person whose `people.role` is NULL
- **WHEN** the migration has run
- **THEN** the person has `role` `editor` and `groups` `{finance}`
