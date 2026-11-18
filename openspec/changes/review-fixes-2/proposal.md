## Why

The designer's build review of 17 November has defects and decisions that need no new mockup and are decided by the owner. `review-fixes-1` took the quick wins; this change takes the next batch: items 2, 3 and 11 and decisions D, E and H. Items and decisions that wait for her mockups (the page header, the width tokens, human names, the Version history dialog and the rest) are not in it.

## What changes

- Review item 2 (minimum): the New dashboard button is disabled, with a spinner, from the click until the new dashboard is on screen, so a double click cannot make two "Untitled dashboard"s. Creating only after the first chat message is not done.
- Review item 3 and decision E: the source of a dashboard can be changed while it has never had a widget and is fixed from the first widget on. Today the source select is offered only on the visit that created the empty dashboard, and it deletes that dashboard and creates another. Now `PUT /api/v1/dashboards/:id` takes an optional `sourceId` and keeps the dashboard (its address, its history) while no version of it holds a widget; after that the answer is `409` `source_locked`. The select shows on every empty dashboard an editor opens.
- Review item 11: the chat suggestions of an empty dashboard come from the numeric columns of the source ("MRR per month", "Churned accounts by plan"); a row count is offered only for a table with no numeric column. They are built in code from the column names (`suggestPrompts`), with no model call and no prompt, so no prompt id and no evaluation changes.
- Decision H: each source card has a "Create dashboard" button for an editor, and a source just added shows it at once; nothing navigates by itself.
- Decision D: the Edit tab of the inspector shows Settings first, then History, collapsed to the latest 5 rows with a "Show all (N)" button.

## Impact

Capabilities `app-navigation`, `chat-panel`, `dashboards-api`, `source-screens`, `widget-inspector`. One optional field on an existing route, one new error code (`source_locked`), no migration (the `dashboards.source_id` column is updated in the transaction of the new version), no design-system file changes, no model call and no prompt change.
