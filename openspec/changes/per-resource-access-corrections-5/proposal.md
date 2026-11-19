## Why

The owner decided: a dashboard moved from source A to source B (`PUT /dashboards/{id}` with another `sourceId`, allowed only while no version holds a widget) must not keep a conversation that was held against A. The chat holds the person's questions and the assistant's answers drawn from A's schema, and removal proposals; after the move they would still be readable beside B.

## What Changes

- `dashboards-api` (`MODIFIED`, whole requirement "A dashboard's source can change until it has had a widget"): a move deletes the dashboard's `dashboard_messages` in the move's own transaction, and writes an audit entry. A save without a move, or naming the current source, keeps the chat.
- `audit-log` (`MODIFIED`, whole requirement "Changes of access are recorded"): the move writes an `access` entry with the new text shape `Cleared the chat of dashboard <title> (source changed)`: labels only, the new source id as `sourceId`, no chat text.
- Code in `api/dashboards.ts` (the `inTx` hook of `addVersion`); no migration (kind `access` exists).

## Capabilities

### Modified Capabilities

- `dashboards-api`, `audit-log`: the requirements named above, whole.

## Accepted, stated here

- Pending suggestions: the only stored ones are the `propose_remove` answers in `dashboard_messages`; they go with the messages. `GET /sources/{id}/suggestions` is computed from the schema and stores nothing.
- Version history is unchanged. Version requests and edit texts stay readable through `GET /dashboards/{id}/versions` (see `per-resource-access-corrections-3`: they are the person's own words and a `view` holder reads them already). A dashboard that may move holds no widget in any version, so no widget text exists there. The owner's decision covers the chat and pending suggestions only.
- A chat turn running while the move commits is not specially ordered; it touches the same dashboard row and the move has the version check.
