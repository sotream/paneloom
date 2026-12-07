## Why

The designer asks ([#932](https://github.com/sotream/paneloom/issues/932)) that Activity shows who changed what in the places that decide who can reach the data: Data & privacy and hidden columns, new sources, and access tokens. If someone starts sending sample values to a remote model, an admin should see who did it and when. She also asks that Data & privacy says "this server" where it says "this machine": the model runs where Paneloom runs, not on the reader's computer. Spec only; code follows after approval.

## What Changes

- New audit kind `settings` (one migration): a switched privacy setting (on or off), a hidden or shown column entry, and a new source (name and type).
- Creating and revoking an access token write entries of the existing kind `access`: name and role, never the value, the hash or the id.
- Activity: the Event filter and the kind words gain "Settings changed". Who can see them does not change: `admin` only, like every entry.
- Data & privacy: "this machine" becomes "this server" in the intro line and the Sample values help.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `audit-log` (added requirement), `activity-log` ("The Activity filters", "The event column"), `settings-screen` ("Where data goes").

## Impact

- `packages/backend` (`api/sources.ts` settings PUT and source creation, `api/tokens.ts`, `api/runs.ts` kinds, one migration with its upgrade fixture), `packages/frontend` (`activity-texts.ts`, `Settings.tsx`). No write path to a user data source. Telemetry unchanged.
