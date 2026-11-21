## Context

Checked against `main` (`dashboards.ts`, `store.ts`, `dashboard-versions`, `dashboards-api`, `per-resource-access`). The list route selects `version, reason, created_at, request, widget_id, change`; the actor columns are written by `addVersion` from `actorOf(req)` (the request's actor, its label cut at `@` by `publicLabel`); the revert route calls `addVersion(..., "revert", ...)` with the `toVersion` it read, and stores nothing about it. A dashboard keeps its newest 500 versions (`dashboard-versions`), so a restored version can be deleted later.

## Decisions

1. **The list returns `actor: { you, label } | null`.** The shape and rules are those of `by` in `choices`: `you` is true when the version's `actor_id` equals the caller's actor id, `label` is the stored `actor_label`, and `actor` is `null` when the version has no actor (written before migration 0008). No id, no kind, no email. Why: it is what the dialog needs ("You", a name, or nothing) and it is already served to every `view` holder by `choices`, so it adds no new exposure; the stored label is already cut at `@`. Rejected: returning `actor_id` and `actor_kind` and letting the client decide (leaks ids and kinds); returning an `"AI"` actor (there is none: an AI version is written by the person who asked; the client derives "AI" from the reason `generate` or `edit`).

2. **A revert stores what it restored: `restored_from` and `restored_from_at`.** Two nullable columns (`integer`, `timestamptz`), written by the revert in the same insert as the version: the number of the version restored and that version's `created_at`. The list returns `restoredFrom: { version, createdAt }` for a version that has them, else `null`. Why: the dialog's text is "Restored the version from <date>, HH:mm", and the date must survive the 500-version cap, so the time is copied at the moment of the revert. Rejected: only the number (the date would need a lookup that fails once the source version is deleted); a join at read time (the same failure, and a query per list); putting it in `change` (`change` is a closed shape about a widget, and a revert of a whole dashboard has no `widgetId`).

3. **Old versions.** A version written before this change has no `restored_from`, so `restoredFrom` is `null` and the client shows "Restored an earlier version" for a `revert` version, as today. No backfill: the information was never stored.

4. **Which versions have `restoredFrom`: reverts only, and a widget's Undo is not one.** A widget's Undo (`canvas/history.tsx`) is a save (`PUT`, reason `save`) with the `change` `{ widgetId, action: "undo", field? }`, not a revert, so it never has `restoredFrom`; the Version history list words it from its `change` (`Undid "<field>"`, `Undid the AI edit`), by the designer's answer, and its meta stays "You · HH:mm". `restoredFrom` is for the reason `revert` only, which is the Restore button and the chat's Undo of a turn (`chat/panel.tsx` calls `revert` with no `change`). The API cannot tell those two apart, so both record it and the list reads "Restored the version from …" for both; true of each. Rejected: sending a `change` from the chat's Undo to tell them apart (a turn may change several widgets or none, and `change` names one widget of the saved document). To confirm with the designer: whether the chat's Undo should read differently.

5. **Compatibility.** Both fields are additive in the response; the request bodies do not change. An old client ignores them. The `?widgetId` filter, the paging and the order are unchanged.

## Risks

- A migration: `0019_version_restored.sql` (two nullable columns, no default, no backfill). An upgrade fixture generation covers it, as for 0007 and 0008.
- Privacy: the list now carries a person's label for every version, to a `view` holder. `choices` already does for pinned fields and the versions' requests are already readable (`per-resource-access-corrections-3`). The label is the same cut label; no email is ever served.
