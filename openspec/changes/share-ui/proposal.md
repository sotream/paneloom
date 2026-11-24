## Why

`per-resource-access` tasks 3.3 to 3.5 (the Share control, the source access section, the restricted mark and the view-only texts) waited for the Designer. Her handoff of 2026-11-21 on issue #520 delivers the screens and components in the Figma file `PTD-Components` (`W4Mo7g2KGL29K7iuzp0V5u`): components frame "Access — components" (509:13794), screens frame "Access — screens" (512:14134), the dashboard ⋯ menu (503:12673, 503:12761), the source ⋯ menu (589:21670, 589:21841), the dashboard cards (593:22146, 593:22321) and the view-only dashboard (593:22495, 593:22510). The API is merged (grants routes, `owner`, `effectiveLevel`, `limit`, `GET /people` with `role`, `409 dashboards_open`, `restrictDashboards`). This change specifies the UI and one addition to the grants answer: `self: true` on the caller's own grant and owner (the owner's decision on PR #585), so that the Designer's `self` row can be drawn. It adds no route.

## What Changes

- **Design system.** New: `Radio`, `RadioOption`, `LevelSelect`, `Combobox`, `ComboboxMenu`, `MenuSection`, `MenuMessage`, `GrantRow`, `Dialog` `type="share"`, and the icons `search`, `user`, `users`, `key-round`, `lock` and `copy` (the copy icon of "Copy link" is drawn in her screens but not listed; `loader-circle` exists already).
- **3.3 Share.** "Share…" in the dashboard ⋯ menu, in her order of issue #586, for a person's session with `manage`. The dialog: the mode as two radios, the add row (person and group picker, level select), the owner row, the grant rows with level and Remove, the role captions from `limit` and `effectiveLevel`, the "source is restricted" state, the failed-change `Notice`, and Copy link.
- **3.4 Source access.** "Access…" in the source card ⋯ menu (admin, person's session): the same dialog with one level (`use`), no owner, link or Copy link; restricting a source with open dashboards asks first (`409 dashboards_open`) and retries with `restrictDashboards: true`.
- **3.5 Restricted and view-only.** `restricted` on `DashboardCard` (lock icon and "Restricted ·" at the start of the meta line); a view-only dashboard says so in the header meta and has no edit controls; lost access is the existing not-found screen.
- **API**: `GET /dashboards/:id/grants` and `GET /sources/:id/grants` mark the caller's own grant (a group grant when the caller is in the group) and the owner with `self: true`; the key is absent otherwise. No id is added, `GET /session` is unchanged, no migration.
- **Decided by the owner**: the picker lists people and groups only (token grants are shown, added through the API); the level control is a custom listbox as drawn (`LevelSelect`), not the native select.

## Capabilities

### New Capabilities

- `access-screens`: the Share dialog, adding people and groups, role captions, a failed change, the restricted-source state, the source access dialog, the restrict confirmation, a view-only dashboard, lost access.

### Modified Capabilities

- `dialog-notice`: MODIFIED "Dialog shell", "The five types", "Stories and checks", "Every dialog and notice of the app uses them" (a seventh type, `share`, and the twelve dialogs of the app), built on the text of `version-history-list`; ADDED "The share dialog", "GrantRow", "Menu sections and messages".
- `form-components`: ADDED "Access icons", "Radio and RadioOption", "Combobox and ComboboxMenu", "LevelSelect".
- `resource-access`: MODIFIED "A grant shows what it gives" (`self` on each grant of the `GET` answers) and "The grant list names the owner's level" (`self` on `owner`), whole, built on the living text of `openspec/specs/resource-access` (from the archived `share-effective-level` and `share-effective-level-corrections`).
- `app-navigation`: MODIFIED "Dashboard page header" (menu order, Share…, the view-only meta, Email report… and Delete below `edit`), built on the text of `header-rename-pencil`; MODIFIED "Dashboards page" (the restricted meta), built on the text of `dashboard-card-tilt`.
- `source-screens`: MODIFIED "A source card" (Access… in the menu), built on the text of `dashboard-card-tilt`.

## Archive order

Each MODIFIED requirement is the whole requirement, written from the latest open change that modifies it; archive this change after those:

- `dialog-notice` "Dialog shell", "The five types", "Stories and checks", "Every dialog and notice of the app uses them": the text of `version-history-list`, which is archived after `alerts-review-448`. Archive this change after `alerts-review-448` and `version-history-list`. `version-row-restored-date` touches only "Version row": no conflict. "Combobox and ComboboxMenu" refers to "An open menu is in the top layer", added by `alerts-review-448`.
- `app-navigation` "Dashboard page header": the text of `header-rename-pencil`, which is archived after `alerts-ui-corrections` and `new-dashboard-draft`. Archive this change after those three.
- `app-navigation` "Dashboards page" and `source-screens` "A source card": the text of `dashboard-card-tilt`, which is archived after `review-fixes-3`. Archive this change after `dashboard-card-tilt`.
- `resource-access` "A grant shows what it gives" and "The grant list names the owner's level": no open change modifies them (`per-resource-access` and its corrections modify other `resource-access` requirements: "Resources are open or restricted and carry grants", "Jobs are re-authorized at every claim", "Migration changes nothing that is visible", and the parent's ADDED ones), so they are built on `openspec/specs` and add no order constraint. The grants routes in `dashboards-api` and `sources-api` (`per-resource-access-corrections-4` and `-3`) do not state the answer's fields, so they are not restated.
- `per-resource-access`: this change carries its tasks 3.3 to 3.5. When they are ticked, `per-resource-access` can be archived, with `per-resource-access-corrections` to `-5` after it and `per-resource-access-corrections-6` right after it (its "Permission table" replaces the parent's in the archive pull request; see `-6`, Archive order). This change modifies no `roles`, `dashboards-api` or `sources-api` requirement, and no `resource-access` requirement that an open change modifies, so it adds no constraint there.

Order: `alerts-review-448` → `version-history-list` → `alerts-ui-corrections` → `new-dashboard-draft` → `header-rename-pencil` → `review-fixes-3` → `dashboard-card-tilt` → `share-ui`.

## Checked against the API and the specs

Each proposed text and behaviour was read against `docs/api.md`, `openspec/specs/resource-access`, `per-resource-access` (design 9, 10, 15, 17, 18) and its corrections, and the code on `main` (7a62ae5c). What holds:

- **The 409 body has what the confirmation shows.** `docs/api.md`: "`restricted` while a dashboard of the source is open is `409 dashboards_open` with `{ dashboards: [{ id, title, jobs }], jobs }`, `jobs` being the alerts and reports whose creator would fail the scheduler's check once the dashboard is restricted". Her "Shop sales, Delivery time by city" are the `title`s, her "3 alerts and reports" is `jobs`. "may pause unless their creators get access first" matches: jobs pause "at their next claim unless a grant is added first" (design 18).
- **"Open" on a dashboard whose source is restricted is refused**: `409 source_restricted`, "an admin too" (`docs/api.md`, `PATCH /dashboards/{id}/access`). The dialog does not need to send it to know: the source list already says so (`restricted` on the row, or the source not listed, since an open source is visible to every role).
- **`GET /people` gives the picker what it needs**: `{ people: [{ id, label, role }] }`, at most 20, `q` a part of the label, `editor` and above (every `manage` holder who can open Share is). Groups are not listed by the server (design 10: "the grants screen takes a group name typed by the person and offers the names already used in grants").
- **The role captions** follow `limit`: `role` with `effectiveLevel: "view"` is "Limited to view by their role"; the owner's `role` with `null` (a viewer owner of a restricted dashboard) is "No access with their role".
- **"Nobody else sees that it exists" for a restricted dashboard** is true: no level is the same `404` as an unknown id, and the lists leave it out.
- **Lost access** is the same `404 dashboard_not_found` as a missing dashboard.

## Decided by the owner (PR #585)

- **The caller's own row.** Figma has a `GrantRow` `self` variant; the app could not tell which grant is the caller's (`GET /session` has no id). The grants answers now carry `self: true` on the caller's own grant (for a group, when the caller is in it) and on `owner` when the caller owns the dashboard, absent otherwise; no id is exposed and `GET /session` is unchanged (`resource-access` delta).
- **No tokens in the picker** for now: people and groups only; token grants are shown, changed and removed in the dialog and added through the API.
- **The level control is a custom listbox as drawn** (`LevelSelect`: a check mark on the current level, "Can edit and share" as the tooltip of "Can manage", ARIA listbox keys), not the native select.

## Decided by the Designer (issue #586, 2026-11-24)

Her answers to the eleven questions on texts and placement; the deltas carry them.

1. **Two captions.** `limit: "unknown_role"` (signed in, no role stored): "Role unknown until they sign in again"; `limit: "inactive"` on a person (never signed in, not in `people`): "Not signed in yet" ("again" is wrong for someone who never signed in). `access-screens`, "Role captions".
2. **An inactive token**: "Revoked or expired token". `access-screens`, "Role captions".
3. **The restricted source's description**: "Admins and the people below can use it. Others see only the dashboards shared with them." (a grantee of a dashboard over the source still sees the source's name and the tables its queries name). `access-screens`, "The source access dialog". The dashboard's "Nobody else sees that it exists." stays (true there).
4. **The dashboard ⋯ menu**, three groups with dividers, as the build groups them today: Copy link, Copy for AI, Share…, Email report… | Rename, Duplicate, Version history | Delete dashboard. It replaces the order decided on #520. `app-navigation`, "Dashboard page header".
5. **The source card ⋯ menu**: Currency, Replace file (CSV only), Access… | Delete source. `source-screens`, "A source card" (already so).
6. **A refused change**: "Nothing was changed. You can’t make this change."; her "Nothing was changed. Check your connection and try again." stays for a network or server failure. `access-screens`, "A failed change".
7. **The open mode** lists every grant (all levels), headed "People on the list" (was "Can also manage access"), no add row, the note under the list as drawn. Hiding view and edit grants would leave grants the manager cannot see or remove. `access-screens`, "The Share dialog"; `dialog-notice`, "The share dialog".
8. **The Engineer's texts are used as proposed**: "Who has access could not be loaded.", "People could not be loaded.", the singular forms of the restrict confirmation ("1 dashboard uses this source and is open to everyone. It will become restricted too: <title>.", "Restrict source and 1 dashboard", "1 alert or report may pause unless its creator gets access first."), no jobs sentence when there is no job, and the source dialog in the open mode (radios, existing grants under "People with access" with Remove, no add row). `access-screens`.
9. **The view-only note in the header** only when a grant limits someone whose role could edit (`level` `view` and role `editor` or `admin`); not for a `viewer`, whom the chat caption already tells. `access-screens`, "A view-only dashboard"; `app-navigation`, "Dashboard page header".
10. **A view holder without `use`**: the chat panel keeps its current behaviour (`GET /dashboards/{id}/chat` needs `view` and `use`); no new drawing.
11. **Lost access**: the existing not-found screen ("Page not found", "Go to Dashboards", `screens/NotFound.tsx`), not the API's "No such dashboard.". `access-screens`, "Lost access".

Figma follow-ups are on her side (the open-mode heading, both menus, the two new captions, the refusal variant of "Couldn’t change access").

## Other open points

1. **Groups in the picker come only from this resource's grants.** Design 10: "offers the names already used in grants". No route lists group names across grants, so the "Groups" section can only show names already in this dialog's list (Figma shows "finance" in both) plus "Add group “fin”". Choosing a listed one changes its level (a repeated `POST` changes the row). A list across resources would need an API change; the spec does not ask for one.

## Impact

- `packages/design-system`: the new components, `Dialog` `share`, the icons, their stories and tests.
- `packages/frontend`: `types.ts` (`Grant.effectiveLevel`, `limit`; `GrantList.owner`; `Person.role`), the Share dialog and the source access dialog (new screen files), `dashboard-header.tsx` (menu, meta), `Dashboards.tsx` (restricted meta), `Sources.tsx` (Access…), and their tests.
- `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`.
- `packages/backend`: `self` in `api/grants-routes.ts` (the two `GET .../grants`), `openapi.ts`, `docs/api.md`, tests. No migration, no configuration change.
