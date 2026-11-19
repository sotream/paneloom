## Context

Three answers of the designer of 19 November. Items 1 and 2 are text changes with deltas. Item 3 is recorded here only, for `per-resource-access` 3.3-3.5, which are her screens and not built yet.

## Decisions

1. **Viewer caption.** "You can view this conversation but can’t send messages." The apostrophe is U+2019, as typed by the designer; the tests compare the exact string.
2. **"Add your data" line.** "Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database." It names no engine, because the Connect dialog will offer PostgreSQL and MySQL (`mysql-adapter` 3.5). Only this line changes. Texts that are about one engine stay: the dialog title "Connect PostgreSQL", the Add source menu item "Connect PostgreSQL" and the MySQL hints. The Dashboards admin line is the Sources line by reference ("Empty pages"), so both change together.

## Access screens (per-resource-access 3.3-3.5): recorded, not built

- **The dashboard ⋯ share group.** The designer's order is Copy link → Share… → Email report…. "Copy for AI" stays right after "Copy link" until she says otherwise, so when 3.3-3.5 land the group reads: **Copy link, Copy for AI, Share…, Email report…**. Today the menu has Copy link and Copy for AI (`screens/dashboard-header.tsx:137-142`); Share… and Email report… are not built. **Needs her confirmation:** where Copy for AI sits in that group.
- **Share… is shown** only to a session with `manage` on the dashboard (her answer on the roles matrix).
- **The Share dialog line:** "Only people on this list and admins can open the link."
- **The owner row.** The owner is the first row of the Share dialog's list, with an "Owner" mark and no level select or revoke. This matches the server: `levelOf` (`packages/backend/src/api/grants.ts:54`) gives the owner `manage` without a grant, so the owner is never a grant that can be revoked.

These go into deltas of the change that builds 3.3-3.5.
